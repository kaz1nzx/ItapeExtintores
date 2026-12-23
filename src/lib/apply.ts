import {
  DEFAULT_PAYMENT_TERMS,
  HYDRO_MONTHS,
  QUOTATION_COMPANY,
  VALIDITY_MONTHS,
  addMonths,
  checkCommand,
  documentNumber,
  dueFixed,
  firstFixedDue,
  fixedDue,
  itemName,
  itemsTotal,
  operationOf,
  today,
  type Bill,
  type Command,
  type Customer,
  type Item,
  type Movement,
  type Order,
  type Payment,
  type Product,
  type Quotation,
  type Store,
  type User,
} from "./domain";

// As mesmas regras de itape_private.apply_command, em memória. Servem à
// demonstração e à resposta imediata da tela: em conta real, quem decide é o
// banco, e o que ele devolve substitui este resultado.

type Line = { productId: string; quantity: number; unitPrice: number };
type Sale = {
  operation: string;
  // Prefixo dos ids das linhas criadas.
  id: string;
  date: string;
  party: string;
  phone: string;
  customerId?: string;
  track: boolean;
};
const RETURN_BILL = "Devolução ao cliente";
const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("pt-BR") === b.trim().toLocaleLowerCase("pt-BR");
const find = <T extends { id: string }>(list: T[], id: string, message: string) => {
  const found = list.find((x) => x.id === id);
  if (!found) throw new Error(message);
  return found;
};

export function applyCommand(
  store: Store,
  input: unknown,
  actor: User,
  id: string,
  createdAt = new Date().toISOString(),
): Store {
  const cmd = checkCommand(input);
  const selling =
    cmd.kind === "sale" || (cmd.kind === "batch" && cmd.operation === "sale");
  if (actor.role !== "admin" && !selling)
    throw new Error("Somente administradores podem executar esta ação.");
  const next = structuredClone(store);
  run(next, cmd, actor.name, id, createdAt);
  next.version += 1;
  return next;
}

