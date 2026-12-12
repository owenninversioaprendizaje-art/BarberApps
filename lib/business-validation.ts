export function validMoney(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 9999999999.99 &&
    Math.abs(value * 100 - Math.round(value * 100)) < 0.0001;
}

export function validQuantity(value: number, stock: number): boolean {
  return Number.isSafeInteger(value) && value > 0 && value <= stock;
}

export function validDuration(value: number): boolean {
  return Number.isInteger(value) && value >= 5 && value <= 720;
}

export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Continue even if PostgREST caps a page below the requested size.
// Callers must provide a deterministic order, including a unique key.
export async function readAllPages<T>(read: (path: string) => Promise<T[]>, path: string): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const page = await read(`${path}&limit=500&offset=${rows.length}`);
    if (!Array.isArray(page)) throw new Error("Respuesta de listado no válida");
    if (!page.length) return rows;
    rows.push(...page);
    if (rows.length > 100000) throw new Error("El listado es demasiado extenso. Solicita un reporte por fecha.");
  }
}

export function reportProductTotal(rows: { products_total: number | string }[]): number {
  const value = rows?.[0]?.products_total;
  if (value === null || value === undefined || !Number.isFinite(Number(value)))
    throw new Error("No se pudo comprobar el total de ventas del día");
  return Number(value);
}
