"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CalendarDays, ShoppingCart, Clock3, CheckCircle2, MessageCircle, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { ReminderButton } from "./reminder-button";
import { asMoney, bookingStates, localTime, localToday, messageOf, paymentNames, validRange, type StaffProfile, type StaffRpc } from "./shared";

type Appointment = {
  id: string; booking_date: string; start_time: string; end_time: string; service_name: string;
  duration_minutes: number; client_name: string; phone: string; status: string;
  source: string; cancellation_reason: string | null; reminded: boolean;
};
type Product = { id: string; name: string; sale_price: number; stock: number };
type MySale = { id: string; sold_at: string; product_name: string; quantity: number; unit_price: number;
  total: number; payment_method: string; sold_by_name: string | null; commission_rate: number | null; commission_amount: number | null };
type SaleIntent = { p_product_id: string; p_quantity: number; p_payment_method: string; p_request_id: string };
type Operation = { booking: Appointment; kind: "reschedule" | "confirmado" | "atendido" | "cancelado" | "no_llego" };

function readIntent(key: string): SaleIntent | null {
  const raw = window.localStorage.getItem(key);
  if (!raw) return null;
  const data = JSON.parse(raw) as SaleIntent;
  if (!data.p_product_id || !data.p_request_id || !Number.isInteger(data.p_quantity) || data.p_quantity < 1 || !paymentNames[data.p_payment_method])
    throw new Error("Hay un intento de venta pendiente que no se pudo leer. Contacta al administrador antes de registrar otra venta.");
  return data;
}
export function BarberPanel({ profile, rpc }: { profile: StaffProfile; rpc: StaffRpc }) {
  const [day, setDay] = useState(localToday());
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [agendaLoading, setAgendaLoading] = useState(true);
  const [agendaError, setAgendaError] = useState("");
  const [agendaReload, setAgendaReload] = useState(0);
  const [agendaClock, setAgendaClock] = useState("00:00");
  const [operation, setOperation] = useState<Operation | null>(null);
  const [newDate, setNewDate] = useState(localToday());
  const [newTime, setNewTime] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotReload, setSlotReload] = useState(0);
  const [reason, setReason] = useState("");
  const [receivedPayment, setReceivedPayment] = useState("efectivo");
  const [operationError, setOperationError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [commission, setCommission] = useState(profile.commission_percentage);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [payment, setPayment] = useState("efectivo");
  const [saleBusy, setSaleBusy] = useState(false);
  const saleBusyRef = useRef(false);
  const [saleError, setSaleError] = useState("");
  const [saleConfirmation, setSaleConfirmation] = useState<string | null>(null);
  const [saleResult, setSaleResult] = useState("");
  const [pending, setPending] = useState<SaleIntent | null>(null);
  const [intentReady, setIntentReady] = useState(false);
  const pendingKey = `barber-sale-retry:${profile.user_id}`;
  const [salesDates, setSalesDates] = useState({ start: `${localToday().slice(0,7)}-01`, end: localToday() });
  const [salesRange, setSalesRange] = useState(salesDates);
  const [sales, setSales] = useState<MySale[]>([]);
  const [salesLoading, setSalesLoading] = useState(true);
  const [salesError, setSalesError] = useState("");
  const [salesReload, setSalesReload] = useState(0);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  useEffect(() => {
    // This is only a device-local retry key. Supabase is the sole sales ledger.
    try {
      const intent = readIntent(pendingKey);
      if (intent) {
        setPending(intent); setProductId(intent.p_product_id); setQuantity(intent.p_quantity); setPayment(intent.p_payment_method);
      }
      setIntentReady(true);
    } catch (e) { setSaleError(messageOf(e)); }
  }, [pendingKey]);

  useEffect(() => {
    const controller = new AbortController();
    setAgendaLoading(true); setAgendaError(""); setAppointments([]);
    if (!day) { setAgendaLoading(false); return; }
    rpc<Appointment[]>("get_my_bookings", { p_start_date: day, p_end_date: day }, controller.signal)
      .then(rows => { if (!controller.signal.aborted) {
        setAppointments(rows);
        setAgendaClock(new Date().toLocaleTimeString("en-GB", { timeZone: "America/Tegucigalpa", hour: "2-digit", minute: "2-digit" }));
      } })
      .catch(e => { if (!controller.signal.aborted) setAgendaError(messageOf(e)); })
      .finally(() => { if (!controller.signal.aborted) setAgendaLoading(false); });
    return () => controller.abort();
  }, [rpc, day, agendaReload]);

  const loadCatalog = useCallback(async (signal?: AbortSignal) => {
    setCatalogLoading(true); setCatalogError("");
    try {
      const [items, profiles] = await Promise.all([
        rpc<Product[]>("get_barber_sale_products", {}, signal),
        rpc<StaffProfile[]>("get_my_staff_profile", {}, signal),
      ]);
      if (!profiles[0] || profiles[0].role !== "barber") throw new Error("Tu acceso ya no está activo. Cierra sesión y consulta al administrador.");
      if (!signal?.aborted && alive.current) { setProducts(items); setCommission(profiles[0].commission_percentage); }
    } catch (e) { if (!signal?.aborted && alive.current) setCatalogError(messageOf(e)); }
    finally { if (!signal?.aborted && alive.current) setCatalogLoading(false); }
  }, [rpc]);
  useEffect(() => { const c = new AbortController(); void loadCatalog(c.signal); return () => c.abort(); }, [loadCatalog]);

  useEffect(() => {
    const c = new AbortController();
    setSalesLoading(true); setSalesError(""); setSales([]);
    rpc<MySale[]>("get_my_sales", { p_start_date: salesRange.start, p_end_date: salesRange.end }, c.signal)
      .then(rows => { if (!c.signal.aborted) setSales(rows); })
      .catch(e => { if (!c.signal.aborted) setSalesError(messageOf(e)); })
      .finally(() => { if (!c.signal.aborted) setSalesLoading(false); });
    return () => c.abort();
  }, [rpc, salesRange, salesReload]);

  useEffect(() => {
    setSlots([]); setNewTime(""); setSlotsLoading(false);
    if (operation?.kind !== "reschedule" || !newDate) return;
    const c = new AbortController();
    setSlotsLoading(true); setOperationError("");
    rpc<{ slot_time: string }[]>("get_my_booking_slots", { p_booking_id: operation.booking.id, p_date: newDate }, c.signal)
      .then(rows => { if (!c.signal.aborted) setSlots(rows.map(r => r.slot_time.slice(0,5))); })
      .catch(e => { if (!c.signal.aborted) setOperationError(messageOf(e)); })
      .finally(() => { if (!c.signal.aborted) setSlotsLoading(false); });
    return () => c.abort();
  }, [rpc, operation, newDate, slotReload]);

  function startOperation(booking: Appointment, kind: Operation["kind"]) {
    setOperationError(""); setReason(""); setReceivedPayment("efectivo");
    setNewDate(booking.booking_date < localToday() ? localToday() : booking.booking_date);
    setOperation({ booking, kind });
  }
  async function applyOperation(e: FormEvent) {
    e.preventDefault();
    if (!operation || savingRef.current) return;
    savingRef.current = true; setSaving(true); setOperationError("");
    try {
      if (operation.kind === "reschedule") {
        await rpc("propose_my_booking_time", { p_booking_id: operation.booking.id, p_date: newDate, p_time: newTime });
      } else {
        await rpc("set_my_booking_status", { p_booking_id: operation.booking.id, p_status: operation.kind,
          p_reason: reason.trim() || null, p_payment_method: operation.kind === "atendido" ? receivedPayment : null });
      }
      if (!alive.current) return;
      setOperation(null); setAgendaReload(v => v + 1);
      toast.success("Cita actualizada");
    } catch (err) { if (alive.current) setOperationError(messageOf(err)); }
    finally { savingRef.current = false; if (alive.current) setSaving(false); }
  }

  const product = products.find(p => p.id === productId);
  const estimatedTotal = Number(product?.sale_price || 0) * quantity;
  async function commitSale() {
    if (saleBusyRef.current || !intentReady) return;
    const retry = Boolean(pending);
    if (!retry && (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > product.stock || commission == null)) {
      setSaleError("Revisa el producto, las existencias y la comisión configurada."); return;
    }
    saleBusyRef.current = true; setSaleBusy(true); setSaleError(""); setSaleResult("");
    let sent = false;
    try {
      const intent = pending || { p_product_id: productId, p_quantity: quantity,
        p_payment_method: payment, p_request_id: crypto.randomUUID() };
      // Write the retry identity before sending; keep the same payload after an uncertain response.
      window.localStorage.setItem(pendingKey, JSON.stringify(intent));
      setPending(intent); sent = true;
      const rows = await rpc<{sale_id: string; new_stock: number; sale_total: number}[]>("record_my_product_sale", intent);
      if (!rows[0]?.sale_id) throw new Error("No se recibió confirmación. Reintenta la misma venta.");
      window.localStorage.removeItem(pendingKey);
      if (!alive.current) return;
      setPending(null); setSaleConfirmation(null); setQuantity(1);
      setSaleResult(`Venta registrada por ${profile.barber_name || profile.full_name} · ${asMoney(rows[0].sale_total)} · Código ${rows[0].sale_id}`);
      toast.success("Venta registrada y existencias actualizadas");
      setSalesRange({ start: `${localToday().slice(0,7)}-01`, end: localToday() });
      setSalesDates({ start: `${localToday().slice(0,7)}-01`, end: localToday() });
      setSalesReload(v => v + 1); void loadCatalog();
    } catch (err) {
      const status = (err as {status?: number})?.status;
      if (sent && !retry && status && status >= 400 && status < 500) {
        // A first, explicit rejection did not register a sale. Network/timeout errors remain pending.
        window.localStorage.removeItem(pendingKey);
        if (alive.current) { setPending(null); setSaleConfirmation(null); }
      }
      if (alive.current) setSaleError(messageOf(err));
    } finally { saleBusyRef.current = false; if (alive.current) setSaleBusy(false); }
  }

  function filterSales(e: FormEvent) {
    e.preventDefault();
    if (!validRange(salesDates.start, salesDates.end)) return setSalesError("Selecciona un período de hasta 366 días.");
    setSalesRange({ ...salesDates });
  }

  const agendaSummary = useMemo(() => {
    const active = appointments.filter(item => ["reservado", "confirmado"].includes(item.status));
    const next = day === localToday() ? active.find(item => item.start_time.slice(0,5) >= agendaClock) || null : active[0] || null;
    return {
      total: appointments.length,
      pending: appointments.filter(item => item.status === "reservado").length,
      attended: appointments.filter(item => item.status === "atendido").length,
      next,
    };
  }, [appointments, day, agendaClock]);

  return <section className="barber-panel staff-stack" aria-labelledby="barber-panel-title">
    <div className="staff-panel-heading"><p className="eyebrow">Tu espacio de trabajo</p>
      <h2 id="barber-panel-title">Hola, {profile.barber_name || profile.full_name}</h2>
      <p>Organiza tus citas y registra tus ventas de productos.</p></div>
    <Tabs defaultValue="appointments">
      <TabsList className="staff-tabs"><TabsTrigger value="appointments"><CalendarDays />Mis citas</TabsTrigger>
        <TabsTrigger value="sales"><ShoppingCart />Mis ventas y comisiones</TabsTrigger></TabsList>
      <TabsContent value="appointments" className="staff-stack">
        <div className="barber-day-summary" aria-label="Resumen de la jornada">
          <Card><CardContent><Users /><span>Citas del día</span><strong>{agendaLoading ? "—" : agendaSummary.total}</strong></CardContent></Card>
          <Card><CardContent><Clock3 /><span>Por confirmar</span><strong>{agendaLoading ? "—" : agendaSummary.pending}</strong></CardContent></Card>
          <Card><CardContent><CheckCircle2 /><span>Atendidas</span><strong>{agendaLoading ? "—" : agendaSummary.attended}</strong></CardContent></Card>
          <Card className="barber-next-card"><CardContent><CalendarDays /><span>Próxima cita</span><strong>{agendaLoading ? "Consultando…" : agendaSummary.next ? `${agendaSummary.next.start_time.slice(0,5)} · ${agendaSummary.next.client_name}` : "Sin pendientes"}</strong></CardContent></Card>
        </div>
        <Card><CardContent className="staff-agenda-filter">
          <div><Label htmlFor="my-agenda-day">Fecha de mis citas</Label>
            <Input id="my-agenda-day" type="date" value={day} onChange={e => setDay(e.target.value)} /></div>
          <Button variant="outline" onClick={() => setDay(localToday())}>Hoy</Button>
          <Button onClick={() => setAgendaReload(v => v + 1)} disabled={agendaLoading}>Actualizar citas</Button>
        </CardContent></Card>
        {agendaError && <p className="staff-error" role="alert">{agendaError}</p>}
        <div aria-live="polite" aria-busy={agendaLoading} className="staff-stack">
          {agendaLoading ? <p className="staff-notice">Cargando tus citas…</p> : !agendaError && !appointments.length ?
            <p className="staff-notice">No tienes citas en la fecha seleccionada.</p> : appointments.map(booking => (
            <Card key={booking.id} className={`barber-appointment ${agendaSummary.next?.id === booking.id ? "barber-appointment-next" : ""}`}><CardHeader>
              <div className="staff-appointment-head"><CardTitle>{booking.start_time.slice(0,5)} — {booking.client_name}</CardTitle>
                <div className="appointment-badges">{agendaSummary.next?.id === booking.id && <span className="next-badge">Próxima</span>}<span className="source-badge">{bookingStates[booking.status] || booking.status}</span></div></div>
              <CardDescription>{booking.service_name} · {booking.duration_minutes} min · hasta {booking.end_time.slice(0,5)}</CardDescription>
            </CardHeader><CardContent className="staff-stack">
              <p>Teléfono: <a href={`tel:${booking.phone.replace(/[^+\d]/g, "")}`}>{booking.phone}</a></p>
              <div className="staff-contact-actions">
                <ReminderButton bookingId={booking.id} rpc={rpc} disabled={!["reservado","confirmado"].includes(booking.status)}/>
                <a href={`tel:${booking.phone.replace(/[^+\d]/g, "")}`}>Llamar</a>
                <a href={`https://wa.me/${booking.phone.replace(/\D/g, "")}?text=${encodeURIComponent(`Hola ${booking.client_name}, te contactamos sobre tu cita de ${booking.service_name} a las ${booking.start_time.slice(0,5)}.`)}`} target="_blank" rel="noreferrer"><MessageCircle />WhatsApp (alternativa)</a>
              </div>
              {booking.cancellation_reason && <p>Motivo: {booking.cancellation_reason}</p>}
              {["reservado","confirmado"].includes(booking.status) ? <div className="staff-actions">
                {booking.status === "reservado" && <Button variant="outline" onClick={() => startOperation(booking,"confirmado")}>Confirmar cita</Button>}
                <Button variant="outline" onClick={() => startOperation(booking,"reschedule")}><Clock3 />Proponer horario</Button>
                <Button onClick={() => startOperation(booking,"atendido")} disabled={booking.booking_date > localToday()}>Marcar atendida</Button>
                <Button variant="outline" onClick={() => startOperation(booking,"no_llego")} disabled={booking.booking_date > localToday()}>No llegó</Button>
                <Button variant="outline" onClick={() => startOperation(booking,"cancelado")}>{booking.status === "reservado" ? "Rechazar cita" : "Cancelar cita"}</Button>
              </div> : <p className="staff-help">Para corregir una cita finalizada, contacta al administrador.</p>}
            </CardContent></Card>
          ))}
        </div>
      </TabsContent>
      <TabsContent value="sales" className="staff-stack">
        <Card><CardHeader><CardTitle>Registrar venta</CardTitle>
          <CardDescription>Venta realizada por: {profile.barber_name || profile.full_name}. El inventario se descuenta al confirmar.</CardDescription></CardHeader>
          <CardContent className="staff-stack">
            {catalogError && <p className="staff-error" role="alert">{catalogError}</p>}
            {commission == null && <p className="staff-warning">Tu comisión está sin configurar. Pide al administrador que defina el porcentaje antes de vender.</p>}
            {pending && <p className="staff-warning" role="status">Hay una venta pendiente de confirmación. Reintenta esta misma operación: se conserva su identificador para no duplicarla. Si el problema continúa, consulta al administrador antes de iniciar otra venta.</p>}
            {saleError && <p className="staff-error" role="alert">{saleError}</p>}
            {saleResult && <p className="staff-success" role="status">{saleResult}</p>}
            <form className="staff-stack" onSubmit={e => {
              e.preventDefault(); if (pending) { void commitSale(); return; }
              if (product) setSaleConfirmation(`${quantity} × ${product.name} · ${asMoney(estimatedTotal)} · ${paymentNames[payment]}`);
            }}>
              <div className="staff-form-grid">
                <div><Label htmlFor="my-sale-product">Producto</Label>
                  <Select value={productId} onValueChange={setProductId} disabled={catalogLoading || saleBusy || Boolean(pending)}>
                    <SelectTrigger id="my-sale-product"><SelectValue placeholder="Selecciona un producto" /></SelectTrigger>
                    <SelectContent>{products.map(p => <SelectItem key={p.id} value={p.id} disabled={p.stock < 1}>{p.name} · {asMoney(p.sale_price)} · {p.stock} disponibles</SelectItem>)}</SelectContent>
                  </Select></div>
                <div><Label htmlFor="my-sale-quantity">Cantidad</Label>
                  <Input id="my-sale-quantity" type="number" min="1" step="1" max={product?.stock || undefined} required
                    value={quantity} onChange={e => setQuantity(Number(e.target.value))} disabled={saleBusy || Boolean(pending)} /></div>
                <div><Label htmlFor="my-sale-payment">Método de pago</Label>
                  <Select value={payment} onValueChange={setPayment} disabled={saleBusy || Boolean(pending)}>
                    <SelectTrigger id="my-sale-payment"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(paymentNames).map(([value,label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
                  </Select></div>
              </div>
              {!pending && <div className="staff-sale-estimate"><p>Total estimado <strong>{asMoney(estimatedTotal)}</strong></p>
                <p>Comisión estimada {commission == null ? "—" : <strong>{Number(commission)} % · {asMoney(Math.round(estimatedTotal * Number(commission)) / 100)}</strong>}</p>
                <small>El precio y porcentaje vigentes se confirman en el servidor al registrar la venta.</small></div>}
              {pending && <p className="staff-help">Intento: {pending.p_request_id} · Cantidad: {pending.p_quantity}</p>}
              <div className="staff-actions"><Button type="submit" disabled={saleBusy || !intentReady ||
                (!pending && (catalogLoading || Boolean(catalogError) || commission == null || !product || product.stock < 1))}>
                {saleBusy ? "Registrando…" : pending ? "Reintentar misma venta" : "Revisar y confirmar venta"}</Button>
                <Button type="button" variant="outline" onClick={() => loadCatalog()} disabled={saleBusy || catalogLoading}>Actualizar productos</Button></div>
            </form>
          </CardContent>
        </Card>
        <Card><CardHeader><CardTitle>Mis ventas y comisiones</CardTitle>
          <CardDescription>Solo tus ventas. Una comisión registrada no indica que ya haya sido pagada.</CardDescription></CardHeader>
          <CardContent className="staff-stack">
            <form className="staff-form-grid" onSubmit={filterSales}>
              <div><Label htmlFor="my-sales-start">Desde</Label><Input id="my-sales-start" type="date" value={salesDates.start} required onChange={e => setSalesDates(v => ({...v,start:e.target.value}))} /></div>
              <div><Label htmlFor="my-sales-end">Hasta</Label><Input id="my-sales-end" type="date" value={salesDates.end} required onChange={e => setSalesDates(v => ({...v,end:e.target.value}))} /></div>
              <Button disabled={salesLoading}>Consultar mis ventas</Button>
            </form>
            <p className="staff-help">Período mostrado: {salesRange.start} al {salesRange.end}</p>
            {salesError && <p className="staff-error" role="alert">{salesError}</p>}
            <div className="table-scroll"><Table><TableHeader><TableRow>
              <TableHead>Fecha y vendedor</TableHead><TableHead>Producto</TableHead><TableHead>Cantidad</TableHead>
              <TableHead>Total</TableHead><TableHead>Método</TableHead><TableHead>Mi comisión</TableHead>
            </TableRow></TableHeader><TableBody>
              {salesLoading ? <TableRow><TableCell colSpan={6}>Cargando ventas…</TableCell></TableRow> : sales.length ? sales.map(s => (
                <TableRow key={s.id}><TableCell>{localTime(s.sold_at)}<small>{s.sold_by_name || "Sin responsable histórico"}</small></TableCell>
                  <TableCell>{s.product_name}<small>{asMoney(s.unit_price)} por unidad</small></TableCell>
                  <TableCell>{s.quantity}</TableCell><TableCell>{asMoney(s.total)}</TableCell><TableCell>{paymentNames[s.payment_method]}</TableCell>
                  <TableCell>{s.commission_rate == null ? "Sin comisión histórica" : <><strong>{asMoney(s.commission_amount)}</strong><small>{Number(s.commission_rate)} %</small></>}</TableCell></TableRow>
              )) : <TableRow><TableCell colSpan={6}>{salesError ? "No se pudo consultar el período." : "No tienes ventas en este período."}</TableCell></TableRow>}
            </TableBody></Table></div>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
    <Dialog open={Boolean(operation)} onOpenChange={open => { if (!open && !saving) setOperation(null); }}>
      <DialogContent className="booking-dialog"><DialogHeader>
        <DialogTitle>{operation?.kind === "reschedule" ? "Proponer otro horario" : `Cambiar cita a ${bookingStates[operation?.kind || ""] || ""}`}</DialogTitle>
        <DialogDescription>{operation?.booking.client_name} · {operation?.booking.service_name} · {operation?.booking.booking_date} a las {operation?.booking.start_time.slice(0,5)}</DialogDescription>
      </DialogHeader><form className="service-form staff-stack" onSubmit={applyOperation}>
        {operationError && <p className="staff-error" role="alert">{operationError}</p>}
        {operation?.kind === "reschedule" && <>
          <div><Label htmlFor="my-reschedule-day">Nueva fecha</Label><Input id="my-reschedule-day" type="date" min={localToday()} value={newDate} onChange={e => setNewDate(e.target.value)} disabled={saving} required /></div>
          <div><Label htmlFor="my-reschedule-time">Hora disponible</Label><Select value={newTime} onValueChange={setNewTime} disabled={slotsLoading || saving || !slots.length}>
            <SelectTrigger id="my-reschedule-time"><SelectValue placeholder={slotsLoading ? "Consultando…" : "Selecciona una hora"} /></SelectTrigger>
            <SelectContent>{slots.map(slot => <SelectItem key={slot} value={slot}>{slot}</SelectItem>)}</SelectContent></Select></div>
          {!slotsLoading && !slots.length && <p>No hay horarios disponibles para esta fecha.</p>}
          <Button type="button" variant="outline" onClick={() => setSlotReload(v => v+1)} disabled={saving || slotsLoading}>Actualizar horas libres</Button>
        </>}
        {operation?.kind === "cancelado" && <div><Label htmlFor="my-cancel-reason">Motivo de cancelación</Label>
          <Input id="my-cancel-reason" value={reason} onChange={e => setReason(e.target.value)} required minLength={3} maxLength={500} disabled={saving} /></div>}
        {operation?.kind === "atendido" && <>
          <p>Confirma que el servicio fue realizado y que recibiste el pago. Se conservarán el precio y descuento registrados en la cita.</p>
          <div><Label htmlFor="my-received-payment">Método de pago recibido</Label><Select value={receivedPayment} onValueChange={setReceivedPayment} disabled={saving}>
            <SelectTrigger id="my-received-payment"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(paymentNames).map(([value,label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>
        </>}
        <DialogFooter><Button variant="outline" type="button" onClick={() => setOperation(null)} disabled={saving}>Volver</Button>
          <Button disabled={saving || (operation?.kind === "reschedule" && (!newTime || slotsLoading))}>{saving ? "Guardando…" : "Confirmar cambio"}</Button></DialogFooter>
      </form></DialogContent>
    </Dialog>
    <Dialog open={Boolean(saleConfirmation)} onOpenChange={open => { if (!open && !saleBusy) setSaleConfirmation(null); }}>
      <DialogContent><DialogHeader><DialogTitle>Confirmar venta de producto</DialogTitle>
        <DialogDescription>{saleConfirmation}. Vendedor: {profile.barber_name || profile.full_name}.</DialogDescription></DialogHeader>
        {saleError && <p className="staff-error" role="alert">{saleError}</p>}
        {pending && <p className="staff-warning">Reintenta la misma venta si no recibiste confirmación; no crees un nuevo intento.</p>}
        <DialogFooter><Button variant="outline" disabled={saleBusy} onClick={() => setSaleConfirmation(null)}>Volver</Button>
          <Button disabled={saleBusy} onClick={() => commitSale()}>{saleBusy ? "Registrando…" : pending ? "Reintentar misma venta" : "Confirmar venta"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </section>;
}
