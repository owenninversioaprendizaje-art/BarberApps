import test from "node:test";
import assert from "node:assert/strict";
import { bookingNotification, notificationTtl } from "../supabase/functions/booking-push/payload.ts";

test("push preserves the appointment details, destination and per-event identity", () => {
  const body = "Cliente: Cliente QA · Servicio: Corte · 23/12/2026 10:30 · Barbero: Sergio";
  const payload = bookingNotification({title: "Nueva cita registrada", body, url: "/barbero", event: 12});
  assert.deepEqual(JSON.parse(JSON.stringify(payload)), {
    title: "Nueva cita registrada", body, url: "/barbero", tag: "booking-12",
  });
  assert.notEqual(payload.tag, bookingNotification({title: "Otra cita", body, url: "/barbero", event: 13}).tag);
});

test("reminders carry their expiry and cannot outlive their remaining delivery window", () => {
  const expiresAt="2027-01-02T06:05:00Z";
  assert.equal(bookingNotification({title:"Recordatorio",url:"/app",event:1,expiresAt}).expiresAt,expiresAt);
  for(const [ttl,expected] of [[900,900],[59.9,59],[0,0],[-10,0],[10000,3600],[undefined,3600]])
    assert.equal(notificationTtl({ttl}),expected);
});

test("worker remains compatible with old batches while the SQL migration rolls out", () => {
  for (const body of [undefined, null, "", "   ", {unexpected: "value"}]) {
    assert.equal(bookingNotification({title: "Cita confirmada", body, url: "/app", event: 1}).body,
      "Abre La BARberia para consultar la cita.");
  }
});
