"use client";
import appMetadata from "@/package.json";
import { staffAuth } from "@/lib/staff-auth";
import { beginStaffLifetime, readStaffLifetime, clearStaffLifetime, staffAuthKey, staffLifetimeKey } from "@/lib/staff-session";
import { adminSaleKey, readAdminSale, commitAdminSale, withAdminSaleLock, type PendingAdminSale } from "@/lib/admin-sale-retry";
import { validMoney, validQuantity, validDuration, readAllPages, reportProductTotal } from "@/lib/business-validation";
import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { canEnterPortal, usePortal } from "./staff/portal";
import { BookingUpdates } from "./staff/booking-updates";
import { AccountMenu } from "./staff/account-menu";
import { PushButton } from "./staff/push-button";
import { ReminderButton } from "./staff/reminder-button";
import { BarberPanel } from "./staff/barber-panel";
import { AdminStaffSettings } from "./staff/admin-staff-settings";
import { StaffLogin, validRange, type StaffProfile, type StaffRpc, type StaffRead } from "./staff/shared";
import {
  ArrowLeft,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Copy,
  MapPin,
  MessageCircle,
  ImageUp,
  Package,
  Pencil,
  Plus,
  Scissors,
  Search,
  Settings,
  ShoppingCart,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
  WalletCards,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";

import { SUPABASE_URL, KEY } from "@/lib/negocios/config";
type Service = {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  price: number;
  active?: boolean;
  sort_order?: number;
};
type Barber = {
  id: string;
  name: string;
  phone?: string | null;
  color: string;
  active?: boolean;
  sort_order?: number;
};
type Booking = {
  id: string;
  barber_id: string;
  service_id: string | null;
  booking_date: string;
  start_time: string;
  end_time: string;
  status: string;
  service_name: string;
  service_price: number;
  discount: number;
  amount_charged: number | null;
  payment_method: string | null;
  payment_status: string;
  source: string;
  notes: string | null;
  cancellation_reason: string | null;
  reminded: boolean;
  clients: { name: string; phone: string } | null;
  barbers: { name: string } | null;
};
type ClientSummary = {
  id: string;
  name: string;
  phone: string;
  total_visits: number;
  visits_current_month: number;
  last_visit: string | null;
  lifetime_revenue: number;
};
type MonthlyIncome = {
  month: string;
  attended_services: number;
  gross_services: number;
  discounts: number;
  net_services: number;
};
type Product = {
  id: string;
  name: string;
  sale_price: number;
  cost: number;
  stock: number;
  active: boolean;
};
type Sale = {
  id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  total: number;
  payment_method: string;
  sold_at: string;
  sold_by_name: string | null;
  commission_rate: number | null;
  commission_amount: number | null;
};
type Closure = {
  id: string;
  closure_date: string;
  services_total: number;
  products_total: number;
  discounts_total: number;
  cash_total: number;
  transfer_total: number;
  card_total: number;
  other_total: number;
  grand_total: number;
  reservations_count: number;
  walkins_count: number;
  notes: string | null;
  closed_at: string;
};
type AvailableSlot = { slot_time: string };
type Unavailability = {
  id: string;
  barber_id: string | null;
  unavailable_date: string;
  start_time: string;
  end_time: string;
  reason: string | null;
  barbers: { name: string } | null;
};
type ShopSettings = {
  shop_name: string;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  logo_url: string | null;
  cover_url: string | null;
  primary_color: string;
  accent_color: string;
  grace_minutes: number;
  booking_notice: string | null;
  slot_step: number;
};
type BusinessHour = {
  day_of_week: number;
  is_open: boolean;
  open_time: string;
  close_time: string;
  break_start: string | null;
  break_end: string | null;
};
type ReportSummary = {
  start_date: string;
  end_date: string;
  attended_services_count: number;
  unique_clients: number;
  reservations_count: number;
  walkins_count: number;
  services_gross: number;
  discounts_total: number;
  services_net: number;
  products_total: number;
  grand_total: number;
  cash_total: number;
  transfer_total: number;
  card_total: number;
  other_total: number;
};
type DailyReport = {
  report_date: string;
  services_total: number;
  products_total: number;
  discounts_total: number;
  grand_total: number;
  customers_count: number;
};
type ServiceReport = {
  service_name: string;
  services_count: number;
  revenue: number;
  average_ticket: number;
};
type BarberReport = {
  barber_id: string;
  barber_name: string;
  services_count: number;
  revenue: number;
};
type ProductReport = {
  product_name: string;
  units_sold: number;
  revenue: number;
};
const apiHeaders = (token?: string) => ({
  apikey: KEY,
  Authorization: `Bearer ${token || KEY}`,
  "Content-Type": "application/json",
});
class ApiError extends Error {
  code?: string;
  status?: number;
  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}
async function api(path: string, options: RequestInit = {}, token?: string) {
  const controller = new AbortController(),
    callerSignal = options.signal;
  let timedOut = false;
  const abortFromCaller = () => controller.abort();
  if (callerSignal?.aborted) controller.abort();
  else callerSignal?.addEventListener("abort", abortFromCaller, { once: true });
  const timeout = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 20000);
  try {
    const response = await fetch(`${SUPABASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: { ...apiHeaders(token), ...(options.headers || {}) },
    });
    const raw = await response.text();
    let body = null;
    if (raw) {
      try { body = JSON.parse(raw); } catch {
        throw new ApiError("El servidor devolvió una respuesta inesperada. Inténtalo nuevamente.", "INVALID_RESPONSE", response.status);
      }
    }
    if (!response.ok)
      throw new ApiError(
        body?.message ||
          body?.error_description ||
          body?.hint ||
          "No se pudo completar la operación",
        body?.code,
        response.status,
      );
    return body;
  } catch (error) {
    if (timedOut)
      throw new ApiError(
        "La conexión tardó demasiado. Revisa tu internet e inténtalo nuevamente.",
        "TIMEOUT",
      );
    throw error;
  } finally {
    window.clearTimeout(timeout);
    callerSignal?.removeEventListener("abort", abortFromCaller);
  }
}
const normalizedServiceName = (value: string) =>
  value.trim().toLocaleLowerCase("es-HN");
const duplicateKeyError = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === "23505" ||
    /duplicate key value violates unique constraint/i.test(error.message));
const relatedRecordsError = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === "23503" || /foreign key constraint/i.test(error.message));
const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "America/Tegucigalpa" });
const currentMonthStart = () => `${today().slice(0, 7)}-01`;
const lastSevenDaysStart = () => {
  const current = new Date(`${today()}T12:00:00Z`);
  current.setUTCDate(current.getUTCDate() - 6);
  return current.toISOString().slice(0, 10);
};
const money = (value: number) =>
  new Intl.NumberFormat("es-HN", { style: "currency", currency: "HNL" }).format(
    value,
  );
const readableDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("es-HN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${value}T00:00:00Z`))
    : "Sin visitas";
const readableMonth = (value: string) =>
  new Intl.DateTimeFormat("es-HN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
const readableDateTime = (value: string) =>
  new Intl.DateTimeFormat("es-HN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Tegucigalpa",
  }).format(new Date(value));
const labels: Record<string, string> = {
  reservado: "Reservada",
  confirmado: "Confirmada",
  atendido: "Atendida",
  cancelado: "Cancelada",
  no_llego: "No llegó",
};
const paymentLabels: Record<string, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  tarjeta: "Tarjeta",
  otro: "Otro",
};
const sourceLabels: Record<string, string> = {
  web: "Reserva web",
  admin: "Registrada en panel",
  llamada: "Llamada",
  presencial: "Presencial",
  importado: "Importada",
};
const dayLabels = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];
const defaultShopSettings: ShopSettings = {
  shop_name: "La BARberia",
  address: null,
  phone: null,
  whatsapp: null,
  logo_url: null,
  cover_url: null,
  primary_color: "#111827",
  accent_color: "#c9a84c",
  grace_minutes: 15,
  booking_notice: null,
  slot_step: 30,
};

export default function Home() {
  const [epoch, setEpoch] = useState(0);
  const resetSession = useCallback(() => setEpoch((value) => value + 1), []);
  return <HomeSession key={epoch} resetSession={resetSession} />;
}

