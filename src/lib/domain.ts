import { z } from "zod";
import { normalizeCnpj, validDocument } from "./document";

// Sem compilar validações com eval: o CSP do site bloqueia eval, e o zod nem
// chega a testar (o teste gera um alerta de violação no navegador).
z.config({ jitless: true });

export type Product = {
  id: string;
  name: string;
  sku: string;
  type: string;
  capacity: string;
  cost: number;
  price: number;
  tax: number;
  stock: number;
  minimum: number;
  active: boolean;
  // Serviço (recarga, manutenção, instalação): vendido sem baixar estoque.
  service?: boolean;
  // Meses até o próximo aviso ao cliente; 0 não agenda nada.
  validityMonths?: number;
};
// return: devolução de cliente; loss e gain: ajustes do saldo de estoque.
export type MovementKind = "sale" | "purchase" | "return" | "loss" | "gain";
export type Movement = {
  id: string;
  quotationId?: string | null;
  // Junta as linhas de uma mesma venda ou compra. Ausente em registros de um
  // banco sem a atualização: nesse caso vale o próprio id.
  operationId?: string;
  customerId?: string;
  // Na devolução, a linha da venda que voltou.
  originId?: string;
  service?: boolean;
  note?: string;
  // Cancelada: continua no histórico, fora de todas as contas.
  cancelledAt?: string;
  productId: string;
  productName: string;
  kind: MovementKind;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  tax: number;
  date: string;
  party: string;
  actor: string;
  createdAt: string;
};
export type Expense = {
  id: string;
  description: string;
  amount: number;
  date: string;
  actor: string;
  createdAt: string;
  cancelledAt?: string;
};
// Vencimento da recarga de extintores de um cliente. Nasce de uma venda (ou é
// registrado à mão, para recargas feitas fora do sistema) e fica pendente até
// ser renovado ou dispensado.
export type Validity = {
  id: string;
  client: string;
  phone: string;
  item: string;
  quantity: number;
  startDate: string;
  dueDate: string;
  status: "pending" | "renewed" | "dismissed";
  // Ausentes nas pendentes da janela de dados (itape_snapshot): a tela não usa.
  movementId?: string | null;
  resolvedAt?: string | null;
  createdAt?: string;
};
export type Reminder = {
  id: string;
  title: string;
  notes: string;
  date: string;
  status: "pending" | "done";
  createdAt: string;
};
// Preferências da conta. A meta vale do mês em que foi definida em diante,
// até ser trocada: mudar a meta de outubro não reescreve a de setembro.
export type Settings = {
  goals?: Record<string, number>;
  rechargePrice?: number;
  // Ausente em um banco sem a atualização.
  fixed?: FixedExpense[];
};
// Despesa de todo mês (aluguel, salário). `next` é o vencimento da próxima
// conta que ainda não foi lançada.
export type FixedExpense = { id: string; description: string; amount: number; day: number; next: string };
// Totais da conta inteira, para o que a janela de dados não alcança.
export type StoreCounts = {
  sales: number;
  purchases: number;
  quotations: number;
  openQuotations?: number;
  firstDate: string | null;
};
export const PAYMENT_METHODS = {
  pix: "PIX",
  cash: "Dinheiro",
  debit: "Cartão de débito",
  credit: "Cartão de crédito",
  boleto: "Boleto",
  transfer: "Transferência",
  other: "Outra forma",
} as const;
export type PaymentMethod = keyof typeof PAYMENT_METHODS;
// Uma parcela a receber (in) ou a pagar (out).
export type Bill = {
  id: string;
  direction: "in" | "out";
  operationId: string;
  customerId?: string;
  party: string;
  description: string;
  amount: number;
  installment: number;
  installments: number;
  dueDate: string;
  method: PaymentMethod | "";
  status: "open" | "paid" | "cancelled";
  paidOn?: string;
};
// Na janela de dados vêm só os campos da lista; a ficha completa vem de
// itape_customer.
export type Customer = {
  id: string;
  name: string;
  document: string;
  phone: string;
  city: string;
  active: boolean;
  stateRegistration?: string;
  email?: string;
  zip?: string;
  street?: string;
  number?: string;
  complement?: string;
  district?: string;
  state?: string;
  notes?: string;
};
// Um extintor do cliente, identificado pelo número do cilindro e pelo selo.
export type Unit = {
  id: string;
  customerId: string;
  type: string;
  capacity: string;
  serial: string;
  brand: string;
  madeYear: number | null;
  seal: string;
  location: string;
  lastService: string | null;
  nextService: string | null;
  lastHydro: string | null;
  nextHydro: string | null;
  notes: string;
  active: boolean;
  client?: string;
};
export type OrderUnit = {
  unitId: string;
  type: string;
  capacity: string;
  serial: string;
  location: string;
  // Preenchidos na entrega.
  level?: number;
  seal?: string;
  hydro?: boolean;
  nextHydro?: string | null;
  result?: "approved" | "condemned";
};
export type OrderStatus = "open" | "doing" | "ready" | "done" | "cancelled";
export type Item = { productId: string; name: string; quantity: number; unitPrice: number };
export type Order = {
  id: string;
  number: number;
  customerId: string;
  client: string;
  phone: string;
  status: OrderStatus;
  openedOn: string;
  promisedOn: string | null;
  finishedOn: string | null;
  technician: string;
  notes: string;
  quotationId: string | null;
  company: Company;
  items: Item[];
  units: OrderUnit[];
};
export type Store = {
  version: number;
  // Banco sem a atualização: sem clientes, contas, orçamentos antes da venda e
  // ordens de serviço.
  legacy?: boolean;
  // Com `since`, movimentações e despesas vêm só desta data em diante (mês
  // atual e anterior), as validades só pendentes e os orçamentos sob demanda.
  // Sem `since` (demonstração ou banco sem a atualização), está tudo aqui.
  since?: string | null;
  counts?: StoreCounts;
  company: Company | null;
  settings: Settings;
  products: Product[];
  movements: Movement[];
  expenses: Expense[];
  validities: Validity[];
  reminders: Reminder[];
  quotations: Quotation[];
  customers: Customer[];
  bills: Bill[];
  units: Unit[];
  orders: Order[];
};
export type Company = {
  name: string; suffix: string; cnpj: string; address: string;
  city: string; email: string; contact: string; phone: string;
};
export type QuotationStatus = "open" | "approved" | "rejected" | "sold" | "cancelled";
export type Quotation = {
  id: string;
  // Ausente em um banco sem a atualização, onde todo orçamento já é uma venda.
  status?: QuotationStatus;
  customerId?: string | null;
  validUntil?: string | null;
  soldOn?: string | null;
  // Ordem de serviço aberta a partir dele, quando há.
  orderId?: string | null;
  number: number;
  date: string;
  client: string;
  phone: string;
  paymentTerms: string;
  notes: string;
  company: Company;
  items: Item[];
  createdAt: string;
};
// Padrão para contas sem cadastro. Cada orçamento preserva os dados da emissão.
export const QUOTATION_COMPANY: Quotation["company"] = {
  name: "",
  suffix: "",
  cnpj: "",
  address: "",
  city: "",
  email: "",
  contact: "",
  phone: "",
};
export const DEFAULT_PAYMENT_TERMS = "PIX, Transferência Bancária, Boleto 28 dias";
export type User = { id: string; name: string; role: "admin" | "operator" };
export const emptyStore = (): Store => ({
  version: 0,
  company: null,
  settings: {},
  products: [],
  movements: [],
  expenses: [],
  validities: [],
  reminders: [],
  quotations: [],
  customers: [],
  bills: [],
  units: [],
  orders: [],
});
// Um banco ainda sem a atualização não devolve as listas mais novas.
export const withDefaults = (store: Store): Store => ({
  ...store,
  company: store.company ? { ...QUOTATION_COMPANY, ...store.company } : null,
  settings: store.settings ?? {},
  validities: store.validities ?? [],
  reminders: store.reminders ?? [],
  quotations: store.quotations ?? [],
  legacy: !Array.isArray(store.bills),
  customers: store.customers ?? [],
  bills: store.bills ?? [],
  units: store.units ?? [],
  orders: store.orders ?? [],
});
// Serviços podem não ter capacidade.
export const itemName = (p: Pick<Product, "name" | "capacity">) =>
  p.capacity.trim() ? `${p.name} · ${p.capacity}` : p.name;
