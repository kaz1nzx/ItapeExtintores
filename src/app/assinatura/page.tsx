import { publicPage } from "@/lib/site";
import { configured, currentPlan, supabase } from "@/lib/supabase";
import { supportNumber } from "@/lib/admin";
import { localDay, NO_SUBSCRIPTION, type Access, type Subscription } from "@/lib/subscription";
import { planOptions } from "@/lib/plans";
import PlansPage, { type PlansAccount } from "@/components/plans-page";
export const metadata = publicPage(
  "/assinatura",
  "ExtinPro · Planos e preços",
  "Preços do sistema para lojas de extintores: plano mensal, semestral ou anual, com tudo incluído. Pagamento por Pix.",
);
export const dynamic = "force-dynamic";

// Conta de quem está com a sessão aberta, inclusive sem acesso ao painel: é
// aqui que ela escolhe o plano. Nulo para visitante.
async function currentAccount(): Promise<PlansAccount | null> {
  if (!configured()) return null;
  const client = await supabase();
  const { data: auth, error } = await client.auth.getUser();
  if (error || !auth.user || auth.user.is_anonymous) return null;
  const name: unknown = auth.user.user_metadata?.company?.name;
  const signup = typeof name === "string" ? name : null;
  const { data } = await client.rpc("itape_access");
  const access: Subscription & Partial<Access> = (data as Access | null) ?? NO_SUBSCRIPTION;
  return {
    email: auth.user.email ?? "",
    company: access.company || signup,
    subscription: access,
    // Cadastro feito, mas o sistema ainda não foi aberto: o teste começa lá.
    unstarted: access.status === "pending" && signup !== null,
    reused: access.trialReused === true,
  };
}

export default async function Page() {
  const [plan, account] = await Promise.all([currentPlan(), currentAccount()]);
  return (
    <PlansPage
      options={planOptions(plan, account?.subscription)}
      trialDays={plan.trialDays}
      account={account}
      support={supportNumber(process.env.SUPPORT_WHATSAPP)}
      today={localDay(new Date().toISOString())}
    />
  );
}
