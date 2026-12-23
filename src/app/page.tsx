import { publicPage } from "@/lib/site";
import { redirect } from "next/navigation";
import Landing from "@/components/landing";
import { supportNumber } from "@/lib/admin";
import { planOptions } from "@/lib/plans";
import { currentPlan, signedIn } from "@/lib/supabase";
export const metadata = publicPage(
  "/",
  "ExtinPro · Sistema para lojas de extintores",
  "Controle estoque, vendas, orçamentos e o aviso de recarga da sua loja de extintores. No celular e no computador, com teste grátis.",
);
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  // Sem /auth/callback na lista de endereços permitidos do Supabase, o link do
  // e-mail volta para a raiz do site com o código.
  const { code } = await searchParams;
  if (typeof code === "string") redirect(`/auth/callback?code=${encodeURIComponent(code)}`);
  const [client, plan] = await Promise.all([signedIn(), currentPlan()]);
  if (client) redirect("/app");
  return (
    <Landing
      trialDays={plan.trialDays}
      options={planOptions(plan)}
      support={supportNumber(process.env.SUPPORT_WHATSAPP)}
    />
  );
}
