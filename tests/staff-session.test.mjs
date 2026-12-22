import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { STAFF_SESSION_MS, beginStaffLifetime, readStaffLifetime, clearStaffLifetime,
  staffLifetimeKey, staffAuthKey } from "../lib/staff-session.ts";

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, value); }
  removeItem(key) { this.values.delete(key); }
}
const userId = "00000000-0000-4000-8000-000000000001";
const start = 1800000000000;

test("remembered session survives reload but ends at seven days", () => {
  const storage = new MemoryStorage();
  assert.equal(beginStaffLifetime(storage, "admin", userId, start), start + STAFF_SESSION_MS);
  assert.equal(readStaffLifetime(storage, "admin", userId, start + STAFF_SESSION_MS - 1), start + STAFF_SESSION_MS);
  assert.equal(readStaffLifetime(storage, "admin", userId, start + STAFF_SESSION_MS), null);
});

test("session lifetime belongs to one user and one staff portal", () => {
  const storage = new MemoryStorage();
  beginStaffLifetime(storage, "admin", userId, start);
  assert.equal(readStaffLifetime(storage, "barber", userId, start), null);
  assert.equal(readStaffLifetime(storage, "admin", "another-user", start), null);
  assert.notEqual(staffAuthKey("admin"), staffAuthKey("barber"));
});

test("missing, malformed and inconsistent lifetimes require sign-in", () => {
  const storage = new MemoryStorage(), key = staffLifetimeKey("admin");
  for (const value of ["null", "broken", JSON.stringify({userId, startedAt: start, expiresAt: start + STAFF_SESSION_MS * 2}),
    JSON.stringify({userId, startedAt: start + 120000, expiresAt: start + 120000 + STAFF_SESSION_MS})]) {
    storage.setItem(key, value);
    assert.equal(readStaffLifetime(storage, "admin", userId, start), null);
  }
});

test("logout clears this portal's lifetime and legacy record only", () => {
  const storage = new MemoryStorage();
  beginStaffLifetime(storage, "admin", userId, start);
  beginStaffLifetime(storage, "barber", userId, start);
  storage.setItem("barberia.staff.admin", "legacy-token");
  storage.setItem("barberia.last-booking", "client-code");
  clearStaffLifetime(storage, "admin");
  assert.equal(readStaffLifetime(storage, "admin", userId, start), null);
  assert.equal(storage.getItem("barberia.staff.admin"), null);
  assert.equal(readStaffLifetime(storage, "barber", userId, start), start + STAFF_SESSION_MS);
  assert.equal(storage.getItem("barberia.last-booking"), "client-code");
});

test("blocked storage never pretends the session was remembered", () => {
  assert.throws(() => beginStaffLifetime({setItem() { throw Error("blocked"); }}, "admin", userId, start), /blocked/);
  assert.equal(readStaffLifetime({getItem() { throw Error("blocked"); }}, "admin", userId, start), null);
});

function authFixture(storage, key = staffAuthKey("admin")) {
  let generation = 0, revoked = false;
  const requests = [];
  const user = { id: userId, aud: "authenticated", role: "authenticated", email: "staff@example.invalid",
    app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };
  const accessToken = () => [
    Buffer.from(JSON.stringify({alg: "HS256", typ: "JWT"})).toString("base64url"),
    Buffer.from(JSON.stringify({sub: userId, exp: Math.floor(Date.now()/1000)+3600, generation})).toString("base64url"),
    "fixture-signature",
  ].join(".");
  const fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    requests.push(url.pathname + url.search);
    if (url.pathname.endsWith("/logout")) return new Response("{}", {status: 200});
    if (url.pathname.endsWith("/token")) {
      if (url.searchParams.get("grant_type") === "refresh_token" && revoked)
        return new Response(JSON.stringify({code: "refresh_token_not_found", msg: "Refresh token not found"}), {
          status: 400, headers: {"content-type": "application/json", "x-supabase-api-version": "2024-01-01"},
        });
      generation++;
      return new Response(JSON.stringify({access_token: accessToken(), refresh_token: `rotated-${generation}`,
        token_type: "bearer", expires_in: 3600, user}), {headers: {"content-type": "application/json"}});
    }
    throw Error(`Unexpected auth request ${url.pathname}`);
  };
  const client = () => createClient("https://auth.example.invalid", "public-test-key", {
    auth: {storage, storageKey: key, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false},
    global: {fetch},
  });
  return {client, requests, revoke() { revoked = true; }};
}

test("official SDK persists rotated tokens without extending the seven-day window", async () => {
  const storage = new MemoryStorage(), fixture = authFixture(storage), auth = fixture.client().auth;
  const login = await auth.signInWithPassword({email: "staff@example.invalid", password: "fixture-only"});
  assert.equal(login.error, null);
  const deadline = beginStaffLifetime(storage, "admin", userId);
  const before = login.data.session;
  const refreshed = await auth.refreshSession();
  assert.equal(refreshed.error, null);
  assert.notEqual(refreshed.data.session.refresh_token, before.refresh_token);
  const restored = await fixture.client().auth.getSession();
  assert.equal(restored.error, null);
  assert.equal(restored.data.session.access_token, refreshed.data.session.access_token);
  assert.equal(readStaffLifetime(storage, "admin", userId), deadline);
  assert.ok(fixture.requests.includes("/auth/v1/token?grant_type=refresh_token"));
});

test("expired access with a revoked refresh session is discarded by the official SDK", async () => {
  const storage = new MemoryStorage(), fixture = authFixture(storage), auth = fixture.client().auth;
  await auth.signInWithPassword({email: "staff@example.invalid", password: "fixture-only"});
  const saved = JSON.parse(storage.getItem(staffAuthKey("admin")));
  saved.expires_at = Math.floor(Date.now()/1000) - 1;
  storage.setItem(staffAuthKey("admin"), JSON.stringify(saved));
  fixture.revoke();
  const result = await auth.refreshSession();
  assert.ok(result.error);
  assert.equal((await auth.getSession()).data.session, null);
});

test("signing out invalidates the current device and clears persisted auth", async () => {
  const storage = new MemoryStorage(), fixture = authFixture(storage), auth = fixture.client().auth;
  await auth.signInWithPassword({email: "staff@example.invalid", password: "fixture-only"});
  assert.equal((await auth.signOut({scope: "local"})).error, null);
  assert.equal((await fixture.client().auth.getSession()).data.session, null);
  assert.ok(fixture.requests.includes("/auth/v1/logout?scope=local"));
});