function HomeSession({ resetSession }: { resetSession: () => void }) {
  const module = usePortal();
  const sessionKey = "barberia.staff."+module;
  const publicRpc = useCallback((name:string,body:object={}) =>
    api("/rest/v1/rpc/"+name,{method:"POST",body:JSON.stringify(body)}),[]);
  const [trackingCode,setTrackingCode]=useState("");
  useEffect(()=>{
    if(module!=="booking")return;
    const code=new URLSearchParams(location.search).get("cita")||localStorage.getItem("barberia.last-booking")||"";
    if(/^[0-9a-f-]{36}$/i.test(code))setTrackingCode(code);
  },[module]);
  const [adminPanel, setAdminPanel] = useState("agenda");
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);
  const [sessionExpiry, setSessionExpiry] = useState<number | null>(null);
  const [loginError, setLoginError] = useState("");
  const loginBusy = useRef(false);
  const currentStaffUser = useRef<string | null>(null);
  const mounted = useRef(true);
  const loginAbort = useRef<AbortController | null>(null);
  const isAdmin = Boolean(staffProfile && ["owner", "admin"].includes(staffProfile.role));
  const [services, setServices] = useState<Service[]>([]),
    [barbers, setBarbers] = useState<Barber[]>([]),
    [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(false);
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [serviceId, setServiceId] = useState(""),
    [barberId, setBarberId] = useState(""),
    [date, setDate] = useState(today()),
    [time, setTime] = useState(""),
    [name, setName] = useState(""),
    [phone, setPhone] = useState("");
  const [availableSlots, setAvailableSlots] = useState<string[]>([]),
    [slotsLoading, setSlotsLoading] = useState(false),
    [slotsError, setSlotsError] = useState(""),
    [availabilityRefresh, setAvailabilityRefresh] = useState(0);
  const [sending, setSending] = useState(false),
    [confirmation, setConfirmation] = useState<string | null>(null),
    [session, setSession] = useState<string | null>(null),
    [bookings, setBookings] = useState<Booking[]>([]),
    [adminLoading, setAdminLoading] = useState(false),
    [loginLoading, setLoginLoading] = useState(false);
  const [bookingDialog, setBookingDialog] = useState(false),
    [editingBooking, setEditingBooking] = useState<Booking | null>(null),
    [staffBookingSaving, setStaffBookingSaving] = useState(false),
    [staffSource, setStaffSource] = useState("admin"),
    [cancellingBooking, setCancellingBooking] = useState<Booking | null>(null),
    [cancelReason, setCancelReason] = useState(""),
    [cancelSaving, setCancelSaving] = useState(false),
    [agendaSearch, setAgendaSearch] = useState(""),
    [agendaDate, setAgendaDate] = useState(today());
  const [adminServices, setAdminServices] = useState<Service[]>([]),
    [serviceDialog, setServiceDialog] = useState(false),
    [editingService, setEditingService] = useState<Service | null>(null),
    [serviceSaving, setServiceSaving] = useState(false),
    [serviceNameError, setServiceNameError] = useState(""),
    [deletingService, setDeletingService] = useState<Service | null>(null),
    [serviceDeleting, setServiceDeleting] = useState(false);
  const [adminBarbers, setAdminBarbers] = useState<Barber[]>([]),
    [unavailability, setUnavailability] = useState<Unavailability[]>([]),
    [teamLoading, setTeamLoading] = useState(false),
    [barberDialog, setBarberDialog] = useState(false),
    [editingBarber, setEditingBarber] = useState<Barber | null>(null),
    [barberSaving, setBarberSaving] = useState(false),
    [deletingBarber, setDeletingBarber] = useState<Barber | null>(null),
    [barberDeleting, setBarberDeleting] = useState(false),
    [blockDialog, setBlockDialog] = useState(false),
    [editingBlock, setEditingBlock] = useState<Unavailability | null>(null),
    [blockBarberId, setBlockBarberId] = useState("all"),
    [blockSaving, setBlockSaving] = useState(false),
    [deletingBlock, setDeletingBlock] = useState<Unavailability | null>(null),
    [blockDeleting, setBlockDeleting] = useState(false);
  const [shopSettings, setShopSettings] =
      useState<ShopSettings>(defaultShopSettings),
    [businessHours, setBusinessHours] = useState<BusinessHour[]>([]),
    [settingsLoading, setSettingsLoading] = useState(false),
    [settingsSaving, setSettingsSaving] = useState(false),
    [brandingUpload, setBrandingUpload] = useState<"logo" | "cover" | null>(null),
    [hoursSaving, setHoursSaving] = useState(false);
  const [clients, setClients] = useState<ClientSummary[]>([]),
    [monthlyIncome, setMonthlyIncome] = useState<MonthlyIncome[]>([]),
    [clientLoading, setClientLoading] = useState(false),
    [clientSearch, setClientSearch] = useState("");
  const [products, setProducts] = useState<Product[]>([]),
    [sales, setSales] = useState<Sale[]>([]),
    [todayProductsTotal, setTodayProductsTotal] = useState<number | null>(null),
    [commerceLoading, setCommerceLoading] = useState(false),
    [productDialog, setProductDialog] = useState(false),
    [editingProduct, setEditingProduct] = useState<Product | null>(null),
    [productSaving, setProductSaving] = useState(false),
    [productNameError, setProductNameError] = useState(""),
    [deletingProduct, setDeletingProduct] = useState<Product | null>(null),
    [productDeleting, setProductDeleting] = useState(false),
    [sellingProduct, setSellingProduct] = useState<Product | null>(null),
    [saleQuantity, setSaleQuantity] = useState(1),
    [salePayment, setSalePayment] = useState("efectivo"),
    [saleSaving, setSaleSaving] = useState(false);
  const saleBusyRef = useRef(false);
  const [pendingAdminSale, setPendingAdminSale] = useState<PendingAdminSale | null>(null);
  const [adminSaleReady, setAdminSaleReady] = useState(false);
  const [adminSaleError, setAdminSaleError] = useState("");
  const [adminSaleReceipt, setAdminSaleReceipt] = useState("");
  useEffect(() => {
    if (!isAdmin || !staffProfile) return;
    const key = adminSaleKey(staffProfile.user_id);
    const restore = () => {
      try {
        setPendingAdminSale(readAdminSale(window.localStorage, key));
        setAdminSaleReady(true);
      } catch (error) {
        setAdminSaleReady(false);
        setAdminSaleError(error instanceof Error ? error.message : "No se pudo recuperar la venta pendiente.");
      }
    };
    const changed = (event: StorageEvent) => { if (event.key === key || event.key === null) restore(); };
    restore();
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [isAdmin, staffProfile?.user_id]);
  const [completingBooking, setCompletingBooking] = useState<Booking | null>(
      null,
    ),
    [bookingPayment, setBookingPayment] = useState("efectivo"),
    [bookingDiscount, setBookingDiscount] = useState(0),
    [paymentSaving, setPaymentSaving] = useState(false),
    [closures, setClosures] = useState<Closure[]>([]),
    [closureLoading, setClosureLoading] = useState(false),
    [closureDialog, setClosureDialog] = useState(false),
    [closureDate, setClosureDate] = useState(today()),
    [closureSaving, setClosureSaving] = useState(false);
  const reportRequest = useRef(0);
  const [reportError, setReportError] = useState("");
  const [reportStart, setReportStart] = useState(currentMonthStart()),
    [reportEnd, setReportEnd] = useState(today()),
    [reportSummary, setReportSummary] = useState<ReportSummary | null>(null),
    [dailyReport, setDailyReport] = useState<DailyReport[]>([]),
    [serviceReport, setServiceReport] = useState<ServiceReport[]>([]),
    [barberReport, setBarberReport] = useState<BarberReport[]>([]),
    [productReport, setProductReport] = useState<ProductReport[]>([]),
    [reportLoading, setReportLoading] = useState(false);
  const staffRpc = useCallback<StaffRpc>(async (rpc, payload = {}, signal) => {
    if (!session) throw new ApiError("Inicia sesión para continuar", "42501");
    return api(`/rest/v1/rpc/${rpc}`, { method: "POST", body: JSON.stringify(payload), signal }, session);
  }, [session]);
  const staffRead = useCallback<StaffRead>(async (path, signal) => {
    if (!session || !isAdmin) throw new ApiError("Se requiere acceso administrativo", "42501");
    return api(`/rest/v1/${path}`, { signal }, session);
  }, [session, isAdmin]);
  const logout = useCallback(() => {
    loginAbort.current?.abort();
    if (module !== "booking") {
      const key = staffAuthKey(module);
      const previous = localStorage.getItem(key);
      clearStaffLifetime(localStorage, module);
      // Revoke this device's refresh session. Other devices keep their sessions.
      void staffAuth(module).signOut({ scope: "local" }).catch(() => {}).finally(() => {
        // An offline logout must also forget the stored session, without
        // deleting a later sign-in that may have replaced it.
        if (localStorage.getItem(key) === previous) localStorage.removeItem(key);
      });
    }
    resetSession(); // Remount clears every private list, modal and pending session state.
  }, [module, resetSession]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; loginAbort.current?.abort(); };
  }, []);
  useEffect(() => {
    if (!sessionExpiry) return;
    const expire = () => {
      if (Date.now() >= sessionExpiry) {
        toast.info("Tu sesión terminó. Inicia sesión nuevamente.");
        logout();
      }
    };
    const timer = window.setTimeout(expire, Math.max(0, sessionExpiry - Date.now()));
    window.addEventListener("focus", expire);
    return () => { window.clearTimeout(timer); window.removeEventListener("focus", expire); };
  }, [sessionExpiry, logout]);
  const selected = useMemo(
    () => services.find((s) => s.id === serviceId),
    [services, serviceId],
  );
  const selectedBarber = useMemo(
    () => barbers.find((barber) => barber.id === barberId),
    [barbers, barberId],
  );
  const bookingReady = Boolean(selected && selectedBarber && date && time && name.trim() && phone.trim());

  async function copyConfirmation() {
    if (!confirmation) return;
    try {
      await navigator.clipboard.writeText(confirmation);
      toast.success("Código copiado");
    } catch {
      toast.error("No se pudo copiar el código");
    }
  }


  const filteredBookings = useMemo(() => {
    const query = agendaSearch.trim().toLocaleLowerCase("es-HN");
    return bookings.filter((booking) => {
      const matchesDate = !agendaDate || booking.booking_date === agendaDate;
      const haystack =
        `${booking.clients?.name || ""} ${booking.clients?.phone || ""} ${booking.service_name} ${booking.barbers?.name || ""}`.toLocaleLowerCase(
          "es-HN",
        );
      const digits = query.replace(/\D/g, "");
      const phoneMatch = /^[+\d\s()-]+$/.test(query) && digits.length > 0 &&
        (booking.clients?.phone || "").replace(/\D/g, "").includes(digits);
      return matchesDate && (!query || haystack.includes(query) || phoneMatch);
    });
  }, [bookings, agendaDate, agendaSearch]);
  const agendaSummary = useMemo(() => {
    const selectedDay = agendaDate || today();
    const rows = bookings.filter((booking) => booking.booking_date === selectedDay);
    return {
      day: selectedDay,
      total: rows.length,
      reserved: rows.filter((booking) => booking.status === "reservado").length,
      confirmed: rows.filter((booking) => booking.status === "confirmado").length,
      attended: rows.filter((booking) => booking.status === "atendido").length,
    };
  }, [bookings, agendaDate]);
  const filteredClients = useMemo(() => {
    const query = clientSearch.trim().toLocaleLowerCase("es-HN");
    return query
      ? clients.filter((client) =>
          `${client.name} ${client.phone}`
            .toLocaleLowerCase("es-HN")
            .includes(query),
        )
      : clients;
  }, [clients, clientSearch]);
  const clientTotals = useMemo(() => {
    const currentMonth = `${today().slice(0, 7)}-01`,
      month = monthlyIncome.find((item) => item.month === currentMonth);
    return {
      clients: clients.length,
      visits: clients.reduce(
        (total, client) => total + Number(client.visits_current_month || 0),
        0,
      ),
      monthRevenue: Number(month?.net_services || 0),
      lifetimeRevenue: clients.reduce(
        (total, client) => total + Number(client.lifetime_revenue || 0),
        0,
      ),
    };
  }, [clients, monthlyIncome]);
  const commerceTotals = useMemo(() => {
    return {
      active: products.filter((product) => product.active).length,
      units: products.reduce(
        (total, product) => total + Number(product.stock),
        0,
      ),
      low: products.filter((product) => product.active && product.stock <= 3)
        .length,
      today: todayProductsTotal,
    };
  }, [products, todayProductsTotal]);
  const reportMaximum = useMemo(
    () =>
      Math.max(
        1,
        ...dailyReport.map((item) => Number(item.grand_total || 0)),
      ),
    [dailyReport],
  );
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    setLoading(true);
    setCatalogError(false);
    Promise.all([
      api(
        "/rest/v1/services?select=id,name,description,duration_minutes,price&active=eq.true&order=sort_order", options,
      ),
      api(
        "/rest/v1/barbers?select=id,name,color&active=eq.true&order=sort_order", options,
      ),
      api("/rest/v1/rpc/get_public_shop_settings", { ...options, method: "POST" }),
    ])
      .then(([s, b, publicSettings]) => {
        if (controller.signal.aborted) return;
        setServices(s);
        setBarbers(b);
        if (publicSettings?.[0])
          setShopSettings((current) => ({
            ...current,
            ...publicSettings[0],
          }));
      })
      .catch(() => { if (!controller.signal.aborted) setCatalogError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [catalogAttempt]);
  useEffect(() => {
    document.documentElement.style.setProperty(
      "--primary",
      shopSettings.primary_color,
    );
    document.documentElement.style.setProperty(
      "--accent",
      shopSettings.accent_color,
    );
  }, [shopSettings.primary_color, shopSettings.accent_color]);
  useEffect(() => {
    setTime("");
    setAvailableSlots([]);
    setSlotsError("");
    setSlotsLoading(false);
    if (!serviceId || !barberId || !date) {
      setAvailableSlots([]);
      return;
    }
    const controller = new AbortController();
    setSlotsLoading(true);
    api("/rest/v1/rpc/get_available_slots", {
      method: "POST",
      body: JSON.stringify({
        p_barber_id: barberId,
        p_service_id: serviceId,
        p_booking_date: date,
      }),
      signal: controller.signal,
    })
      .then((rows: AvailableSlot[]) =>
        !controller.signal.aborted && setAvailableSlots(rows.map((row) => row.slot_time.slice(0, 5))),
      )
      .catch((e) => {
        if (!controller.signal.aborted && e instanceof Error && e.name !== "AbortError") {
          setSlotsError("No se pudieron consultar los horarios. Reintenta la consulta.");
          setAvailableSlots([]);
          toast.error(e.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setSlotsLoading(false);
      });
    return () => controller.abort();
  }, [serviceId, barberId, date, availabilityRefresh]);
  async function reserve(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    if (slotsLoading || slotsError || !availableSlots.includes(time) || !serviceId || !barberId || !date || !time)
      return toast.error("Completa servicio, barbero, fecha y hora");
    setSending(true);
    try {
      const result = await api("/rest/v1/rpc/create_public_booking", {
        method: "POST",
        body: JSON.stringify({
          p_client_name: name,
          p_phone: phone,
          p_barber_id: barberId,
          p_service_id: serviceId,
          p_booking_date: date,
          p_start_time: time,
          p_notes: null,
        }),
      });
      const code=result?.[0]?.confirmation_token;
      setConfirmation(code || "confirmada");
      if(code){
        setTrackingCode(code);
        localStorage.setItem("barberia.last-booking",code);
      }
      toast.success("Tu cita quedó reservada");
    } catch (e) {
      setAvailabilityRefresh((value) => value + 1);
      toast.error(e instanceof Error ? e.message : "No se pudo reservar");
    } finally {
      setSending(false);
    }
  }
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loginBusy.current) return;
    loginBusy.current = true;
    const f = new FormData(e.currentTarget);
    const form = e.currentTarget;
    const controller = new AbortController();
    loginAbort.current = controller;
    setLoginLoading(true);
    setLoginError("");
    try {
      if (module === "booking") return;
      const { data, error } = await staffAuth(module).signInWithPassword({
        email: String(f.get("email") || "").trim(),
        password: String(f.get("password") || ""),
      });
      if (error) throw error;
      const auth = data.session;
      if (!auth?.access_token)
        throw new ApiError(
          "Supabase no devolvió una sesión válida. Inténtalo nuevamente.",
        );
      const token = String(auth.access_token);
      const profiles: StaffProfile[] = await api("/rest/v1/rpc/get_my_staff_profile", {
        method: "POST", signal: controller.signal,
      }, token);
      const profile = profiles?.[0];
      if (!profile || profile.user_id !== auth.user.id || !["owner", "admin", "barber"].includes(profile.role) ||
          (profile.role === "barber" && !profile.barber_id)) {
        await staffAuth(module).signOut({ scope: "local" });
        throw new ApiError("Tu cuenta no tiene un acceso activo asignado. Consulta al propietario.");
      }
      if (!canEnterPortal(module, profile.role)) {
        await staffAuth(module).signOut({ scope: "local" });
        throw new ApiError("Tu cuenta no tiene permiso para entrar a este módulo.");
      }
      if (!mounted.current || controller.signal.aborted) return;
      const expiry = beginStaffLifetime(localStorage, module, auth.user.id);
      currentStaffUser.current = auth.user.id;
      form.reset();
      setStaffProfile(profile);
      setSession(token);
      setSessionExpiry(expiry);
      toast.success("Sesión iniciada");
      if (profile.role === "barber") return;
      void loadBookings(token);
      void loadAdminServices(token);
      void loadTeam(token);
      void loadBusinessSettings(token);
      void loadClientStats(token);
      void loadCommerce(token);
      void loadClosures(token);
      void loadReports(token, currentMonthStart(), today());
    } catch (e) {
      if (!controller.signal.aborted && mounted.current) {
        const message = e instanceof Error ? e.message : "No fue posible iniciar sesión";
        setLoginError(message);
        toast.error(message);
      }
    } finally {
      loginBusy.current = false;
      if (mounted.current) setLoginLoading(false);
    }
  }
  useEffect(() => {
    if (module === "booking") return;
    const portal = module;
    const auth = staffAuth(portal);
    const controller = new AbortController();
    let revision = 0;
    const active = () => !controller.signal.aborted;
    async function restore() {
      if (!active() || loginBusy.current) return;
      if (!navigator.onLine) {
        setLoginError("Sin conexión. Tu sesión guardada se comprobará cuando vuelva internet.");
        return;
      }
      const attempt = ++revision;
      try {
        const { data, error } = await auth.getSession();
        if (error) throw error;
        const saved = data.session;
        if (!active() || attempt !== revision || loginBusy.current) return;
        if (!saved) {
          if (currentStaffUser.current) {
            clearStaffLifetime(localStorage, portal);
            resetSession();
          }
          return;
        }
        const expiry = readStaffLifetime(localStorage, portal, saved.user.id);
        if (!expiry) {
          clearStaffLifetime(localStorage, portal);
          await auth.signOut({ scope: "local" });
          if (active()) {
            if (currentStaffUser.current) resetSession();
            else setLoginError("Inicia sesión nuevamente para habilitar el acceso de hasta 7 días.");
          }
          return;
        }
        const profiles: StaffProfile[] = await api("/rest/v1/rpc/get_my_staff_profile", {
          method: "POST", signal: controller.signal,
        }, saved.access_token);
        if (!active() || attempt !== revision || loginBusy.current) return;
        const profile = profiles?.[0];
        if (!profile || profile.user_id !== saved.user.id || !canEnterPortal(portal, profile.role) ||
            (profile.role === "barber" && !profile.barber_id)) {
          toast.info("Tu acceso cambió o fue desactivado. Consulta al propietario.");
          logout();
          return;
        }
        const previousUser = currentStaffUser.current;
        if (previousUser && previousUser !== saved.user.id) {
          resetSession(); // Never keep another staff member's private lists.
          return;
        }
        currentStaffUser.current = saved.user.id;
        setStaffProfile(profile);
        setSession(saved.access_token);
        setSessionExpiry(expiry);
        setLoginError("");
        if (!previousUser && profile.role !== "barber") {
          void loadBookings(saved.access_token);
          void loadAdminServices(saved.access_token);
          void loadTeam(saved.access_token);
          void loadBusinessSettings(saved.access_token);
          void loadClientStats(saved.access_token);
          void loadCommerce(saved.access_token);
          void loadClosures(saved.access_token);
          void loadReports(saved.access_token, currentMonthStart(), today());
        }
      } catch (error) {
        if (!active() || attempt !== revision || loginBusy.current) return;
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          logout();
          return;
        }
        // A network failure must not destroy a valid remembered session.
        setLoginError("No se pudo comprobar la sesión. Se reintentará al volver la conexión.");
      }
    }
    const refresh = () => { void restore(); };
    const subscription = auth.onAuthStateChange(event => {
      if (!active() || loginBusy.current) return;
      // Supabase holds its auth lock during this callback. Schedule work after
      // it returns so getSession/refresh cannot deadlock with the event handler.
      queueMicrotask(() => {
        if (!active() || loginBusy.current) return;
        if (event === "SIGNED_OUT") {
          clearStaffLifetime(localStorage, portal);
          if (currentStaffUser.current) resetSession();
        } else refresh();
      });
    });
    const changed = (event: StorageEvent) => {
      if (event.key === staffLifetimeKey(portal) || event.key === staffAuthKey(portal) || event.key === null) refresh();
    };
    const visible = () => { if (document.visibilityState === "visible") refresh(); };
    void restore();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 60000);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("storage", changed);
    document.addEventListener("visibilitychange", visible);
    return () => {
      controller.abort();
      subscription.data.subscription.unsubscribe();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("storage", changed);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [module, sessionKey, logout, resetSession]);
  async function loadBookings(token = session || "") {
    setAdminLoading(true);
    try {
      setBookings(
        await readAllPages<Booking>((path) => api(path, {}, token),
          "/rest/v1/bookings?select=id,barber_id,service_id,booking_date,start_time,end_time,status,service_name,service_price,discount,amount_charged,payment_method,payment_status,source,notes,cancellation_reason,reminded,clients(name,phone),barbers(name)&order=booking_date.desc,start_time.desc,id",
        ),
      );
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "No se pudo cargar la agenda",
      );
    } finally {
      setAdminLoading(false);
    }
  }
  async function loadAdminServices(token = session || "") {
    try {
      setAdminServices(
        await api(
          "/rest/v1/services?select=id,name,description,duration_minutes,price,active,sort_order&order=sort_order,name",
          {},
          token,
        ),
      );
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "No se pudieron cargar los servicios",
      );
    }
  }
  async function loadTeam(token = session || "") {
    setTeamLoading(true);
    try {
      const [barberRows, blockRows] = await Promise.all([
        api(
          "/rest/v1/barbers?select=id,name,phone,color,active,sort_order&order=active.desc,sort_order,name",
          {},
          token,
        ),
        api(
          "/rest/v1/unavailability?select=id,barber_id,unavailable_date,start_time,end_time,reason,barbers(name)&order=unavailable_date.desc,start_time.desc&limit=100",
          {},
          token,
        ),
      ]);
      setAdminBarbers(barberRows);
      setUnavailability(blockRows);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudieron cargar los barberos y horarios",
      );
    } finally {
      setTeamLoading(false);
    }
  }
  async function loadBusinessSettings(token = session || "") {
    setSettingsLoading(true);
    try {
      const [settingsRows, hourRows] = await Promise.all([
        api(
          "/rest/v1/settings?select=shop_name,address,phone,whatsapp,logo_url,cover_url,primary_color,accent_color,grace_minutes,booking_notice,slot_step&id=eq.1",
          {},
          token,
        ),
        api(
          "/rest/v1/business_hours?select=day_of_week,is_open,open_time,close_time,break_start,break_end&order=day_of_week",
          {},
          token,
        ),
      ]);
      if (settingsRows?.[0]) setShopSettings(settingsRows[0]);
      setBusinessHours(hourRows);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo cargar la configuración del negocio",
      );
    } finally {
      setSettingsLoading(false);
    }
  }
  async function refreshPublicSettings() {
    try {
      const rows = await api("/rest/v1/rpc/get_public_shop_settings", {
        method: "POST",
      });
      if (rows?.[0]) setShopSettings((current) => ({ ...current, ...rows[0] }));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar la información pública",
      );
    }
  }
  async function saveBusinessSettings(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const payload: ShopSettings = {
      shop_name: String(form.get("shop_name") || "").trim(),
      address: String(form.get("address") || "").trim() || null,
      phone: String(form.get("business_phone") || "").trim() || null,
      whatsapp: String(form.get("business_whatsapp") || "").trim() || null,
      logo_url: String(form.get("logo_url") || "").trim() || null,
      cover_url: shopSettings.cover_url,
      primary_color: String(form.get("primary_color") || "#111827"),
      accent_color: String(form.get("accent_color") || "#c9a84c"),
      grace_minutes: Number(form.get("grace_minutes")),
      booking_notice: String(form.get("booking_notice") || "").trim() || null,
      slot_step: Number(form.get("slot_step")),
    };
    if (
      payload.shop_name.length < 2 ||
      payload.grace_minutes < 0 ||
      payload.grace_minutes > 120 ||
      !payload.slot_step ||
      payload.slot_step < 5 ||
      payload.slot_step > 240
    )
      return toast.error("Revisa el nombre, la tolerancia y los intervalos");
    setSettingsSaving(true);
    try {
      await api(
        "/rest/v1/settings?id=eq.1",
        {
          method: "PATCH",
          body: JSON.stringify(payload),
          headers: { Prefer: "return=minimal" },
        },
        session || "",
      );
      setShopSettings(payload);
      await refreshPublicSettings();
      setAvailabilityRefresh((value) => value + 1);
      toast.success("Configuración del negocio actualizada");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo guardar la configuración",
      );
    } finally {
      setSettingsSaving(false);
    }
  }
  async function uploadBrandImage(
    kind: "logo" | "cover",
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/avif"];
    if (!allowed.includes(file.type))
      return toast.error("Usa una imagen PNG, JPG, WebP o AVIF");
    if (file.size > 5 * 1024 * 1024)
      return toast.error("La imagen no puede superar 5 MB");
    if (!session || !isAdmin)
      return toast.error("Se requiere acceso administrativo");
    setBrandingUpload(kind);
    try {
      const path = kind === "logo" ? "logo" : "cover";
      const response = await fetch(
        `${SUPABASE_URL}/storage/v1/object/barberia-branding/${path}`,
        {
          method: "POST",
          headers: {
            apikey: KEY,
            Authorization: `Bearer ${session}`,
            "Content-Type": file.type,
            "x-upsert": "true",
            "cache-control": "3600",
          },
          body: file,
        },
      );
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new ApiError(
          result?.message || result?.error || "No se pudo subir la imagen",
          result?.statusCode,
          response.status,
        );
      const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/barberia-branding/${path}?v=${Date.now()}`;
      const field = kind === "logo" ? "logo_url" : "cover_url";
      await api(
        "/rest/v1/settings?id=eq.1",
        {
          method: "PATCH",
          body: JSON.stringify({ [field]: publicUrl }),
          headers: { Prefer: "return=minimal" },
        },
        session,
      );
      setShopSettings((current) => ({ ...current, [field]: publicUrl }));
      await refreshPublicSettings();
      toast.success(kind === "logo" ? "Logo actualizado" : "Portada actualizada");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo subir la imagen");
    } finally {
      setBrandingUpload(null);
    }
  }
  function updateBusinessHour(
    dayOfWeek: number,
    changes: Partial<BusinessHour>,
  ) {
    setBusinessHours((hours) =>
      hours.map((hour) =>
        hour.day_of_week === dayOfWeek ? { ...hour, ...changes } : hour,
      ),
    );
  }
  async function saveBusinessHours() {
    for (const hour of businessHours) {
      if (!hour.is_open) continue;
      const open = hour.open_time.slice(0, 5),
        close = hour.close_time.slice(0, 5),
        breakStart = hour.break_start?.slice(0, 5) || null,
        breakEnd = hour.break_end?.slice(0, 5) || null;
      if (open >= close)
        return toast.error(
          `La apertura debe ser anterior al cierre el ${dayLabels[hour.day_of_week]}`,
        );
      if (Boolean(breakStart) !== Boolean(breakEnd))
        return toast.error(
          `Completa ambas horas del descanso el ${dayLabels[hour.day_of_week]}`,
        );
      if (
        breakStart &&
        breakEnd &&
        (breakStart >= breakEnd || breakStart < open || breakEnd > close)
      )
        return toast.error(
          `El descanso del ${dayLabels[hour.day_of_week]} debe estar dentro de la jornada`,
        );
    }
    setHoursSaving(true);
    try {
      await Promise.all(
        businessHours.map((hour) =>
          api(
            `/rest/v1/business_hours?day_of_week=eq.${hour.day_of_week}`,
            {
              method: "PATCH",
              body: JSON.stringify({
                is_open: hour.is_open,
                open_time: hour.open_time.slice(0, 5),
                close_time: hour.close_time.slice(0, 5),
                break_start: hour.break_start?.slice(0, 5) || null,
                break_end: hour.break_end?.slice(0, 5) || null,
              }),
              headers: { Prefer: "return=minimal" },
            },
            session || "",
          ),
        ),
      );
      setAvailabilityRefresh((value) => value + 1);
      toast.success("Jornadas semanales actualizadas");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudieron guardar las jornadas",
      );
    } finally {
      setHoursSaving(false);
    }
  }
  async function refreshPublicBarbers() {
    try {
      setBarbers(
        await api(
          "/rest/v1/barbers?select=id,name,color&active=eq.true&order=sort_order",
        ),
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudieron actualizar los barberos",
      );
    }
  }
  async function loadClientStats(token = session || "") {
    setClientLoading(true);
    try {
      const [clientRows, incomeRows] = await Promise.all([
        readAllPages<ClientSummary>((path) => api(path, {}, token),
          "/rest/v1/client_visit_summary?select=id,name,phone,total_visits,visits_current_month,last_visit,lifetime_revenue&order=last_visit.desc.nullslast,name,id",
        ),
        api(
          "/rest/v1/monthly_income_summary?select=month,attended_services,gross_services,discounts,net_services&order=month.desc&limit=12",
          {},
          token,
        ),
      ]);
      setClients(clientRows);
      setMonthlyIncome(incomeRows);
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "No se pudieron cargar los clientes y estadísticas",
      );
    } finally {
      setClientLoading(false);
    }
  }
  async function loadCommerce(token = session || "") {
    setCommerceLoading(true);
    try {
      setTodayProductsTotal(null);
      const day = today();
      const [productRows, saleRows, dayTotal] = await Promise.all([
        readAllPages<Product>((path) => api(path, {}, token),
          "/rest/v1/products?select=id,name,sale_price,cost,stock,active&order=active.desc,name,id",
        ),
        api(
          "/rest/v1/sales?select=id,product_name,quantity,unit_price,total,payment_method,sold_at,sold_by_name,commission_rate,commission_amount&order=sold_at.desc&limit=100",
          {},
          token,
        ),
        api("/rest/v1/rpc/get_report_summary", {
          method: "POST",
          body: JSON.stringify({ p_start_date: day, p_end_date: day }),
        }, token).then(reportProductTotal).catch((error) => {
          toast.error(error instanceof Error ? error.message : "No se pudo consultar el total del día");
          return null;
        }),
      ]);
      setProducts(productRows);
      setSales(saleRows);
      setTodayProductsTotal(dayTotal);
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "No se pudieron cargar productos y ventas",
      );
    } finally {
      setCommerceLoading(false);
    }
  }
  async function loadClosures(token = session || "") {
    setClosureLoading(true);
    try {
      setClosures(
        await api(
          "/rest/v1/closures?select=id,closure_date,services_total,products_total,discounts_total,cash_total,transfer_total,card_total,other_total,grand_total,reservations_count,walkins_count,notes,closed_at&order=closure_date.desc&limit=90",
          {},
          token,
        ),
      );
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "No se pudieron cargar los cierres diarios",
      );
    } finally {
      setClosureLoading(false);
    }
  }
  async function loadReports(
    token = session || "",
    startDate = reportStart,
    endDate = reportEnd,
  ) {
    if (!validRange(startDate, endDate) || endDate > today()) {
      invalidateReport();
      setReportError("Selecciona fechas válidas: máximo 366 días y sin fechas futuras.");
      return;
    }
    const requestId = ++reportRequest.current;
    setReportSummary(null);
    setReportError("");
    setReportLoading(true);
    const request = (name: string) =>
      api(
        `/rest/v1/rpc/${name}`,
        {
          method: "POST",
          body: JSON.stringify({
            p_start_date: startDate,
            p_end_date: endDate,
          }),
        },
        token,
      );
    try {
      const [summaryRows, dailyRows, serviceRows, barberRows, productRows] =
        await Promise.all([
          request("get_report_summary"),
          request("get_report_daily"),
          request("get_report_services"),
          request("get_report_barbers"),
          request("get_report_products"),
        ]);
      if (requestId !== reportRequest.current) return;
      if (!summaryRows?.[0]) throw new Error("El servidor no devolvió el resumen del período.");
      setReportSummary(summaryRows[0]);
      setDailyReport(dailyRows || []);
      setServiceReport(serviceRows || []);
      setBarberReport(barberRows || []);
      setProductReport(productRows || []);
    } catch (error) {
      if (requestId !== reportRequest.current) return;
      setReportError(error instanceof Error ? error.message : "No se pudieron cargar los reportes");
    } finally {
      if (requestId === reportRequest.current) setReportLoading(false);
    }
  }
  function invalidateReport() {
    reportRequest.current++;
    setReportSummary(null);
    setReportError("");
    setReportLoading(false);
  }
  function selectReportPeriod(startDate: string, endDate: string) {
    setReportStart(startDate);
    setReportEnd(endDate);
    void loadReports(session || "", startDate, endDate);
  }
  async function refreshPublicServices() {
    try {
      setServices(
        await api(
          "/rest/v1/services?select=id,name,description,duration_minutes,price&active=eq.true&order=sort_order",
        ),
      );
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : "No se pudieron actualizar los servicios",
      );
    }
  }
  function openNewBarber() {
    setEditingBarber(null);
    setBarberDialog(true);
  }
  function openEditBarber(barber: Barber) {
    setEditingBarber(barber);
    setBarberDialog(true);
  }
  async function saveBarber(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const payload = {
      name: String(form.get("name") || "").trim(),
      phone: String(form.get("phone") || "").trim() || null,
      color: String(form.get("color") || "#c9a84c"),
      active: editingBarber?.active ?? true,
      sort_order:
        editingBarber?.sort_order ??
        Math.max(-1, ...adminBarbers.map((barber) => barber.sort_order ?? -1)) +
          1,
    };
    if (payload.name.length < 2)
      return toast.error("Escribe el nombre del barbero");
    const duplicate = adminBarbers.find(
      (barber) =>
        barber.id !== editingBarber?.id &&
        normalizedServiceName(barber.name) ===
          normalizedServiceName(payload.name),
    );
    if (duplicate) return toast.error("Ya existe un barbero con ese nombre");
    setBarberSaving(true);
    try {
      if (editingBarber) {
        await api(
          `/rest/v1/barbers?id=eq.${editingBarber.id}`,
          {
            method: "PATCH",
            body: JSON.stringify(payload),
            headers: { Prefer: "return=minimal" },
          },
          session || "",
        );
      } else {
        await api(
          "/rest/v1/barbers",
          {
            method: "POST",
            body: JSON.stringify(payload),
            headers: { Prefer: "return=minimal" },
          },
          session || "",
        );
      }
      await Promise.all([loadTeam(), refreshPublicBarbers()]);
      setBarberDialog(false);
      toast.success(editingBarber ? "Barbero actualizado" : "Barbero agregado");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el barbero",
      );
    } finally {
      setBarberSaving(false);
    }
  }
  async function toggleBarber(barber: Barber) {
    try {
      await api(
        `/rest/v1/barbers?id=eq.${barber.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ active: !barber.active }),
          headers: { Prefer: "return=minimal" },
        },
        session || "",
      );
      await Promise.all([loadTeam(), refreshPublicBarbers()]);
      toast.success(barber.active ? "Barbero desactivado" : "Barbero activado");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "No se pudo cambiar el estado",
      );
    }
  }
  async function deleteBarber() {
    if (!deletingBarber) return;
    setBarberDeleting(true);
    try {
      await api(
        `/rest/v1/barbers?id=eq.${deletingBarber.id}`,
        { method: "DELETE", headers: { Prefer: "return=minimal" } },
        session || "",
      );
      await Promise.all([loadTeam(), refreshPublicBarbers()]);
      setDeletingBarber(null);
      toast.success("Barbero eliminado");
    } catch (error) {
      if (relatedRecordsError(error)) {
        toast.error(
          "Este barbero tiene citas o usuarios relacionados. Desactívalo para conservar el historial.",
        );
      } else {
        toast.error(
          error instanceof Error
            ? error.message
            : "No se pudo borrar el barbero",
        );
      }
    } finally {
      setBarberDeleting(false);
    }
  }
  function openNewBlock() {
    setEditingBlock(null);
    setBlockBarberId("all");
    setBlockDialog(true);
  }
  function openEditBlock(block: Unavailability) {
    setEditingBlock(block);
    setBlockBarberId(block.barber_id || "all");
    setBlockDialog(true);
  }
  async function saveBlock(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const unavailableDate = String(form.get("unavailable_date") || ""),
      startTime = String(form.get("start_time") || ""),
      endTime = String(form.get("end_time") || "");
    if (!unavailableDate || !startTime || !endTime || startTime >= endTime)
      return toast.error("Revisa la fecha y el intervalo del bloqueo");
    setBlockSaving(true);
    try {
      const barberFilter =
        blockBarberId === "all" ? "" : `&barber_id=eq.${blockBarberId}`;
      const appointments = await api(
        `/rest/v1/bookings?select=id,start_time,end_time,clients(name)&booking_date=eq.${unavailableDate}&status=not.in.(cancelado,no_llego)${barberFilter}`,
        {},
        session || "",
      );
      const conflict = appointments.find(
        (booking: {
          start_time: string;
          end_time: string;
          clients: { name: string } | null;
        }) =>
          startTime < booking.end_time.slice(0, 5) &&
          endTime > booking.start_time.slice(0, 5),
      );
      if (conflict)
        throw new ApiError(
          `No se puede bloquear ese período: existe una cita de ${conflict.clients?.name || "un cliente"}. Reprográmala o cancélala primero.`,
        );
      const payload = {
        barber_id: blockBarberId === "all" ? null : blockBarberId,
        unavailable_date: unavailableDate,
        start_time: startTime,
        end_time: endTime,
        reason: String(form.get("reason") || "").trim() || null,
      };
      if (editingBlock) {
        await api(
          `/rest/v1/unavailability?id=eq.${editingBlock.id}`,
          {
            method: "PATCH",
            body: JSON.stringify(payload),
            headers: { Prefer: "return=minimal" },
          },
          session || "",
        );
      } else {
        await api(
          "/rest/v1/unavailability",
          {
            method: "POST",
            body: JSON.stringify(payload),
            headers: { Prefer: "return=minimal" },
          },
          session || "",
        );
      }
      await loadTeam();
      setAvailabilityRefresh((value) => value + 1);
      setBlockDialog(false);
      toast.success(editingBlock ? "Bloqueo actualizado" : "Horario bloqueado");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "No se pudo guardar el bloqueo",
      );
    } finally {
      setBlockSaving(false);
    }
  }
  async function deleteBlock() {
    if (!deletingBlock) return;
    setBlockDeleting(true);
    try {
      await api(
        `/rest/v1/unavailability?id=eq.${deletingBlock.id}`,
        { method: "DELETE", headers: { Prefer: "return=minimal" } },
        session || "",
      );
      await loadTeam();
      setAvailabilityRefresh((value) => value + 1);
      setDeletingBlock(null);
      toast.success("Bloqueo eliminado; el horario vuelve a estar disponible");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "No se pudo borrar el bloqueo",
      );
    } finally {
      setBlockDeleting(false);
    }
  }
  function openNewService() {
    setEditingService(null);
    setServiceNameError("");
    setServiceDialog(true);
  }
  function openEditService(service: Service) {
    setEditingService(service);
    setServiceNameError("");
    setServiceDialog(true);
  }
  async function saveService(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setServiceNameError("");
    const f = new FormData(e.currentTarget);
    const payload = {
      name: String(f.get("name") || "").trim(),
      description: String(f.get("description") || "").trim() || null,
      duration_minutes: Number(f.get("duration")),
      price: Number(f.get("price")),
      active: editingService?.active ?? true,
      sort_order:
        editingService?.sort_order ??
        Math.max(
          -1,
          ...adminServices.map((service) => service.sort_order ?? -1),
        ) + 1,
    };
    if (
      payload.name.length < 2 ||
      !validDuration(payload.duration_minutes) ||
      !validMoney(payload.price)
    )
      return toast.error("Revisa el nombre, duración y precio");
    const existing = adminServices.find(
      (service) =>
        service.id !== editingService?.id &&
        normalizedServiceName(service.name) ===
          normalizedServiceName(payload.name),
    );
    if (existing) {
      const message = existing.active
        ? "Ya existe un servicio con ese nombre. Edítalo en la lista."
        : "Ese servicio ya existe y está inactivo. Actívalo o edítalo en la lista.";
      setServiceNameError(message);
      return toast.error(message);
    }
    setServiceSaving(true);
    try {
      if (editingService) {
        await api(
          `/rest/v1/services?id=eq.${editingService.id}`,
          {
            method: "PATCH",
            body: JSON.stringify(payload),
            headers: { Prefer: "return=minimal" },
          },
          session || "",
        );
      } else {
        await api(
          "/rest/v1/services",
          {
            method: "POST",
            body: JSON.stringify(payload),
            headers: { Prefer: "return=minimal" },
          },
          session || "",
        );
      }
      await Promise.all([loadAdminServices(), refreshPublicServices()]);
      setServiceDialog(false);
      toast.success(
        editingService ? "Servicio actualizado" : "Servicio agregado",
      );
    } catch (e) {
      if (duplicateKeyError(e)) {
        const message =
          "Ya existe un servicio con ese nombre. Usa otro nombre o edita el servicio existente.";
        setServiceNameError(message);
        toast.error(message);
      } else {
        toast.error(
          e instanceof Error ? e.message : "No se pudo guardar el servicio",
        );
      }
    } finally {
      setServiceSaving(false);
    }
  }
  async function toggleService(service: Service) {
    try {
      await api(
        `/rest/v1/services?id=eq.${service.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ active: !service.active }),
          headers: { Prefer: "return=minimal" },
        },
        session || "",
      );
      await Promise.all([loadAdminServices(), refreshPublicServices()]);
      toast.success(
        service.active ? "Servicio desactivado" : "Servicio activado",
      );
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "No se pudo cambiar el estado",
      );
    }
  }
  async function deleteService() {
    if (!deletingService) return;
    setServiceDeleting(true);
    try {
      await api(
        `/rest/v1/services?id=eq.${deletingService.id}`,
        { method: "DELETE", headers: { Prefer: "return=minimal" } },
        session || "",
      );
      if (serviceId === deletingService.id) {
        setServiceId("");
        setTime("");
      }
      await Promise.all([loadAdminServices(), refreshPublicServices()]);
      toast.success(`Servicio “${deletingService.name}” eliminado`);
      setDeletingService(null);
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "No se pudo borrar el servicio",
      );
    } finally {
      setServiceDeleting(false);
    }
  }
  function openNewProduct() {
    setEditingProduct(null);
    setProductNameError("");
    setProductDialog(true);
  }
  function openEditProduct(product: Product) {
    setEditingProduct(product);
    setProductNameError("");
    setProductDialog(true);
  }
  async function saveProduct(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setProductNameError("");
    const f = new FormData(e.currentTarget),
      payload = {
        name: String(f.get("name") || "").trim(),
        sale_price: Number(f.get("sale_price")),
        cost: Number(f.get("cost")),
        stock: Number(f.get("stock")),
        active: editingProduct?.active ?? true,
      };
    if (
      payload.name.length < 2 ||
      !validMoney(payload.sale_price) ||
      !validMoney(payload.cost) ||
      !Number.isInteger(payload.stock) ||
      payload.stock < 0
    )
      return toast.error("Revisa el nombre, precios y existencias");
    const existing = products.find(
      (product) =>
        product.id !== editingProduct?.id &&
        normalizedServiceName(product.name) ===
          normalizedServiceName(payload.name),
    );
    if (existing) {
      const message =
        "Ya existe un producto con ese nombre. Edítalo en la lista.";
      setProductNameError(message);
      return toast.error(message);
    }
    setProductSaving(true);
    try {
      if (editingProduct)
        await api(
          `/rest/v1/products?id=eq.${editingProduct.id}`,
          {
            method: "PATCH",
            body: JSON.stringify(payload),
            headers: { Prefer: "return=minimal" },
          },
          session || "",
        );
      else
        await api(
          "/rest/v1/products",
          {
            method: "POST",
            body: JSON.stringify(payload),
            headers: { Prefer: "return=minimal" },
          },
          session || "",
        );
      await loadCommerce();
      setProductDialog(false);
      toast.success(
        editingProduct ? "Producto actualizado" : "Producto agregado",
      );
    } catch (e) {
      if (duplicateKeyError(e)) {
        const message =
          "Ya existe un producto con ese nombre. Usa otro nombre o edita el existente.";
        setProductNameError(message);
        toast.error(message);
      } else
        toast.error(
          e instanceof Error ? e.message : "No se pudo guardar el producto",
        );
    } finally {
      setProductSaving(false);
    }
  }
  async function toggleProduct(product: Product) {
    try {
      await api(
        `/rest/v1/products?id=eq.${product.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ active: !product.active }),
          headers: { Prefer: "return=minimal" },
        },
        session || "",
      );
      await loadCommerce();
      toast.success(
        product.active ? "Producto desactivado" : "Producto activado",
      );
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "No se pudo cambiar el estado",
      );
    }
  }
  async function deleteProduct() {
    if (!deletingProduct) return;
    setProductDeleting(true);
    try {
      await api(
        `/rest/v1/products?id=eq.${deletingProduct.id}`,
        { method: "DELETE", headers: { Prefer: "return=minimal" } },
        session || "",
      );
      await loadCommerce();
      toast.success(`Producto “${deletingProduct.name}” eliminado`);
      setDeletingProduct(null);
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "No se pudo borrar el producto",
      );
    } finally {
      setProductDeleting(false);
    }
  }
  function openSale(product: Product) {
    if (!adminSaleReady || saleBusyRef.current) return;
    if (pendingAdminSale) return toast.error("Comprueba primero la venta pendiente.");
    setAdminSaleError("");
    setAdminSaleReceipt("");
    setSellingProduct(product);
    setSaleQuantity(1);
    setSalePayment("efectivo");
  }
  async function registerSale(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!sellingProduct || !validQuantity(saleQuantity, sellingProduct.stock))
      return toast.error("Revisa la cantidad disponible");
    await processAdminSale({ p_product_id: sellingProduct.id, p_quantity: saleQuantity,
      p_payment_method: salePayment, productName: sellingProduct.name });
  }
  async function processAdminSale(draft?: { p_product_id: string; p_quantity: number; p_payment_method: string; productName: string }) {
    if (!session || !staffProfile || !isAdmin || !adminSaleReady || saleBusyRef.current) return;
    const userId = staffProfile.user_id, token = session, key = adminSaleKey(userId);
    saleBusyRef.current = true;
    setSaleSaving(true);
    setAdminSaleError("");
    setAdminSaleReceipt("");
    try {
      const result = await withAdminSaleLock(navigator.locks, key, () => commitAdminSale({
        storage: window.localStorage, key, draft, makeId: () => crypto.randomUUID(),
        lookup: async payload => {
          const rows = await api(`/rest/v1/sales?select=id,total,product_id,quantity,payment_method&created_by=eq.${encodeURIComponent(userId)}&request_id=eq.${payload.p_request_id}&limit=1`, {}, token);
          const sale = rows?.[0];
          if (!sale) return null;
          if ((sale.product_id !== null && sale.product_id !== payload.p_product_id) ||
              Number(sale.quantity) !== payload.p_quantity || sale.payment_method !== payload.p_payment_method)
            throw new Error("El registro encontrado no coincide con la venta pendiente. Solicita revisión antes de continuar.");
          return { sale_id: sale.id, sale_total: sale.total };
        },
        send: payload => api("/rest/v1/rpc/record_admin_product_sale", {
          method: "POST", body: JSON.stringify(payload),
        }, token),
      }));
      if (!mounted.current) return;
      setPendingAdminSale(null);
      setSellingProduct(null);
      invalidateReport();
      setAdminSaleReceipt(`Venta confirmada · ${money(Number(result.sale_total))} · Código ${result.sale_id}`);
      toast.success("Venta confirmada y registro actualizado");
      await loadCommerce(token);
    } catch (error) {
      if (!mounted.current) return;
      const message = error instanceof Error ? error.message : "No se pudo confirmar la venta";
      setAdminSaleError(message);
      toast.error(message);
    } finally {
      saleBusyRef.current = false;
      if (mounted.current) {
        try {
          const pending = readAdminSale(window.localStorage, key);
          setPendingAdminSale(pending);
          if (pending) setSellingProduct(null);
        } catch (error) {
          setAdminSaleReady(false);
          setAdminSaleError(error instanceof Error ? error.message : "No se pudo recuperar la venta.");
        }
        setSaleSaving(false);
      }
    }
  }
  function openNewBooking(source = "admin") {
    setEditingBooking(null);
    setStaffSource(source);
    setBookingDialog(true);
  }
  function openEditBooking(booking: Booking) {
    setEditingBooking(booking);
    setStaffSource(
      ["admin", "llamada", "presencial"].includes(booking.source)
        ? booking.source
        : "admin",
    );
    setBookingDialog(true);
  }
  async function saveStaffBooking(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const payload = {
      p_booking_id: editingBooking?.id || null,
      p_client_name: String(form.get("client_name") || "").trim(),
      p_phone: String(form.get("phone") || "").trim(),
      p_barber_id: String(form.get("barber_id") || ""),
      p_service_id: String(form.get("service_id") || ""),
      p_booking_date: String(form.get("booking_date") || ""),
      p_start_time: String(form.get("start_time") || ""),
      p_source: staffSource,
      p_notes: String(form.get("notes") || "").trim() || null,
    };
    if (
      payload.p_client_name.length < 2 ||
      payload.p_phone.length < 7 ||
      !payload.p_barber_id ||
      !payload.p_service_id ||
      !payload.p_booking_date ||
      !payload.p_start_time
    )
      return toast.error("Completa correctamente todos los datos de la cita");
    setStaffBookingSaving(true);
    try {
      await api(
        "/rest/v1/rpc/save_staff_booking",
        { method: "POST", body: JSON.stringify(payload) },
        session || "",
      );
      await Promise.all([loadBookings(), loadClientStats()]);
      setAvailabilityRefresh((value) => value + 1);
      setBookingDialog(false);
      toast.success(
        editingBooking ? "Cita actualizada y validada" : "Cita registrada",
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "No se pudo guardar la cita",
      );
    } finally {
      setStaffBookingSaving(false);
    }
  }
  function requestCancellation(booking: Booking) {
    setCancellingBooking(booking);
    setCancelReason(booking.cancellation_reason || "");
  }
  async function cancelBooking(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!cancellingBooking) return;
    if (cancelReason.trim().length < 3)
      return toast.error("Escribe el motivo de la cancelación");
    setCancelSaving(true);
    try {
      await api(
        "/rest/v1/rpc/cancel_staff_booking",
        {
          method: "POST",
          body: JSON.stringify({
            p_booking_id: cancellingBooking.id,
            p_reason: cancelReason.trim(),
          }),
        },
        session || "",
      );
      await loadBookings();
      setAvailabilityRefresh((value) => value + 1);
      setCancellingBooking(null);
      toast.success("Cita cancelada y horario liberado");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "No se pudo cancelar la cita",
      );
    } finally {
      setCancelSaving(false);
    }
  }
  function sendWhatsAppReminder(booking: Booking) {
    const digits = (booking.clients?.phone || "").replace(/\D/g, "");
    if (digits.length < 7)
      return toast.error("Esta cita no tiene un número de WhatsApp válido");
    const destination = digits.length === 8 ? `504${digits}` : digits;
    const message = `Hola ${booking.clients?.name || ""}, te recordamos que tu cita en ${shopSettings.shop_name} es el ${readableDate(booking.booking_date)}, a las ${booking.start_time.slice(0, 5)}. Te esperamos; contamos con ${shopSettings.grace_minutes} minutos de tolerancia.`;
    window.open(
      `https://wa.me/${destination}?text=${encodeURIComponent(message)}`,
      "_blank",
      "noopener,noreferrer",
    );
    void api(
      `/rest/v1/bookings?id=eq.${booking.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ reminded: true }),
        headers: { Prefer: "return=minimal" },
      },
      session || "",
    )
      .then(() =>
        setBookings((items) =>
          items.map((item) =>
            item.id === booking.id ? { ...item, reminded: true } : item,
          ),
        ),
      )
      .catch(() => toast.error("WhatsApp abrió, pero no se guardó la preparación del recordatorio"));
  }
  async function updateStatus(id: string, status: string) {
    const booking = bookings.find((item) => item.id === id);
    if (status === "cancelado" && booking) {
      requestCancellation(booking);
      return;
    }
    if (status === "atendido" && booking) {
      setCompletingBooking(booking);
      setBookingPayment(booking.payment_method || "efectivo");
      setBookingDiscount(Number(booking.discount || 0));
      return;
    }
    try {
      await api(
        `/rest/v1/bookings?id=eq.${id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
          headers: { Prefer: "return=minimal" },
        },
        session || "",
      );
      setBookings((items) =>
        items.map((x) => (x.id === id ? { ...x, status } : x)),
      );
      invalidateReport();
      void loadClientStats();
      toast.success("Estado actualizado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo actualizar");
    }
  }
  async function completeBookingPayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!completingBooking) return;
    const discount = Number(bookingDiscount);
    if (!validMoney(discount) || discount > Number(completingBooking.service_price))
      return toast.error(
        "El descuento debe ser válido y no superar el precio del servicio",
      );
    setPaymentSaving(true);
    try {
      await api(
        "/rest/v1/rpc/complete_booking_payment",
        {
          method: "POST",
          body: JSON.stringify({
            p_booking_id: completingBooking.id,
            p_payment_method: bookingPayment,
            p_discount: discount,
          }),
        },
        session || "",
      );
      invalidateReport();
      await Promise.all([loadBookings(), loadClientStats()]);
      setCompletingBooking(null);
      toast.success(
        `Cita atendida y cobrada · ${money(Number(completingBooking.service_price) - discount)}`,
      );
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "No se pudo completar el cobro",
      );
    } finally {
      setPaymentSaving(false);
    }
  }
  function openClosure() {
    setClosureDate(today());
    setClosureDialog(true);
  }
  async function closeDay(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setClosureSaving(true);
    try {
      await api(
        "/rest/v1/rpc/close_business_day",
        {
          method: "POST",
          body: JSON.stringify({
            p_closure_date: closureDate,
            p_notes: String(f.get("notes") || "").trim() || null,
          }),
        },
        session || "",
      );
      await loadClosures();
      setClosureDialog(false);
      toast.success(`Cierre del ${readableDate(closureDate)} guardado`);
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "No se pudo realizar el cierre diario",
      );
    } finally {
      setClosureSaving(false);
    }
  }
  return (
    <main className="app-shell">
      <Toaster richColors position="top-center" />
      <div className="ambient-layer" aria-hidden="true">
        <div className="ambient one" />
        <div className="ambient two" />
      </div>
      <section
        className={`brand-panel ${module !== "booking" ? "brand-panel-compact" : ""} ${module === "booking" && shopSettings.cover_url ? "brand-panel-cover" : ""}`}
        style={module === "booking" && shopSettings.cover_url ? {
          backgroundImage: `linear-gradient(100deg, rgba(8,8,9,.96) 0%, rgba(8,8,9,.84) 52%, rgba(8,8,9,.42) 100%), url(${JSON.stringify(shopSettings.cover_url)})`,
        } : undefined}
      >
        <div
          className={`brand-mark ${shopSettings.logo_url ? "with-logo" : ""}`}
          style={{ background: shopSettings.accent_color }}
        >
          {shopSettings.logo_url ? (
            <img
              src={shopSettings.logo_url}
              alt={`Logo de ${shopSettings.shop_name}`}
            />
          ) : (
            <Scissors />
          )}
        </div>
        {module === "booking" && <p className="eyebrow">Experiencia · precisión · estilo</p>}
        <h1>{shopSettings.shop_name}</h1>
        {module === "booking" && <>
        <p className="brand-copy">
          Reserva tu espacio en pocos pasos. Sin llamadas, sin filas y con
          confirmación inmediata.
        </p>
        <div className="trust-row">
          <Clock3 /> Horarios organizados <i />
          <Smartphone /> Instalable en tu teléfono <i />
          <CheckCircle2 /> {shopSettings.grace_minutes} min de tolerancia
        </div>
        </>}
        {module === "booking" && shopSettings.booking_notice && (
          <p className="booking-public-notice">{shopSettings.booking_notice}</p>
        )}
      </section>
      <section className="workspace">
        {module !== "booking" && (
          <nav className="staff-navigation-bar" aria-label="Navegación del personal">
            <Button asChild variant="outline" className="staff-back-link">
              <a href="/app"><ArrowLeft aria-hidden="true" />Volver a reservas</a>
            </Button>
            {session && staffProfile && <AccountMenu profile={staffProfile} token={session} rpc={staffRpc} logout={logout}/>}
          </nav>
        )}
        {session && staffProfile && <BookingUpdates rpc={staffRpc} />}
        {module === "booking" && <section aria-label="Cliente · Reservar">
            {trackingCode && <BookingUpdates code={trackingCode} rpc={publicRpc} showPush={!confirmation} />}
            {confirmation ? (
              <Card className="success-card">
                <CardContent className="success-content">
                  <CheckCircle2 />
                  <p className="eyebrow">Solicitud recibida</p>
                  <h2>Tu cita está pendiente de aceptación</h2>
                  <p>Guarda este código para identificar tu cita.</p>
                  <code>{confirmation}</code>
                  <PushButton bookingToken={confirmation} />
                  <Button type="button" variant="outline" onClick={copyConfirmation}><Copy />Copiar código</Button>
                  <Button
                    onClick={() => {
                      setConfirmation(null);
                      setAvailabilityRefresh((value) => value + 1);
                      setTime("");
                      setName("");
                      setPhone("");
                    }}
                  >
                    Hacer otra reserva
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <form onSubmit={reserve} className="booking-grid">
                <Card className="form-card span-two">
                  <CardHeader className="booking-step-header">
                    <span className="step" aria-label="Paso 1">01</span>
                    <CardTitle>Elige tu servicio</CardTitle>
                    <CardDescription>
                      Selecciona la experiencia que deseas.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="service-grid">
                    {loading ? (
                      <p role="status" className="catalog-state">Cargando servicios…</p>
                    ) : catalogError ? (
                      <div role="alert" className="catalog-state"><span>No pudimos cargar los servicios y barberos.</span><Button type="button" variant="outline" onClick={() => setCatalogAttempt((value) => value + 1)}>Volver a cargar</Button></div>
                    ) : !services.length || !barbers.length ? (
                      <p className="catalog-state" role="status">Las reservas en línea están cerradas por el momento.</p>
                    ) : (
                      services.map((s) => (
                        <button
                          type="button"
                          key={s.id}
                          aria-pressed={serviceId === s.id}
                          className={`service-option ${serviceId === s.id ? "selected" : ""}`}
                          onClick={() => setServiceId(s.id)}
                        >
                          <span>
                            <strong>{s.name}</strong>
                            {s.description && <small className="service-description">{s.description}</small>}
                            <small>{s.duration_minutes} min</small>
                          </span>
                          <b>{money(Number(s.price))}</b>
                        </button>
                      ))
                    )}
                  </CardContent>
                </Card>
                <Card className="form-card">
                  <CardHeader className="booking-step-header">
                    <span className="step" aria-label="Paso 2">02</span>
                    <CardTitle>Barbero y fecha</CardTitle>
                  </CardHeader>
                  <CardContent className="field-stack">
                    <div>
                      <Label htmlFor="booking-barber">Barbero</Label>
                      <Select value={barberId} onValueChange={setBarberId}>
                        <SelectTrigger id="booking-barber" className="w-full">
                          <SelectValue placeholder="Selecciona un barbero" />
                        </SelectTrigger>
                        <SelectContent>
                          {barbers.map((b) => (
                            <SelectItem key={b.id} value={b.id}>
                              {b.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="date">Fecha</Label>
                      <Input
                        id="date"
                        type="date"
                        min={today()}
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                      />
                    </div>
                  </CardContent>
                </Card>
                <Card className="form-card">
                  <CardHeader className="booking-step-header">
                    <span className="step" aria-label="Paso 3">03</span>
                    <CardTitle>Hora disponible</CardTitle>
                    <CardDescription>
                      Solo mostramos espacios que admiten la duración completa
                      del servicio.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {!serviceId || !barberId || !date ? (
                      <div className="availability-note">
                        <Clock3 />
                        <span>
                          Selecciona servicio, barbero y fecha para consultar
                          los horarios.
                        </span>
                      </div>
                    ) : slotsLoading ? (
                      <div className="availability-note loading">
                        <Clock3 />
                        <span>Consultando disponibilidad…</span>
                      </div>
                    ) : slotsError ? (
                      <div className="availability-note unavailable" role="alert">
                        <span>{slotsError}</span>
                        <Button type="button" onClick={() => setAvailabilityRefresh((value) => value + 1)}>Reintentar</Button>
                      </div>
                    ) : availableSlots.length ? (
                      <div className="time-grid">
                        {availableSlots.map((slot) => (
                          <button
                            type="button"
                            key={slot}
                            aria-pressed={time === slot}
                            className={time === slot ? "selected" : ""}
                            onClick={() => setTime(slot)}
                          >
                            {slot}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="availability-note unavailable">
                        <CalendarDays />
                        <span>
                          No quedan espacios disponibles para esta fecha. Prueba
                          otro día.
                        </span>
                      </div>
                    )}
                  </CardContent>
                </Card>
                <Card className="form-card span-two">
                  <CardHeader className="booking-step-header">
                    <span className="step" aria-label="Paso 4">04</span>
                    <CardTitle>Tus datos</CardTitle>
                    <CardDescription>
                      Se usarán únicamente para identificar y confirmar tu cita.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="client-grid">
                    <div>
                      <Label htmlFor="name">Nombre completo</Label>
                      <Input
                        id="name" autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ej. Juan Pérez"
                        required
                        minLength={2}
                      />
                    </div>
                    <div>
                      <Label htmlFor="phone">Teléfono de contacto</Label>
                      <Input
                        id="phone" autoComplete="tel"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="9999-9999"
                        required
                        minLength={7}
                      />
                    </div>
                    <div className="booking-review" aria-live="polite">
                      <div>
                        <span>Resumen de tu cita</span>
                        <strong>{selected?.name || "Selecciona un servicio"}</strong>
                      </div>
                      <dl>
                        <div><dt>Barbero</dt><dd>{selectedBarber?.name || "Pendiente"}</dd></div>
                        <div><dt>Fecha y hora</dt><dd>{date && time ? `${readableDate(date)} · ${time}` : "Pendiente"}</dd></div>
                        <div><dt>Duración</dt><dd>{selected ? `${selected.duration_minutes} min` : "—"}</dd></div>
                        <div><dt>Total</dt><dd>{selected ? money(Number(selected.price)) : "—"}</dd></div>
                      </dl>
                      <p><CheckCircle2 /> Tienes {shopSettings.grace_minutes} minutos de tolerancia. Si no puedes asistir, comunícate con la barbería.</p>
                    </div>
                    <Button
                      className="reserve-button"
                      disabled={sending || !bookingReady}
                    >
                      {sending
                        ? "Reservando…"
                        : `Confirmar · ${selected ? money(Number(selected.price)) : "Selecciona un servicio"}`}
                    </Button>
                  </CardContent>
                </Card>
              </form>
            )}
          </section>}
          {module === "admin" && <section aria-label="Administración">
            {!session ? <StaffLogin kind="admin" onSubmit={login} loading={loginLoading} error={loginError} /> : isAdmin ? (
              <div className="admin-space">
                <div className="admin-head">
                  <div>
                    <p className="eyebrow">Panel privado</p>
                    <h2>Administración</h2>
                  </div>

                </div>
                <Tabs value={adminPanel} onValueChange={setAdminPanel}>
<TabsList className="admin-tabs" aria-label="Secciones de administración"><TabsTrigger value="agenda"><CalendarDays />Agenda</TabsTrigger>
<TabsTrigger value="services"><Scissors />Servicios</TabsTrigger>
<TabsTrigger value="team"><Users />Barberos y horarios</TabsTrigger>
<TabsTrigger value="clients"><Users />Clientes y estadísticas</TabsTrigger>
<TabsTrigger value="products"><Package />Productos y ventas</TabsTrigger>
<TabsTrigger value="closures"><WalletCards />Caja y cierres</TabsTrigger>
<TabsTrigger value="reports"><BarChart3 />Reportes</TabsTrigger>
<TabsTrigger value="settings"><Settings />Configuración</TabsTrigger></TabsList>
<TabsContent value="agenda" className="admin-tab-panel">
                    <div className="section-toolbar">
                      <div>
                        <h3>Agenda de citas</h3>
                        <p>
                          Registra, reprograma, confirma y recuerda cada cita.
                        </p>
                      </div>
                      <div className="agenda-toolbar-actions">
                        <Button
                          variant="outline"
                          onClick={() => openNewBooking("presencial")}
                        >
                          <UserPlus />
                          Cliente presencial
                        </Button>
                        <Button onClick={() => openNewBooking("admin")}>
                          <Plus />
                          Nueva cita
                        </Button>
                      </div>
                    </div>
                    <div className="agenda-summary-grid" aria-label={`Resumen de agenda ${agendaSummary.day}`}>
                      <Card><CardContent><CalendarDays /><span>Citas</span><strong>{adminLoading ? "—" : agendaSummary.total}</strong></CardContent></Card>
                      <Card><CardContent><Clock3 /><span>Reservadas</span><strong>{adminLoading ? "—" : agendaSummary.reserved}</strong></CardContent></Card>
                      <Card><CardContent><CheckCircle2 /><span>Confirmadas</span><strong>{adminLoading ? "—" : agendaSummary.confirmed}</strong></CardContent></Card>
                      <Card><CardContent><Scissors /><span>Atendidas</span><strong>{adminLoading ? "—" : agendaSummary.attended}</strong></CardContent></Card>
                    </div>
                    <div className="agenda-filters">
                      <div className="search-field">
                        <Search />
                        <Input
                          value={agendaSearch}
                          onChange={(event) =>
                            setAgendaSearch(event.target.value)
                          }
                          placeholder="Buscar cliente, teléfono, servicio…"
                          aria-label="Buscar en la agenda"
                        />
                      </div>
                      <Input
                        type="date"
                        value={agendaDate}
                        onChange={(event) => setAgendaDate(event.target.value)}
                        aria-label="Filtrar agenda por fecha"
                      />
                      {(agendaSearch || agendaDate) && (
                        <Button
                          variant="outline"
                          onClick={() => {
                            setAgendaSearch("");
                            setAgendaDate("");
                          }}
                        >
                          Limpiar
                        </Button>
                      )}
                      <Button variant="outline" onClick={() => setAgendaDate(today())}>Hoy</Button>
                      <Button variant="outline" onClick={() => loadBookings()}>
                        Actualizar
                      </Button>
                    </div>
                    <Card className="table-card">
                      <CardContent className="p-0">
                        <div className="table-scroll">
                          <Table className="appointments-table">
                            <TableHeader>
                              <TableRow>
                                <TableHead>Fecha</TableHead>
                                <TableHead>Cliente</TableHead>
                                <TableHead>Servicio</TableHead>
                                <TableHead>Barbero</TableHead>
                                <TableHead>Origen</TableHead>
                                <TableHead>Estado</TableHead>
                                <TableHead>Acciones</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {filteredBookings.length ? (
                                filteredBookings.map((b) => (
                                  <TableRow key={b.id}>
                                    <TableCell>
                                      <strong>{b.booking_date}</strong>
                                      <small>{b.start_time.slice(0, 5)}</small>
                                    </TableCell>
                                    <TableCell>
                                      {b.clients?.name || "Cliente"}
                                      <small>{b.clients?.phone}</small>
                                    </TableCell>
                                    <TableCell>{b.service_name}</TableCell>
                                    <TableCell>
                                      {b.barbers?.name || "—"}
                                    </TableCell>
                                    <TableCell>
                                      <span
                                        className={`source-badge ${b.source}`}
                                      >
                                        {sourceLabels[b.source] || b.source}
                                      </span>
                                    </TableCell>
                                    <TableCell>
                                      <Select
                                        value={b.status}
                                        onValueChange={(value) =>
                                          updateStatus(b.id, value)
                                        }
                                      >
                                        <SelectTrigger className="status-select">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {Object.entries(labels).map(
                                            ([value, label]) => (
                                              <SelectItem
                                                key={value}
                                                value={value}
                                              >
                                                {label}
                                              </SelectItem>
                                            ),
                                          )}
                                        </SelectContent>
                                      </Select>
                                      {b.status === "cancelado" &&
                                        b.cancellation_reason && (
                                          <small>{b.cancellation_reason}</small>
                                        )}
                                    </TableCell>
                                    <TableCell>
                                      <div className="row-actions agenda-actions">
                                        <ReminderButton bookingId={b.id} rpc={staffRpc}
                                          disabled={!['reservado','confirmado'].includes(b.status)}/>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          disabled={
                                            b.status === "cancelado" ||
                                            b.status === "atendido"
                                          }
                                          onClick={() =>
                                            sendWhatsAppReminder(b)
                                          }
                                        >
                                          <MessageCircle />
                                          WhatsApp (alternativa)
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          disabled={
                                            b.status === "atendido" ||
                                            b.payment_status === "pagado"
                                          }
                                          onClick={() => openEditBooking(b)}
                                        >
                                          <Pencil />
                                          Editar
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="destructive"
                                          disabled={
                                            b.status === "cancelado" ||
                                            b.status === "atendido" ||
                                            b.payment_status === "pagado"
                                          }
                                          onClick={() => requestCancellation(b)}
                                        >
                                          Cancelar
                                        </Button>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                ))
                              ) : (
                                <TableRow>
                                  <TableCell colSpan={7} className="empty-row">
                                    {adminLoading
                                      ? "Cargando agenda…"
                                      : bookings.length
                                        ? "No hay citas que coincidan con los filtros"
                                        : "Todavía no hay reservas"}
                                  </TableCell>
                                </TableRow>
                              )}
                            </TableBody>
                          </Table>
                        </div>
                      </CardContent>
                    </Card>

<Dialog
                  open={bookingDialog}
                  onOpenChange={(open) => {
                    if (!staffBookingSaving) setBookingDialog(open);
                  }}
                >
                  <DialogContent className="booking-dialog">
                    <DialogHeader>
                      <DialogTitle>
                        {editingBooking
                          ? "Editar o reprogramar cita"
                          : staffSource === "presencial"
                            ? "Registrar cliente presencial"
                            : "Registrar nueva cita"}
                      </DialogTitle>
                      <DialogDescription>
                        El horario se validará automáticamente para evitar
                        cruces con otras citas y bloqueos.
                      </DialogDescription>
                    </DialogHeader>
                    <form
                      key={editingBooking?.id || `new-${staffSource}`}
                      onSubmit={saveStaffBooking}
                      className="service-form"
                    >
                      <div className="form-pair">
                        <div>
                          <Label htmlFor="staff-client-name">Cliente</Label>
                          <Input
                            id="staff-client-name"
                            name="client_name"
                            defaultValue={editingBooking?.clients?.name || ""}
                            placeholder="Nombre completo"
                            minLength={2}
                            required
                          />
                        </div>
                        <div>
                          <Label htmlFor="staff-phone">WhatsApp</Label>
                          <Input
                            id="staff-phone"
                            name="phone"
                            type="tel"
                            defaultValue={editingBooking?.clients?.phone || ""}
                            placeholder="9999-9999"
                            minLength={7}
                            required
                          />
                        </div>
                      </div>
                      <div className="form-pair">
                        <div>
                          <Label>Servicio</Label>
                          <Select
                            name="service_id"
                            defaultValue={editingBooking?.service_id || ""}
                            required
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Selecciona un servicio" />
                            </SelectTrigger>
                            <SelectContent>
                              {adminServices
                                .filter((service) => service.active)
                                .map((service) => (
                                  <SelectItem
                                    key={service.id}
                                    value={service.id}
                                  >
                                    {service.name} · {service.duration_minutes}{" "}
                                    min
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label>Barbero</Label>
                          <Select
                            name="barber_id"
                            defaultValue={editingBooking?.barber_id || ""}
                            required
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Selecciona un barbero" />
                            </SelectTrigger>
                            <SelectContent>
                              {barbers.map((barber) => (
                                <SelectItem key={barber.id} value={barber.id}>
                                  {barber.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="form-pair">
                        <div>
                          <Label htmlFor="staff-booking-date">Fecha</Label>
                          <Input
                            id="staff-booking-date"
                            name="booking_date"
                            type="date"
                            min={today()}
                            defaultValue={
                              editingBooking?.booking_date || today()
                            }
                            required
                          />
                        </div>
                        <div>
                          <Label htmlFor="staff-start-time">Hora</Label>
                          <Input
                            id="staff-start-time"
                            name="start_time"
                            type="time"
                            step="300"
                            defaultValue={
                              editingBooking?.start_time.slice(0, 5) || "09:00"
                            }
                            required
                          />
                        </div>
                      </div>
                      <div>
                        <Label>Origen</Label>
                        <Select
                          value={staffSource}
                          onValueChange={setStaffSource}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="admin">
                              Registrada en el panel
                            </SelectItem>
                            <SelectItem value="llamada">
                              Cliente que llamó
                            </SelectItem>
                            <SelectItem value="presencial">
                              Cliente presencial
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="staff-notes">Notas opcionales</Label>
                        <Input
                          id="staff-notes"
                          name="notes"
                          defaultValue={editingBooking?.notes || ""}
                          placeholder="Preferencias o información importante"
                        />
                      </div>
                      <div className="closure-note">
                        <Clock3 />
                        <span>
                          Si el horario se cruza con otra cita, el sistema no
                          permitirá guardarlo y conservará la agenda anterior.
                        </span>
                      </div>
                      <DialogFooter>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setBookingDialog(false)}
                          disabled={staffBookingSaving}
                        >
                          Cerrar
                        </Button>
                        <Button type="submit" disabled={staffBookingSaving}>
                          {staffBookingSaving
                            ? "Validando horario…"
                            : editingBooking
                              ? "Guardar cambios"
                              : "Registrar cita"}
                        </Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>
<Dialog
                  open={Boolean(cancellingBooking)}
                  onOpenChange={(open) => {
                    if (!open && !cancelSaving) setCancellingBooking(null);
                  }}
                >
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Cancelar cita</DialogTitle>
                      <DialogDescription>
                        Se liberará el horario de{" "}
                        {cancellingBooking?.clients?.name}. El motivo quedará
                        guardado en la agenda.
                      </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={cancelBooking} className="service-form">
                      <div>
                        <Label htmlFor="cancellation-reason">
                          Motivo de la cancelación
                        </Label>
                        <Input
                          id="cancellation-reason"
                          value={cancelReason}
                          onChange={(event) =>
                            setCancelReason(event.target.value)
                          }
                          placeholder="Ej. El cliente solicitó otra fecha"
                          minLength={3}
                          required
                        />
                      </div>
                      <DialogFooter>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setCancellingBooking(null)}
                          disabled={cancelSaving}
                        >
                          Volver
                        </Button>
                        <Button
                          type="submit"
                          variant="destructive"
                          disabled={cancelSaving}
                        >
                          {cancelSaving
                            ? "Cancelando…"
                            : "Confirmar cancelación"}
                        </Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>
<Dialog
          open={Boolean(completingBooking)}
          onOpenChange={(open) => {
            if (!open && !paymentSaving) setCompletingBooking(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Completar cita y cobrar</DialogTitle>
              <DialogDescription>
                {completingBooking?.clients?.name || "Cliente"} ·{" "}
                {completingBooking?.service_name} · Precio{" "}
                {money(Number(completingBooking?.service_price || 0))}.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={completeBookingPayment} className="service-form">
              <div>
                <Label>Método de pago</Label>
                <Select
                  value={bookingPayment}
                  onValueChange={setBookingPayment}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(paymentLabels).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="booking-discount">Descuento</Label>
                <Input
                  id="booking-discount"
                  type="number"
                  min="0"
                  max={completingBooking?.service_price || 0}
                  step="0.01"
                  value={bookingDiscount}
                  onChange={(event) =>
                    setBookingDiscount(Number(event.target.value))
                  }
                  required
                />
              </div>
              <div className="sale-total">
                <span>Total a cobrar</span>
                <strong>
                  {money(
                    Math.max(
                      Number(completingBooking?.service_price || 0) -
                        Number(bookingDiscount || 0),
                      0,
                    ),
                  )}
                </strong>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCompletingBooking(null)}
                  disabled={paymentSaving}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={paymentSaving}>
                  {paymentSaving ? "Procesando…" : "Confirmar atención y pago"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog></TabsContent>
<TabsContent value="services" className="admin-tab-panel">
                    <div className="section-toolbar">
                      <div>
                        <h3>Servicios y precios</h3>
                        <p>
                          Los cambios se reflejan inmediatamente en las nuevas
                          reservas.
                        </p>
                      </div>
                      <Button onClick={openNewService}>
                        <Plus />
                        Agregar servicio
                      </Button>
                    </div>
                    <Card className="table-card">
                      <CardContent className="p-0">
                        <div className="table-scroll">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Servicio</TableHead>
                                <TableHead>Duración</TableHead>
                                <TableHead>Precio</TableHead>
                                <TableHead>Estado</TableHead>
                                <TableHead>Acciones</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {adminServices.map((service) => (
                                <TableRow
                                  key={service.id}
                                  className={
                                    !service.active ? "inactive-row" : ""
                                  }
                                >
                                  <TableCell>
                                    <strong>{service.name}</strong>
                                    <small>
                                      {service.description || "Sin descripción"}
                                    </small>
                                  </TableCell>
                                  <TableCell>
                                    {service.duration_minutes} min
                                  </TableCell>
                                  <TableCell>
                                    <strong>
                                      {money(Number(service.price))}
                                    </strong>
                                  </TableCell>
                                  <TableCell>
                                    <span
                                      className={`service-status ${service.active ? "active" : "inactive"}`}
                                    >
                                      {service.active ? "Activo" : "Inactivo"}
                                    </span>
                                  </TableCell>
                                  <TableCell>
                                    <div className="row-actions">
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => openEditService(service)}
                                      >
                                        <Pencil />
                                        Editar
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => toggleService(service)}
                                      >
                                        {service.active
                                          ? "Desactivar"
                                          : "Activar"}
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="destructive"
                                        onClick={() =>
                                          setDeletingService(service)
                                        }
                                      >
                                        <Trash2 />
                                        Borrar
                                      </Button>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </CardContent>
                    </Card>

<Dialog
                  open={serviceDialog}
                  onOpenChange={(open) => {
                    setServiceDialog(open);
                    if (!open) setServiceNameError("");
                  }}
                >
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>
                        {editingService
                          ? "Editar servicio"
                          : "Agregar servicio"}
                      </DialogTitle>
                      <DialogDescription>
                        Configura la información que verá el cliente al
                        reservar.
                      </DialogDescription>
                    </DialogHeader>
                    <form
                      key={editingService?.id || "new-service"}
                      onSubmit={saveService}
                      className="service-form"
                    >
                      <div>
                        <Label htmlFor="service-name">Nombre</Label>
                        <Input
                          id="service-name"
                          name="name"
                          defaultValue={editingService?.name || ""}
                          onChange={() =>
                            serviceNameError && setServiceNameError("")
                          }
                          aria-invalid={Boolean(serviceNameError)}
                          aria-describedby={
                            serviceNameError ? "service-name-error" : undefined
                          }
                          placeholder="Ej. Corte clásico"
                          required
                          minLength={2}
                        />
                        {serviceNameError && (
                          <p
                            id="service-name-error"
                            className="field-error"
                            role="alert"
                          >
                            {serviceNameError}
                          </p>
                        )}
                      </div>
                      <div>
                        <Label htmlFor="service-description">Descripción</Label>
                        <Input
                          id="service-description"
                          name="description"
                          defaultValue={editingService?.description || ""}
                          placeholder="Descripción breve del servicio"
                        />
                      </div>
                      <div className="form-pair">
                        <div>
                          <Label htmlFor="service-duration">
                            Duración en minutos
                          </Label>
                          <Input
                            id="service-duration"
                            name="duration"
                            type="number"
                            min="5"
                            max="720"
                            step="5"
                            defaultValue={
                              editingService?.duration_minutes || 30
                            }
                            required
                          />
                        </div>
                        <div>
                          <Label htmlFor="service-price">
                            Precio en lempiras
                          </Label>
                          <Input
                            id="service-price"
                            name="price"
                            type="number"
                            min="0"
                            step="0.01"
                            defaultValue={editingService?.price ?? 0}
                            required
                          />
                        </div>
                      </div>
                      <DialogFooter>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setServiceDialog(false)}
                        >
                          Cancelar
                        </Button>
                        <Button type="submit" disabled={serviceSaving}>
                          {serviceSaving
                            ? "Guardando…"
                            : editingService
                              ? "Guardar cambios"
                              : "Agregar servicio"}
                        </Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>
<AlertDialog
                  open={Boolean(deletingService)}
                  onOpenChange={(open) => {
                    if (!open && !serviceDeleting) setDeletingService(null);
                  }}
                >
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        ¿Borrar este servicio?
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        Se eliminará “{deletingService?.name}” de la lista. Las
                        reservas anteriores conservarán el nombre y precio
                        histórico del servicio.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel disabled={serviceDeleting}>
                        Cancelar
                      </AlertDialogCancel>
                      <AlertDialogAction
                        variant="destructive"
                        disabled={serviceDeleting}
                        onClick={(event) => {
                          event.preventDefault();
                          void deleteService();
                        }}
                      >
                        {serviceDeleting ? "Borrando…" : "Sí, borrar servicio"}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog></TabsContent>
<TabsContent value="team" className="admin-tab-panel">

                    <div className="section-toolbar">
                      <div>
                        <h3>Barberos y horarios</h3>
                        <p>
                          Administra el equipo y bloquea descansos, permisos o
                          cierres especiales.
                        </p>
                      </div>
                      <div className="agenda-toolbar-actions">
                        <Button variant="outline" onClick={openNewBlock}>
                          <Clock3 />
                          Bloquear horario
                        </Button>
                        <Button onClick={openNewBarber}>
                          <UserPlus />
                          Agregar barbero
                        </Button>
                      </div>
                    </div>
                    <Card className="table-card">
                      <CardHeader>
                        <CardTitle>Equipo</CardTitle>
                        <CardDescription>
                          Los barberos inactivos dejan de aparecer en las nuevas
                          reservas, pero conservan su historial.
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="p-0">
                        <div className="table-scroll">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Barbero</TableHead>
                                <TableHead>Teléfono</TableHead>
                                <TableHead>Color</TableHead>
                                <TableHead>Estado</TableHead>
                                <TableHead>Acciones</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {adminBarbers.length ? (
                                adminBarbers.map((barber) => (
                                  <TableRow
                                    key={barber.id}
                                    className={
                                      !barber.active ? "inactive-row" : ""
                                    }
                                  >
                                    <TableCell>
                                      <strong>{barber.name}</strong>
                                    </TableCell>
                                    <TableCell>{barber.phone || "—"}</TableCell>
                                    <TableCell>
                                      <span className="barber-color">
                                        <i
                                          style={{ background: barber.color }}
                                        />
                                        {barber.color}
                                      </span>
                                    </TableCell>
                                    <TableCell>
                                      <span
                                        className={`service-status ${barber.active ? "active" : "inactive"}`}
                                      >
                                        {barber.active ? "Activo" : "Inactivo"}
                                      </span>
                                    </TableCell>
                                    <TableCell>
                                      <div className="row-actions team-actions">
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() => openEditBarber(barber)}
                                        >
                                          <Pencil />
                                          Editar
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() => toggleBarber(barber)}
                                        >
                                          {barber.active
                                            ? "Desactivar"
                                            : "Activar"}
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="destructive"
                                          onClick={() =>
                                            setDeletingBarber(barber)
                                          }
                                        >
                                          <Trash2 />
                                          Borrar
                                        </Button>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                ))
                              ) : (
                                <TableRow>
                                  <TableCell colSpan={5} className="empty-row">
                                    {teamLoading
                                      ? "Cargando equipo…"
                                      : "Todavía no hay barberos"}
                                  </TableCell>
                                </TableRow>
                              )}
                            </TableBody>
                          </Table>
                        </div>
                      </CardContent>
                    </Card>
<AdminStaffSettings rpc={staffRpc} read={staffRead} barbers={adminBarbers} token={session || undefined}
                      owner={staffProfile?.role === "owner"} />
<Card className="table-card settings-card schedule-card">
                      <CardHeader>
                        <CardTitle>Jornadas semanales</CardTitle>
                        <CardDescription>
                          Define apertura, cierre y descanso habitual de cada
                          día.
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        {businessHours.length ? (
                          <div className="weekly-hours">
                            {businessHours.map((hour) => (
                              <div
                                key={hour.day_of_week}
                                className={`weekly-hour-row ${!hour.is_open ? "closed" : ""}`}
                              >
                                <label className="day-toggle">
                                  <input
                                    type="checkbox"
                                    checked={hour.is_open}
                                    onChange={(event) =>
                                      updateBusinessHour(hour.day_of_week, {
                                        is_open: event.target.checked,
                                      })
                                    }
                                  />
                                  <span>{dayLabels[hour.day_of_week]}</span>
                                  <small>
                                    {hour.is_open ? "Abierto" : "Cerrado"}
                                  </small>
                                </label>
                                <div>
                                  <Label>Apertura</Label>
                                  <Input
                                    type="time"
                                    value={hour.open_time.slice(0, 5)}
                                    disabled={!hour.is_open}
                                    onChange={(event) =>
                                      updateBusinessHour(hour.day_of_week, {
                                        open_time: event.target.value,
                                      })
                                    }
                                  />
                                </div>
                                <div>
                                  <Label>Cierre</Label>
                                  <Input
                                    type="time"
                                    value={hour.close_time.slice(0, 5)}
                                    disabled={!hour.is_open}
                                    onChange={(event) =>
                                      updateBusinessHour(hour.day_of_week, {
                                        close_time: event.target.value,
                                      })
                                    }
                                  />
                                </div>
                                <div>
                                  <Label>Inicio descanso</Label>
                                  <Input
                                    type="time"
                                    value={hour.break_start?.slice(0, 5) || ""}
                                    disabled={!hour.is_open}
                                    onChange={(event) =>
                                      updateBusinessHour(hour.day_of_week, {
                                        break_start: event.target.value || null,
                                      })
                                    }
                                  />
                                </div>
                                <div>
                                  <Label>Fin descanso</Label>
                                  <Input
                                    type="time"
                                    value={hour.break_end?.slice(0, 5) || ""}
                                    disabled={!hour.is_open}
                                    onChange={(event) =>
                                      updateBusinessHour(hour.day_of_week, {
                                        break_end: event.target.value || null,
                                      })
                                    }
                                  />
                                </div>
                              </div>
                            ))}
                            <div className="settings-submit">
                              <Button
                                type="button"
                                onClick={saveBusinessHours}
                                disabled={hoursSaving}
                              >
                                <Clock3 />
                                {hoursSaving
                                  ? "Guardando jornadas…"
                                  : "Guardar jornadas"}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="availability-note">
                            <Clock3 />
                            <span>
                              {settingsLoading
                                ? "Cargando jornadas…"
                                : "No se encontraron jornadas configuradas"}
                            </span>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                    <Card className="table-card schedule-card">
                      <CardHeader>
                        <CardTitle>Horarios bloqueados</CardTitle>
                        <CardDescription>
                          Estos períodos se ocultan automáticamente del
                          formulario de reservas.
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="p-0">
                        <div className="table-scroll">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Fecha</TableHead>
                                <TableHead>Horario</TableHead>
                                <TableHead>Aplicación</TableHead>
                                <TableHead>Motivo</TableHead>
                                <TableHead>Acciones</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {unavailability.length ? (
                                unavailability.map((block) => (
                                  <TableRow key={block.id}>
                                    <TableCell>
                                      <strong>
                                        {readableDate(block.unavailable_date)}
                                      </strong>
                                    </TableCell>
                                    <TableCell>
                                      {block.start_time.slice(0, 5)} –{" "}
                                      {block.end_time.slice(0, 5)}
                                    </TableCell>
                                    <TableCell>
                                      {block.barbers?.name || "Todo el equipo"}
                                    </TableCell>
                                    <TableCell>
                                      {block.reason || "Sin motivo"}
                                    </TableCell>
                                    <TableCell>
                                      <div className="row-actions">
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() => openEditBlock(block)}
                                        >
                                          <Pencil />
                                          Editar
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="destructive"
                                          onClick={() =>
                                            setDeletingBlock(block)
                                          }
                                        >
                                          <Trash2 />
                                          Borrar
                                        </Button>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                ))
                              ) : (
                                <TableRow>
                                  <TableCell colSpan={5} className="empty-row">
                                    {teamLoading
                                      ? "Cargando horarios…"
                                      : "No hay horarios bloqueados"}
                                  </TableCell>
                                </TableRow>
                              )}
                            </TableBody>
                          </Table>
                        </div>
                      </CardContent>
                    </Card>

<Dialog
                  open={barberDialog}
                  onOpenChange={(open) => {
                    if (!barberSaving) setBarberDialog(open);
                  }}
                >
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>
                        {editingBarber ? "Editar barbero" : "Agregar barbero"}
                      </DialogTitle>
                      <DialogDescription>
                        Configura la información que se utilizará en la agenda y
                        las reservas.
                      </DialogDescription>
                    </DialogHeader>
                    <form
                      key={editingBarber?.id || "new-barber"}
                      onSubmit={saveBarber}
                      className="service-form"
                    >
                      <div>
                        <Label htmlFor="barber-name">Nombre</Label>
                        <Input
                          id="barber-name"
                          name="name"
                          defaultValue={editingBarber?.name || ""}
                          placeholder="Ej. Carlos Martínez"
                          minLength={2}
                          required
                        />
                      </div>
                      <div>
                        <Label htmlFor="barber-phone">Teléfono opcional</Label>
                        <Input
                          id="barber-phone"
                          name="phone"
                          type="tel"
                          defaultValue={editingBarber?.phone || ""}
                          placeholder="9999-9999"
                        />
                      </div>
                      <div>
                        <Label htmlFor="barber-color">Color de agenda</Label>
                        <Input
                          id="barber-color"
                          name="color"
                          type="color"
                          defaultValue={editingBarber?.color || "#c9a84c"}
                          className="color-input"
                        />
                      </div>
                      <DialogFooter>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setBarberDialog(false)}
                          disabled={barberSaving}
                        >
                          Cancelar
                        </Button>
                        <Button type="submit" disabled={barberSaving}>
                          {barberSaving
                            ? "Guardando…"
                            : editingBarber
                              ? "Guardar cambios"
                              : "Agregar barbero"}
                        </Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>
<AlertDialog
                  open={Boolean(deletingBarber)}
                  onOpenChange={(open) => {
                    if (!open && !barberDeleting) setDeletingBarber(null);
                  }}
                >
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>¿Borrar este barbero?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Solo podrá borrarse si no tiene citas ni usuarios
                        relacionados. Si ya trabajó en la barbería, conviene
                        desactivarlo para conservar el historial.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel disabled={barberDeleting}>
                        Cancelar
                      </AlertDialogCancel>
                      <AlertDialogAction
                        variant="destructive"
                        disabled={barberDeleting}
                        onClick={(event) => {
                          event.preventDefault();
                          void deleteBarber();
                        }}
                      >
                        {barberDeleting ? "Borrando…" : "Sí, borrar barbero"}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
<Dialog
                  open={blockDialog}
                  onOpenChange={(open) => {
                    if (!blockSaving) setBlockDialog(open);
                  }}
                >
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>
                        {editingBlock
                          ? "Editar horario bloqueado"
                          : "Bloquear horario"}
                      </DialogTitle>
                      <DialogDescription>
                        El período dejará de aparecer como disponible para
                        nuevas reservas.
                      </DialogDescription>
                    </DialogHeader>
                    <form
                      key={editingBlock?.id || "new-block"}
                      onSubmit={saveBlock}
                      className="service-form"
                    >
                      <div>
                        <Label>Aplicar a</Label>
                        <Select
                          value={blockBarberId}
                          onValueChange={setBlockBarberId}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">
                              Todos los barberos
                            </SelectItem>
                            {adminBarbers
                              .filter((barber) => barber.active)
                              .map((barber) => (
                                <SelectItem key={barber.id} value={barber.id}>
                                  {barber.name}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="block-date">Fecha</Label>
                        <Input
                          id="block-date"
                          name="unavailable_date"
                          type="date"
                          min={today()}
                          defaultValue={
                            editingBlock?.unavailable_date || today()
                          }
                          required
                        />
                      </div>
                      <div className="form-pair">
                        <div>
                          <Label htmlFor="block-start">Desde</Label>
                          <Input
                            id="block-start"
                            name="start_time"
                            type="time"
                            step="300"
                            defaultValue={
                              editingBlock?.start_time.slice(0, 5) || "12:00"
                            }
                            required
                          />
                        </div>
                        <div>
                          <Label htmlFor="block-end">Hasta</Label>
                          <Input
                            id="block-end"
                            name="end_time"
                            type="time"
                            step="300"
                            defaultValue={
                              editingBlock?.end_time.slice(0, 5) || "13:00"
                            }
                            required
                          />
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="block-reason">Motivo</Label>
                        <Input
                          id="block-reason"
                          name="reason"
                          defaultValue={editingBlock?.reason || ""}
                          placeholder="Ej. Almuerzo, permiso o cierre especial"
                        />
                      </div>
                      <div className="closure-note">
                        <CalendarDays />
                        <span>
                          Si existen citas dentro del período, deberás
                          reprogramarlas o cancelarlas antes de guardar.
                        </span>
                      </div>
                      <DialogFooter>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setBlockDialog(false)}
                          disabled={blockSaving}
                        >
                          Cancelar
                        </Button>
                        <Button type="submit" disabled={blockSaving}>
                          {blockSaving
                            ? "Validando agenda…"
                            : editingBlock
                              ? "Guardar cambios"
                              : "Bloquear horario"}
                        </Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>
<AlertDialog
                  open={Boolean(deletingBlock)}
                  onOpenChange={(open) => {
                    if (!open && !blockDeleting) setDeletingBlock(null);
                  }}
                >
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>
                        ¿Eliminar este horario bloqueado?
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        El período volverá a mostrarse como disponible para
                        nuevas reservas.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel disabled={blockDeleting}>
                        Cancelar
                      </AlertDialogCancel>
                      <AlertDialogAction
                        variant="destructive"
                        disabled={blockDeleting}
                        onClick={(event) => {
                          event.preventDefault();
                          void deleteBlock();
                        }}
                      >
                        {blockDeleting ? "Eliminando…" : "Sí, eliminar bloqueo"}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog></TabsContent>
<TabsContent value="clients" className="admin-tab-panel"><section
            className="client-module"
            aria-labelledby="client-module-title"
          >
            <div className="section-toolbar client-toolbar">
              <div>
                <p className="eyebrow">Información comercial</p>
                <h3 id="client-module-title">Clientes y estadísticas</h3>
                <p>
                  Las visitas cuentan únicamente cuando una cita se marca como
                  atendida.
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => loadClientStats()}
                disabled={clientLoading}
              >
                {clientLoading ? "Actualizando…" : "Actualizar estadísticas"}
              </Button>
            </div>
            <div className="metric-grid">
              <Card className="metric-card">
                <CardContent>
                  <Users />
                  <span>Clientes registrados</span>
                  <strong>{clientTotals.clients}</strong>
                </CardContent>
              </Card>
              <Card className="metric-card">
                <CardContent>
                  <CalendarDays />
                  <span>Visitas este mes</span>
                  <strong>{clientTotals.visits}</strong>
                </CardContent>
              </Card>
              <Card className="metric-card">
                <CardContent>
                  <BarChart3 />
                  <span>Ingresos este mes</span>
                  <strong>{money(clientTotals.monthRevenue)}</strong>
                </CardContent>
              </Card>
              <Card className="metric-card">
                <CardContent>
                  <BarChart3 />
                  <span>Ingresos históricos</span>
                  <strong>{money(clientTotals.lifetimeRevenue)}</strong>
                </CardContent>
              </Card>
            </div>
            <Card className="table-card client-card">
              <CardHeader>
                <div className="client-card-head">
                  <div>
                    <CardTitle>Directorio de clientes</CardTitle>
                    <CardDescription>
                      Busca por nombre o teléfono y consulta su historial.
                    </CardDescription>
                  </div>
                  <div className="search-field">
                    <Search />
                    <Input
                      value={clientSearch}
                      onChange={(event) => setClientSearch(event.target.value)}
                      placeholder="Buscar cliente…"
                      aria-label="Buscar cliente por nombre o teléfono"
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="table-scroll">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Cliente</TableHead>
                        <TableHead>Visitas del mes</TableHead>
                        <TableHead>Visitas totales</TableHead>
                        <TableHead>Última visita</TableHead>
                        <TableHead>Ingresos</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredClients.length ? (
                        filteredClients.map((client) => (
                          <TableRow key={client.id}>
                            <TableCell>
                              <strong>{client.name}</strong>
                              <small>{client.phone}</small>
                            </TableCell>
                            <TableCell>
                              <strong>{client.visits_current_month}</strong>
                            </TableCell>
                            <TableCell>{client.total_visits}</TableCell>
                            <TableCell>
                              {readableDate(client.last_visit)}
                            </TableCell>
                            <TableCell>
                              <strong>
                                {money(Number(client.lifetime_revenue))}
                              </strong>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={5} className="empty-row">
                            {clientLoading
                              ? "Cargando clientes…"
                              : clientSearch
                                ? "No hay clientes que coincidan con la búsqueda"
                                : "Todavía no hay clientes registrados"}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
            <Card className="table-card monthly-card">
              <CardHeader>
                <CardTitle>Resumen mensual</CardTitle>
                <CardDescription>
                  Servicios atendidos, descuentos e ingresos netos de los
                  últimos 12 meses.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="table-scroll">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Mes</TableHead>
                        <TableHead>Servicios atendidos</TableHead>
                        <TableHead>Ingresos brutos</TableHead>
                        <TableHead>Descuentos</TableHead>
                        <TableHead>Ingresos netos</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {monthlyIncome.length ? (
                        monthlyIncome.map((item) => (
                          <TableRow key={item.month}>
                            <TableCell>
                              <strong className="month-label">
                                {readableMonth(item.month)}
                              </strong>
                            </TableCell>
                            <TableCell>{item.attended_services}</TableCell>
                            <TableCell>
                              {money(Number(item.gross_services))}
                            </TableCell>
                            <TableCell>
                              {money(Number(item.discounts))}
                            </TableCell>
                            <TableCell>
                              <strong>
                                {money(Number(item.net_services))}
                              </strong>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={5} className="empty-row">
                            {clientLoading
                              ? "Calculando estadísticas…"
                              : "Marca una cita como atendida para generar el primer resumen"}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </section></TabsContent>
<TabsContent value="products" className="admin-tab-panel"><section
            className="client-module commerce-module"
            aria-labelledby="commerce-module-title"
          >
            <div className="section-toolbar client-toolbar">
              <div>
                <p className="eyebrow">Control de inventario</p>
                <h3 id="commerce-module-title">Productos y ventas</h3>
                <p>
                  Administra existencias y registra cada venta con descuento
                  automático del inventario.
                </p>
              </div>
              <div className="commerce-toolbar-actions">
                <Button
                  variant="outline"
                  onClick={() => loadCommerce()}
                  disabled={commerceLoading}
                >
                  {commerceLoading ? "Actualizando…" : "Actualizar"}
                </Button>
                <Button onClick={openNewProduct}>
                  <Plus />
                  Agregar producto
                </Button>
              </div>
            </div>
            {adminSaleError && <p className="staff-error" role="alert">{adminSaleError}</p>}
            {adminSaleReceipt && <p className="staff-success" role="status">{adminSaleReceipt}</p>}
            {pendingAdminSale && <div className="staff-warning" role="status">
              <strong>Venta pendiente de confirmación</strong>
              <p>{pendingAdminSale.productName} · {pendingAdminSale.payload.p_quantity} unidad(es) · {paymentLabels[pendingAdminSale.payload.p_payment_method]}.</p>
              <p>La conexión pudo interrumpirse después de guardar la venta. Comprueba esta operación antes de iniciar otra; se conservará el mismo identificador.</p>
              <Button onClick={() => processAdminSale()} disabled={saleSaving || !adminSaleReady}>
                {saleSaving ? "Comprobando…" : "Comprobar y reintentar venta"}
              </Button>
            </div>}
            <div className="metric-grid">
              <Card className="metric-card">
                <CardContent>
                  <Package />
                  <span>Productos activos</span>
                  <strong>{commerceTotals.active}</strong>
                </CardContent>
              </Card>
              <Card className="metric-card">
                <CardContent>
                  <Package />
                  <span>Unidades disponibles</span>
                  <strong>{commerceTotals.units}</strong>
                </CardContent>
              </Card>
              <Card
                className={`metric-card ${commerceTotals.low ? "warning-card" : ""}`}
              >
                <CardContent>
                  <Package />
                  <span>Existencias bajas</span>
                  <strong>{commerceTotals.low}</strong>
                </CardContent>
              </Card>
              <Card className="metric-card">
                <CardContent>
                  <ShoppingCart />
                  <span>Ventas de hoy</span>
                  <strong>{commerceLoading ? "Consultando…" : commerceTotals.today === null ? "No disponible" : money(commerceTotals.today)}</strong>
                </CardContent>
              </Card>
            </div>
            <Card className="table-card">
              <CardHeader>
                <CardTitle>Inventario</CardTitle>
                <CardDescription>
                  El costo es privado; el precio de venta se guarda
                  históricamente en cada movimiento.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="table-scroll">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Producto</TableHead>
                        <TableHead>Costo</TableHead>
                        <TableHead>Precio de venta</TableHead>
                        <TableHead>Existencias</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead>Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {products.length ? (
                        products.map((product) => (
                          <TableRow
                            key={product.id}
                            className={!product.active ? "inactive-row" : ""}
                          >
                            <TableCell>
                              <strong>{product.name}</strong>
                            </TableCell>
                            <TableCell>{money(Number(product.cost))}</TableCell>
                            <TableCell>
                              <strong>
                                {money(Number(product.sale_price))}
                              </strong>
                            </TableCell>
                            <TableCell>
                              <span
                                className={`stock-badge ${product.stock <= 3 ? "low" : ""}`}
                              >
                                {product.stock}
                              </span>
                            </TableCell>
                            <TableCell>
                              <span
                                className={`service-status ${product.active ? "active" : "inactive"}`}
                              >
                                {product.active ? "Activo" : "Inactivo"}
                              </span>
                            </TableCell>
                            <TableCell>
                              <div className="row-actions commerce-actions">
                                <Button
                                  size="sm"
                                  disabled={
                                    !product.active || product.stock < 1 || saleSaving || !adminSaleReady || Boolean(pendingAdminSale)
                                  }
                                  onClick={() => openSale(product)}
                                >
                                  <ShoppingCart />
                                  Vender
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openEditProduct(product)}
                                >
                                  <Pencil />
                                  Editar
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => toggleProduct(product)}
                                >
                                  {product.active ? "Desactivar" : "Activar"}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => setDeletingProduct(product)}
                                >
                                  <Trash2 />
                                  Borrar
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={6} className="empty-row">
                            {commerceLoading
                              ? "Cargando inventario…"
                              : "Todavía no hay productos"}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
            <Card className="table-card">
              <CardHeader>
                <CardTitle>Ventas recientes</CardTitle>
                <CardDescription>
                  Últimos 100 movimientos registrados.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="table-scroll">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Fecha</TableHead>
                        <TableHead>Producto</TableHead>
                        <TableHead>Venta realizada por</TableHead>
                        <TableHead>Comisión</TableHead>
                        <TableHead>Cantidad</TableHead>
                        <TableHead>Precio unitario</TableHead>
                        <TableHead>Método</TableHead>
                        <TableHead>Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sales.length ? (
                        sales.map((sale) => (
                          <TableRow key={sale.id}>
                            <TableCell>
                              {readableDateTime(sale.sold_at)}
                            </TableCell>
                            <TableCell>
                              <strong>{sale.product_name}</strong>
                            </TableCell>
                            <TableCell>{sale.sold_by_name || "Sin responsable histórico"}</TableCell>
                            <TableCell>{sale.commission_rate == null ? "Sin comisión histórica" :
                              <><strong>{money(Number(sale.commission_amount || 0))}</strong><small>{Number(sale.commission_rate)} %</small></>}</TableCell>
                            <TableCell>{sale.quantity}</TableCell>
                            <TableCell>
                              {money(Number(sale.unit_price))}
                            </TableCell>
                            <TableCell>
                              {paymentLabels[sale.payment_method] ||
                                sale.payment_method}
                            </TableCell>
                            <TableCell>
                              <strong>{money(Number(sale.total))}</strong>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={8} className="empty-row">
                            {commerceLoading
                              ? "Cargando ventas…"
                              : "Todavía no hay ventas registradas"}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
            <Dialog
              open={productDialog}
              onOpenChange={(open) => {
                setProductDialog(open);
                if (!open) setProductNameError("");
              }}
            >
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>
                    {editingProduct ? "Editar producto" : "Agregar producto"}
                  </DialogTitle>
                  <DialogDescription>
                    Configura precios y existencias disponibles.
                  </DialogDescription>
                </DialogHeader>
                <form
                  key={editingProduct?.id || "new-product"}
                  onSubmit={saveProduct}
                  className="service-form"
                >
                  <div>
                    <Label htmlFor="product-name">Nombre</Label>
                    <Input
                      id="product-name"
                      name="name"
                      defaultValue={editingProduct?.name || ""}
                      onChange={() =>
                        productNameError && setProductNameError("")
                      }
                      aria-invalid={Boolean(productNameError)}
                      aria-describedby={
                        productNameError ? "product-name-error" : undefined
                      }
                      placeholder="Ej. Cera para cabello"
                      required
                      minLength={2}
                    />
                    {productNameError && (
                      <p
                        id="product-name-error"
                        className="field-error"
                        role="alert"
                      >
                        {productNameError}
                      </p>
                    )}
                  </div>
                  <div className="form-pair">
                    <div>
                      <Label htmlFor="product-cost">Costo</Label>
                      <Input
                        id="product-cost"
                        name="cost"
                        type="number"
                        min="0"
                        step="0.01"
                        defaultValue={editingProduct?.cost ?? 0}
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="product-price">Precio de venta</Label>
                      <Input
                        id="product-price"
                        name="sale_price"
                        type="number"
                        min="0"
                        step="0.01"
                        defaultValue={editingProduct?.sale_price ?? 0}
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="product-stock">Existencias</Label>
                    <Input
                      id="product-stock"
                      name="stock"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={editingProduct?.stock ?? 0}
                      required
                    />
                  </div>
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setProductDialog(false)}
                    >
                      Cancelar
                    </Button>
                    <Button type="submit" disabled={productSaving}>
                      {productSaving
                        ? "Guardando…"
                        : editingProduct
                          ? "Guardar cambios"
                          : "Agregar producto"}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
            <Dialog
              open={Boolean(sellingProduct)}
              onOpenChange={(open) => {
                if (!open && !saleSaving) setSellingProduct(null);
              }}
            >
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Registrar venta</DialogTitle>
                  <DialogDescription>
                    {sellingProduct?.name} ·{" "}
                    {sellingProduct
                      ? money(Number(sellingProduct.sale_price))
                      : ""}{" "}
                    por unidad · {sellingProduct?.stock ?? 0} disponibles.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={registerSale} className="service-form">
                  <div>
                    <Label htmlFor="sale-quantity">Cantidad</Label>
                    <Input
                      id="sale-quantity"
                      type="number"
                      min="1"
                      disabled={saleSaving}
                      max={sellingProduct?.stock || 1}
                      step="1"
                      value={saleQuantity}
                      onChange={(event) =>
                        setSaleQuantity(Number(event.target.value))
                      }
                      required
                    />
                  </div>
                  <div>
                    <Label>Método de pago</Label>
                    <Select value={salePayment} onValueChange={setSalePayment} disabled={saleSaving}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(paymentLabels).map(([value, label]) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="sale-total">
                    <span>Total de la venta</span>
                    <strong>
                      {money(
                        Number(sellingProduct?.sale_price || 0) * saleQuantity,
                      )}
                    </strong>
                  </div>
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setSellingProduct(null)}
                      disabled={saleSaving}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      disabled={saleSaving || !adminSaleReady || Boolean(pendingAdminSale) || !sellingProduct?.stock}
                    >
                      {saleSaving ? "Registrando…" : "Confirmar venta"}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
            <AlertDialog
              open={Boolean(deletingProduct)}
              onOpenChange={(open) => {
                if (!open && !productDeleting) setDeletingProduct(null);
              }}
            >
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Borrar este producto?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Se eliminará “{deletingProduct?.name}” del inventario. Las
                    ventas anteriores conservarán el nombre, cantidad y precio
                    histórico.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={productDeleting}>
                    Cancelar
                  </AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    disabled={productDeleting}
                    onClick={(event) => {
                      event.preventDefault();
                      void deleteProduct();
                    }}
                  >
                    {productDeleting ? "Borrando…" : "Sí, borrar producto"}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </section></TabsContent>
<TabsContent value="closures" className="admin-tab-panel"><section
            className="client-module commerce-module closure-module"
            aria-labelledby="closure-module-title"
          >
            <div className="section-toolbar client-toolbar">
              <div>
                <p className="eyebrow">Control de caja</p>
                <h3 id="closure-module-title">Caja y cierres diarios</h3>
                <p>
                  Consolida servicios, productos, descuentos y métodos de pago
                  de cada jornada.
                </p>
              </div>
              <div className="commerce-toolbar-actions">
                <Button
                  variant="outline"
                  onClick={() => loadClosures()}
                  disabled={closureLoading}
                >
                  {closureLoading ? "Actualizando…" : "Actualizar"}
                </Button>
                <Button onClick={openClosure}>
                  <WalletCards />
                  Realizar cierre
                </Button>
              </div>
            </div>
            <div className="metric-grid">
              <Card className="metric-card">
                <CardContent>
                  <CalendarDays />
                  <span>Cierres guardados</span>
                  <strong>{closures.length}</strong>
                </CardContent>
              </Card>
              <Card className="metric-card">
                <CardContent>
                  <Scissors />
                  <span>Servicios último cierre</span>
                  <strong>
                    {money(Number(closures[0]?.services_total || 0))}
                  </strong>
                </CardContent>
              </Card>
              <Card className="metric-card">
                <CardContent>
                  <Package />
                  <span>Productos último cierre</span>
                  <strong>
                    {money(Number(closures[0]?.products_total || 0))}
                  </strong>
                </CardContent>
              </Card>
              <Card className="metric-card closure-total-card">
                <CardContent>
                  <WalletCards />
                  <span>Total último cierre</span>
                  <strong>
                    {money(Number(closures[0]?.grand_total || 0))}
                  </strong>
                </CardContent>
              </Card>
            </div>
            <Card className="table-card">
              <CardHeader>
                <CardTitle>Historial de cierres</CardTitle>
                <CardDescription>
                  Cada fecha puede recalcularse si se corrige una cita o se
                  registra una venta tardía.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="table-scroll">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Fecha</TableHead>
                        <TableHead>Servicios</TableHead>
                        <TableHead>Productos</TableHead>
                        <TableHead>Descuentos</TableHead>
                        <TableHead>Efectivo</TableHead>
                        <TableHead>Transferencias</TableHead>
                        <TableHead>Tarjetas</TableHead>
                        <TableHead>Otros</TableHead>
                        <TableHead>Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {closures.length ? (
                        closures.map((closure) => (
                          <TableRow key={closure.id}>
                            <TableCell>
                              <strong>
                                {readableDate(closure.closure_date)}
                              </strong>
                              <small>
                                {closure.reservations_count} reservas ·{" "}
                                {closure.walkins_count} presenciales
                              </small>
                            </TableCell>
                            <TableCell>
                              {money(Number(closure.services_total))}
                            </TableCell>
                            <TableCell>
                              {money(Number(closure.products_total))}
                            </TableCell>
                            <TableCell>
                              {money(Number(closure.discounts_total))}
                            </TableCell>
                            <TableCell>
                              {money(Number(closure.cash_total))}
                            </TableCell>
                            <TableCell>
                              {money(Number(closure.transfer_total))}
                            </TableCell>
                            <TableCell>
                              {money(Number(closure.card_total))}
                            </TableCell>
                            <TableCell>
                              {money(Number(closure.other_total))}
                            </TableCell>
                            <TableCell>
                              <strong>
                                {money(Number(closure.grand_total))}
                              </strong>
                              <small>
                                {readableDateTime(closure.closed_at)}
                              </small>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={9} className="empty-row">
                            {closureLoading
                              ? "Cargando cierres…"
                              : "Todavía no se ha realizado ningún cierre"}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
            <Dialog
              open={closureDialog}
              onOpenChange={(open) => {
                if (!closureSaving) setClosureDialog(open);
              }}
            >
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Realizar cierre diario</DialogTitle>
                  <DialogDescription>
                    El sistema calculará automáticamente todos los ingresos y
                    actualizará el cierre si la fecha ya existe.
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={closeDay} className="service-form">
                  <div>
                    <Label htmlFor="closure-date">Fecha del cierre</Label>
                    <Input
                      id="closure-date"
                      type="date"
                      max={today()}
                      value={closureDate}
                      onChange={(event) => setClosureDate(event.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="closure-notes">Notas opcionales</Label>
                    <Input
                      id="closure-notes"
                      name="notes"
                      placeholder="Ej. Diferencia de caja, depósito pendiente…"
                    />
                  </div>
                  <div className="closure-note">
                    <WalletCards />
                    <span>
                      Solo se incluyen citas atendidas y ventas registradas en
                      la fecha seleccionada.
                    </span>
                  </div>
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setClosureDialog(false)}
                      disabled={closureSaving}
                    >
                      Cancelar
                    </Button>
                    <Button type="submit" disabled={closureSaving}>
                      {closureSaving ? "Calculando…" : "Guardar cierre"}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </section></TabsContent>
<TabsContent value="reports" className="admin-tab-panel"><section
            className="client-module commerce-module report-module"
            aria-labelledby="report-module-title"
          >
            <div className="section-toolbar client-toolbar report-toolbar">
              <div>
                <p className="eyebrow">Análisis del negocio</p>
                <h3 id="report-module-title">Reportes por período</h3>
                <p>
                  Compara ingresos, clientes, servicios, productos y desempeño
                  del equipo.
                </p>
              </div>
              <div className="report-presets">
                <Button
                  variant="outline"
                  onClick={() =>
                    selectReportPeriod(lastSevenDaysStart(), today())
                  }
                  disabled={reportLoading}
                >
                  Últimos 7 días
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    selectReportPeriod(currentMonthStart(), today())
                  }
                  disabled={reportLoading}
                >
                  Este mes
                </Button>
              </div>
            </div>
            <Card className="report-filter-card">
              <CardContent>
                <div>
                  <Label htmlFor="report-start">Desde</Label>
                  <Input
                    id="report-start"
                    type="date"
                    value={reportStart}
                    max={reportEnd}
                    onChange={(event) => { invalidateReport(); setReportStart(event.target.value); }}
                  />
                </div>
                <div>
                  <Label htmlFor="report-end">Hasta</Label>
                  <Input
                    id="report-end"
                    type="date"
                    value={reportEnd}
                    min={reportStart}
                    max={today()}
                    onChange={(event) => { invalidateReport(); setReportEnd(event.target.value); }}
                  />
                </div>
                <Button
                  onClick={() => loadReports()}
                  disabled={reportLoading}
                >
                  <BarChart3 />
                  {reportLoading ? "Calculando…" : "Generar reporte"}
                </Button>
              </CardContent>
            </Card>
            {reportError && <p className="staff-error" role="alert">{reportError} Vuelve a generar el reporte.</p>}
            {!reportSummary && !reportError && <p className="staff-notice" role="status">{reportLoading ? "Calculando el período seleccionado…" : "Genera el reporte para consultar este período."}</p>}
            {reportSummary && !reportLoading && <>
            <p className="staff-help">Período consultado: {readableDate(reportStart)} — {readableDate(reportEnd)}. Servicios por fecha de la cita; productos por fecha de venta.</p>
            <div className="metric-grid report-metrics">
              <Card className="metric-card report-total-card">
                <CardContent>
                  <WalletCards />
                  <span>Ingresos totales</span>
                  <strong>
                    {money(Number(reportSummary?.grand_total || 0))}
                  </strong>
                </CardContent>
              </Card>
              <Card className="metric-card">
                <CardContent>
                  <Scissors />
                  <span>Servicios</span>
                  <strong>
                    {money(Number(reportSummary?.services_net || 0))}
                  </strong>
                </CardContent>
              </Card>
              <Card className="metric-card">
                <CardContent>
                  <Package />
                  <span>Productos</span>
                  <strong>
                    {money(Number(reportSummary?.products_total || 0))}
                  </strong>
                </CardContent>
              </Card>
              <Card className="metric-card">
                <CardContent>
                  <Users />
                  <span>Clientes únicos</span>
                  <strong>{Number(reportSummary?.unique_clients || 0)}</strong>
                </CardContent>
              </Card>
              <Card className="metric-card">
                <CardContent>
                  <CalendarDays />
                  <span>Servicios atendidos</span>
                  <strong>
                    {Number(reportSummary?.attended_services_count || 0)}
                  </strong>
                </CardContent>
              </Card>
              <Card className="metric-card">
                <CardContent>
                  <BarChart3 />
                  <span>Descuentos</span>
                  <strong>
                    {money(Number(reportSummary?.discounts_total || 0))}
                  </strong>
                </CardContent>
              </Card>
            </div>
            <Card className="report-chart-card">
              <CardHeader>
                <CardTitle>Ingresos diarios</CardTitle>
                <CardDescription>
                  Total de servicios y productos por cada día del período.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {dailyReport.some((item) => Number(item.grand_total) > 0) ? (
                  <div className="daily-bars">
                    {dailyReport.map((item) => (
                      <div className="daily-bar-row" key={item.report_date}>
                        <span>{readableDate(item.report_date)}</span>
                        <div className="bar-track">
                          <i
                            style={{
                              width: `${Math.max(
                                2,
                                (Number(item.grand_total || 0) /
                                  reportMaximum) *
                                  100,
                              )}%`,
                            }}
                          />
                        </div>
                        <strong>{money(Number(item.grand_total))}</strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="report-empty">
                    {reportLoading
                      ? "Calculando ingresos…"
                      : "No hay ingresos registrados en este período"}
                  </p>
                )}
              </CardContent>
            </Card>
            <div className="report-table-grid">
              <Card className="table-card">
                <CardHeader>
                  <CardTitle>Métodos de pago</CardTitle>
                  <CardDescription>Distribución de todos los cobros.</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableBody>
                      {[
                        ["Efectivo", reportSummary?.cash_total],
                        ["Transferencias", reportSummary?.transfer_total],
                        ["Tarjetas", reportSummary?.card_total],
                        ["Otros", reportSummary?.other_total],
                      ].map(([label, value]) => (
                        <TableRow key={String(label)}>
                          <TableCell>{label}</TableCell>
                          <TableCell className="report-money">
                            {money(Number(value || 0))}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
              <Card className="table-card">
                <CardHeader>
                  <CardTitle>Origen de clientes</CardTitle>
                  <CardDescription>Reservas y atenciones presenciales.</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableBody>
                      <TableRow>
                        <TableCell>Con reserva</TableCell>
                        <TableCell className="report-money">
                          {Number(reportSummary?.reservations_count || 0)}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell>Presenciales</TableCell>
                        <TableCell className="report-money">
                          {Number(reportSummary?.walkins_count || 0)}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
            <Card className="table-card">
              <CardHeader>
                <CardTitle>Servicios realizados</CardTitle>
                <CardDescription>
                  Cantidad, ingreso y promedio cobrado por servicio.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="table-scroll">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Servicio</TableHead>
                        <TableHead>Cantidad</TableHead>
                        <TableHead>Ingreso</TableHead>
                        <TableHead>Promedio</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {serviceReport.length ? (
                        serviceReport.map((item) => (
                          <TableRow key={item.service_name}>
                            <TableCell>
                              <strong>{item.service_name}</strong>
                            </TableCell>
                            <TableCell>{Number(item.services_count)}</TableCell>
                            <TableCell>{money(Number(item.revenue))}</TableCell>
                            <TableCell>
                              {money(Number(item.average_ticket))}
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={4} className="empty-row">
                            Sin servicios atendidos en el período
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
            <div className="report-table-grid">
              <Card className="table-card">
                <CardHeader>
                  <CardTitle>Rendimiento por barbero</CardTitle>
                  <CardDescription>Servicios e ingresos registrados.</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Barbero</TableHead>
                        <TableHead>Servicios</TableHead>
                        <TableHead>Ingresos</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {barberReport.length ? (
                        barberReport.map((item) => (
                          <TableRow key={item.barber_id}>
                            <TableCell><strong>{item.barber_name}</strong></TableCell>
                            <TableCell>{Number(item.services_count)}</TableCell>
                            <TableCell>{money(Number(item.revenue))}</TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={3} className="empty-row">
                            Sin datos de barberos
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
              <Card className="table-card">
                <CardHeader>
                  <CardTitle>Productos vendidos</CardTitle>
                  <CardDescription>Unidades e ingresos por producto.</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Producto</TableHead>
                        <TableHead>Unidades</TableHead>
                        <TableHead>Ingresos</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {productReport.length ? (
                        productReport.map((item) => (
                          <TableRow key={item.product_name}>
                            <TableCell><strong>{item.product_name}</strong></TableCell>
                            <TableCell>{Number(item.units_sold)}</TableCell>
                            <TableCell>{money(Number(item.revenue))}</TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={3} className="empty-row">
                            Sin productos vendidos
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
            </>}
          </section></TabsContent>
<TabsContent value="settings" className="admin-tab-panel">
                    <div className="section-toolbar">
                      <div>
                        <h3>Configuración del negocio</h3>
                        <p>
                          Personaliza la información pública y las preferencias de
                          reserva.
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        onClick={() => loadBusinessSettings()}
                        disabled={settingsLoading}
                      >
                        {settingsLoading ? "Actualizando…" : "Actualizar"}
                      </Button>
                    </div>
                    <Card className="table-card settings-card">
                      <CardHeader>
                        <CardTitle>Información de la barbería</CardTitle>
                        <CardDescription>
                          El nombre, logo, aviso y tolerancia se mostrarán a los
                          clientes.
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <form
                          key={`${shopSettings.shop_name}-${shopSettings.slot_step}`}
                          onSubmit={saveBusinessSettings}
                          className="settings-form"
                        >
                          <div className="form-pair">
                            <div>
                              <Label htmlFor="shop-name">
                                Nombre del negocio
                              </Label>
                              <Input
                                id="shop-name"
                                name="shop_name"
                                defaultValue={shopSettings.shop_name}
                                minLength={2}
                                required
                              />
                            </div>
                            <div>
                              <Label htmlFor="business-phone">Teléfono</Label>
                              <Input
                                id="business-phone"
                                name="business_phone"
                                type="tel"
                                defaultValue={shopSettings.phone || ""}
                                placeholder="9999-9999"
                              />
                            </div>
                          </div>
                          <div className="form-pair">
                            <div>
                              <Label htmlFor="business-whatsapp">
                                WhatsApp
                              </Label>
                              <Input
                                id="business-whatsapp"
                                name="business_whatsapp"
                                type="tel"
                                defaultValue={shopSettings.whatsapp || ""}
                                placeholder="50499999999"
                              />
                            </div>
                            <div>
                              <Label htmlFor="business-address">
                                Dirección
                              </Label>
                              <Input
                                id="business-address"
                                name="address"
                                defaultValue={shopSettings.address || ""}
                                placeholder="Barrio, ciudad o referencia"
                              />
                            </div>
                          </div>
                          <input type="hidden" name="logo_url" value={shopSettings.logo_url || ""} readOnly />
                          <div className="branding-upload-grid">
                            <div className="branding-upload-card">
                              <div className="branding-preview logo-preview">
                                {shopSettings.logo_url ? <img src={shopSettings.logo_url} alt="Vista previa del logo" /> : <Scissors />}
                              </div>
                              <div>
                                <strong>Logo de la barbería</strong>
                                <p>Se mostrará junto al nombre del negocio.</p>
                              </div>
                              <Label className="branding-upload-button" htmlFor="logo-upload">
                                <ImageUp /> {brandingUpload === "logo" ? "Subiendo…" : shopSettings.logo_url ? "Cambiar logo" : "Subir logo"}
                              </Label>
                              <Input
                                id="logo-upload"
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/avif"
                                disabled={brandingUpload !== null}
                                onChange={(event) => void uploadBrandImage("logo", event)}
                                className="branding-file-input"
                              />
                            </div>
                            <div className="branding-upload-card">
                              <div className="branding-preview cover-preview">
                                {shopSettings.cover_url ? <img src={shopSettings.cover_url} alt="Vista previa de la portada" /> : <ImageUp />}
                              </div>
                              <div>
                                <strong>Portada principal</strong>
                                <p>Se verá detrás del encabezado de reservas.</p>
                              </div>
                              <Label className="branding-upload-button" htmlFor="cover-upload">
                                <ImageUp /> {brandingUpload === "cover" ? "Subiendo…" : shopSettings.cover_url ? "Cambiar portada" : "Subir portada"}
                              </Label>
                              <Input
                                id="cover-upload"
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/avif"
                                disabled={brandingUpload !== null}
                                onChange={(event) => void uploadBrandImage("cover", event)}
                                className="branding-file-input"
                              />
                            </div>
                          </div>
                          <div className="settings-color-grid">
                            <div>
                              <Label htmlFor="primary-color">
                                Color principal
                              </Label>
                              <Input
                                id="primary-color"
                                name="primary_color"
                                type="color"
                                defaultValue={shopSettings.primary_color}
                                className="color-input"
                              />
                            </div>
                            <div>
                              <Label htmlFor="accent-color">
                                Color de acento
                              </Label>
                              <Input
                                id="accent-color"
                                name="accent_color"
                                type="color"
                                defaultValue={shopSettings.accent_color}
                                className="color-input"
                              />
                            </div>
                            <div>
                              <Label htmlFor="grace-minutes">
                                Tolerancia en minutos
                              </Label>
                              <Input
                                id="grace-minutes"
                                name="grace_minutes"
                                type="number"
                                min="0"
                                max="120"
                                defaultValue={shopSettings.grace_minutes}
                                required
                              />
                            </div>
                            <div>
                              <Label htmlFor="slot-step">
                                Intervalo de reservas
                              </Label>
                              <Select
                                name="slot_step"
                                defaultValue={String(shopSettings.slot_step)}
                              >
                                <SelectTrigger
                                  id="slot-step"
                                  className="w-full"
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="10">10 minutos</SelectItem>
                                  <SelectItem value="15">15 minutos</SelectItem>
                                  <SelectItem value="20">20 minutos</SelectItem>
                                  <SelectItem value="30">30 minutos</SelectItem>
                                  <SelectItem value="60">60 minutos</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div>
                            <Label htmlFor="booking-notice">
                              Aviso para los clientes
                            </Label>
                            <Input
                              id="booking-notice"
                              name="booking_notice"
                              defaultValue={shopSettings.booking_notice || ""}
                              placeholder="Ej. Llega cinco minutos antes de tu cita"
                            />
                          </div>
                          <div className="settings-submit">
                            <Button type="submit" disabled={settingsSaving}>
                              <Settings />
                              {settingsSaving
                                ? "Guardando…"
                                : "Guardar información"}
                            </Button>
                          </div>
                        </form>
                      </CardContent>
                    </Card>

                  </TabsContent>
</Tabs>








              </div>
            ) : <p className="staff-notice">Esta cuenta no tiene acceso administrativo.</p>}
          </section>}
          {module === "barber" && <section aria-label="Panel del barbero">
            {!session ? <StaffLogin kind="barber" onSubmit={login} loading={loginLoading} error={loginError} /> :
              staffProfile?.role === "barber" ? <BarberPanel key={staffProfile.user_id} profile={staffProfile} rpc={staffRpc} /> :
              <p className="staff-notice">Usa una cuenta de barbero para entrar a este módulo.</p>}
          </section>}
        {module === "booking" && (shopSettings.address || shopSettings.whatsapp) && <aside className="public-contact-strip" aria-label="Contacto y ubicación">
          {shopSettings.address && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shopSettings.address)}`} target="_blank" rel="noreferrer"><MapPin /><span><small>Ubicación</small>{shopSettings.address}</span></a>}
          {shopSettings.whatsapp && <a href={`https://wa.me/${shopSettings.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer"><MessageCircle /><span><small>¿Necesitas ayuda?</small>Escríbenos por WhatsApp</span></a>}
        </aside>}
      </section>
      {module === "booking" && <nav className="staff-entry-links" aria-label="Acceso del personal">
        <a href="/barbero">Acceso de barberos</a>
        <a href="/administracion">Acceso administrativo</a>
      </nav>}
      <footer>
        <span>
          {shopSettings.shop_name} · Reservas seguras · Honduras · Versión {appMetadata.version}
        </span>
        <strong>Ingeniero Owenn Chavarria</strong>
      </footer>
    </main>
  );
}
