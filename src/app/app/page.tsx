import { redirect } from "next/navigation";
import { configured, currentPlan, supabase } from "@/lib/supabase";
import Workspace from "@/components/workspace";
import Suspended from "@/components/suspended";
import Paywall from "@/components/paywall";
import { missingFunction, supportNumber } from "@/lib/admin";
import type { Store } from "@/lib/domain";
import { requested } from "@/lib/pages";
import { NO_SUBSCRIPTION, type Access } from "@/lib/subscription";
import { planOptions } from "@/lib/plans";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!configured()) redirect("/login");
  const client = await supabase();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user || auth.user.is_anonymous) redirect("/login");
  const unavailable = (
    <main className="standalone">
      <h1>Não foi possível carregar seus dados.</h1>
      <p>O que você cadastrou continua guardado. Confira sua internet e tente de novo em alguns instantes.</p>
      <a className="button primary" href="/app">
        Tentar novamente
      </a>
      <a className="button" href="/demo">
        Abrir demonstração
      </a>
    </main>
  );
  // Sem database/upgrade.sql a função ainda não existe e a conta segue como
  // antes: ativa e sem painel de administração.
  const { data, error: accessError } = await client.rpc("itape_access");
  if (accessError && !missingFunction(accessError)) return unavailable;
  let access = data as Access | null;
  // Primeiro acesso de quem se cadastrou pelo site: grava a empresa e começa o
  // teste. Repetir não reinicia os dias.
  if (access?.status === "pending" && auth.user.user_metadata?.company) {
    const started = await client.rpc("itape_start_trial");
    if (started.error && !missingFunction(started.error)) return unavailable;
    access = (started.data as Access | null) ?? access;
  }
  const support = supportNumber(process.env.SUPPORT_WHATSAPP);
  if (access?.active === false && (access.status === "trial_expired" || access.status === "expired"))
    return (
      <Paywall
        access={access}
        email={auth.user.email ?? ""}
        support={support}
        options={planOptions(await currentPlan(), access)}
      />
    );
  if (access?.active === false)
    return (
      <Suspended
        email={auth.user.email ?? ""}
        support={support}
        status={access.status === "pending" ? "pending" : "suspended"}
      />
    );
  // Janela de dados (mês atual e anterior); sem a atualização do banco, o
  // estado completo, como antes.
  let store = await client.rpc("itape_snapshot");
  if (store.error && missingFunction(store.error))
    store = await client.rpc("itape_state");
  if (store.error) return unavailable;
  return (
    <Workspace
      initial={store.data as Store}
      admin={access?.admin === true}
      subscription={access ?? NO_SUBSCRIPTION}
      support={support}
      place={await requested(searchParams)}
      tutorial={!auth.user.user_metadata?.tutorial}
      user={{
        id: auth.user.id,
        name: auth.user.email ?? "Administrador",
        role: "admin",
      }}
    />
  );
}
