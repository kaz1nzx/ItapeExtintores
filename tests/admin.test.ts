import test from "node:test";
import assert from "node:assert/strict";
import {
  adminCommandSchema,
  billing,
  billingQueue,
  describeEvent,
  eventAuthor,
  missingFunction,
  nextPaidUntil,
  summarizeAccounts,
  suspendedError,
  type AdminAccount,
} from "../src/lib/admin";

const today = "2026-09-24";
const id = "4f1c2b0e-7d7a-4c1e-9a55-0f2d6b1e8c11";
const account = (over: Partial<AdminAccount> = {}): AdminAccount => ({
  id,
  email: "cliente@example.com",
  createdAt: "2026-01-10T12:00:00+00:00",
  lastSignInAt: null,
  company: "",
  admin: false,
  status: "active",
  monthlyFee: 14990,
  paidUntil: null,
  lastPaymentOn: null,
  notes: "",
  statusChangedAt: null,
  products: 0,
  sales: 0,
  operations30: 0,
  lastActivityAt: null,
  ...over,
});

test("classifica a cobrança: suspensa, em atraso, vencendo, em dia e sem vencimento", () => {
  assert.equal(billing(account({ status: "suspended", paidUntil: "2026-01-01" }), today), "suspended");
  assert.equal(billing(account({ paidUntil: "2026-09-23" }), today), "overdue");
  assert.equal(billing(account({ paidUntil: today }), today), "due");
  assert.equal(billing(account({ paidUntil: "2026-10-01" }), today), "due");
  assert.equal(billing(account({ paidUntil: "2026-10-02" }), today), "current");
  assert.equal(billing(account(), today), "untracked");
});

test("resume contas: receita mensal só das ativas e atraso separado das suspensas", () => {
  const s = summarizeAccounts(
    [
      account({ id: "a", paidUntil: "2026-10-20", operations30: 4 }),
      account({ id: "b", paidUntil: "2026-09-01", monthlyFee: 9900 }),
      account({ id: "c", status: "suspended", paidUntil: "2026-08-01", monthlyFee: 20000 }),
      account({ id: "d", monthlyFee: 0, admin: true, operations30: 2 }),
    ],
    today,
  );
  assert.deepEqual(s, {
    total: 4,
    active: 3,
    pending: 0,
    trial: 0,
    trialExpired: 0,
    suspended: 1,
    overdue: 1,
    current: 2,
    untracked: 1,
    mrr: 14990 + 9900,
    paying: 2,
    overdueAmount: 9900,
    idle: 1,
  });
});

test("fila de cobrança traz vencidas antes das que vencem em breve, sem suspensas", () => {
  const queue = billingQueue(
    [
      account({ id: "soon", paidUntil: "2026-09-28" }),
      account({ id: "later", paidUntil: "2026-12-01" }),
      account({ id: "late", paidUntil: "2026-09-02" }),
      account({ id: "off", status: "suspended", paidUntil: "2026-08-01" }),
    ],
    today,
  );
  assert.deepEqual(queue.map((a) => a.id), ["late", "soon"]);
});

test("pagamento avança o período do plano com o mesmo corte de fim de mês do banco", () => {
  const next = (paidFrom: string, months: number) =>
    nextPaidUntil({ paidUntil: "2026-01-01", paidFrom }, months, today);
  assert.equal(next("2026-01-31", 1), "2026-02-28");
  assert.equal(next("2026-12-15", 1), "2027-01-15");
  assert.equal(next("2026-08-31", 6), "2027-02-28");
  assert.equal(next("2028-02-29", 12), "2029-02-28");
  // Banco sem os planos: sempre um mês, pela data que ele calcular.
  assert.equal(nextPaidUntil({ paidUntil: "2026-09-10" }, 1, today), "2026-10-10");
  assert.equal(nextPaidUntil({ paidUntil: null }, 1, today), "2026-10-24");
  assert.equal(nextPaidUntil({ paidUntil: null, nextPaidUntil: "2026-11-02" }, 1, today), "2026-11-02");
});

