import assert from "node:assert/strict";
import test, { after } from "node:test";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const vite = await createServer({ appType: "custom", configFile: false, root,
  resolve: { alias: { "@": root } }, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const rpc = async () => { throw new Error("SSR must not request private data"); };

test("public route only mounts booking", async () => {
  const { default: Home } = await vite.ssrLoadModule("/app/page.tsx");
  const html = renderToStaticMarkup(React.createElement(Home));
  assert.match(html, /Cliente · Reservar/);
  assert.match(html, /Barbero/);
  assert.doesNotMatch(html, /Acceso del barbero|Panel privado|Verificando acceso/);
  assert.match(html, /Ingeniero Owenn Chavarria/);
  assert.ok(html.includes(version));
  for (const step of [1,2,3,4]) assert.match(html, new RegExp(`aria-label="Paso ${step}"`));
  assert.doesNotMatch(html, /Accesos y comisiones|Ventas recientes|Resumen mensual/);
});

test("barber screen does not render central administration", async () => {
  const { BarberPanel } = await vite.ssrLoadModule("/app/staff/barber-panel.tsx");
  const html = renderToStaticMarkup(React.createElement(BarberPanel, {
    profile: { user_id: "test", full_name: "Cuenta de prueba", role: "barber",
      barber_id: "barber-test", barber_name: "Barbero de prueba", commission_percentage: null }, rpc,
  }));
  assert.match(html, /Hola, Barbero de prueba/);
  assert.match(html, /Mis citas/);
  assert.match(html, /Mis ventas y comisiones/);
  assert.doesNotMatch(html, /Caja y cierres|Ingresos mensuales|Inventario|Vincular cuenta/);
});

test("account linking is rendered for owners, not ordinary admins", async () => {
  const { AdminStaffSettings } = await vite.ssrLoadModule("/app/staff/admin-staff-settings.tsx");
  const render = owner => renderToStaticMarkup(React.createElement(AdminStaffSettings,
    { rpc, read: rpc, barbers: [], owner }));
  assert.match(render(true), /Vincular cuenta de barbero/);
  assert.doesNotMatch(render(false), /Vincular cuenta de barbero|barber-user-id/);
  assert.match(render(false), /Guardar comisión/);
});

test("login errors are visible and submission is disabled while verifying", async () => {
  const { StaffLogin } = await vite.ssrLoadModule("/app/staff/shared.tsx");
  const html = renderToStaticMarkup(React.createElement(StaffLogin,
    { kind: "barber", onSubmit() {}, loading: true, error: "Acceso no asignado" }));
  assert.match(html, /role="alert"[^>]*>Acceso no asignado/);
  assert.match(html, /Verificando acceso/);
  assert.match(html, /disabled/);
  assert.match(html, /type="password"/);
  assert.match(html, /aria-label="Mostrar contraseña"/);
  assert.match(html, /aria-controls="barber-password"/);
  assert.match(html, /aria-pressed="false"/);
  const adminHtml = renderToStaticMarkup(React.createElement(StaffLogin,
    { kind: "admin", onSubmit() {}, loading: false, error: "" }));
  assert.match(adminHtml, /aria-controls="admin-password"/);
  assert.match(adminHtml, /type="button"[^>]*aria-label="Mostrar contraseña"/);
});

test("own sales date range includes at most 366 days", async () => {
  const { validRange } = await vite.ssrLoadModule("/app/staff/shared.tsx");
  assert.equal(validRange("2026-01-01", "2026-01-01"), true);
  assert.equal(validRange("2026-01-01", "2027-01-01"), true);
  assert.equal(validRange("2026-01-01", "2027-01-02"), false);
  assert.equal(validRange("2026-09-02", "2026-09-01"), false);
  assert.equal(validRange("", "2026-09-01"), false);
});

test("login checks role before any central loader and resets private state on logout", async () => {
  const source = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const login = source.slice(source.indexOf("async function login("), source.indexOf("async function loadBookings("));
  assert.ok(login.indexOf("get_my_staff_profile") < login.indexOf("setSession(token)"));
  assert.ok(login.indexOf('if (profile.role === "barber") return;') < login.indexOf("void loadBookings(token)"));
  assert.doesNotMatch(source, /session && isAdmin && module\s*===\s*"admin"/);
  assert.match(source, /<HomeSession key=\{epoch\}/);
});

test("barber uses scoped RPCs and persists retry identity before sending a sale", async () => {
  const source = await readFile(new URL("../app/staff/barber-panel.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /\/rest\/v1\/(bookings|sales|products)|service_role|p_barber_id/);
  for (const name of ["get_my_bookings", "get_my_sales", "get_my_booking_slots", "propose_my_booking_time", "set_my_booking_status", "record_my_product_sale"])
    assert.ok(source.includes(`"${name}"`));
  assert.ok(source.indexOf("localStorage.setItem(pendingKey") < source.indexOf('("record_my_product_sale", intent)'));
  assert.match(source, /const intent = pending \|\|/);
  assert.match(source, /if \(sent && !retry && status/);
});

test("private routes mount only their login and only admit their assigned roles", async () => {
  const { canEnterPortal } = await vite.ssrLoadModule("/app/staff/portal.tsx");
  for (const [path, role, label] of [
    ["administracion", "admin", "Acceso administrativo"],
    ["barbero", "barber", "Acceso del barbero"],
  ]) {
    const { default: Page } = await vite.ssrLoadModule('/app/'+path+'/page.tsx');
    const html = renderToStaticMarkup(React.createElement(Page));
    assert.ok(html.includes(label));
    assert.doesNotMatch(html, /Cliente · Reservar|Mis ventas y comisiones|Caja y cierres/);
    for (const candidate of ["owner", "admin", "barber", "cliente", ""]) {
      assert.equal(canEnterPortal(role, candidate),
        role === "admin" ? ["owner", "admin"].includes(candidate) : candidate === "barber");
    }
  }
});
