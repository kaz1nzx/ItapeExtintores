import { z } from "zod";
import { addMonths, daysBetween } from "@/lib/domain";
import { localMoment, type AccessStatus } from "@/lib/subscription";
import { planMonths, planName, planPrice } from "@/lib/plans";

// Conta de Authentication como o painel do administrador a recebe de
// itape_admin_overview (database/upgrade.sql). Uso em contagens, nunca valores
// financeiros da empresa cliente.
export type AdminAccount = {
  id: string;
  email: string;
  createdAt: string;
  lastSignInAt: string | null;
  company: string;
  admin: boolean;
  // pending: conta nova, ainda não liberada pelo administrador.
  // trial: cadastro feito pelo site, com teste grátis até trialEndsAt.
  status: "active" | "suspended" | "pending" | "trial";
  // Situação de acesso calculada pelo banco. Estes campos faltam em um banco
  // sem a atualização do cadastro pelo site.
  state?: AccessStatus;
  trialEndsAt?: string | null;
  trialReused?: boolean;
  autoBlock?: boolean;
  nextPaidUntil?: string;
  // Meses que cada pagamento cobre e a data de onde o próximo conta. Faltam em
  // um banco sem os planos, que só sabe avançar um mês.
  periodMonths?: number;
  paidFrom?: string;
  contact?: string;
  phone?: string;
  cnpj?: string;
  // Valor de cada pagamento, pelo período do plano.
  monthlyFee: number;
  paidUntil: string | null;
  lastPaymentOn: string | null;
  notes: string;
  statusChangedAt: string | null;
  products: number;
  sales: number;
  operations30: number;
  lastActivityAt: string | null;
};
export type AdminActivity = { date: string; operations: number; accounts: number };
// Ação registrada em itape_private.admin_events.
export type AdminEvent = {
  id: number;
  action: "status" | "plan" | "payment" | "signup" | "pricing";
  details: Record<string, unknown>;
  createdAt: string;
  admin: string;
  account: string;
};
export type AdminPlan = {
  monthlyFee: number;
  trialDays: number;
  graceDays: number;
  // Faltam em um banco sem os planos semestral e anual.
  semiannualFee?: number;
  annualFee?: number;
};
export type AdminOverview = {
  today: string;
  plan?: AdminPlan;
  accounts: AdminAccount[];
  activity: AdminActivity[];
  events?: AdminEvent[];
};

// A partir de quantos dias antes do vencimento a cobrança entra em atenção.
export const BILLING_ALERT_DAYS = 7;

export type Billing =
  | "pending"
  | "suspended"
  | "trial"
  | "trial_expired"
  // expired: em atraso além da tolerância, já bloqueada sozinha.
  | "expired"
  | "overdue"
  | "due"
  | "current"
  | "untracked";
export function billing(account: AdminAccount, today: string): Billing {
  if (account.status === "pending") return "pending";
  if (account.status === "suspended") return "suspended";
  if (account.status === "trial")
    return account.state === "trial" ? "trial" : "trial_expired";
  if (account.state === "expired") return "expired";
  if (!account.paidUntil) return "untracked";
  const days = daysBetween(today, account.paidUntil);
  return days < 0 ? "overdue" : days <= BILLING_ALERT_DAYS ? "due" : "current";
}

// O plano semestral ou anual entra na receita pelo que vale por mês.
const perMonth = (a: AdminAccount) => Math.round(a.monthlyFee / planMonths(a.periodMonths));
export function summarizeAccounts(accounts: AdminAccount[], today: string) {
  const states = accounts.map((a) => ({ a, b: billing(a, today) }));
  const active = states.filter(({ b }) => ["overdue", "due", "current", "untracked"].includes(b));
  const overdue = states.filter(({ b }) => b === "overdue" || b === "expired");
  return {
    total: accounts.length,
    active: active.length,
    pending: states.filter(({ b }) => b === "pending").length,
    trial: states.filter(({ b }) => b === "trial").length,
    trialExpired: states.filter(({ b }) => b === "trial_expired").length,
    suspended: states.filter(({ b }) => b === "suspended").length,
    // Em atraso, com ou sem o bloqueio automático já aplicado.
    overdue: overdue.length,
    // Em dia: ativas sem cobrança vencida (inclui as sem vencimento definido).
    current: active.filter(({ b }) => b !== "overdue").length,
    untracked: states.filter(({ b }) => b === "untracked").length,
    mrr: active.reduce((sum, { a }) => sum + perMonth(a), 0),
    paying: active.filter(({ a }) => a.monthlyFee > 0).length,
    overdueAmount: overdue.reduce((sum, { a }) => sum + a.monthlyFee, 0),
    idle: active.filter(({ a }) => a.operations30 === 0).length,
  };
}

// Cobranças que pedem ação: vencidas primeiro, depois as que vencem em breve.
export function billingQueue(accounts: AdminAccount[], today: string) {
  return accounts
    .filter((a) => ["expired", "overdue", "due"].includes(billing(a, today)))
    .sort((a, b) => a.paidUntil!.localeCompare(b.paidUntil!));
}

