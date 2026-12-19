import test from "node:test";
import assert from "node:assert/strict";
import { applyCommand } from "../src/lib/apply";
import { demoStore } from "../src/lib/demo";
import { customerCard, operationCard, searchStore } from "../src/lib/search";
import { addMonths, daysBefore, emptyStore, itemName, splitAmount, summarize, today, withDefaults, type Store, type User } from "../src/lib/domain";

const user: User = { id: "owner", name: "Administrador", role: "admin" };
const now = today();
const run = (store: Store, ...commands: [string, object][]) =>
  commands.reduce((s, [id, command]) => applyCommand(s, command, user, id), store);
const product = { kind: "product", name: "Extintor", sku: "EXT", type: "Pó ABC", capacity: "4 kg", cost: 5000, price: 10000, tax: 10, minimum: 2 };
const service = { ...product, name: "Recarga", sku: "SRV", capacity: "", cost: 1000, price: 4000, minimum: 0, service: true };
const buy = { kind: "purchase", productId: "p", quantity: 10, unitPrice: 5000, date: now, party: "Fornecedor" };
const sale = { kind: "sale", productId: "p", quantity: 2, unitPrice: 10000, date: now, party: "Hotel Serra", phone: "(15) 3271-0000" };
const shop = () => run(emptyStore(), ["p", product], ["s", service], ["compra", buy]);
const totals = (s: Store) => summarize(s, now, now);
const installments = (...parts: [string, number, boolean][]) => ({
  method: "boleto", installments: parts.map(([dueDate, amount, paid]) => ({ dueDate, amount, paid })),
});

test("serviço é vendido sem estoque, agenda o aviso pelo próprio prazo e não conta como extintor", () => {
  const s = run(shop(), ["v", { ...sale, productId: "s", quantity: 5, unitPrice: 4000 }]);
  const recharge = s.products.find((p) => p.id === "s")!;
  assert.equal(recharge.stock, 0);
  assert.equal(itemName(recharge), "Recarga");
  assert.equal(s.validities[0].item, "Recarga");
  const t = totals(s);
  assert.deepEqual([t.revenue, t.cogs, t.unitsSold, t.servicesSold], [20000, 5000, 0, 5]);
  assert.throws(() => run(s, ["x", { ...buy, productId: "s" }]), /Serviços não têm entrada/);
  assert.throws(() => run(s, ["x", { kind: "adjustment", productId: "s", delta: 1, reason: "Contagem", notes: "" }]), /não têm estoque/);
  // Sem prazo de retorno, nada é agendado.
  const visit = run(shop(), ["t", { ...service, sku: "T", validityMonths: 0 }], ["v", { ...sale, productId: "t" }]);
  assert.equal(visit.validities.length, 0);
});

test("ajuste de estoque registra perda ou sobra, com o custo no resultado", () => {
  const lost = run(shop(), ["a", { kind: "adjustment", productId: "p", delta: -3, reason: "Avaria", notes: "Caiu" }]);
  assert.equal(lost.products[0].stock, 7);
  assert.equal(totals(lost).losses, 15000);
  assert.equal(totals(lost).profit, -15000);
  const found = run(lost, ["b", { kind: "adjustment", productId: "p", delta: 1, reason: "Contagem", notes: "" }]);
  assert.equal(totals(found).losses, 10000);
  assert.equal(totals(found).stockChange, 8);
  assert.throws(() => run(lost, ["c", { kind: "adjustment", productId: "p", delta: -8, reason: "Avaria", notes: "" }]), /insuficiente/);
  assert.throws(() => run(lost, ["c", { kind: "adjustment", productId: "p", delta: 0, reason: "Avaria", notes: "" }]), /diferente do estoque atual/);
});

test("venda cria o cliente uma vez só, pelo nome, e guarda o telefone", () => {
  const s = run(shop(), ["v1", { ...sale, phone: undefined }], ["v2", { ...sale, party: " hotel serra ", quantity: 1 }]);
  assert.equal(s.customers.length, 1);
  assert.equal(s.customers[0].phone, "(15) 3271-0000");
  assert.equal(s.quotations[1].client, "Hotel Serra");
  const card = customerCard(s, s.customers[0].id);
  assert.equal(card.bought, 30000);
  assert.equal(card.lastSale, now);
  assert.equal(card.quotations.length, 2);
});