function run(next: Store, cmd: Command, actor: string, id: string, createdAt: string) {
  const company = { ...(next.company ?? QUOTATION_COMPANY) };
  const sell = (list: Line[], sale: Sale) =>
    moveItems(next, list, "sale", sale, actor, createdAt);
  switch (cmd.kind) {
    case "company":
      next.company = { ...cmd.company };
      return;
    case "goal":
      next.settings.goals = { ...next.settings.goals, [cmd.month]: cmd.amount };
      return;
    case "recharge_price":
      next.settings.rechargePrice = cmd.amount;
      return;
    case "product":
      return saveProduct(next, cmd, id);
    case "archive": {
      const p = activeProduct(next, cmd.productId);
      if (p.stock !== 0) throw new Error("Só é possível arquivar produtos sem estoque.");
      p.active = false;
      return;
    }
    case "adjustment": {
      const p = activeProduct(next, cmd.productId);
      if (p.service) throw new Error("Serviços não têm estoque.");
      if (p.stock + cmd.delta < 0) throw shortage(p);
      next.movements.push({
        id, operationId: id, productId: p.id, productName: p.name, kind: cmd.delta < 0 ? "loss" : "gain",
        quantity: Math.abs(cmd.delta), unitPrice: 0, unitCost: p.cost, tax: 0, date: today(),
        party: cmd.reason, note: cmd.notes, actor, createdAt,
      });
      p.stock += cmd.delta;
      return;
    }
    case "sale":
    case "purchase":
    case "batch": {
      const operation = cmd.kind === "batch" ? cmd.operation : cmd.kind;
      const list = cmd.kind === "batch" ? cmd.items : [cmd];
      const lineId = (i: number) => (cmd.kind === "batch" ? `${id}-${i}` : id);
      if (operation === "purchase") {
        moveItems(next, list, "purchase", { operation: id, id, date: cmd.date, party: cmd.party, phone: "", track: false }, actor, createdAt, lineId);
        addBills(next, { direction: "out", operationId: id, party: cmd.party, description: "Compra de estoque" }, itemsTotal(list), cmd.payment, cmd.date);
        return;
      }
      const items = pricedItems(next, list);
      const buyer = customerFor(next, cmd, id);
      if (cmd.validityId) {
        const v = next.validities.find((v) => v.id === cmd.validityId && v.status === "pending");
        if (!v || v.startDate > cmd.date) throw new Error("Validade não encontrada ou já resolvida.");
        v.status = "renewed";
        v.resolvedAt = cmd.date;
      }
      const number = nextNumber(next.quotations, cmd.date);
      const phone = cmd.phone || buyer.phone;
      moveItems(next, list, "sale", { operation: id, id, date: cmd.date, party: buyer.name, phone, customerId: buyer.id, track: cmd.track !== false }, actor, createdAt, lineId);
      next.quotations.push({
        id, number, date: cmd.date, client: buyer.name, customerId: buyer.id, phone,
        paymentTerms: cmd.quotation?.paymentTerms ?? DEFAULT_PAYMENT_TERMS, notes: cmd.quotation?.notes ?? "",
        company, items, status: "sold", validUntil: null, soldOn: cmd.date, createdAt,
      });
      addBills(next, { direction: "in", operationId: id, party: buyer.name, customerId: buyer.id, description: `Venda ${documentNumber(number, cmd.date)}` }, itemsTotal(list), cmd.payment, cmd.date);
      return;
    }
    case "quote": {
      if (cmd.validUntil < cmd.date)
        throw new Error("A validade do orçamento deve ser igual ou posterior à data dele.");
      const items = pricedItems(next, cmd.items);
      const buyer = customerFor(next, cmd, id);
      const fields = {
        client: buyer.name, customerId: buyer.id, phone: cmd.phone || buyer.phone, validUntil: cmd.validUntil,
        paymentTerms: cmd.paymentTerms, notes: cmd.notes, items, company, status: "open" as const,
      };
      if (cmd.id) Object.assign(openQuote(next, cmd.id, ["open", "approved", "rejected"]), fields);
      else
        next.quotations.push({ id, number: nextNumber(next.quotations, cmd.date), date: cmd.date, soldOn: null, createdAt, ...fields });
      return;
    }
    case "quote_status":
      openQuote(next, cmd.quotationId, ["open", "approved", "rejected"]).status = cmd.status;
      return;
    case "quote_sell": {
      const q = openQuote(next, cmd.quotationId, ["open", "approved"], "Só um orçamento em aberto ou aprovado vira venda.");
      if (cmd.date < q.date) throw new Error("A venda não pode ser anterior ao orçamento.");
      if (next.orders.some((o) => o.quotationId === q.id && ["open", "doing", "ready"].includes(o.status)))
        throw new Error("Este orçamento está em uma ordem de serviço. Conclua a ordem para registrar a venda.");
      sell(q.items, { operation: q.id, id, date: cmd.date, party: q.client, phone: q.phone, customerId: q.customerId ?? undefined, track: cmd.track !== false });
      q.status = "sold";
      q.soldOn = cmd.date;
      addBills(next, { direction: "in", operationId: q.id, party: q.client, customerId: q.customerId ?? undefined, description: `Venda ${documentNumber(q.number, q.date)}` }, itemsTotal(q.items), cmd.payment, cmd.date);
      return;
    }
    case "operation_cancel":
      return cancelOperation(next, cmd.operationId, cmd.reason, createdAt);
    case "sale_return":
      return returnSale(next, cmd, actor, id, createdAt);
    case "customer": {
      const { kind: _, id: existing, ...fields } = cmd;
      if (fields.document && next.customers.some((c) => c.active && c.document === fields.document && c.id !== existing))
        throw new Error("Já existe um cliente com este CPF ou CNPJ.");
      if (existing) Object.assign(activeCustomer(next, existing), fields);
      else next.customers.push({ ...fields, id, active: true });
      return;
    }
    case "customer_archive":
      if (next.bills.some((b) => b.customerId === cmd.customerId && b.status === "open"))
        throw new Error("Este cliente tem valores em aberto. Receba ou cancele antes de arquivar.");
      activeCustomer(next, cmd.customerId).active = false;
      return;
    case "unit": {
      activeCustomer(next, cmd.customerId);
      const { kind: _, id: existing, ...fields } = cmd;
      if (existing) {
        const unit = next.units.find((u) => u.id === existing && u.active && u.customerId === cmd.customerId);
        if (!unit) throw new Error("Extintor não encontrado.");
        Object.assign(unit, fields);
      } else next.units.push({ ...fields, id, active: true });
      return;
    }
    case "unit_archive": {
      const unit = next.units.find((u) => u.id === cmd.unitId && u.active);
      if (!unit) throw new Error("Extintor não encontrado.");
      unit.active = false;
      return;
    }
    case "order":
      return saveOrder(next, cmd, id);
    case "order_status":
      openOrder(next, cmd.orderId).status = cmd.status;
      return;
    case "order_finish":
      return finishOrder(next, cmd, actor, id, createdAt);
    case "receivable": {
      const buyer = customerFor(next, cmd, id);
      next.bills.push({
        id, direction: "in", operationId: id, customerId: buyer.id, party: buyer.name, description: cmd.description,
        amount: cmd.amount, installment: 1, installments: 1, dueDate: cmd.dueDate, method: "", status: "open",
      });
      return;
    }
    case "bill_pay": {
      const bill = openBill(next, cmd.billId);
      if (cmd.amount > bill.amount) throw new Error("Informe um valor até o total da parcela.");
      if (cmd.amount < bill.amount) next.bills.push({ ...bill, id, amount: bill.amount - cmd.amount });
      Object.assign(bill, { status: "paid", paidOn: cmd.date, amount: cmd.amount, method: cmd.method });
      return;
    }
    case "bill_reopen": {
      const bill = next.bills.find((b) => b.id === cmd.billId && b.status === "paid" && b.description !== RETURN_BILL);
      if (!bill) throw new Error("Conta não encontrada ou já em aberto.");
      bill.status = "open";
      delete bill.paidOn;
      return;
    }
    case "bill_update": {
      const bill = openBill(next, cmd.billId);
      if (cmd.amount !== undefined && cmd.amount !== bill.amount) {
        const expense = next.expenses.find(
          (e) => e.id === bill.operationId && !e.cancelledAt && e.amount === bill.amount && bill.installments === 1,
        );
        if (!expense) throw new Error("Só é possível mudar o valor de uma despesa inteira em aberto.");
        expense.amount = bill.amount = cmd.amount;
      }
      bill.dueDate = cmd.dueDate;
      return;
    }
    case "fixed": {
      const list = (next.settings.fixed ??= []);
      const fields = { description: cmd.description, amount: cmd.amount, day: cmd.day };
      if (cmd.id) {
        const item = find(list, cmd.id, "Despesa fixa não encontrada.");
        Object.assign(item, fields, { next: fixedDue(item.next, cmd.day) });
      } else {
        if (list.length >= 60) throw new Error("Limite de 60 despesas fixas atingido.");
        list.push({ id, ...fields, next: firstFixedDue(cmd.day, cmd.thisMonth === true) });
      }
      postFixed(next, createdAt);
      return;
    }
    case "fixed_remove": {
      const list = next.settings.fixed ?? [];
      find(list, cmd.fixedId, "Despesa fixa não encontrada.");
      next.settings.fixed = list.filter((f) => f.id !== cmd.fixedId);
      return;
    }
    case "reminder":
      next.reminders.push({ id, title: cmd.title, notes: cmd.notes, date: cmd.date, status: "pending", createdAt });
      return;
    case "reminder_complete": {
      const reminder = next.reminders.find((r) => r.id === cmd.reminderId && r.status === "pending");
      if (!reminder) throw new Error("Lembrete não encontrado ou já concluído.");
      reminder.status = "done";
      return;
    }
    case "validity": {
      const buyer = customerFor(next, { ...cmd, party: cmd.client }, id);
      next.validities.push({
        id, client: buyer.name, phone: cmd.phone || buyer.phone, item: cmd.item, quantity: cmd.quantity,
        startDate: cmd.startDate, dueDate: addMonths(cmd.startDate, VALIDITY_MONTHS),
        status: "pending", movementId: null, resolvedAt: null, createdAt,
      });
      return;
    }
    case "validity_renew":
    case "validity_dismiss": {
      const v = next.validities.find((v) => v.id === cmd.validityId && v.status === "pending");
      if (!v) throw new Error("Validade não encontrada ou já resolvida.");
      if (cmd.kind === "validity_dismiss") {
        v.status = "dismissed";
        v.resolvedAt = today();
        return;
      }
      if (cmd.date < v.startDate)
        throw new Error("A renovação deve ser igual ou posterior ao início da validade.");
      v.status = "renewed";
      v.resolvedAt = cmd.date;
      // A recarga reinicia o ciclo: um novo lembrete para o mesmo cliente.
      next.validities.push({
        ...v, id, startDate: cmd.date, dueDate: addMonths(cmd.date, VALIDITY_MONTHS),
        status: "pending", movementId: null, resolvedAt: null, createdAt,
      });
      return;
    }
    case "expense":
      next.expenses.push({ id, description: cmd.description, amount: cmd.amount, date: cmd.date, actor, createdAt });
      addBills(next, { direction: "out", operationId: id, party: cmd.description, description: "Despesa" }, cmd.amount, cmd.payment, cmd.date);
      return;
  }
}

