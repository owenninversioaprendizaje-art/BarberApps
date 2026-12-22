import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { KEY, SUPABASE_URL } from "./negocios/config";
import { staffAuthKey, type StaffPortal } from "./staff-session";

const clients = new Map<StaffPortal, SupabaseClient>();

export function staffAuth(portal: StaffPortal) {
  let client = clients.get(portal);
  if (!client) {
    client = createClient(SUPABASE_URL, KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: staffAuthKey(portal),
      },
    });
    clients.set(portal, client);
  }
  return client.auth;
}
