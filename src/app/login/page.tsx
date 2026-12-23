import { publicPage } from "@/lib/site";
import { currentPlan } from "@/lib/supabase";
import { supportNumber } from "@/lib/admin";
import LoginForm from "@/components/login-form";
export const metadata = publicPage("/login", "ExtinPro · Entrar", "Entre no sistema da sua loja de extintores.");
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ aviso?: string | string[] }>;
}) {
  const [{ aviso }, plan] = await Promise.all([searchParams, currentPlan()]);
  return (
    <LoginForm
      notice={typeof aviso === "string" ? aviso : undefined}
      trialDays={plan.trialDays}
      support={supportNumber(process.env.SUPPORT_WHATSAPP)}
    />
  );
}
