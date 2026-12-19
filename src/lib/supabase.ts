import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { DEFAULT_PLAN, type Plan } from "@/lib/signup";

export function configured() {
  return !!process.env.SUPABASE_URL && !!process.env.SUPABASE_PUBLISHABLE_KEY;
}
export async function supabase() {
  const jar = await cookies();
  return createServerClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions: {
        httpOnly: true,
        sameSite: "lax",
        secure: (process.env.APP_ORIGIN ?? "").startsWith("https://"),
      },
      cookies: {
        getAll: () => jar.getAll(),
        setAll(values) {
          try {
            values.forEach(({ name, value, options }) =>
              jar.set(name, value, options),
            );
          } catch {
            /* Server component: proxy handles refresh. */
          }
        },
      },
    },
  );
}
// Cliente da sessão atual, ou null sem login válido (anônimo não conta).
export async function signedIn() {
  if (!configured()) return null;
  const client = await supabase();
  const { data, error } = await client.auth.getUser();
  return error || !data.user || data.user.is_anonymous ? null : client;
}
// Preço e dias de teste, públicos. Sem a atualização do banco, os padrões.
export async function currentPlan(): Promise<Plan> {
  if (!configured()) return DEFAULT_PLAN;
  const client = await supabase();
  const { data } = await client
    .from("itape_plan")
    .select("monthly_fee, trial_days")
    .maybeSingle();
  return data
    ? { monthlyFee: Number(data.monthly_fee), trialDays: data.trial_days }
    : DEFAULT_PLAN;
}