test("cadastro de cliente confere o documento e não repete CPF ou CNPJ", () => {
  const base = { kind: "customer", name: "Ana", document: "529.982.247-25", stateRegistration: "", phone: "", email: "", zip: "18200-000", street: "", number: "", complement: "", district: "", city: "", state: "sp", notes: "" };
  const s = run(emptyStore(), ["c", base]);
  assert.equal(s.customers[0].document, "52998224725");
  assert.equal(s.customers[0].zip, "18200000");
  assert.equal(s.customers[0].state, "SP");
  assert.throws(() => run(s, ["d", { ...base, name: "Outra" }]), /Já existe um cliente/);
  assert.throws(() => run(s, ["d", { ...base, document: "111.111.111-11" }]), /Informe um CPF ou CNPJ válido/);
  assert.equal(run(s, ["e", { ...base, id: "c", name: "Ana Lima" }]).customers[0].name, "Ana Lima");
});

test("cancelar venda devolve estoque e tira a venda de todas as contas", () => {
  const sold = run(shop(), ["v", { ...sale, payment: installments([now, 5000, true], [addMonths(now, 1), 15000, false]) }]);
  const s = run(sold, ["x", { kind: "operation_cancel", operationId: "v", reason: "Lançada em dobro" }]);
  assert.equal(s.products[0].stock, 10);
  assert.equal(s.products[0].cost, 5000);
  assert.equal(s.quotations[0].status, "cancelled");
  assert.equal(s.validities[0].status, "dismissed");
  assert.ok(s.bills.filter((b) => b.operationId === "v").every((b) => b.status === "cancelled"));
  assert.equal(s.movements.find((m) => m.id === "v")!.note, "Lançada em dobro");
  const t = totals(s);
  assert.deepEqual([t.revenue, t.profit, t.received, t.salesCount], [0, 0, 0, 0]);
  assert.throws(() => run(s, ["y", { kind: "operation_cancel", operationId: "v", reason: "De novo" }]), /já cancelado/);
});

test("cancelar compra desfaz o custo médio e recusa unidades que já saíram", () => {
  const two = run(shop(), ["c2", { ...buy, quantity: 10, unitPrice: 7000 }]);
  assert.equal(two.products[0].cost, 6000);
  const s = run(two, ["x", { kind: "operation_cancel", operationId: "c2", reason: "Nota errada" }]);
  assert.deepEqual([s.products[0].stock, s.products[0].cost], [10, 5000]);
  const sold = run(shop(), ["v", sale]);
  assert.throws(() => run(sold, ["x", { kind: "operation_cancel", operationId: "compra", reason: "Nota errada" }]), /já saiu do estoque/);
});

test("devolução parcial: estoque, resultado, validade e parcelas em aberto primeiro", () => {
  const sold = run(shop(), ["v", { ...sale, quantity: 4, payment: installments([now, 25000, true], [addMonths(now, 1), 15000, false]) }]);
  const back = (quantity: number, restock = true) => ({ kind: "sale_return", operationId: "v", date: now, items: [{ movementId: "v", quantity }], restock, reason: "Desistiu" });
  const s = run(sold, ["d", back(1)]);
  assert.equal(s.products[0].stock, 7);
  assert.equal(s.validities[0].quantity, 3);
  // Devolveu R$ 100,00: abate da parcela em aberto, sem mexer no que já entrou.
  assert.deepEqual(s.bills.filter((b) => b.operationId === "v").map((b) => [b.status, b.amount]), [["paid", 25000], ["open", 5000]]);
  assert.equal(totals(s).revenue, 30000);
  assert.equal(totals(s).cogs, 15000);
  // Mais dois: quita os R$ 50,00 restantes e devolve R$ 150,00 em dinheiro.
  const s2 = run(s, ["e", back(2, false)]);
  assert.equal(s2.products[0].stock, 7);
  assert.equal(s2.bills.find((b) => b.direction === "out" && b.operationId === "v")!.amount, 15000);
  assert.equal(totals(s2).cash, 25000 - 50000 - 15000);
  // Sem voltar ao estoque, o custo continua na conta.
  assert.equal(totals(s2).cogs, 15000);
  assert.equal(totals(s2).stockChange, 10 - 4 + 1);
  assert.throws(() => run(s2, ["f", back(2)]), /passa do que foi vendido/);
  assert.throws(() => run(s2, ["f", { kind: "operation_cancel", operationId: "v", reason: "x" }]), /já tem devolução/);
  assert.equal(run(s2, ["g", back(1)]).validities[0].status, "dismissed");
  assert.equal(operationCard(s2, "v").movements.length, 3);
});

