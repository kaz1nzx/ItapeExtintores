import { daysBetween } from "@/lib/domain";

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
  monthlyFee: number;
  // Ausentes em um banco sem a atualização do cadastro pelo site.
  trialEndsAt?: string | null;
  trialReused?: boolean;
  blocksOn?: string | null;
  // Só quando a conta está sem acesso: o que continua guardado.
  company?: string | null;
  stored?: { products: number; sales: number; quotations: number; validities: number };
};
export type Subscription = Pick<
  Access,
  "status" | "paidUntil" | "monthlyFee" | "trialEndsAt" | "blocksOn"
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
// Mensagem pronta para quem vai assinar, com o que identifica a conta.
export const subscribeMessage = (email: string, company?: string | null) =>
  `Olá! Quero assinar o ExtinPro${company ? ` para ${company}` : ""} (conta ${email}).`;