// Número no formato 0001/2026, de orçamentos e ordens de serviço.
export const documentNumber = (number: number, date: string) =>
  `${String(number).padStart(4, "0")}/${date.slice(0, 4)}`;
export const itemsTotal = (items: Pick<Item, "quantity" | "unitPrice">[]) =>
  items.reduce((total, item) => total + item.quantity * item.unitPrice, 0);
export const operationOf = (m: Movement) => m.operationId ?? m.quotationId ?? m.id;
// Divide em partes iguais; os centavos que sobram entram nas primeiras.
export const splitAmount = (total: number, parts: number) =>
  Array.from({ length: parts }, (_, i) =>
    Math.floor(total / parts) + (i < total % parts ? 1 : 0),
  );
export const money = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export function today() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export function daysBefore(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}
// Validade da recarga, contada a partir da venda ou da recarga.
export const VALIDITY_MONTHS = 12;
// Teste hidrostático do cilindro: sugestão, editável em cada extintor.
export const HYDRO_MONTHS = 60;
// A partir de quantos dias antes do vencimento o cliente entra na lista de
// contato.
export const ALERT_DAYS = 30;
// Lembretes entram no aviso com menos de 30 dias e permanecem até a conclusão.
export function reminderNeedsAttention(reminder: Reminder, now = today()) {
  return reminder.status === "pending" && daysBetween(now, reminder.date) < ALERT_DAYS;
}
export function addMonths(date: string, months: number) {
  const [y, m, d] = date.split("-").map(Number);
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12);
  const month = index % 12;
  // Mesmo corte de fim de mês do Postgres em date + interval: 29/02 + 12
  // meses vira 28/02, e o servidor e a tela sempre concordam na data.
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}
// Vencimento no mês da data informada; dia 31 cai no último dia dos meses curtos.
export const fixedDue = (monthOf: string, day: number) => {
  const last = Number(daysBefore(addMonths(`${monthOf.slice(0, 7)}-01`, 1), 1).slice(8));
  return `${monthOf.slice(0, 7)}-${String(Math.min(day, last)).padStart(2, "0")}`;
};
const nextFixedDue = (due: string, day: number) => fixedDue(addMonths(`${due.slice(0, 7)}-01`, 1), day);
// Primeira conta de uma despesa fixa nova. Se o dia já passou, começa no mês
// seguinte, a menos que a pessoa peça para lançar também a deste mês.
export function firstFixedDue(day: number, thisMonth: boolean, now = today()) {
  const due = fixedDue(now, day);
  return due < now && !thisMonth ? nextFixedDue(due, day) : due;
}
// Contas a lançar agora: as do mês atual inteiro e as dos próximos 7 dias. Quem
// ficou meses sem entrar recebe só a partir do mês anterior.
export function dueFixed(item: FixedExpense, now = today()) {
  const start = `${now.slice(0, 7)}-01`;
  const until = [daysBefore(addMonths(start, 1), 1), daysBefore(now, -7)].sort()[1];
  const oldest = addMonths(start, -1);
  const dates: string[] = [];
  let next = item.next;
  for (; next <= until; next = nextFixedDue(next, item.day)) if (next >= oldest) dates.push(next);
  return { dates, next };
}
export const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) /
      86400000,
  );
