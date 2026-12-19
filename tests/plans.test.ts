import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PRICES, planName, planOptions, planPrice } from "../src/lib/plans";
import { paymentMessage, subscribeMessage } from "../src/lib/subscription";

const plain = (text: string) => text.replaceAll("\u00a0", " ");

test("os três planos, com o valor por mês e a economia sobre o mensal", () => {
  assert.deepEqual(
    planOptions(DEFAULT_PRICES).map((o) => [o.name, o.total, o.perMonth, o.savings, o.percent]),
    [
      ["Mensal", 7990, 7990, 0, 0],
      ["Semestral", 39900, 6650, 8040, 17],
      ["Anual", 69900, 5825, 25980, 27],
    ],
  );
});

test("preço zero tira o plano da lista e plano mais caro não promete economia", () => {
  assert.deepEqual(planOptions({ ...DEFAULT_PRICES, semiannualFee: 0 }).map((o) => o.months), [1, 12]);
  const noMonthly = planOptions({ ...DEFAULT_PRICES, monthlyFee: 0 });
  assert.deepEqual(noMonthly.map((o) => [o.months, o.savings, o.percent]), [[6, 0, 0], [12, 0, 0]]);
  assert.equal(planOptions({ ...DEFAULT_PRICES, monthlyFee: 4990 })[1].savings, 0);
  assert.deepEqual(planOptions({ monthlyFee: 0, semiannualFee: 0, annualFee: 0 }), []);
});

test("valor combinado com a conta aparece só no período dela", () => {
  const total = (own: { monthlyFee: number; periodMonths?: number }) =>
    planOptions(DEFAULT_PRICES, own).map((o) => o.total);
  assert.deepEqual(total({ monthlyFee: 6900 }), [6900, 39900, 69900]);
  assert.deepEqual(total({ monthlyFee: 60000, periodMonths: 12 }), [7990, 39900, 60000]);
  // Conta sem cobrança vê os preços de tabela.
  assert.deepEqual(total({ monthlyFee: 0, periodMonths: 1 }), [7990, 39900, 69900]);
});

test("nome, preço e mensagens do WhatsApp dizem o plano", () => {
  assert.equal(planName(undefined), "Plano mensal");
  assert.equal(planName(12), "Plano anual");
  assert.equal(plain(planPrice(39900, 6)), "R$ 399,00 a cada 6 meses");
  const annual = planOptions(DEFAULT_PRICES)[2];
  assert.equal(
    plain(subscribeMessage(annual, "ana@example.com", "Fogo Zero")),
    "Olá! Quero assinar o ExtinPro no plano anual, R$ 699,00 por ano (Fogo Zero, conta ana@example.com).",
  );
  assert.equal(
    plain(paymentMessage({ monthlyFee: 7990 }, "ana@example.com")),
    "Olá! Quero pagar o ExtinPro: plano mensal, R$ 79,90 (conta ana@example.com).",
  );
});