const shortage = (p: Product) =>
  new Error(`Estoque insuficiente de ${p.name}. Disponível: ${p.stock} unidades.`);
function activeProduct(store: Store, id: string) {
  const p = find(store.products, id, "Produto não encontrado.");
  if (!p.active) throw new Error("Produto não encontrado.");
  return p;
}
function activeCustomer(store: Store, id: string) {
  const c = find(store.customers, id, "Cliente não encontrado.");
  if (!c.active) throw new Error("Cliente não encontrado.");
  return c;
}
function openBill(store: Store, id: string) {
  const bill = store.bills.find((b) => b.id === id && b.status === "open");
  if (!bill) throw new Error("Conta não encontrada ou já resolvida.");
  return bill;
}
function openOrder(store: Store, id: string) {
  const order = store.orders.find((o) => o.id === id && ["open", "doing", "ready"].includes(o.status));
  if (!order) throw new Error("Esta ordem não pode mais ser alterada.");
  return order;
}
function openQuote(
  store: Store,
  id: string,
  allowed: NonNullable<Quotation["status"]>[],
  message = "Este orçamento não pode mais ser alterado.",
) {
  const q = store.quotations.find((q) => q.id === id && allowed.includes(q.status ?? "sold"));
  if (!q) throw new Error(message);
  return q;
}
const nextNumber = (list: { number: number; date: string }[], date: string) =>
  list
    .filter((q) => q.date.slice(0, 4) === date.slice(0, 4))
    .reduce((max, q) => Math.max(max, q.number), 0) + 1;