test("receita mensal divide o plano semestral e o anual pelos meses", () => {
  const s = summarizeAccounts(
    [
      account({ id: "m", monthlyFee: 7990, periodMonths: 1, paidUntil: "2026-10-20" }),
      account({ id: "s", monthlyFee: 39900, periodMonths: 6, paidUntil: "2026-10-20" }),
      account({ id: "a", monthlyFee: 69900, periodMonths: 12, paidUntil: "2026-09-01" }),
    ],
    today,
  );
  assert.equal(s.mrr, 7990 + 6650 + 5825);
  assert.equal(s.overdueAmount, 69900);
});

test("comandos e registro de ações levam o plano", () => {
  const ok = (value: unknown) => adminCommandSchema.safeParse(value).success;
  const payment = { kind: "payment", accountId: id, paidUntil: null, reactivate: true };
  assert.ok(ok({ ...payment, months: 12, amount: 69900 }));
  assert.ok(!ok({ ...payment, months: 3, amount: 100 }));
  assert.ok(!ok({ ...payment, months: 6, amount: -1 }));
  assert.ok(ok({ kind: "pricing", monthlyFee: 7990, semiannualFee: 39900, annualFee: 0, trialDays: 3, graceDays: 5 }));
  const text = describeEvent({
    id: 1,
    action: "payment",
    details: { from: "2026-12-22", to: "2027-12-22", amount: 69900, months: 12 },
    createdAt: "2026-12-19T12:00:00Z",
    admin: "dono@example.com",
    account: "Fogo Zero",
  }).replaceAll("\u00a0", " ");
  assert.equal(text, "registrou o pagamento de Fogo Zero, plano anual de R$ 699,00 (22/12/2026 → 22/12/2027)");
});

test("valida comandos do administrador", () => {
  const ok = (value: unknown) => adminCommandSchema.safeParse(value).success;
  assert.ok(ok({ kind: "status", accountId: id, status: "suspended" }));
  assert.ok(ok({ kind: "plan", accountId: id, monthlyFee: 14990, paidUntil: "2026-10-10", notes: "  Plano mensal " }));
  assert.ok(ok({ kind: "plan", accountId: id, monthlyFee: 0, paidUntil: null, notes: "" }));
  assert.ok(ok({ kind: "payment", accountId: id, paidUntil: null, reactivate: true }));
  assert.ok(!ok({ kind: "status", accountId: id, status: "deleted" }));
  assert.ok(!ok({ kind: "status", accountId: "não-é-uuid", status: "active" }));
  assert.ok(!ok({ kind: "plan", accountId: id, monthlyFee: -1, paidUntil: null, notes: "" }));
  assert.ok(!ok({ kind: "plan", accountId: id, monthlyFee: 10.5, paidUntil: null, notes: "" }));
  assert.ok(!ok({ kind: "plan", accountId: id, monthlyFee: 100, paidUntil: "2026-02-30", notes: "" }));
  assert.ok(!ok({ kind: "plan", accountId: id, monthlyFee: 100, paidUntil: null, notes: "x".repeat(1001) }));
  assert.ok(!ok({ kind: "payment", accountId: id, reactivate: true }));
  assert.ok(!ok({ kind: "delete", accountId: id }));
});

test("conta aguardando ativação não conta como ativa nem entra na cobrança", () => {
  const waiting = account({ id: "w", status: "pending", paidUntil: "2026-09-01", operations30: 0 });
  assert.equal(billing(waiting, today), "pending");
  const s = summarizeAccounts([waiting, account({ id: "a", paidUntil: "2026-10-20", operations30: 3 })], today);
  assert.equal(s.pending, 1);
  assert.equal(s.active, 1);
  assert.equal(s.suspended, 0);
  assert.equal(s.mrr, 14990);
  assert.equal(s.idle, 0);
  assert.deepEqual(billingQueue([waiting], today), []);
});

