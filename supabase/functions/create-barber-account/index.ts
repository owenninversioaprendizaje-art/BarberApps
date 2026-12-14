const siteOrigin = "https://barberia-pwa-piloto.ingenierowenn.chatgpt.site";
const origin = Deno.env.get("SUPABASE_URL");
const serverKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const headers = {
  "Access-Control-Allow-Origin": siteOrigin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};

function reply(status: number, message: string) {
  return new Response(JSON.stringify({ message }), { status, headers });
}

function request(path: string, authorization: string, method = "GET", body?: object) {
  return fetch(origin + path, {
    method,
    headers: { apikey: serverKey, Authorization: authorization, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply(405, "Método no permitido.");
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(401, "Inicia sesión como administrador.");
  const admin = "Bearer " + serverKey;
  let createdId: string | undefined;

  try {
    const identity = await request("/auth/v1/user", authorization);
    if (!identity.ok) return reply(401, "Tu sesión venció. Vuelve a iniciar sesión.");
    const { id: actor } = await identity.json();
    const profile = await request("/rest/v1/rpc/get_my_staff_profile", authorization, "POST", {});
    if (!profile.ok) return reply(403, "Se requiere acceso administrativo.");
    const [staff] = await profile.json();
    if (!staff || !["admin", "owner"].includes(staff.role) || staff.user_id !== actor)
      return reply(403, "Se requiere acceso administrativo.");

    const input = await req.json().catch(() => null);
    const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
    const password = input?.password;
    const barber = input?.barberId;
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        typeof password !== "string" || password.trim().length < 8 ||
        new TextEncoder().encode(password).length > 72 || typeof barber !== "string" || !uuid.test(barber))
      return reply(400, "Selecciona un barbero e introduce un correo válido y una contraseña de al menos 8 caracteres y hasta 72 bytes.");

    const created = await request("/auth/v1/admin/users", admin, "POST", {
      email, password, email_confirm: true,
    });
    const account = await created.json().catch(() => null);
    if (!created.ok) {
      if (["email_exists", "user_already_exists"].includes(account?.error_code || account?.code))
        return reply(409, "Ese correo ya tiene una cuenta. Usa otro correo.");
      return reply(400, "No se pudo crear la cuenta. Verifica el correo y los requisitos de contraseña.");
    }
    if (!account?.id || !uuid.test(account.id)) throw Error("Missing account ID");
    createdId = account.id;

    const linked = await request("/rest/v1/rpc/link_new_barber_account", admin, "POST", {
      p_actor: actor, p_user: createdId, p_barber: barber,
    });
    if (linked.ok) return reply(201, "Cuenta creada. El barbero ya puede iniciar sesión.");
    if (linked.status >= 500) throw Error("Unknown link result");
    const failure = await linked.json().catch(() => null);
    const removed = await request("/auth/v1/admin/users/" + createdId, admin, "DELETE");
    if (!removed.ok) return reply(500, "La asignación quedó incompleta. Revisa la cuenta en Supabase antes de reintentar.");
    if (failure?.code === "23505") return reply(409, "El barbero ya tiene una cuenta activa.");
    if (failure?.code === "22023") return reply(400, "Selecciona un barbero activo.");
    return reply(403, "No se pudo asignar el acceso de barbero.");
  } catch {
    return reply(503, createdId
      ? "No se pudo confirmar la asignación. Actualiza la lista de accesos antes de reintentar."
      : "No se pudo conectar para crear la cuenta. Intenta de nuevo.");
  }
});