function saveProduct(store: Store, cmd: Extract<Command, { kind: "product" }>, id: string) {
  const { kind: _, id: existing, service, validityMonths, ...fields } = cmd;
  if (store.products.some((p) => p.sku.toLowerCase() === cmd.sku.toLowerCase() && p.id !== existing))
    throw new Error("Este código já está cadastrado.");
  if (!existing) {
    if (!service && !cmd.capacity) throw new Error("Informe a capacidade do produto.");
    store.products.push({
      ...fields, id, stock: 0, active: true, service: service ?? false, validityMonths: validityMonths ?? VALIDITY_MONTHS,
    });
    return;
  }
  const p = activeProduct(store, existing);
  if (!p.service && !cmd.capacity) throw new Error("Informe a capacidade do produto.");
  // Average inventory cost changes only through purchases while stock exists.
  if (p.stock > 0 && cmd.cost !== p.cost)
    throw new Error("Com estoque disponível, o custo é atualizado pelas entradas de compra.");
  Object.assign(p, fields, validityMonths === undefined ? {} : { validityMonths });
}

// O cliente escolhido, o que já existe com o mesmo nome ou um novo.
function customerFor(
  store: Store,
  who: { customerId?: string; party: string; phone?: string },
  id: string,
): Customer {
  let c = who.customerId
    ? activeCustomer(store, who.customerId)
    : store.customers.find((c) => c.active && sameName(c.name, who.party));
  if (!c) {
    c = { id: `${id}-cliente`, name: who.party, document: "", phone: who.phone ?? "", city: "", active: true };
    store.customers.push(c);
  }
  if (!c.phone && who.phone) c.phone = who.phone;
  return c;
}

const pricedItems = (store: Store, list: Line[]): Item[] =>
  list.map(({ productId, quantity, unitPrice }) => ({
    productId, name: itemName(activeProduct(store, productId)), quantity, unitPrice,
  }));

