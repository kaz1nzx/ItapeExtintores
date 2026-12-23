"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import { Info } from "lucide-react";
import {
  VALIDITY_MONTHS,
  addMonths,
  itemName,
  type Command,
  type Product,
  type Validity,
} from "@/lib/domain";
import {
  BuyerFields,
  FormFooter,
  LineItems,
  LineTotal,
  PaymentFields,
  buyerOf,
  isDate,
  useLines,
  usePayment,
} from "./fields";
import { Modal, displayDate } from "./primitives";
import { useShop, useSubmit } from "./shop";

// O campo de data fica vazio por um instante enquanto a pessoa digita.
const dueFrom = (date: string) =>
  isDate(date) ? displayDate(addMonths(date, VALIDITY_MONTHS)) : "—";
const read = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const f = new FormData(e.currentTarget);
  const text = (name: string) => String(f.get(name) ?? "").trim();
  return { text, number: (n: string) => Number(text(n)), cents: (n: string) => Math.round(Number(text(n)) * 100) };
};
// Janela com formulário: título, campos e o botão de salvar.
export function Form({
  title,
  subtitle,
  submitLabel = "Salvar",
  disabled,
  wide,
  command,
  children,
}: {
  title: string;
  subtitle?: string;
  submitLabel?: string;
  disabled?: boolean;
  wide?: boolean;
  command: (fields: ReturnType<typeof read>) => Command;
  children: ReactNode;
}) {
  const { close } = useShop();
  const { busy, error, submit } = useSubmit();
  return (
    <Modal title={title} subtitle={subtitle} close={close} busy={busy} wide={wide}>
      <form onSubmit={(e) => submit(command(read(e)))}>
        <fieldset disabled={busy}>
          {children}
          <FormFooter error={error} busy={busy} submit={submitLabel} disabled={disabled} />
        </fieldset>
      </form>
    </Modal>
  );
}