test("orçamento não mexe em estoque nem dinheiro; aprovado vira venda com o mesmo número", () => {
  const quote = { kind: "quote", party: "Padaria", phone: "", date: now, validUntil: addMonths(now, 1), paymentTerms: "PIX", notes: "", items: [{ productId: "p", quantity: 3, unitPrice: 9000 }] };
  const s = run(shop(), ["q", quote]);
  assert.equal(s.products[0].stock, 10);
  assert.equal(s.quotations[0].status, "open");
  assert.equal(totals(s).revenue, 0);
  const edited = run(s, ["q2", { ...quote, id: "q", items: [{ productId: "p", quantity: 4, unitPrice: 9000 }] }], ["q3", { kind: "quote_status", quotationId: "q", status: "approved" }]);
  assert.equal(edited.quotations.length, 1);
  const sold = run(edited, ["v", { kind: "quote_sell", quotationId: "q", date: now }]);
  assert.equal(sold.products[0].stock, 6);
  assert.deepEqual([sold.quotations[0].status, sold.quotations[0].number, sold.quotations[0].soldOn], ["sold", 1, now]);
  assert.equal(totals(sold).received, 36000);
  assert.throws(() => run(sold, ["v2", { kind: "quote_sell", quotationId: "q", date: now }]), /vira venda/);
  assert.throws(() => run(sold, ["e", { ...quote, id: "q" }]), /não pode mais ser alterado/);
  assert.throws(() => run(shop(), ["q", { ...quote, validUntil: daysBefore(now, 1) }]), /validade do orçamento/);
  // Estoque curto só impede a venda, nunca o orçamento.
  const many = run(shop(), ["q", { ...quote, items: [{ productId: "p", quantity: 50, unitPrice: 9000 }] }]);
  assert.throws(() => run(many, ["v", { kind: "quote_sell", quotationId: "q", date: now }]), /insuficiente/);
});

test("parcelas somam o total; baixa parcial deixa o restante em aberto", () => {
  const plan = installments([addMonths(now, 1), 10000, false], [addMonths(now, 2), 10000, false]);
  const s = run(shop(), ["v", { ...sale, payment: plan }]);
  const [first] = s.bills.filter((b) => b.direction === "in");
  assert.deepEqual([first.installment, first.installments, first.status], [1, 2, "open"]);
  assert.equal(totals(s).received, 0);
  assert.equal(totals(s).revenue, 20000);
  const part = run(s, ["r", { kind: "bill_pay", billId: first.id, date: now, method: "pix", amount: 4000 }]);
  assert.equal(totals(part).received, 4000);
  assert.deepEqual(part.bills.filter((b) => b.direction === "in" && b.status === "open").map((b) => b.amount).sort(), [10000, 6000].sort());
  const undone = run(part, ["u", { kind: "bill_reopen", billId: first.id }]);
  assert.equal(totals(undone).received, 0);
  assert.throws(() => run(s, ["r", { kind: "bill_pay", billId: first.id, date: now, method: "pix", amount: 10001 }]), /até o total/);
  assert.throws(() => run(shop(), ["v", { ...sale, payment: installments([now, 1, true]) }]), /somar o total/);
  assert.throws(() => run(s, ["a", { kind: "customer_archive", customerId: s.customers[0].id }]), /valores em aberto/);
  assert.deepEqual(splitAmount(10000, 3), [3334, 3333, 3333]);
});

