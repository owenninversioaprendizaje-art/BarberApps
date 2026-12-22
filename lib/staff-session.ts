export type StaffPortal = "admin" | "barber";
export const STAFF_SESSION_MS = 7 * 24 * 60 * 60 * 1000;
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export const staffAuthKey = (portal: StaffPortal) => `barberia.staff.${portal}.auth`;
export const staffLifetimeKey = (portal: StaffPortal) => `barberia.staff.${portal}.lifetime`;

export function beginStaffLifetime(storage: StorageLike, portal: StaffPortal, userId: string, now = Date.now()) {
  const expiresAt = now + STAFF_SESSION_MS;
  storage.setItem(staffLifetimeKey(portal), JSON.stringify({ userId, startedAt: now, expiresAt }));
  return expiresAt;
}

// This is the application's maximum remembered lifetime. Server-side roles and
// session validity must still be checked on restoration and every operation.
export function readStaffLifetime(storage: StorageLike, portal: StaffPortal, userId: string, now = Date.now()) {
  try {
    const saved = JSON.parse(storage.getItem(staffLifetimeKey(portal)) || "null");
    if (!saved || saved.userId !== userId || !Number.isFinite(saved.startedAt) ||
        !Number.isFinite(saved.expiresAt) || saved.startedAt < 0 || saved.startedAt > now + 60000 ||
        saved.expiresAt !== saved.startedAt + STAFF_SESSION_MS || saved.expiresAt <= now) return null;
    return saved.expiresAt as number;
  } catch { return null; }
}

export function clearStaffLifetime(storage: StorageLike, portal: StaffPortal) {
  storage.removeItem(staffLifetimeKey(portal));
  storage.removeItem(`barberia.staff.${portal}`); // Legacy access-token-only record.
}
