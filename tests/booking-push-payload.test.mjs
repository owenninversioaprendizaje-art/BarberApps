import test from "node:test";
import assert from "node:assert/strict";
import { bookingNotification } from "../supabase/functions/booking-push/payload.ts";

test("push preserves the appointment details, destination and per-event identity", () => {
  const body = "Cliente: Cliente QA · Servicio: Corte · 23/12/2026 10:30 · Barbero: Sergio";
  const payload = bookingNotification({title: "Nueva cita registrada", body, url: "/barbero", event: 12});
  assert.deepEqual(JSON.parse(JSON.stringify(payload)), {
    title: "Nueva cita registrada", body, url: "/barbero", tag: "booking-12",
  });
  assert.notEqual(payload.tag, bookingNotification({title: "Otra cita", body, url: "/barbero", event: 13}).tag);
});

test("worker remains compatible with old batches while the SQL migration rolls out", () => {
  for (const body of [undefined, null, "", "   ", {unexpected: "value"}]) {
    assert.equal(bookingNotification({title: "Cita confirmada", body, url: "/app", event: 1}).body,
      "Abre La BARberia para consultar la cita.");
  }
});