test("contas em teste e bloqueadas por atraso ficam fora da receita", () => {
  const list = [
    account({ id: "t", status: "trial", state: "trial", trialEndsAt: "2026-09-26T15:00:00Z" }),
    account({ id: "e", status: "trial", state: "trial_expired", trialEndsAt: "2026-09-20T15:00:00Z" }),
    account({ id: "x", state: "expired", autoBlock: true, paidUntil: "2026-08-01" }),
    account({ id: "a", state: "active", paidUntil: "2026-10-20", operations30: 1 }),
  ];
  assert.deepEqual(list.map((a) => billing(a, today)), ["trial", "trial_expired", "expired", "current"]);
  const s = summarizeAccounts(list, today);
  assert.deepEqual(
    [s.active, s.current, s.trial, s.trialExpired, s.overdue, s.mrr, s.paying, s.idle],
    [1, 1, 1, 1, 1, 14990, 1, 0],
  );
  // As situações do gráfico somam todas as contas.
  assert.equal(s.current + s.overdue + s.trial + s.trialExpired + s.pending + s.suspended, s.total);
  // A bloqueada por atraso continua na fila de cobrança; o teste, não.
  assert.deepEqual(billingQueue(list, today).map((a) => a.id), ["x"]);
});

test("valida preço, dias de teste e prorrogação", () => {
  const ok = (value: unknown) => adminCommandSchema.safeParse(value).success;
  assert.ok(ok({ kind: "pricing", monthlyFee: 9900, trialDays: 3, graceDays: 5 }));
  assert.ok(ok({ kind: "pricing", monthlyFee: 0, trialDays: 0, graceDays: 0 }));
  assert.ok(!ok({ kind: "pricing", monthlyFee: 9900, trialDays: 61, graceDays: 5 }));
  assert.ok(!ok({ kind: "pricing", monthlyFee: 9900, trialDays: 1.5, graceDays: 5 }));
  const plan = { kind: "plan", accountId: id, monthlyFee: 9900, paidUntil: null, notes: "" };
  assert.ok(ok({ ...plan, autoBlock: true, trialEndsOn: "2026-12-31" }));
  assert.ok(!ok({ ...plan, trialEndsOn: "2026-02-30" }));
});

test("registro de ações vira frase legível", () => {
  const base = { id: 1, createdAt: "2026-09-24T20:00:00Z", admin: "dono@x.com", account: "Fogo Zero" };
  assert.equal(describeEvent({ ...base, action: "status", details: { from: "active", to: "suspended" } }), "suspendeu o acesso de Fogo Zero");
  assert.equal(describeEvent({ ...base, action: "status", details: { from: "pending", to: "active" } }), "ativou a conta de Fogo Zero");
  assert.equal(describeEvent({ ...base, action: "status", details: { from: "suspended", to: "active" } }), "reativou o acesso de Fogo Zero");
  assert.equal(
    describeEvent({ ...base, action: "payment", details: { from: "2026-09-10", to: "2026-10-10", reactivated: true } }),
    "registrou o pagamento de Fogo Zero (10/09/2026 → 10/10/2026) e liberou o acesso",
  );
  assert.match(
    describeEvent({ ...base, action: "plan", details: { monthlyFee: 14990, paidUntil: null } }),
    /^editou a assinatura de Fogo Zero: R\$\s149,90, vencimento sem vencimento$/,
  );
  const signup = { ...base, admin: "", action: "signup" as const, details: { trialEndsAt: "2026-09-27T20:00:00Z", reused: false } };
  assert.equal(eventAuthor(signup), "Fogo Zero");
  assert.equal(describeEvent(signup), "criou a conta e começou o teste grátis, até 27/09/2026 às 17:00");
  assert.match(describeEvent({ ...signup, details: { reused: true } }), /CNPJ que já usou/);
  assert.match(describeEvent({ ...base, action: "pricing", details: { monthlyFee: 9900, trialDays: 3, graceDays: 5 } }), /^alterou os preços: R\$\s99,00 por mês, 3 dias de teste e 5 de tolerância$/);
});

test("reconhece conta suspensa e banco sem a atualização", () => {
  assert.ok(suspendedError({ message: "Acesso suspenso. Entre em contato para reativar sua assinatura." }));
  assert.ok(!suspendedError({ message: "Os dados mudaram. Atualize e tente novamente." }));
  assert.ok(missingFunction({ code: "PGRST202" }));
  assert.ok(missingFunction({ code: "42883" }));
  assert.ok(!missingFunction({ code: "P0001" }));
});