function addBills(
  store: Store,
  base: Pick<Bill, "direction" | "operationId" | "party" | "customerId" | "description">,
  total: number,
  payment: Payment | undefined,
  date: string,
) {
  if (total <= 0) return;
  const parts = payment?.installments ?? [{ dueDate: date, amount: total, paid: true }];
  if (parts.reduce((a, p) => a + p.amount, 0) !== total)
    throw new Error("As parcelas precisam somar o total.");
  parts.forEach((part, i) =>
    store.bills.push({
      ...base,
      id: `${base.operationId}-parcela-${store.bills.length}`,
      amount: part.amount, installment: i + 1, installments: parts.length,
      dueDate: part.paid ? date : part.dueDate, method: payment?.method ?? "",
      ...(part.paid ? { status: "paid" as const, paidOn: date } : { status: "open" as const }),
    }),
  );
}

// Lança as contas das despesas fixas que já entram agora. Em conta real, o banco
// faz o mesmo sempre que a tela pede os dados (itape_private.post_fixed).
export function postFixed(store: Store, createdAt = new Date().toISOString()) {
  for (const item of store.settings.fixed ?? []) {
    const { dates, next } = dueFixed(item);
    for (const date of dates) {
      const id = `${item.id}-${date}`;
      store.expenses.push({ id, description: item.description, amount: item.amount, date, actor: "Despesa fixa", createdAt });
      store.bills.push({
        id: `${id}-parcela`, direction: "out", operationId: id, party: item.description, description: "Despesa fixa",
        amount: item.amount, installment: 1, installments: 1, dueDate: date, method: "", status: "open",
      });
    }
    item.next = next;
  }
}

// Itens de uma operação, aplicados em sequência: o custo médio e o estoque de
// cada linha já enxergam as linhas anteriores da mesma remessa.
function moveItems(
  store: Store,
  list: Line[],
  kind: "sale" | "purchase",
  shared: Sale,
  actor: string,
  createdAt: string,
  lineId = (i: number) => `${shared.id}-${i}`,
) {
  list.forEach((item, i) => {
    const p = activeProduct(store, item.productId);
    if (p.service && kind === "purchase") throw new Error("Serviços não têm entrada de estoque.");
    if (!p.service) {
      if (kind === "sale" && p.stock < item.quantity) throw shortage(p);
      const lastDate = store.movements
        .filter((m) => m.productId === p.id && !m.cancelledAt)
        .reduce((last, m) => (m.date > last ? m.date : last), "");
      if (shared.date < lastDate)
        throw new Error("A data deve ser igual ou posterior à última movimentação deste produto.");
    }
    if (kind === "purchase") {
      if (p.stock + item.quantity > 100_000) throw new Error("Limite de estoque excedido.");
      p.cost = Math.round((p.stock * p.cost + item.quantity * item.unitPrice) / (p.stock + item.quantity));
    }
    const id = lineId(i);
    store.movements.push({
      id, operationId: shared.operation, productId: p.id, productName: p.name, kind, quantity: item.quantity,
      unitPrice: item.unitPrice, unitCost: kind === "sale" ? p.cost : item.unitPrice, tax: kind === "sale" ? p.tax : 0,
      date: shared.date, party: shared.party, actor, createdAt,
      ...(kind === "sale" ? { quotationId: shared.operation } : {}),
      ...(shared.customerId ? { customerId: shared.customerId } : {}),
      ...(p.service ? { service: true } : {}),
    });
    if (!p.service) p.stock += kind === "sale" ? -item.quantity : item.quantity;
    // Cada extintor vendido ou recarregado volta a ser negócio: a validade já
    // nasce agendada para o cliente da venda.
    const months = p.validityMonths ?? VALIDITY_MONTHS;
    if (kind === "sale" && shared.track && months > 0)
      store.validities.push({
        id: `${id}-validade`, client: shared.party, phone: shared.phone, item: itemName(p), quantity: item.quantity,
        startDate: shared.date, dueDate: addMonths(shared.date, months), status: "pending", movementId: id,
        resolvedAt: null, createdAt,
      });
  });
}

// Unidades que voltam ao estoque, pelo custo com que saíram.
function restock(store: Store, m: Movement, quantity: number) {
  const p = find(store.products, m.productId, "Produto não encontrado.");
  if (p.service) return;
  p.cost = Math.round((p.stock * p.cost + quantity * m.unitCost) / (p.stock + quantity));
  p.stock += quantity;
  p.active = true;
}
const dropValidity = (store: Store, movementId: string) => {
  for (const v of store.validities)
    if (v.movementId === movementId && v.status === "pending") {
      v.status = "dismissed";
      v.resolvedAt = today();
    }
};

