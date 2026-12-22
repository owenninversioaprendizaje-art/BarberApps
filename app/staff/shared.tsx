"use client";
import { validDate } from "@/lib/business-validation";
import { useState, type FormEvent } from "react";
import { ShieldCheck, Scissors, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export type StaffProfile = {
  user_id: string;
  full_name: string;
  role: "owner" | "admin" | "barber";
  barber_id: string | null;
  barber_name: string | null;
  commission_percentage: number | null;
};
export type StaffRpc = <T>(name: string, payload?: Record<string, unknown>, signal?: AbortSignal) => Promise<T>;
export type StaffRead = <T>(path: string, signal?: AbortSignal) => Promise<T>;
export const localToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Tegucigalpa" });
export const asMoney = (value: number | string | null) => new Intl.NumberFormat("es-HN", {
  style: "currency", currency: "HNL",
}).format(Number(value || 0));
export const localTime = (value: string) => new Intl.DateTimeFormat("es-HN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "America/Tegucigalpa",
}).format(new Date(value));
export const paymentNames: Record<string, string> = {
  efectivo: "Efectivo", transferencia: "Transferencia", tarjeta: "Tarjeta", otro: "Otro",
};
export const bookingStates: Record<string, string> = {
  reservado: "Reservada", confirmado: "Confirmada", atendido: "Atendida", cancelado: "Cancelada", no_llego: "No llegó",
};
export const messageOf = (e: unknown) => e instanceof Error ? e.message : "No se pudo completar la operación";
export function validRange(start: string, end: string) {
  if (!validDate(start) || !validDate(end)) return false;
  const days = (Date.parse(end) - Date.parse(start)) / 86400000;
  return Number.isFinite(days) && days >= 0 && days <= 365;
}
export function StaffLogin({ kind, onSubmit, loading, error }: {
  kind: "admin" | "barber"; onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  loading: boolean; error: string;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const passwordVisible = showPassword && !loading;
  return <Card className="login-card">
    <CardHeader>
      <div className="lock-mark">{kind === "barber" ? <Scissors /> : <ShieldCheck />}</div>
      <CardTitle>{kind === "barber" ? "Acceso del barbero" : "Acceso administrativo"}</CardTitle>
      <CardDescription>{kind === "barber" ? "Entra con tu cuenta individual para gestionar tus citas y ventas." :
        "Entra con tu cuenta de propietario o administrador."}</CardDescription>
    </CardHeader>
    <CardContent><form onSubmit={event => { setShowPassword(false); onSubmit(event); }} className="field-stack">
      <div><Label htmlFor={`${kind}-email`}>Correo</Label>
        <Input id={`${kind}-email`} name="email" type="email" autoComplete="username" required disabled={loading} /></div>
      <div><Label htmlFor={`${kind}-password`}>Contraseña</Label>
        <div className="password-field">
          <Input id={`${kind}-password`} name="password" type={passwordVisible ? "text" : "password"}
            autoComplete="current-password" spellCheck={false} autoCapitalize="none" required disabled={loading} />
          <Button type="button" variant="ghost" size="icon" className="password-toggle"
            aria-label={passwordVisible ? "Ocultar contraseña" : "Mostrar contraseña"}
            aria-pressed={passwordVisible} aria-controls={`${kind}-password`} disabled={loading}
            onClick={() => setShowPassword(value => !value)}>
            {passwordVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </Button>
        </div>
      </div>
      {error && <p className="staff-error" role="alert">{error}</p>}
      <Button disabled={loading}>{loading ? "Verificando acceso…" : "Entrar"}</Button>
      <p className="staff-help">La sesión se recuerda hasta 7 días en este dispositivo. Puedes cerrarla desde tu perfil.</p>
    </form></CardContent>
  </Card>;
}
