import { money } from "@/lib/domain";

// Os três planos. O sistema é o mesmo em todos: muda só de quanto em quanto
// tempo se paga. Os preços vêm da tabela itape_plan e são editados em
// Administração → Preços e teste.
export const PERIODS = [1, 6, 12] as const;
export type Months = (typeof PERIODS)[number];
export type PlanPrices = { monthlyFee: number; semiannualFee: number; annualFee: number };
export const DEFAULT_PRICES: PlanPrices = {
  monthlyFee: 7990,
  semiannualFee: 39900,
  annualFee: 69900,
};

const names: Record<Months, string> = { 1: "Mensal", 6: "Semestral", 12: "Anual" };
const every: Record<Months, string> = { 1: "por mês", 6: "a cada 6 meses", 12: "por ano" };
export const planMonths = (months: number | undefined): Months =>
  PERIODS.find((p) => p === months) ?? 1;
export const planName = (months: number | undefined) => `Plano ${names[planMonths(months)].toLowerCase()}`;
// "R$ 699,00 por ano"
export const planPrice = (total: number, months: number | undefined) =>
  `${money(total)} ${every[planMonths(months)]}`;
export const planTotal = (prices: PlanPrices, months: Months) =>
  months === 1 ? prices.monthlyFee : months === 6 ? prices.semiannualFee : prices.annualFee;

export type PlanOption = {
  months: Months;
  name: string;
  // Valor de cada pagamento e quanto ele dá por mês, em centavos.
  total: number;
  perMonth: number;
  // Comparado a pagar o mensal pelo mesmo tempo. Zero quando não há economia.
  savings: number;
  percent: number;
};
// Preço zero tira o plano da lista. Quem já tem um valor combinado vê o seu no
// lugar do preço de tabela do mesmo período.
export function planOptions(
  prices: PlanPrices,
  own?: { monthlyFee: number; periodMonths?: number } | null,
): PlanOption[] {
  const total = (months: Months) =>
    own && own.monthlyFee > 0 && planMonths(own.periodMonths) === months
      ? own.monthlyFee
      : planTotal(prices, months);
  return PERIODS.filter((months) => total(months) > 0).map((months) => {
    const full = total(1) * months;
    const savings = Math.max(0, full - total(months));
    return {
      months,
      name: names[months],
      total: total(months),
      perMonth: Math.round(total(months) / months),
      savings,
      percent: full ? Math.round((savings / full) * 100) : 0,
    };
  });
}