function cancelOperation(store: Store, operation: string, reason: string, at: string) {
  const lines = store.movements.filter((m) => operationOf(m) === operation);
  if (lines.some((m) => m.kind === "return"))
    throw new Error("Esta venda já tem devolução. Devolva os itens restantes em vez de cancelar.");
  let touched = false;
  for (const m of lines.reverse()) {
    if (m.cancelledAt || (m.kind !== "sale" && m.kind !== "purchase")) continue;
    if (m.kind === "sale") restock(store, m, m.quantity);
    else {
      const p = find(store.products, m.productId, "Produto não encontrado.");
      if (p.stock < m.quantity)
        throw new Error(`Parte das unidades de ${p.name} desta compra já saiu do estoque. Cancele as vendas antes ou use o ajuste de estoque.`);
      const left = p.stock - m.quantity;
      if (left > 0) p.cost = Math.max(0, Math.round((p.stock * p.cost - m.quantity * m.unitCost) / left));
      p.stock = left;
    }
    m.cancelledAt = at;
    m.note = reason;
    dropValidity(store, m.id);
    touched = true;
  }
  for (const q of store.quotations) if (q.id === operation && (q.status ?? "sold") === "sold") q.status = "cancelled";
  for (const o of store.orders)
    if (o.quotationId === operation && o.status === "done") {
      o.status = "ready";
      o.finishedOn = null;
    }
  for (const e of store.expenses)
    if (e.id === operation && !e.cancelledAt) {
      e.cancelledAt = at;
      touched = true;
    }
  for (const b of store.bills)
    if (b.operationId === operation && b.status !== "cancelled") {
      b.status = "cancelled";
      touched = true;
    }
  if (!touched) throw new Error("Registro não encontrado ou já cancelado.");
}

function returnSale(
  store: Store,
  cmd: Extract<Command, { kind: "sale_return" }>,
  actor: string,
  id: string,
  createdAt: string,
) {
  let rest = 0;
  let sold: Movement | undefined;
  cmd.items.forEach((item, i) => {
    const m = store.movements.find(
      (m) => m.id === item.movementId && operationOf(m) === cmd.operationId && m.kind === "sale" && !m.cancelledAt,
    );
    if (!m) throw new Error("Venda não encontrada ou já cancelada.");
    if (cmd.date < m.date) throw new Error("A devolução não pode ser anterior à venda.");
    const before = store.movements.filter((r) => r.originId === m.id).reduce((a, r) => a + r.quantity, 0);
    if (item.quantity > m.quantity - before)
      throw new Error("A quantidade devolvida passa do que foi vendido.");
    // Item que não volta ao estoque continua como custo: foi uma perda.
    const back = cmd.restock && !m.service;
    store.movements.push({
      ...m, id: `${id}-${i}`, kind: "return", quantity: item.quantity, unitCost: back ? m.unitCost : 0,
      date: cmd.date, originId: m.id, note: cmd.reason, actor, createdAt,
    });
    if (back) restock(store, m, item.quantity);
    const v = store.validities.find((v) => v.movementId === m.id && v.status === "pending");
    if (v && v.quantity > item.quantity) v.quantity -= item.quantity;
    else dropValidity(store, m.id);
    rest += item.quantity * m.unitPrice;
    sold = m;
  });
  // Primeiro abate o que o cliente ainda deve, da última parcela para a
  // primeira. O que sobrar foi dinheiro recebido: sai como devolução paga.
  const open = store.bills
    .filter((b) => b.operationId === cmd.operationId && b.direction === "in" && b.status === "open")
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate) || b.installment - a.installment);
  for (const bill of open) {
    if (rest <= 0) break;
    const part = Math.min(rest, bill.amount);
    if (part === bill.amount) bill.status = "cancelled";
    else bill.amount -= part;
    rest -= part;
  }
  addBills(store, { direction: "out", operationId: cmd.operationId, party: sold!.party, customerId: sold!.customerId, description: RETURN_BILL }, rest, undefined, cmd.date);
}

