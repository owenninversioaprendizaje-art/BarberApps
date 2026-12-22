// PostgREST RPCs that return void can succeed with an empty response body.
// Do not turn a successfully saved push subscription into a JSON parse error.
export async function readPushRpcResponse(response: Response): Promise<unknown> {
  if (!response.ok) {
    throw new Error(response.status === 401 || response.status === 403
      ? "No se pudo autorizar este acceso. Vuelve a abrir tu panel o la ficha de tu cita."
      : "No se pudieron actualizar las notificaciones. Inténtalo de nuevo.");
  }
  const raw = await response.text();
  if (!raw.trim()) return null;
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("No se pudo interpretar la respuesta de notificaciones. Inténtalo de nuevo.");
  }
}
