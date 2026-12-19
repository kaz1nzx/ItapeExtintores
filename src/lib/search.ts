import {
  ALERT_DAYS,
  daysBefore,
  documentNumber,
  operationOf,
  today,
  type Bill,
  type Customer,
  type Movement,
  type Order,
  type Quotation,
  type Store,
  type Unit,
} from "./domain";

// O que a tela pede por página ou por registro. Em conta real vem do banco
// (itape_search, itape_customer e itape_operation); estas funções respondem o
// mesmo a partir dos dados da demonstração.
export type ListKind = "quotations" | "orders" | "customers" | "units";
export type ListItem = { quotations: Quotation; orders: Order; customers: Customer; units: Unit };
export type Listing<K extends ListKind> = { total: number; items: ListItem[K][] };
export type CustomerCard = {
  customer: Customer;
  units: Unit[];
  quotations: Quotation[];
  // Vendas lançadas antes de o sistema emitir orçamento: só existem como movimentação.
  sales: { operation: string; date: string; total: number }[];
  orders: Order[];
  bills: Bill[];
  bought: number;
  lastSale: string | null;
};
export type OperationCard = { movements: Movement[]; bills: Bill[] };
export const PAGE_SIZE = 10;
// Teste hidrostático entra no aviso antes da manutenção: exige mais preparo.
export const HYDRO_ALERT_DAYS = 90;

const low = (text: string) => text.toLocaleLowerCase("pt-BR");
const lastFirst = <T extends { number: number }>(date: (x: T) => string) => (a: T, b: T) =>
  date(b).localeCompare(date(a)) || b.number - a.number;
const byQuotation = lastFirst<Quotation>((q) => q.date);
const byOrder = lastFirst<Order>((o) => o.openedOn);
export const nextDue = (u: Unit) =>
  [u.nextService, u.nextHydro].filter((d): d is string => !!d).sort()[0] ?? null;

export function searchStore<K extends ListKind>(
  store: Store,
  what: K,
  search: string,
  filter: string,
  page: number,
  size = PAGE_SIZE,
): Listing<K> {
  const needle = low(search.trim());
  const within = (text: string) => !needle || low(text).includes(needle);
  const clientOf = (u: Unit) => store.customers.find((c) => c.id === u.customerId)?.name ?? "";
  const lists: { [L in ListKind]: () => ListItem[L][] } = {
    quotations: () =>
      store.quotations
        .filter((q) => {
          const status = q.status ?? "sold";
          return (
            (filter === "all" || status === filter || (filter === "pending" && ["open", "approved"].includes(status))) &&
            within(`${q.client} ${documentNumber(q.number, q.date)}`)
          );
        })
        .map((q) => ({ ...q, orderId: store.orders.find((o) => o.quotationId === q.id && o.status !== "cancelled")?.id ?? null }))
        .sort(byQuotation),
    orders: () =>
      store.orders
        .filter(
          (o) =>
            (filter === "all" || o.status === filter || (filter === "pending" && ["open", "doing", "ready"].includes(o.status))) &&
            (within(`${o.client} ${documentNumber(o.number, o.openedOn)}`) ||
              o.units.some((u) => within(`${u.serial} ${u.seal ?? ""}`))),
        )
        .sort(byOrder),
    customers: () => store.customers,
    units: () =>
      store.units
        .filter(
          (u) =>
            u.active &&
            (filter === "all" ||
              (filter === "service" && !!u.nextService && u.nextService <= daysBefore(today(), -ALERT_DAYS)) ||
              (filter === "hydro" && !!u.nextHydro && u.nextHydro <= daysBefore(today(), -HYDRO_ALERT_DAYS))) &&
            within(`${clientOf(u)} ${u.serial} ${u.seal} ${u.location} ${u.type} ${u.capacity}`),
        )
        .map((u) => ({ ...u, client: clientOf(u) }))
        .sort((a, b) => (nextDue(a) ?? "9").localeCompare(nextDue(b) ?? "9")),
  };
  const found = lists[what]() as ListItem[K][];
  return { total: found.length, items: found.slice(page * size, page * size + size) };
}

export function customerCard(store: Store, id: string): CustomerCard {
  const customer = store.customers.find((c) => c.id === id);
  if (!customer) throw new Error("Cliente não encontrado.");
  const lines = store.movements.filter((m) => m.customerId === id && !m.cancelledAt);
  const sales = new Map<string, CustomerCard["sales"][number]>();
  for (const m of lines)
    if (m.kind === "sale" && !m.quotationId) {
      const operation = operationOf(m);
      const sale = sales.get(operation) ?? { operation, date: m.date, total: 0 };
      sale.total += m.quantity * m.unitPrice;
      sales.set(operation, sale);
    }
  return {
    customer,
    sales: [...sales.values()]
      .sort((a, b) => b.date.localeCompare(a.date) || b.operation.localeCompare(a.operation))
      .slice(0, 20),
    units: store.units.filter((u) => u.customerId === id && u.active),
    quotations: store.quotations.filter((q) => q.customerId === id).sort(byQuotation).slice(0, 20),
    orders: store.orders.filter((o) => o.customerId === id).sort(byOrder).slice(0, 20),
    bills: store.bills
      .filter((b) => b.customerId === id && b.status === "open" && b.direction === "in")
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    bought: lines.reduce(
      (a, m) => a + (m.kind === "sale" ? 1 : m.kind === "return" ? -1 : 0) * m.quantity * m.unitPrice,
      0,
    ),
    lastSale: lines.filter((m) => m.kind === "sale").map((m) => m.date).sort().at(-1) ?? null,
  };
}

export const operationCard = (store: Store, id: string): OperationCard => ({
  movements: store.movements.filter((m) => operationOf(m) === id),
  bills: store.bills.filter((b) => b.operationId === id),
});