function saveOrder(store: Store, cmd: Extract<Command, { kind: "order" }>, id: string) {
  const items = pricedItems(store, cmd.items);
  const buyer = customerFor(store, cmd, id);
  const units = [...new Set(cmd.unitIds)].map((unitId) => {
    const u = store.units.find((u) => u.id === unitId && u.active && u.customerId === buyer.id);
    if (!u) throw new Error("Escolha extintores deste cliente.");
    return { unitId: u.id, type: u.type, capacity: u.capacity, serial: u.serial, location: u.location };
  });
  const fields = {
    customerId: buyer.id, client: buyer.name, phone: cmd.phone || buyer.phone, promisedOn: cmd.promisedOn,
    technician: cmd.technician, notes: cmd.notes, items, units,
  };
  if (cmd.id) {
    Object.assign(openOrder(store, cmd.id), fields);
    return;
  }
  if (cmd.quotationId) {
    const message = "Só um orçamento em aberto ou aprovado deste cliente vira ordem de serviço.";
    const q = openQuote(store, cmd.quotationId, ["open", "approved"], message);
    if (q.customerId !== buyer.id) throw new Error(message);
    if (store.orders.some((o) => o.quotationId === q.id && o.status !== "cancelled"))
      throw new Error("Este orçamento já tem uma ordem de serviço.");
    q.status = "approved";
  }
  store.orders.push({
    id, number: nextNumber(store.orders.map((o) => ({ number: o.number, date: o.openedOn })), cmd.date), status: "open",
    openedOn: cmd.date, finishedOn: null, quotationId: cmd.quotationId ?? null,
    company: { ...(store.company ?? QUOTATION_COMPANY) }, ...fields,
  });
}

function finishOrder(
  store: Store,
  cmd: Extract<Command, { kind: "order_finish" }>,
  actor: string,
  id: string,
  createdAt: string,
) {
  const order = openOrder(store, cmd.orderId);
  if (cmd.date < order.openedOn)
    throw new Error("A entrega não pode ser anterior à abertura da ordem.");
  order.units = order.units.map((entry) => {
    const done = cmd.units.find((u) => u.unitId === entry.unitId);
    if (!done) throw new Error("Informe o serviço feito em cada extintor da ordem.");
    const nextHydro = done.hydro ? (done.nextHydro ?? addMonths(cmd.date, HYDRO_MONTHS)) : null;
    if (nextHydro && nextHydro <= cmd.date)
      throw new Error("O próximo teste hidrostático deve ser depois da entrega.");
    const unit = store.units.find((u) => u.id === entry.unitId);
    if (unit) {
      const approved = done.result === "approved";
      // Condenado sai de uso; aprovado recebe o selo e as novas datas.
      unit.active &&= approved;
      if (approved && done.seal) unit.seal = done.seal;
      unit.lastService = cmd.date;
      unit.nextService = approved ? addMonths(cmd.date, VALIDITY_MONTHS) : null;
      if (done.hydro) {
        unit.lastHydro = cmd.date;
        unit.nextHydro = nextHydro;
      }
    }
    return { ...entry, level: done.level, seal: done.seal, hydro: done.hydro, nextHydro, result: done.result };
  });
  if (order.items.length) sellOrder(store, order, cmd, actor, id, createdAt);
  order.status = "done";
  order.finishedOn = cmd.date;
}

// A venda da ordem usa o orçamento que deu origem a ela ou cria um.
function sellOrder(
  store: Store,
  order: Order,
  cmd: Extract<Command, { kind: "order_finish" }>,
  actor: string,
  id: string,
  createdAt: string,
) {
  let q = store.quotations.find((q) => q.id === order.quotationId && ["open", "approved", "rejected"].includes(q.status ?? "sold"));
  if (!q) {
    q = {
      id, number: nextNumber(store.quotations, cmd.date), date: cmd.date, client: order.client, phone: order.phone,
      paymentTerms: cmd.paymentTerms || DEFAULT_PAYMENT_TERMS,
      notes: `Ordem de serviço ${documentNumber(order.number, order.openedOn)}`,
      company: { ...(store.company ?? QUOTATION_COMPANY) }, items: order.items, validUntil: null, createdAt,
    };
    store.quotations.push(q);
  }
  Object.assign(q, { status: "sold", soldOn: cmd.date, items: order.items, client: order.client, customerId: order.customerId });
  order.quotationId = q.id;
  moveItems(store, order.items, "sale", {
    operation: q.id, id, date: cmd.date, party: order.client, phone: order.phone, customerId: order.customerId, track: cmd.track !== false,
  }, actor, createdAt);
  addBills(store, { direction: "in", operationId: q.id, party: order.client, customerId: order.customerId, description: `Venda ${documentNumber(q.number, q.date)}` }, itemsTotal(order.items), cmd.payment, cmd.date);
}
