"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { KEY, SUPABASE_URL } from "@/lib/negocios/config";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { messageOf, type StaffRpc, type StaffRead } from "./shared";

type TeamMember = { id: string; name: string; active?: boolean };
type Commission = { barber_id: string; percentage: number };
type Account = { id: string; full_name: string; barber_id: string | null; active: boolean };
export function AdminStaffSettings({ rpc, read, barbers, owner, token }: {
  rpc: StaffRpc; read: StaffRead; barbers: TeamMember[]; owner: boolean; token?: string;
}) {
  const [rates, setRates] = useState<Commission[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const passwordVisible = showPassword && !saving;
  const [barberId, setBarberId] = useState("");
  const [percent, setPercent] = useState("");
  const [userId, setUserId] = useState("");
  const [accountBarberId, setAccountBarberId] = useState("");
  const busy = useRef(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError("");
    try {
      const [commissions, users] = await Promise.all([
        read<Commission[]>("barber_commission_settings?select=barber_id,percentage", signal),
        read<Account[]>("admin_profiles?select=id,full_name,barber_id,active&role=eq.barber&order=full_name", signal),
      ]);
      if (!signal?.aborted) { setRates(commissions); setAccounts(users); }
    } catch (e) { if (!signal?.aborted) setError(messageOf(e)); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [read]);
  useEffect(() => { const c = new AbortController(); void load(c.signal); return () => c.abort(); }, [load]);
  async function saveCommission(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    const value = Number(percent);
    if (!barberId || percent.trim() === "" || !Number.isFinite(value) || value < 0 || value > 100)
      return setError("Selecciona un barbero y un porcentaje válido entre 0 y 100.");
    busy.current = true; setSaving(true); setError("");
    try {
      await rpc("set_barber_commission", { p_barber_id: barberId, p_percentage: value });
      toast.success("Comisión guardada. Se aplicará a las próximas ventas.");
      await load();
    } catch (err) { setError(messageOf(err)); }
    finally { busy.current = false; setSaving(false); }
  }
  async function createAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current || !token) return;
    setShowPassword(false);
    const form = e.currentTarget;
    const fields = new FormData(form);
    busy.current = true; setSaving(true); setError("");
    try {
      const response = await fetch(SUPABASE_URL + "/functions/v1/create-barber-account", {
        method: "POST",
        headers: { apikey: KEY, Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ barberId: fields.get("barberId"), email: fields.get("email"), password: fields.get("password") }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw Error(result?.message || "No se pudo crear la cuenta.");
      form.reset();
      toast.success("Cuenta creada. Comparte el correo y la contraseña con el barbero.");
      await load();
    } catch (err) { setError(messageOf(err)); }
    finally { busy.current = false; setSaving(false); }
  }
  async function assign(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    if (!accountBarberId || !/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(userId.trim()))
      return setError("Selecciona el barbero y copia el User UID completo de Supabase Auth.");
    busy.current = true; setSaving(true); setError("");
    try {
      await rpc("assign_barber_user", { p_user_id: userId.trim(), p_barber_id: accountBarberId });
      setUserId(""); toast.success("Cuenta vinculada. El barbero ya puede iniciar sesión.");
      await load();
    } catch (err) { setError(messageOf(err)); }
    finally { busy.current = false; setSaving(false); }
  }
  return <section className="staff-settings" aria-labelledby="staff-settings-title">
    <Card>
      <CardHeader><CardTitle id="staff-settings-title">Accesos y comisiones</CardTitle>
        <CardDescription>Porcentaje sobre el precio de venta × cantidad. Los cambios no recalculan ventas anteriores.</CardDescription></CardHeader>
      <CardContent className="staff-stack">
        {error && <p className="staff-error" role="alert">{error}</p>}
        <form className="staff-form-grid" onSubmit={saveCommission}>
          <div><Label htmlFor="commission-barber">Barbero</Label>
            <Select value={barberId} disabled={saving || loading} onValueChange={value => {
              setBarberId(value); const rate = rates.find(r => r.barber_id === value);
              setPercent(rate ? String(rate.percentage) : "");
            }}><SelectTrigger id="commission-barber"><SelectValue placeholder="Selecciona el barbero" /></SelectTrigger>
              <SelectContent>{barbers.map(b => <SelectItem value={b.id} key={b.id}>{b.name}{b.active ? "" : " (inactivo)"}</SelectItem>)}</SelectContent></Select></div>
          <div><Label htmlFor="commission-percentage">Comisión (%)</Label>
            <Input id="commission-percentage" type="number" min="0" max="100" step="0.01" value={percent}
              onChange={e => setPercent(e.target.value)} placeholder="Sin configurar" required disabled={saving || loading} /></div>
          <Button disabled={saving || loading || !barberId}>{saving ? "Guardando…" : "Guardar comisión"}</Button>
        </form>
        <p className="staff-help">0 % significa sin comisión. Si no hay porcentaje configurado, la venta del barbero se bloquea hasta que lo definas.</p>
        <div className="table-scroll"><Table><TableHeader><TableRow>
          <TableHead>Barbero</TableHead><TableHead>Comisión de próximas ventas</TableHead><TableHead>Cuentas vinculadas</TableHead>
        </TableRow></TableHeader><TableBody>
          {barbers.map(b => { const rate = rates.find(r => r.barber_id === b.id);
            const assigned = accounts.filter(a => a.barber_id === b.id);
            return <TableRow key={b.id}><TableCell>{b.name}</TableCell>
              <TableCell>{loading ? "Cargando…" : rate ? `${Number(rate.percentage)} %` : "Sin configurar"}</TableCell>
              <TableCell>{loading ? "Cargando…" : assigned.length ? assigned.map(a => <div key={a.id}>{a.full_name} · {a.active && b.active ? "Activa" : "Inactiva"}</div>) : "Sin cuenta vinculada"}</TableCell></TableRow>;
          })}
        </TableBody></Table></div>
        <Button variant="outline" onClick={() => load()} disabled={loading || saving}>Actualizar accesos y comisiones</Button>
        {token && <form className="staff-stack staff-account-form" onSubmit={createAccount}>
          <h4>Crear acceso de barbero</h4>
          <p>El correo será su usuario para entrar al panel de Barbero.</p>
          <div><Label htmlFor="new-account-barber">Barbero</Label>
            <select className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-foreground" id="new-account-barber" name="barberId" required defaultValue="" disabled={saving || loading}>
              <option value="" disabled>Selecciona un barbero activo sin cuenta</option>
              {barbers.filter(b => b.active && !accounts.some(a => a.barber_id === b.id && a.active)).map(b =>
                <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div><Label htmlFor="new-account-email">Correo de acceso</Label>
            <Input id="new-account-email" name="email" type="email" autoComplete="off" required maxLength={254} disabled={saving} /></div>
          <div><Label htmlFor="new-account-password">Contraseña inicial</Label>
            <div className="password-field">
              <Input id="new-account-password" name="password" type={passwordVisible ? "text" : "password"} autoComplete="new-password"
                spellCheck={false} autoCapitalize="none" required minLength={8} maxLength={72} disabled={saving} />
              <Button type="button" variant="ghost" size="icon" className="password-toggle"
                aria-label={passwordVisible ? "Ocultar contraseña" : "Mostrar contraseña"}
                aria-pressed={passwordVisible} aria-controls="new-account-password" disabled={saving}
                onClick={() => setShowPassword(value => !value)}>
                {passwordVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </Button>
            </div></div>
          <Button disabled={saving || loading}>{saving ? "Guardando…" : "Crear cuenta"}</Button>
        </form>}
        {owner && <form className="staff-stack staff-account-form" onSubmit={assign}>
          <h4>Vincular cuenta de barbero</h4>
          <p>Primero crea una cuenta individual en Supabase → Authentication → Users → Add user. Copia su User UID aquí. No uses tu cuenta de propietario ni compartas su contraseña.</p>
          <div className="staff-form-grid">
            <div><Label htmlFor="barber-user-id">User UID de la cuenta</Label>
              <Input id="barber-user-id" value={userId} onChange={e => setUserId(e.target.value)} required disabled={saving} placeholder="Identificador de Supabase Auth" /></div>
            <div><Label htmlFor="account-barber">Barbero asociado</Label>
              <Select value={accountBarberId} onValueChange={setAccountBarberId} disabled={saving}>
                <SelectTrigger id="account-barber"><SelectValue placeholder="Selecciona el barbero" /></SelectTrigger>
                <SelectContent>{barbers.filter(b => b.active).map(b => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
              </Select></div>
            <Button disabled={saving || !userId || !accountBarberId}>Vincular cuenta</Button>
          </div>
          <p className="staff-help">Si la cuenta ya pertenece a un barbero, se actualizará su asignación. Al desactivar al barbero en Equipo, sus cuentas dejan de tener acceso al módulo.</p>
        </form>}
      </CardContent>
    </Card>
  </section>;
}