test("ordem de serviço: entrega registra a venda e atualiza cada extintor", () => {
  const unit = { kind: "unit", customerId: "c", type: "Pó ABC", capacity: "4 kg", serial: "A1", brand: "", madeYear: 2020, seal: "", location: "Recepção", lastService: null, nextService: null, lastHydro: null, nextHydro: null, notes: "" };
  const base = run(shop(),
    ["c", { kind: "customer", name: "Hotel Serra", document: "", stateRegistration: "", phone: "", email: "", zip: "", street: "", number: "", complement: "", district: "", city: "", state: "", notes: "" }],
    ["u1", unit], ["u2", { ...unit, serial: "A2" }],
    ["q", { kind: "quote", party: "Hotel Serra", date: now, validUntil: now, paymentTerms: "PIX", notes: "", items: [{ productId: "s", quantity: 2, unitPrice: 4000 }] }],
    ["o", { kind: "order", party: "Hotel Serra", quotationId: "q", date: now, promisedOn: null, technician: "Marcos", notes: "", items: [{ productId: "s", quantity: 2, unitPrice: 4000 }], unitIds: ["u1", "u2"] }]);
  assert.equal(base.quotations[0].status, "approved");
  assert.equal(searchStore(base, "quotations", "", "pending", 0).items[0].orderId, "o");
  assert.equal(searchStore(base, "orders", "a2", "pending", 0).total, 1);
  assert.throws(() => run(base, ["v", { kind: "quote_sell", quotationId: "q", date: now }]), /ordem de serviço/);
  const finish = { kind: "order_finish", orderId: "o", date: now, units: [
    { unitId: "u1", level: 2, seal: "SL-9", hydro: false, nextHydro: null, result: "approved" },
    { unitId: "u2", level: 3, seal: "", hydro: true, nextHydro: null, result: "condemned" },
  ] };
  assert.throws(() => run(base, ["f", { ...finish, units: finish.units.slice(1) }]), /cada extintor/);
  const s = run(base, ["f", finish]);
  assert.deepEqual([s.orders[0].status, s.quotations.length, s.quotations[0].status], ["done", 1, "sold"]);
  assert.equal(totals(s).revenue, 8000);
  const [u1, u2] = s.units;
  assert.deepEqual([u1.seal, u1.nextService, u1.nextHydro, u1.active], ["SL-9", addMonths(now, 12), null, true]);
  assert.deepEqual([u2.active, u2.nextHydro], [false, addMonths(now, 60)]);
  // Cancelar a venda devolve a ordem para "pronta".
  assert.equal(run(s, ["x", { kind: "operation_cancel", operationId: "q", reason: "Valor errado" }]).orders[0].status, "ready");
});

test("recarga vendida a partir do aviso encerra o aviso antigo e abre o próximo", () => {
  const old = run(shop(), ["a", { kind: "validity", client: "Hotel Serra", item: "Pó ABC · 4 kg", quantity: 2, startDate: daysBefore(now, 360) }]);
  const s = run(old, ["v", { ...sale, productId: "s", validityId: "a" }]);
  assert.deepEqual(s.validities.map((v) => v.status), ["renewed", "pending"]);
  assert.throws(() => run(s, ["w", { ...sale, productId: "s", validityId: "a" }]), /já resolvida/);
});

test("banco sem a atualização mantém a conta de caixa anterior", () => {
  const { bills: _, ...old } = run(shop(), ["v", sale]);
  const store = withDefaults(old as Store);
  assert.equal(store.legacy, true);
  assert.equal(summarize(store, now, now).cash, 20000 - 50000 - 2000);
});

test("demonstração é coerente: ids únicos, referências válidas e buscas funcionando", () => {
  const s = withDefaults(demoStore());
  for (const list of [s.products, s.movements, s.customers, s.bills, s.units, s.quotations, s.orders, s.validities])
    assert.equal(new Set(list.map((x) => x.id)).size, list.length);
  const known = new Set(s.customers.map((c) => c.id));
  for (const x of [...s.units, ...s.orders, ...s.quotations]) assert.ok(known.has(x.customerId!), x.id);
  for (const what of ["quotations", "orders", "customers", "units"] as const) assert.ok(searchStore(s, what, "", "all", 0).total > 0, what);
  assert.ok(s.bills.some((b) => b.direction === "in" && b.status === "open" && b.dueDate < now));
  const order = s.orders[0];
  const done = run(s, ["f", { kind: "order_finish", orderId: order.id, date: now, units: order.units.map((u) => ({ unitId: u.unitId, level: 2, seal: "S", hydro: false, nextHydro: null, result: "approved" })) }]);
  assert.equal(done.orders[0].status, "done");
});
