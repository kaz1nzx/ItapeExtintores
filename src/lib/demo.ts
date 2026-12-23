import {
  DEFAULT_PAYMENT_TERMS,
  VALIDITY_MONTHS,
  addMonths,
  daysBefore,
  fixedDue,
  itemName,
  today,
  type Bill,
  type Customer,
  type Movement,
  type Order,
  type Product,
  type Quotation,
  type Store,
  type Unit,
  type Validity,
} from "./domain";
import { postFixed } from "./apply";

// Loja fictícia da demonstração.
const DEMO_COMPANY = {
  name: "Extintores Exemplo",
  suffix: "Ltda",
  cnpj: "",
  address: "Rua das Flores, 100 - Centro",
  city: "Itapetininga / SP",
  email: "",
  contact: "",
  phone: "(15) 99999-0000",
};

export function demoStore(): Store {
  const products: Product[] = [
    {
      id: "abc4",
      name: "Extintor Pó ABC",
      sku: "EXT-001",
      type: "Pó ABC",
      capacity: "4 kg",
      cost: 6200,
      price: 11000,
      tax: 12,
      stock: 28,
      minimum: 10,
      active: true,
    },
    {
      id: "co2",
      name: "Extintor CO₂",
      sku: "EXT-002",
      type: "CO₂",
      capacity: "6 kg",
      cost: 18500,
      price: 32000,
      tax: 12,
      stock: 14,
      minimum: 5,
      active: true,
    },
    {
      id: "abc6",
      name: "Extintor Pó ABC",
      sku: "EXT-003",
      type: "Pó ABC",
      capacity: "6 kg",
      cost: 7800,
      price: 13500,
      tax: 12,
      stock: 20,
      minimum: 8,
      active: true,
    },
    {
      id: "agua",
      name: "Extintor Água",
      sku: "EXT-004",
      type: "Água",
      capacity: "10 L",
      cost: 9500,
      price: 16500,
      tax: 12,
      stock: 4,
      minimum: 5,
      active: true,
    },
    {
      id: "espuma",
      name: "Extintor Espuma",
      sku: "EXT-005",
      type: "Espuma",
      capacity: "9 L",
      cost: 11000,
      price: 19000,
      tax: 12,
      stock: 3,
      minimum: 5,
      active: true,
    },
    ...(
      [
        ["recarga-abc4", "Recarga Pó ABC", "SRV-001", "Recarga", "4 kg", 1800, 5500, 12],
        ["recarga-co2", "Recarga CO₂", "SRV-002", "Recarga", "6 kg", 3200, 9500, 12],
        ["hidro", "Teste hidrostático", "SRV-003", "Teste hidrostático", "", 2500, 7000, 0],
        ["visita", "Visita técnica", "SRV-004", "Visita", "", 0, 12000, 0],
      ] as const
    ).map(([id, name, sku, type, capacity, cost, price, validityMonths]) => ({
      id, name, sku, type, capacity, cost, price, tax: 6, stock: 0, minimum: 0, active: true, service: true, validityMonths,
    })),
  ];
  const movements: Movement[] = Array.from({ length: 24 }, (_, i) => {
    const p = products[i % 5];
    return {
      id: `demo-${i}`,
      productId: p.id,
      productName: p.name,
      kind: "sale",
      quantity: [3, 2, 5, 1, 4, 2, 3][i % 7],
      unitPrice: p.price,
      unitCost: p.cost,
      tax: p.tax,
      date: daysBefore(today(), 23 - i),
      party: [
        "Mercado Bom Preço",
        "Auto Peças Silva",
        "Condomínio Planalto",
        "Farmácia Popular",
      ][i % 4],
      actor: "Demonstração",
      createdAt: new Date().toISOString(),
    };
  });
  // Vendas do mês anterior, para a comparação com o período anterior ter base.
  const earlier: Movement[] = Array.from({ length: 30 }, (_, i) => {
    const p = products[(i + 2) % 5];
    return {
      id: `demo-anterior-${i}`,
      productId: p.id,
      productName: p.name,
      kind: "sale",
      quantity: [3, 2, 4, 1, 3, 2, 3][i % 7],
      unitPrice: p.price,
      unitCost: p.cost,
      tax: p.tax,
      date: daysBefore(today(), 53 - i),
      party: [
        "Padaria Pão Quente",
        "Clínica Vida",
        "Oficina do Zé",
        "Hotel Serra Azul",
      ][i % 4],
      actor: "Demonstração",
      createdAt: new Date().toISOString(),
    };
  });
  // Algumas entradas de estoque para a demonstração mostrar também o volume
  // comprado no período, e não só o vendido.
  const restocks: Movement[] = (
    [
      ["abc4", 12, 6100, 18],
      ["co2", 6, 18200, 14],
      ["agua", 10, 9400, 9],
      ["espuma", 8, 10800, 4],
    ] as const
  ).map(([productId, quantity, unitPrice, ago], i) => {
    const p = products.find((x) => x.id === productId)!;
    return {
      id: `demo-entrada-${i}`,
      productId: p.id,
      productName: p.name,
      kind: "purchase",
      quantity,
      unitPrice,
      unitCost: unitPrice,
      tax: 0,
      date: daysBefore(today(), ago),
      party: ["Distribuidora Central", "Extintores Brasil"][i % 2],
      actor: "Demonstração",
      createdAt: new Date().toISOString(),
    };
  });
  // Carteira fictícia de clientes. Os vencimentos do histórico caem entre
  // algumas semanas atrás e os próximos meses, para o calendário da
  // demonstração ter vencidos, avisos e próximos.
  const book: [string, string][] = [
    ["Mercado Bom Preço", "(11) 98761-2040"],
    ["Auto Peças Silva", "(11) 97654-3321"],
    ["Condomínio Planalto", "(11) 99812-7765"],
    ["Farmácia Popular", "(11) 96543-1188"],
    ["Escola Municipal Aurora", "(11) 3345-9087"],
    ["Padaria Pão Quente", "(11) 98420-5566"],
    ["Clínica Vida", "(11) 97731-4402"],
    ["Oficina do Zé", "(11) 99108-2290"],
    ["Restaurante Sabor Caseiro", "(11) 96690-7713"],
    ["Hotel Serra Azul", "(11) 3021-4455"],
    ["Academia Movimento", "(11) 98877-6610"],
  ];
  const phoneOf = new Map(book);
  const history: Validity[] = [383, 371, 366, 362, 355, 349, 341, 330, 318, 301, 290].map(
    (ago, i) => {
      const [client, phone] = book[(i + 4) % book.length];
      const p = products[i % products.length];
      const startDate = daysBefore(today(), ago);
      return {
        id: `demo-validade-${i}`,
        client,
        phone,
        item: itemName(p),
        quantity: [4, 2, 6, 1, 3, 8, 2, 5, 3, 2, 4][i],
        startDate,
        dueDate: addMonths(startDate, VALIDITY_MONTHS),
        status: "pending",
        movementId: null,
        resolvedAt: null,
        createdAt: new Date().toISOString(),
      };
    },
  );
  const fromSales: Validity[] = [...earlier, ...movements].map((m) => {
    const p = products.find((x) => x.id === m.productId)!;
    return {
      id: `${m.id}-validade`,
      client: m.party,
      phone: phoneOf.get(m.party) ?? "",
      item: itemName(p),
      quantity: m.quantity,
      startDate: m.date,
      dueDate: addMonths(m.date, VALIDITY_MONTHS),
      status: "pending",
      movementId: m.id,
      resolvedAt: null,
      createdAt: new Date().toISOString(),
    };
  });
  const id = (name: string) => `demo-cliente-${book.findIndex(([n]) => n === name)}`;
  const customers: Customer[] = book.map(([name, phone], i) => ({
    id: id(name), name, phone, document: "", city: ["Itapetininga", "Tatuí", "Sorocaba"][i % 3], active: true, state: "SP",
  }));
  for (const m of [...earlier, ...movements]) m.customerId = id(m.party);
  const expenses = [
    {
      id: "demo-exp", description: "Transporte e entregas", amount: 14500, date: daysBefore(today(), 2),
      actor: "Demonstração", createdAt: new Date().toISOString(),
    },
  ];
  // Três vendas recentes ainda a receber; o resto entrou à vista.
  const bill = (over: Partial<Bill> & Pick<Bill, "id" | "operationId" | "party" | "description" | "amount" | "dueDate">): Bill => ({
    direction: "in", installment: 1, installments: 1, method: "pix", status: "paid", paidOn: over.dueDate, ...over,
  });
  const late = new Map([["demo-3", 5], ["demo-14", -12], ["demo-20", -20]]);
  const bills: Bill[] = [
    ...[...earlier, ...movements].map((m) => {
      const open = late.get(m.id);
      return bill({
        id: `${m.id}-parcela`, operationId: m.id, customerId: m.customerId, party: m.party, description: "Venda",
        amount: m.quantity * m.unitPrice, dueDate: open === undefined ? m.date : daysBefore(today(), open),
        ...(open === undefined ? {} : { status: "open" as const, method: "boleto" as const, paidOn: undefined }),
      });
    }),
    ...restocks.map((m, i) =>
      bill({
        id: `${m.id}-parcela`, direction: "out", operationId: m.id, party: m.party, description: "Compra de estoque",
        amount: m.quantity * m.unitPrice, method: "boleto",
        ...(i === 3 ? { dueDate: daysBefore(today(), -9), status: "open" as const, paidOn: undefined } : { dueDate: m.date }),
      }),
    ),
    ...expenses.map((e) =>
      bill({ id: `${e.id}-parcela`, direction: "out", operationId: e.id, party: e.description, description: "Despesa", amount: e.amount, dueDate: e.date }),
    ),
  ];
  const units: Unit[] = (
    [
      ["Hotel Serra Azul", "Pó ABC", "4 kg", "AB-20418", "Recepção", 350, 1400],
      ["Hotel Serra Azul", "Pó ABC", "4 kg", "AB-20419", "Cozinha", 350, 1780],
      ["Hotel Serra Azul", "CO₂", "6 kg", "CO-7731", "Casa de máquinas", 350, 900],
      ["Condomínio Planalto", "Pó ABC", "6 kg", "AB-55102", "Bloco A, térreo", 200, 700],
      ["Condomínio Planalto", "Água", "10 L", "AG-1180", "Bloco B, térreo", 200, 700],
      ["Escola Municipal Aurora", "Pó ABC", "4 kg", "AB-30077", "Corredor 1", 380, 1500],
    ] as const
  ).map(([client, type, capacity, serial, location, serviced, hydro], i) => ({
    id: `demo-extintor-${i}`, customerId: id(client), type, capacity, serial, location, brand: "Protege", madeYear: 2021,
    seal: `SL-${48210 + i}`, lastService: daysBefore(today(), serviced), nextService: addMonths(daysBefore(today(), serviced), 12),
    lastHydro: daysBefore(today(), hydro), nextHydro: addMonths(daysBefore(today(), hydro), 60), notes: "", active: true,
  }));
  const entry = (productId: string, quantity: number) => {
    const p = products.find((x) => x.id === productId)!;
    return { productId, name: itemName(p), quantity, unitPrice: p.price };
  };
  const quotation = (number: number, client: string, ago: number, status: Quotation["status"], items: Quotation["items"]): Quotation => ({
    id: `demo-orcamento-${number}`, number, date: daysBefore(today(), ago), client, customerId: id(client), phone: phoneOf.get(client) ?? "",
    paymentTerms: DEFAULT_PAYMENT_TERMS, notes: "", company: DEMO_COMPANY, items, status,
    validUntil: daysBefore(today(), ago - 15), soldOn: null, createdAt: new Date().toISOString(),
  });
  const quotations = [
    quotation(1, "Academia Movimento", 9, "open", [entry("abc4", 4), entry("co2", 1)]),
    quotation(2, "Escola Municipal Aurora", 5, "approved", [entry("recarga-abc4", 8), entry("hidro", 2)]),
    quotation(3, "Restaurante Sabor Caseiro", 2, "open", [entry("abc6", 2)]),
  ];
  const orders: Order[] = [
    {
      id: "demo-ordem-1", number: 1, customerId: id("Hotel Serra Azul"), client: "Hotel Serra Azul", phone: phoneOf.get("Hotel Serra Azul") ?? "",
      status: "doing", openedOn: daysBefore(today(), 3), promisedOn: daysBefore(today(), -2), finishedOn: null, technician: "Marcos",
      notes: "Retirar pela entrada de serviço.", quotationId: null, company: DEMO_COMPANY,
      items: [entry("recarga-abc4", 2), entry("recarga-co2", 1)],
      units: units.slice(0, 3).map(({ id: unitId, type, capacity, serial, location }) => ({ unitId, type, capacity, serial, location })),
    },
  ];
  const store: Store = {
    version: 0,
    customers,
    bills,
    units,
    orders,
    company: DEMO_COMPANY,
    settings: {
      goals: { [today().slice(0, 7)]: 1800000 },
      rechargePrice: 4500,
      fixed: ([["Aluguel", 120000, 5], ["Internet", 9990, 15], ["Contador", 35000, 20]] as const).map(([description, amount, day], i) => ({
        id: `demo-fixa-${i}`, description, amount, day, next: fixedDue(addMonths(`${today().slice(0, 7)}-01`, -1), day),
      })),
    },
    products,
    validities: [...history, ...fromSales],
    reminders: [],
    quotations,
    movements: [...earlier, ...movements, ...restocks].sort((a, b) =>
      a.date.localeCompare(b.date),
    ),
    expenses,
  };
  postFixed(store);
  // As que já venceram foram pagas no dia.
  for (const b of store.bills)
    if (b.description === "Despesa fixa" && b.dueDate < today()) Object.assign(b, { status: "paid", paidOn: b.dueDate, method: "pix" });
  return store;
}
