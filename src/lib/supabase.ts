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
// Preços e dias de teste, públicos. Sem a atualização do banco, os padrões.
export async function currentPlan(): Promise<Plan> {
  if (!configured()) return DEFAULT_PLAN;
  const client = await supabase();
  // Todas as colunas: pedir pelo nome uma que o banco ainda não tem daria erro.
  const { data } = await client.from("itape_plan").select("*").maybeSingle();
  if (!data) return DEFAULT_PLAN;
  if (data.annual_fee === undefined)
    return {
      ...DEFAULT_PLAN,
      monthlyFee: Number(data.monthly_fee) || DEFAULT_PLAN.monthlyFee,
      trialDays: data.trial_days,
    };
  return {
    monthlyFee: Number(data.monthly_fee),
    semiannualFee: Number(data.semiannual_fee),
    annualFee: Number(data.annual_fee),
    trialDays: data.trial_days,
  };
}
