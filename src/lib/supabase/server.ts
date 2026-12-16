import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";
import { serverConfig } from "@/lib/config";

export async function getSupabaseServerClient() {
  if (!serverConfig.supabaseUrl || !serverConfig.supabaseAnonKey) return null;
  const cookieStore = await cookies();
  return createServerClient(serverConfig.supabaseUrl, serverConfig.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component - the middleware/proxy refreshes cookies.
        }
      },
    },
  });
}

export async function getCurrentUser(): Promise<User | null> {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}
