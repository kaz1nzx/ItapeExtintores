import { daysBetween, money } from "@/lib/domain";
import { planName, planPrice, type PlanOption } from "@/lib/plans";

// Situação da própria conta, como itape_access devolve (database/upgrade.sql).
export type AccessStatus =
  | "active"
  | "trial"
  | "trial_expired"
  | "expired"
  | "suspended"
  | "pending";
export type Access = {
  active: boolean;
  admin: boolean;
  status: AccessStatus;
  paidUntil: string | null;
  // Valor de cada pagamento, que cobre periodMonths meses (1, 6 ou 12).
  monthlyFee: number;
  // Ausentes em um banco sem a atualização do cadastro pelo site ou dos planos.
  periodMonths?: number;
  trialEndsAt?: string | null;
  trialReused?: boolean;
  blocksOn?: string | null;
  // Só quando a conta está sem acesso: o que continua guardado.
  company?: string | null;
  stored?: { products: number; sales: number; quotations: number; validities: number };
};
export type Subscription = Pick<
  Access,
  "status" | "paidUntil" | "monthlyFee" | "periodMonths" | "trialEndsAt" | "blocksOn"
>;
export const NO_SUBSCRIPTION: Subscription = {
  status: "active",
  paidUntil: null,
  monthlyFee: 0,
};

const local = (timestamp: string, options: Intl.DateTimeFormatOptions, locale = "pt-BR") =>
  new Intl.DateTimeFormat(locale, { timeZone: "America/Sao_Paulo", ...options }).format(
    new Date(timestamp),
  );
// Dia do fim do teste no fuso dos registros, no formato AAAA-MM-DD.
export const localDay = (timestamp: string) =>
  local(timestamp, { year: "numeric", month: "2-digit", day: "2-digit" }, "en-CA");
export const localTime = (timestamp: string) =>
  local(timestamp, { hour: "2-digit", minute: "2-digit" });
export const localMoment = (timestamp: string) =>
  `${localDay(timestamp).split("-").reverse().join("/")} às ${localTime(timestamp)}`;

export const trialOver = (trialEndsAt: string, now = Date.now()) =>
  Date.parse(trialEndsAt) <= now;
// O aviso do teste aparece na véspera e no último dia.
export const trialEnding = (trialEndsAt: string, today: string) =>
  daysBetween(today, localDay(trialEndsAt)) <= 1;
// "termina hoje às 14:30", "termina amanhã às 14:30" ou "termina em 3 dias".
export function trialLabel(trialEndsAt: string, today: string) {
  const days = daysBetween(today, localDay(trialEndsAt));
  return days <= 0
    ? `termina hoje às ${localTime(trialEndsAt)}`
    : days === 1
      ? `termina amanhã às ${localTime(trialEndsAt)}`
      : `termina em ${days} dias`;
}
// "Vence em 22/12/2026", do teste ou do plano. Nulo sem data combinada.
export function dueLabel(s: Subscription, today: string) {
  const day =
    s.status === "trial" ? s.trialEndsAt && localDay(s.trialEndsAt) : s.paidUntil;
  return day
    ? `${day < today ? "Venceu" : "Vence"} em ${day.split("-").reverse().join("/")}`
    : null;
}
// Mensagens prontas para o WhatsApp, com o que identifica a conta e o plano.
const who = (email: string, company?: string | null) =>
  `${company ? `${company}, ` : ""}conta ${email}`;
export const subscribeMessage = (option: PlanOption, email: string, company?: string | null) =>
  `Olá! Quero assinar o ExtinPro no plano ${option.name.toLowerCase()}, ${planPrice(option.total, option.months)} (${who(email, company)}).`;
export const paymentMessage = (
  s: Pick<Access, "monthlyFee" | "periodMonths">,
  email: string,
  company?: string | null,
) =>
  `Olá! Quero pagar o ExtinPro: ${planName(s.periodMonths).toLowerCase()}${s.monthlyFee > 0 ? `, ${money(s.monthlyFee)}` : ""} (${who(email, company)}).`;