export type Urgency = "overdue" | "soon" | "upcoming" | "later";
export function urgency(dueDate: string, now = today()): Urgency {
  const d = daysBetween(now, dueDate);
  return d < 0
    ? "overdue"
    : d <= ALERT_DAYS
      ? "soon"
      : d <= 90
        ? "upcoming"
        : "later";
}
const text = z.string().trim().min(1).max(120);
const cents = z.number().int().min(0).max(100_000_000);
const quantity = z.number().int().min(1).max(100_000);
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(`${v}T12:00:00Z`);
    return (
      !isNaN(d.getTime()) &&
      d.toISOString().slice(0, 10) === v &&
      v <= today() &&
      v >= "2000-01-01"
    );
  }, "Informe uma data válida, até hoje.");
const anyDate = (message: string) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, message)
    .refine((v) => {
      const d = new Date(`${v}T12:00:00Z`);
      return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v &&
        v >= "2000-01-01" && v <= "2100-12-31";
    }, message);
const note = (max: number) => z.string().trim().max(max);
const phone = z
  .string()
  .trim()
  .max(30)
  .regex(/^[0-9+(). -]*$/, "Informe um telefone válido.");
// Mesma regra para o atributo `pattern` do campo. O navegador compila o
// pattern com a flag `v`, que exige escapar parênteses dentro de colchetes:
// sem o escape a regra é inválida e o navegador simplesmente a ignora.
export const PHONE_PATTERN = String.raw`[0-9+\(\). \-]*`;
const quotationFields = z.object({
  paymentTerms: z.string().trim().min(1).max(240),
  notes: z.string().trim().max(1000),
});
export const companySchema = z.object({
  name: text,
  suffix: z.string().trim().max(40),
  cnpj: z.string().trim().max(30),
  address: z.string().trim().max(240),
  city: z.string().trim().max(120),
  email: z.union([z.literal(""), z.email().max(254)]),
  contact: z.string().trim().max(120),
  phone,
});
const month = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .refine((v) => v >= "2000-01" && v <= "2100-12", "Informe um mês válido.");
const method = z.enum(Object.keys(PAYMENT_METHODS) as [PaymentMethod, ...PaymentMethod[]]);
const payment = z.object({
  method,
  installments: z
    .array(
      z.object({
        dueDate: anyDate("Informe o vencimento de cada parcela."),
        amount: cents.refine((v) => v > 0, "Informe o valor de cada parcela."),
        paid: z.boolean(),
      }),
    )
    .min(1)
    .max(24),
});
export type Payment = z.infer<typeof payment>;
const item = z.object({ productId: text, quantity, unitPrice: cents });
// Cliente de uma venda, orçamento, ordem ou conta: pelo nome, com o cadastro
// escolhido quando houver. Um nome novo vira um cliente.
const buyer = { customerId: text.optional(), party: text, phone: phone.optional() };
const documentField = z
  .string()
  .trim()
  .max(30)
  .transform(normalizeCnpj)
  .refine((v) => !v || validDocument(v), "Informe um CPF ou CNPJ válido. Confira os números digitados.");