// Próximo código livre, para quem está começando não precisar inventar um.
const nextCode = (products: Product[], prefix: string) => {
  const used = new Set(products.map((p) => p.sku.toUpperCase()));
  let n = 1;
  while (used.has(`${prefix}-${String(n).padStart(3, "0")}`)) n++;
  return `${prefix}-${String(n).padStart(3, "0")}`;
};
const TYPES = ["Pó ABC", "Pó BC", "CO₂", "Água", "Espuma", "Outro"];
const SERVICES = ["Recarga", "Manutenção", "Teste hidrostático", "Instalação", "Visita", "Outro"];
// Produto com estoque ou serviço. O tipo não muda depois de cadastrado: um tem
// estoque e custo médio, o outro não.
export function ProductForm({ product, service = false }: { product?: Product; service?: boolean }) {
  const { store } = useShop();
  const [price, setPrice] = useState(product ? String(product.price / 100) : "");
  const isService = product?.service ?? service;
  const types = isService ? SERVICES : TYPES;
  return (
    <Form
      title={`${product ? "Editar" : "Cadastrar"} ${isService ? "serviço" : "produto"}`}
      subtitle={isService ? "Recargas, manutenções, testes e visitas: entram na venda sem mexer no estoque." : undefined}
      command={({ text, number, cents }) => ({
        kind: "product",
        ...(product ? { id: product.id } : {}),
        name: text("name"),
        sku: text("sku"),
        type: text("type"),
        capacity: text("capacity"),
        cost: product && product.stock > 0 ? product.cost : cents("cost"),
        price: cents("price"),
        tax: number("tax"),
        minimum: isService ? 0 : number("minimum"),
        ...(store.legacy ? {} : { validityMonths: number("validityMonths"), ...(product ? {} : { service: isService }) }),
      })}
    >
      <label>
        Nome do {isService ? "serviço" : "produto"}
        <input
          name="name"
          defaultValue={product?.name}
          placeholder={isService ? "Ex.: Recarga Pó ABC" : "Ex.: Extintor Pó ABC"}
          required
          maxLength={120}
          autoFocus
        />
      </label>
      <div className="form-grid">
        <label>
          Código
          <input
            name="sku"
            defaultValue={product?.sku ?? nextCode(store.products, isService ? "SRV" : "EXT")}
            required
            maxLength={120}
          />
          <span className="field-note">Sugerido pelo sistema. Troque se já usa outro.</span>
        </label>
        <label>
          {isService ? "Capacidade" : "Tamanho (capacidade)"} {isService && <span className="optional">(opcional)</span>}
          <input
            name="capacity"
            defaultValue={product?.capacity}
            placeholder="4 kg"
            required={!isService}
            maxLength={120}
          />
        </label>
        <label>
          Tipo
          <select name="type" defaultValue={product?.type ?? types[0]}>
            {[...new Set([...types, ...(product ? [product.type] : [])])].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        {!isService && (
          <label>
            Avisar quando restarem
            <input
              name="minimum"
              type="number"
              defaultValue={product?.minimum ?? 5}
              min="0"
              max="100000"
              step="1"
              required
            />
            <span className="field-note">Estoque mínimo, em unidades</span>
          </label>
        )}
        <label>
          {isService ? (
            <span>
              Quanto custa fazer (R$) <span className="muted">(opcional)</span>
            </span>
          ) : "Quanto você paga (R$)"}
          <input
            name="cost"
            type="number"
            inputMode="decimal"
            placeholder="0,00"
            defaultValue={product ? product.cost / 100 : ""}
            min="0"
            max="1000000"
            step="0.01"
            required={!isService}
            readOnly={!!product && product.stock > 0}
          />
          <span className="field-note">{isService ? "Não sabe? Deixe em branco" : "Custo de cada um"}</span>
        </label>
        <label>
          Preço de venda (R$)
          <input
            name="price"
            type="number"
            inputMode="decimal"
            placeholder="0,00"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            min="0"
            max="1000000"
            step="0.01"
            required
          />
          <span className={`field-note ${price !== "" && Number(price) === 0 ? "warn" : ""}`}>
            {price !== "" && Number(price) === 0 ? "Preço zerado: vai sair de graça na venda." : "Quanto o cliente paga"}
          </span>
        </label>
        <label>
          Imposto sobre a venda (%)
          <input
            name="tax"
            type="number"
            inputMode="decimal"
            defaultValue={product?.tax ?? 0}
            min="0"
            max="100"
            step="0.01"
            required
          />
          <span className="field-note">Não sabe? Deixe 0 e pergunte ao contador</span>
        </label>
        {!store.legacy && (
          <label>
            Avisar o cliente depois de (meses)
            <input
              name="validityMonths"
              type="number"
              defaultValue={product?.validityMonths ?? VALIDITY_MONTHS}
              min="0"
              max="120"
              step="1"
              required
            />
            <span className="field-note">12 para recarga anual, 0 para não avisar</span>
          </label>
        )}
      </div>
      <p className="hint">
        <Info size={16} />
        <span>
          {isService
            ? "No custo, some o que cada execução consome: pó, gás, selo, anel, mão de obra por peça."
            : product?.stock
              ? "O custo é calculado sozinho a cada compra, por isso não dá para mudar aqui."
              : "O produto começa com zero no estoque. Depois de salvar, use Dar entrada para informar quantos você tem."}
        </span>
      </p>
    </Form>
  );
}

export function ArchiveForm({ product }: { product: Product }) {
  return (
    <Form
      title={`Arquivar ${product.service ? "serviço" : "produto"}`}
      submitLabel={`Arquivar ${product.service ? "serviço" : "produto"}`}
      command={() => ({ kind: "archive", productId: product.id })}
    >
      <p>
        Arquivar <strong>{itemName(product)}</strong>? O histórico de vendas será preservado. Ele deixará de aparecer
        nas listas e nas novas vendas.
      </p>
    </Form>
  );
}

export function PurchaseForm({ product }: { product?: Product }) {
  const { store, now } = useShop();
  const products = store.products.filter((p) => p.active && !p.service);
  const list = useLines("purchase", products, [{ productId: product?.id ?? products[0]?.id }]);
  const [date, setDate] = useState(now);
  const plan = usePayment(list.total, date, "out");
  return (
    <Form
      title="Entrada de estoque"
      subtitle="Informe quantos chegaram e quanto você pagou por cada um."
      submitLabel="Salvar entrada"
      wide
      disabled={list.incomplete || !!plan.problem}
      command={({ text }) => {
        const shared = {
          date,
          party: text("party") || "Não informado",
          ...(plan.payment && !store.legacy ? { payment: plan.payment } : {}),
        };
        return list.items.length === 1
          ? { kind: "purchase", ...list.items[0], ...shared }
          : { kind: "batch", operation: "purchase", items: list.items, ...shared };
      }}
    >
      <LineItems list={list} />
      <div className="form-grid">
        <label>
          Data
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            min="2000-01-01"
            max={now}
            required
          />
        </label>
        <label>
          <span>
            Fornecedor <span className="muted">(opcional)</span>
          </span>
          <input name="party" placeholder="De quem comprou" maxLength={120} />
        </label>
      </div>
      {!store.legacy && <PaymentFields plan={plan} />}
      <LineTotal list={list} label="Total da compra" />
    </Form>
  );
}

export function ExpenseForm() {
  const { store, now, open } = useShop();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(now);
  const total = Math.round(Number(amount) * 100) || 0;
  const plan = usePayment(total, date, "out");
  return (
    <Form
      title="Registrar despesa"
      disabled={!!plan.problem}
      command={({ text }) => ({
        kind: "expense",
        description: text("description"),
        amount: total,
        date,
        ...(plan.payment && !store.legacy ? { payment: plan.payment } : {}),
      })}
    >
      {store.settings.fixed && (
        <div className="choice">
          <div>
            <strong>Paga todo mês?</strong>
            <p>Aluguel, salário e internet: cadastre uma vez e a conta entra sozinha.</p>
          </div>
          <button type="button" onClick={() => open({ type: "fixed" })}>
            Despesa fixa
          </button>
        </div>
      )}
      <label>
        Descrição
        <input
          name="description"
          autoFocus
          required
          maxLength={120}
          placeholder={store.settings.fixed ? "Ex.: Combustível, conserto, material" : "Ex.: Aluguel, luz, combustível"}
        />
      </label>
      <div className="form-grid">
        <label>
          Valor (R$)
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            min="0.01"
            max="1000000"
            step="0.01"
            required
          />
        </label>
        <label>
          Data
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            min="2000-01-01"
            max={now}
            required
          />
        </label>
      </div>
      {!store.legacy && <PaymentFields plan={plan} />}
      <p className="hint">
        <Info size={16} />
        <span>
          A despesa conta no resultado pela data acima, mesmo que seja paga depois. Compras de extintores vão em Entrada
          de estoque, para não contar duas vezes.
        </span>
      </p>
    </Form>
  );
}

// Validade registrada à mão: recarga ou extintor vendido fora do sistema.
export function ValidityForm() {
  const { store, now } = useShop();
  const [buyer, setBuyer] = useState(buyerOf());
  const [date, setDate] = useState(now);
  return (
    <Form
      title="Registrar validade"
      command={({ text, number }) => ({
        kind: "validity",
        client: buyer.party.trim(),
        ...(buyer.customerId && !store.legacy ? { customerId: buyer.customerId } : {}),
        ...(buyer.phone.trim() ? { phone: buyer.phone.trim() } : {}),
        item: text("item"),
        quantity: number("quantity"),
        startDate: date,
      })}
    >
      <div className="form-grid">
        <BuyerFields buyer={buyer} setBuyer={setBuyer} autoFocus />
      </div>
      <label>
        Extintor
        <input name="item" list="validity-items" required maxLength={120} placeholder="Ex.: Extintor Pó ABC · 4 kg" />
        <datalist id="validity-items">
          {store.products
            .filter((p) => p.active)
            .map((p) => (
              <option key={p.id} value={itemName(p)} />
            ))}
        </datalist>
      </label>
      <div className="form-grid">
        <label>
          Quantidade
          <input name="quantity" type="number" defaultValue={1} min="1" max="100000" step="1" required />
        </label>
        <label>
          Data da venda ou da recarga
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            min="2000-01-01"
            max={now}
            required
          />
        </label>
      </div>
      <div className="form-total">
        <span>Vencimento em {VALIDITY_MONTHS} meses</span>
        <strong>{dueFrom(date)}</strong>
      </div>
      <p className="hint">
        <Info size={16} />
        <span>
          Para recargas e extintores vendidos fora do sistema. Vendas registradas aqui já agendam a validade sozinhas.
        </span>
      </p>
    </Form>
  );
}

export function RenewForm({ validity: v }: { validity: Validity }) {
  const { open, now, store } = useShop();
  const [date, setDate] = useState(now);
  return (
    <Form
      title="Renovar validade"
      submitLabel="Só renovar o aviso"
      command={() => ({ kind: "validity_renew", validityId: v.id, date })}
    >
      <p className="lead">
        Recarga dos extintores de <strong>{v.client}</strong> — {v.quantity}× {v.item}. O aviso atual é encerrado e um
        novo ciclo começa na data da recarga.
      </p>
      {!store.legacy && (
        <div className="choice">
          <div>
            <strong>Fez a recarga aqui?</strong>
            <p>Registre como venda: entra no financeiro e já agenda o próximo aviso.</p>
          </div>
          <button type="button" className="primary" onClick={() => open({ type: "sale", validity: v })}>
            Registrar venda
          </button>
        </div>
      )}
      <label>
        Data da recarga
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          min={v.startDate}
          max={now}
          required
        />
      </label>
      <div className="form-total">
        <span>Próximo vencimento</span>
        <strong>{dueFrom(date)}</strong>
      </div>
    </Form>
  );
}

export function DismissForm({ validity: v }: { validity: Validity }) {
  return (
    <Form
      title="Dispensar lembrete"
      submitLabel="Dispensar lembrete"
      command={() => ({ kind: "validity_dismiss", validityId: v.id })}
    >
      <p className="lead">
        Dispensar o lembrete de <strong>{v.client}</strong> ({v.quantity}× {v.item}, vencimento{" "}
        {displayDate(v.dueDate)})? Ele sai do calendário e dos avisos. Use quando o cliente não vai renovar com você.
      </p>
    </Form>
  );
}