// Frase do registro de ações, a partir dos detalhes gravados pelo banco.
export function describeEvent(event: AdminEvent) {
  const d = event.details;
  const money = (cents: unknown) =>
    (Number(cents) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const date = (value: unknown) =>
    typeof value === "string" ? value.split("-").reverse().join("/") : "sem vencimento";
  const plan = d.months
    ? `, ${planName(Number(d.months)).toLowerCase()} de ${money(d.amount)}`
    : "";
  if (event.action === "status")
    return d.to === "suspended"
      ? `suspendeu o acesso de ${event.account}`
      : d.from === "pending" || d.from === "trial"
        ? `ativou a conta de ${event.account}`
        : `reativou o acesso de ${event.account}`;
  if (event.action === "signup")
    return d.reused
      ? "criou outra conta com um CNPJ que já usou o teste grátis"
      : `criou a conta e começou o teste grátis, até ${localMoment(String(d.trialEndsAt))}`;
  if (event.action === "pricing")
    return `alterou os preços: ${money(d.monthlyFee)} por mês${d.annualFee === undefined ? "" : `, ${money(d.semiannualFee)} no semestral, ${money(d.annualFee)} no anual`}, ${d.trialDays} dias de teste e ${d.graceDays} de tolerância`;
  if (event.action === "payment")
    return `registrou o pagamento de ${event.account}${plan} (${date(d.from)} → ${date(d.to)})${d.reactivated ? " e liberou o acesso" : ""}`;
  return `editou a assinatura de ${event.account}: ${d.months ? planPrice(Number(d.monthlyFee), Number(d.months)) : money(d.monthlyFee)}, vencimento ${date(d.paidUntil)}`;
}

// Quem fez a ação. No cadastro pelo site, foi a própria empresa.
export const eventAuthor = (event: AdminEvent) =>
  event.action === "signup" ? event.account : event.admin || "Administrador removido";

// Vencimento depois do pagamento de um plano, com o corte de fim de mês do
// Postgres. Em um banco sem os planos, um mês a partir do vencimento atual (ou
// de hoje, se ainda não houver).
export const nextPaidUntil = (
  account: Pick<AdminAccount, "paidUntil" | "paidFrom" | "nextPaidUntil">,
  months: number,
  today: string,
) =>
  account.paidFrom
    ? addMonths(account.paidFrom, months)
    : (account.nextPaidUntil ?? addMonths(account.paidUntil ?? today, 1));

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(`${v}T12:00:00Z`);
    return (
      !isNaN(d.getTime()) &&
      d.toISOString().slice(0, 10) === v &&
      v >= "2000-01-01" &&
      v <= "2100-12-31"
    );
  }, "Informe uma data válida.");
const accountId = z.uuid();
const cents = z.number().int().min(0).max(100_000_000);
const months = z.union([z.literal(1), z.literal(6), z.literal(12)]);
export const adminCommandSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("status"),
    accountId,
    status: z.enum(["active", "suspended"]),
  }),
  z.object({
    kind: z.literal("plan"),
    accountId,
    monthlyFee: cents,
    months: months.optional(),
    paidUntil: day.nullable(),
    notes: z.string().trim().max(1000),
    // Bloquear sozinha quando o atraso passar da tolerância.
    autoBlock: z.boolean().optional(),
    // Prorroga o teste até o fim deste dia; só para contas em teste.
    trialEndsOn: day.optional(),
  }),
  // Condições do plano para os próximos cadastros pelo site.
  z.object({
    kind: z.literal("pricing"),
    monthlyFee: cents,
    semiannualFee: cents.optional(),
    annualFee: cents.optional(),
    trialDays: z.number().int().min(0).max(60),
    graceDays: z.number().int().min(0).max(30),
  }),
  // paidUntil é o vencimento que o administrador viu: o banco recusa o
  // pagamento se ele já mudou, então repetir o pedido não cobra duas vezes.
  z.object({
    kind: z.literal("payment"),
    accountId,
    paidUntil: day.nullable(),
    reactivate: z.boolean(),
    // Plano pago e valor recebido; sem eles, valem os da conta.
    months: months.optional(),
    amount: cents.optional(),
  }),
]);
export type AdminCommand = z.infer<typeof adminCommandSchema>;

// Aviso da mensalidade para o próprio cliente: de 3 dias antes do vencimento em
// diante. O painel do administrador avisa antes (BILLING_ALERT_DAYS).
const CLIENT_ALERT_DAYS = 3;
export function subscriptionNotice(paidUntil: string | null, today: string) {
  if (!paidUntil) return null;
  const days = daysBetween(today, paidUntil);
  return days > CLIENT_ALERT_DAYS ? null : { days, overdue: days < 0 };
}
// WhatsApp de suporte (SUPPORT_WHATSAPP). Número com DDD ganha o código do
// Brasil; qualquer outra coisa desliga o botão em vez de abrir um link errado.
export function supportNumber(raw: string | undefined) {
  let digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return digits.length >= 12 && digits.length <= 15 ? digits : null;
}
export const supportLink = (number: string, text: string) =>
  `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

// Erros das funções do banco que mudam a resposta das rotas.
export const suspendedError = (error: { message?: string }) =>
  !!error.message?.startsWith("Acesso suspenso");
export const adminOnlyError = (error: { message?: string }) =>
  error.message === "Acesso restrito ao administrador.";
// Banco ainda sem database/upgrade.sql: a função chamada não existe.
export const missingFunction = (error: { code?: string }) =>
  error.code === "PGRST202" || error.code === "42883";
