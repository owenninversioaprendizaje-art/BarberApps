// Device-local recovery only. Supabase remains the authoritative sales ledger.
export type AdminSalePayload = {
  p_product_id: string; p_quantity: number; p_payment_method: string; p_request_id: string;
};
export type PendingAdminSale = { payload: AdminSalePayload; productName: string };
export type AdminSaleResult = { sale_id: string; sale_total: number | string };
type StoragePort = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type SaleDraft = Omit<AdminSalePayload, "p_request_id"> & { productName: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const methods = ["efectivo", "transferencia", "tarjeta", "otro"];

export const adminSaleKey = (userId: string) => `admin-sale-retry:v1:${userId}`;

export function readAdminSale(storage: StoragePort, key: string): PendingAdminSale | null {
  const raw = storage.getItem(key);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as PendingAdminSale;
    const p = value?.payload;
    if (!p || !uuid.test(p.p_request_id) || !uuid.test(p.p_product_id) ||
        !Number.isSafeInteger(p.p_quantity) || p.p_quantity < 1 || !methods.includes(p.p_payment_method) ||
        typeof value.productName !== "string") throw new Error();
    return value;
  } catch {
    throw new Error("No se pudo leer la venta pendiente. Revisa el registro de ventas con soporte antes de continuar.");
  }
}

export async function withAdminSaleLock<T>(locks: LockManager | undefined, key: string, run: () => Promise<T>): Promise<T> {
  if (!locks) throw new Error("Este navegador no permite proteger el envío entre pestañas. Abre la aplicación en un navegador actualizado.");
  return locks.request(key, { ifAvailable: true }, async lock => {
    if (!lock) throw new Error("Hay una venta procesándose en otra pestaña. Espera a que termine.");
    return run();
  });
}

// Call under withAdminSaleLock. A new draft never silently replaces an unresolved sale.
export async function commitAdminSale(options: {
  storage: StoragePort; key: string; draft?: SaleDraft; makeId: () => string;
  lookup: (payload: AdminSalePayload) => Promise<AdminSaleResult | null>;
  send: (payload: AdminSalePayload) => Promise<AdminSaleResult[]>;
}): Promise<AdminSaleResult> {
  const { storage, key, draft, makeId, lookup, send } = options;
  const previous = readAdminSale(storage, key);
  if (previous && draft) throw new Error("Hay una venta pendiente. Compruébala antes de iniciar otra.");
  if (!previous && !draft) throw new Error("La venta pendiente ya fue resuelta en otra pestaña. Actualiza el historial.");
  const pending: PendingAdminSale = previous || {
    productName: draft!.productName,
    payload: { p_product_id: draft!.p_product_id, p_quantity: draft!.p_quantity,
      p_payment_method: draft!.p_payment_method, p_request_id: makeId() },
  };
  // If persistence fails, no request is sent.
  storage.setItem(key, JSON.stringify(pending));
  let result: AdminSaleResult;
  try {
    const existing = previous ? await lookup(pending.payload) : null;
    result = existing || (await send(pending.payload))[0];
    if (!result?.sale_id || !uuid.test(result.sale_id) || result.sale_total == null ||
        !Number.isFinite(Number(result.sale_total)) || Number(result.sale_total) < 0)
      throw new Error("No se recibió confirmación de la venta. Comprueba la operación pendiente.");
  } catch (error) {
    const e = error as { code?: string; status?: number };
    // Only a first explicit database/auth rejection is known not to have committed.
    // A retry may refer to an earlier committed request, so always retain its identity.
    if (!previous && [400, 401, 403, 404, 409].includes(e.status || 0) &&
        ["42501", "22023", "P0001", "P0002", "23503", "23514", "PGRST202"].includes(e.code || "")) {
      storage.removeItem(key);
    }
    throw error;
  }
  // Failure to clear remains recoverable: the next attempt looks up the same sale.
  storage.removeItem(key);
  return result;
}
