import assert from "node:assert/strict";
import test from "node:test";
import { applyCommand } from "../src/lib/apply";
import { addMonths, daysBefore, dueFixed, emptyStore, firstFixedDue, fixedDue, summarize, today, type Store, type User } from "../src/lib/domain";

const user: User = { id: "u", name: "Ana", role: "admin" };
const run = (s: Store, command: object, id = crypto.randomUUID()) => applyCommand(s, command, user, id);
const item = (day: number, next: string) => ({ id: "a", description: "Aluguel", amount: 1000, day, next });

test("Despesa fixa: vencimento em meses curtos e começo da cobrança", () => {
  assert.equal(fixedDue("2027-02-10", 31), "2027-02-28");
  assert.equal(fixedDue("2028-02-01", 30), "2028-02-29");
  assert.equal(firstFixedDue(5, false, "2026-12-23"), "2027-01-05");
  assert.equal(firstFixedDue(5, true, "2026-12-23"), "2026-12-05");
  assert.equal(firstFixedDue(23, false, "2026-12-23"), "2026-12-23");
});

test("Despesa fixa: lança o mês atual e os próximos 7 dias, sem repetir", () => {
  assert.deepEqual(dueFixed(item(31, "2027-02-28"), "2027-02-03"), { dates: ["2027-02-28"], next: "2027-03-31" });
  assert.deepEqual(dueFixed(item(5, "2027-01-05"), "2026-12-23"), { dates: [], next: "2027-01-05" });
  assert.deepEqual(dueFixed(item(5, "2027-01-05"), "2026-12-29"), { dates: ["2027-01-05"], next: "2027-02-05" });
  // Meses sem entrar: só a partir do mês anterior.
  assert.deepEqual(dueFixed(item(10, "2026-06-10"), "2026-12-23"), { dates: ["2026-11-10", "2026-12-10"], next: "2027-01-10" });
});

test("Despesa fixa: entra em contas a pagar, muda de valor e encerra", () => {
  const due = fixedDue(today(), 31);
  let s = run(emptyStore(), { kind: "fixed", description: " Luz ", amount: 20000, day: 31 }, "luz");
  const bill = s.bills.find((b) => b.dueDate === due)!;
  assert.deepEqual([bill.direction, bill.status, bill.party, bill.amount], ["out", "open", "Luz", 20000]);
  const count = s.bills.length;
  assert.equal(summarize(s, `${due.slice(0, 7)}-01`, due).expenses, 20000);

  // A conta do mês veio mais cara: muda ela e o resultado, não o cadastro.
  s = run(s, { kind: "bill_update", billId: bill.id, dueDate: due, amount: 25500 });
  assert.equal(summarize(s, `${due.slice(0, 7)}-01`, due).expenses, 25500);
  assert.equal(s.settings.fixed![0].amount, 20000);

  // Alterar vale para as próximas; as lançadas ficam.
  s = run(s, { kind: "fixed", id: "luz", description: "Luz da loja", amount: 30000, day: 28 });
  assert.equal(s.bills.find((b) => b.id === bill.id)!.amount, 25500);
  assert.equal(s.settings.fixed![0].next.slice(8), "28");
  assert.ok(s.settings.fixed![0].next > addMonths(due, 0));

  s = run(s, { kind: "fixed_remove", fixedId: "luz" });
  assert.deepEqual(s.settings.fixed, []);
  assert.ok(s.bills.length >= count);
  assert.throws(() => run(s, { kind: "fixed_remove", fixedId: "luz" }), /não encontrada/);
  assert.throws(() => run(s, { kind: "fixed", description: "X", amount: 100, day: 32 }), /dia de 1 a 31/);
});

test("Valor de conta: só muda em despesa inteira em aberto", () => {
  let s = run(emptyStore(), { kind: "receivable", party: "Bia", description: "Fiado", amount: 5000, dueDate: today() }, "r");
  assert.throws(() => run(s, { kind: "bill_update", billId: s.bills[0].id, dueDate: today(), amount: 1 }), /despesa inteira/);
  s = run(emptyStore(), { kind: "expense", description: "Frete", amount: 5000, date: today(), payment: { method: "pix", installments: [{ dueDate: daysBefore(today(), -5), amount: 5000, paid: false }] } });
  const id = s.bills[0].id;
  s = run(s, { kind: "bill_pay", billId: id, date: today(), method: "pix", amount: 2000 });
  assert.throws(() => run(s, { kind: "bill_update", billId: s.bills.find((b) => b.status === "open")!.id, dueDate: today(), amount: 9000 }), /despesa inteira/);
});