const digits = (length: number, message: string) =>
  z
    .string()
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => !v || v.length === length, message);
export const customerSchema = z.object({
  name: text,
  document: documentField,
  stateRegistration: note(20),
  phone,
  email: z.union([z.literal(""), z.email("Informe um e-mail válido.").max(254)]),
  zip: digits(8, "Informe um CEP com 8 números."),
  street: note(120),
  number: note(20),
  complement: note(60),
  district: note(60),
  city: note(60),
  state: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^([A-Z]{2})?$/, "Informe a UF com duas letras."),
  notes: note(1000),
});
const optionalDate = anyDate("Informe uma data válida.").nullable();
export const commandSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("company"), company: companySchema }),
  // Meta de vendas a partir do mês; 0 encerra a meta desse mês em diante.
  z.object({ kind: z.literal("goal"), month, amount: cents }),
  // Valor médio da recarga, usado no potencial da previsão de recargas.
  z.object({ kind: z.literal("recharge_price"), amount: cents }),
  z.object({
    kind: z.literal("reminder"),
    title: text,
    notes: z.string().trim().max(1000),
    date: anyDate("Informe uma data válida para o lembrete."),
  }),
  z.object({ kind: z.literal("reminder_complete"), reminderId: text }),
  z.object({
    kind: z.literal("product"),
    id: z.string().optional(),
    name: text,
    sku: text,
    type: text,
    capacity: note(120),
    service: z.boolean().optional(),
    validityMonths: z.number().int().min(0).max(120).optional(),
    cost: cents,
    price: cents,
    tax: z.number().min(0).max(100).multipleOf(0.01),
    minimum: z.number().int().min(0).max(100_000),
  }),
  z.object({ kind: z.literal("archive"), productId: text }),
  // Corrige o saldo: contagem, perda, avaria ou uso próprio.
  z.object({
    kind: z.literal("adjustment"),
    productId: text,
    delta: z
      .number()
      .int()
      .min(-100_000)
      .max(100_000)
      .refine((v) => v !== 0, "Informe uma quantidade diferente do estoque atual."),
    reason: text,
    notes: note(240),
  }),
  // Em vendas, `track` (padrão: sim) agenda a validade para o cliente, e
  // `phone` guarda o contato para o aviso. Compras ignoram ambos. Sem
  // `payment`, o valor entra como pago na data. `validityId` é o aviso de
  // recarga que esta venda atende.
  z.object({
    kind: z.enum(["sale", "purchase"]),
    productId: text,
    quantity,
    unitPrice: cents,
    date,
    ...buyer,
    track: z.boolean().optional(),
    quotation: quotationFields.optional(),
    payment: payment.optional(),
    validityId: text.optional(),
  }),
  // Vários produtos na mesma remessa. A data e a contraparte são
  // compartilhadas; cada item vira uma movimentação, tudo em uma transação.
  z.object({
    kind: z.literal("batch"),
    operation: z.enum(["sale", "purchase"]),
    date,
    ...buyer,
    track: z.boolean().optional(),
    quotation: quotationFields.optional(),
    payment: payment.optional(),
    validityId: text.optional(),
    items: z.array(item).min(1).max(20),
  }),
  // Orçamento antes da venda. Com `id`, altera um que ainda não foi vendido.
  z.object({
    kind: z.literal("quote"),
    id: text.optional(),
    ...buyer,
    date,
    validUntil: anyDate("Informe até quando o orçamento vale."),
    ...quotationFields.shape,
    items: z.array(item).min(1).max(20),
  }),
  z.object({
    kind: z.literal("quote_status"),
    quotationId: text,
    status: z.enum(["open", "approved", "rejected"]),
  }),
  z.object({
    kind: z.literal("quote_sell"),
    quotationId: text,
    date,
    payment: payment.optional(),
    track: z.boolean().optional(),
  }),
  // Desfaz uma venda, compra, despesa ou conta lançada por engano.
  z.object({ kind: z.literal("operation_cancel"), operationId: text, reason: z.string().trim().min(1, "Informe o motivo do cancelamento.").max(240) }),
  z.object({
    kind: z.literal("sale_return"),
    operationId: text,
    date,
    items: z.array(z.object({ movementId: text, quantity })).min(1, "Informe a quantidade devolvida.").max(20),
    restock: z.boolean(),
    reason: note(240),
  }),
  customerSchema.extend({ kind: z.literal("customer"), id: text.optional() }),
  z.object({ kind: z.literal("customer_archive"), customerId: text }),
  z.object({
    kind: z.literal("unit"),
    id: text.optional(),
    customerId: text,
    type: z.string().trim().min(1).max(60),
    capacity: z.string().trim().min(1, "Informe a capacidade do extintor.").max(60),
    serial: note(60),
    brand: note(60),
    madeYear: z.number().int().min(1950, "Informe o ano de fabricação com 4 números.").max(2100, "Informe o ano de fabricação com 4 números.").nullable(),
    seal: note(60),
    location: note(120),
    lastService: optionalDate,
    nextService: optionalDate,
    lastHydro: optionalDate,
    nextHydro: optionalDate,
    notes: note(1000),
  }),
  z.object({ kind: z.literal("unit_archive"), unitId: text }),
  // Ordem de serviço. Com `id`, altera uma que ainda não foi entregue.
  z.object({
    kind: z.literal("order"),
    id: text.optional(),
    ...buyer,
    quotationId: text.optional(),
    date,
    promisedOn: anyDate("Informe uma previsão de entrega válida.").nullable(),
    technician: note(120),
    notes: note(1000),
    items: z.array(item).max(20),
    unitIds: z.array(text).max(100),
  }),
  z.object({
    kind: z.literal("order_status"),
    orderId: text,
    status: z.enum(["open", "doing", "ready", "cancelled"]),
  }),
  // Entrega: registra a venda dos itens e atualiza os extintores.
  z.object({
    kind: z.literal("order_finish"),
    orderId: text,
    date,
    payment: payment.optional(),
    paymentTerms: note(240).optional(),
    track: z.boolean().optional(),
    units: z
      .array(
        z.object({
          unitId: text,
          level: z.number().int().min(1).max(3),
          seal: note(60),
          hydro: z.boolean(),
          nextHydro: optionalDate,
          result: z.enum(["approved", "condemned"]),
        }),
      )
      .max(100),
  }),
  // Conta a receber que não veio de uma venda.
  z.object({
    kind: z.literal("receivable"),
    ...buyer,
    description: text,
    amount: cents.refine((v) => v > 0, "Informe um valor maior que zero."),
    dueDate: anyDate("Informe o vencimento."),
  }),
  // Valor menor que o da parcela deixa o restante em aberto.
  z.object({
    kind: z.literal("bill_pay"),
    billId: text,
    date,
    method,
    amount: cents.refine((v) => v > 0, "Informe um valor maior que zero."),
  }),
  z.object({ kind: z.literal("bill_reopen"), billId: text }),
  // O valor só muda em uma despesa inteira em aberto: a conta de luz do mês.
  z.object({
    kind: z.literal("bill_update"),
    billId: text,
    dueDate: anyDate("Informe o novo vencimento."),
    amount: cents.refine((v) => v > 0, "Informe um valor maior que zero.").optional(),
  }),
  // Validade registrada à mão: recargas e extintores que não passaram por uma
  // venda no sistema.
  z.object({
    kind: z.literal("validity"),
    client: text,
    customerId: text.optional(),
    phone: phone.optional(),
    item: text,
    quantity,
    startDate: date,
  }),
  z.object({ kind: z.literal("validity_renew"), validityId: text, date }),
  z.object({ kind: z.literal("validity_dismiss"), validityId: text }),
  z.object({
    kind: z.literal("expense"),
    description: text,
    amount: cents.refine((v) => v > 0),
    date,
    payment: payment.optional(),
  }),
  // Despesa de todo mês. Com `id`, altera as próximas contas; as já lançadas
  // ficam como estão.
  z.object({
    kind: z.literal("fixed"),
    id: text.optional(),
    description: text,
    amount: cents.refine((v) => v > 0, "Informe um valor maior que zero."),
    day: z.number("Informe um dia de 1 a 31.").int("Informe um dia de 1 a 31.").min(1, "Informe um dia de 1 a 31.").max(31, "Informe um dia de 1 a 31."),
    thisMonth: z.boolean().optional(),
  }),
  z.object({ kind: z.literal("fixed_remove"), fixedId: text }),
]);
export type Command = z.infer<typeof commandSchema>;
// Confere uma operação antes de enviar. As mensagens próprias ("Informe um
// telefone válido.") vão para a tela; o detalhe técnico do validador, em
// inglês, não.
export function checkCommand(input: unknown): Command {
  const parsed = commandSchema.safeParse(input);
  if (parsed.success) return parsed.data;
  const own = parsed.error.issues.map((i) => i.message).find((m) => m.startsWith("Informe"));
  throw new Error(own ?? "Confira os campos: preencha com valores válidos, sem deixar nenhum só com espaços.");
}
// Junta registros de um período antigo com os da janela recente, sem repetir.
// Na dúvida vale a versão mais nova (`newer`).
export function mergeRecords<T extends { id: string; date: string; createdAt?: string }>(
  older: T[],
  newer: T[],
): T[] {
  const byId = new Map(older.map((r) => [r.id, r]));
  for (const r of newer) byId.set(r.id, r);
  return [...byId.values()].sort(
    (a, b) => a.date.localeCompare(b.date) || (a.createdAt ?? "").localeCompare(b.createdAt ?? ""),
  );
}
export function summarize(store: Store, from: string, to: string) {
  const movements = store.movements.filter(
    (m) => m.date >= from && m.date <= to && !m.cancelledAt,
  );
  const of = (kind: MovementKind) => movements.filter((m) => m.kind === kind);
  const add = (list: Movement[], get: (m: Movement) => number) =>
    list.reduce((a, m) => a + get(m), 0);
  const sales = of("sale");
  const returns = of("return");
  const restocks = of("purchase");
  const value = (m: Movement) => m.quantity * m.unitPrice;
  const cost = (m: Movement) => m.quantity * m.unitCost;
  const tax = (m: Movement) => Math.round((m.quantity * m.unitPrice * m.tax) / 100);
  // Devoluções descontam da venda na data em que o item voltou.
  const net = (get: (m: Movement) => number) => add(sales, get) - add(returns, get);
  const products = (list: Movement[]) => add(list.filter((m) => !m.service), (m) => m.quantity);
  const revenue = net(value);
  const cogs = net(cost);
  const taxes = net(tax);
  const expenses = store.expenses
    .filter((e) => e.date >= from && e.date <= to && !e.cancelledAt)
    .reduce((a, e) => a + e.amount, 0);
  const purchases = add(restocks, value);
  // Perdas menos sobras de estoque, a custo.
  const losses = add(of("loss"), cost) - add(of("gain"), cost);
  const settled = (direction: Bill["direction"]) =>
    store.bills
      .filter((b) => b.direction === direction && b.status === "paid" && b.paidOn! >= from && b.paidOn! <= to)
      .reduce((a, b) => a + b.amount, 0);
  const received = store.legacy ? revenue : settled("in");
  const paid = store.legacy ? purchases + taxes + expenses : settled("out");
  const unitsSold = products(sales) - products(returns);
  const unitsBought = products(restocks);
  return {
    revenue,
    returned: add(returns, value),
    cogs,
    taxes,
    expenses,
    losses,
    purchases,
    profit: revenue - cogs - taxes - expenses - losses,
    // Dinheiro que entrou e saiu de fato no período.
    received,
    paid,
    cash: received - paid,
    unitsSold,
    unitsBought,
    servicesSold:
      add(sales.filter((m) => m.service), (m) => m.quantity) -
      add(returns.filter((m) => m.service), (m) => m.quantity),
    // Devolvido sem voltar ao estoque tem custo zero na devolução.
    stockChange:
      unitsBought -
      products(sales) +
      products(returns.filter((m) => m.unitCost > 0)) +
      products(of("gain")) -
      products(of("loss")),
    salesCount: new Set(sales.map(operationOf)).size,
    purchasesCount: new Set(restocks.map(operationOf)).size,
    sales,
    returns,
    restocks,
  };
}
