"use client";
import { useId, useState, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  PAYMENT_METHODS,
  PHONE_PATTERN,
  addMonths,
  itemName,
  money,
  splitAmount,
  type Customer,
  type Item,
  type Payment,
  type PaymentMethod,
  type Product,
} from "@/lib/domain";
import { formatPhone } from "@/lib/whatsapp";
import { matches } from "@/lib/text";
import { displayDate, useModalClose } from "./primitives";
import { useShop } from "./shop";

export const isDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date);

// ------------------------------------------------------------------- cliente
export type Buyer = { party: string; phone: string; customerId?: string };
export const buyerOf = (c?: Pick<Customer, "id" | "name" | "phone">): Buyer =>
  c ? { party: c.name, phone: c.phone, customerId: c.id } : { party: "", phone: "" };
const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("pt-BR") === b.trim().toLocaleLowerCase("pt-BR");

// Nome e WhatsApp. Digitar o nome de quem já tem cadastro completa o telefone;
// um nome novo vira cliente ao salvar.
export function BuyerFields({
  buyer,
  setBuyer,
  locked = false,
  autoFocus = false,
}: {
  buyer: Buyer;
  setBuyer: (buyer: Buyer) => void;
  locked?: boolean;
  autoFocus?: boolean;
}) {
  const { store } = useShop();
  const listId = useId();
  const needle = buyer.party.trim();
  const known = store.customers.filter((c) => c.active);
  // Só os que combinam: uma lista com milhares de nomes pesaria na tela.
  const options = known
    .filter((c) => matches(c.name, buyer.party))
    .slice(0, 30);
  function rename(party: string) {
    const match = known.find((c) => sameName(c.name, party));
    const before = known.find((c) => c.id === buyer.customerId);
    // O telefone que veio do cadastro anterior não serve para o novo nome.
    const phone = before && buyer.phone === before.phone ? "" : buyer.phone;
    setBuyer({ party, phone: match ? match.phone || phone : phone, customerId: match?.id });
  }
  return (
    <>
      <label className="buyer-name">
        Cliente
        <input
          value={buyer.party}
          onChange={(e) => rename(e.target.value)}
          list={listId}
          placeholder="Nome do cliente"
          required
          maxLength={120}
          autoComplete="off"
          autoFocus={autoFocus}
          readOnly={locked}
        />
        <datalist id={listId}>
          {options.map((c) => (
            <option key={c.id} value={c.name}>
              {c.phone || c.city}
            </option>
          ))}
        </datalist>
        {!store.legacy && needle && (
          <span className="field-note">
            {buyer.customerId ? "Cliente cadastrado" : "Novo cliente: o cadastro é criado ao salvar"}
          </span>
        )}
      </label>
      <label className="buyer-name">
        WhatsApp <span className="optional">(opcional)</span>
        <PhoneInput value={buyer.phone} onChange={(phone) => setBuyer({ ...buyer, phone })} />
      </label>
    </>
  );
}
export const buyerCommand = (b: Buyer) => ({
  party: b.party.trim(),
  ...(b.phone.trim() ? { phone: b.phone.trim() } : {}),
  ...(b.customerId ? { customerId: b.customerId } : {}),
});
export function PhoneInput({
  value,
  onChange,
  name,
  defaultValue,
}: {
  value?: string;
  onChange?: (value: string) => void;
  name?: string;
  defaultValue?: string;
}) {
  return (
    <input
      name={name}
      type="tel"
      inputMode="tel"
      autoComplete="off"
      placeholder="(11) 99999-9999"
      maxLength={30}
      pattern={PHONE_PATTERN}
      title="Use números, espaços, parênteses, ponto, + e -"
      defaultValue={defaultValue}
      value={value}
      onChange={onChange && ((e) => onChange(e.target.value))}
      onBlur={(e) => {
        const pretty = formatPhone(e.currentTarget.value);
        if (pretty === e.currentTarget.value) return;
        if (onChange) onChange(pretty);
        else e.currentTarget.value = pretty;
      }}
    />
  );
}

// --------------------------------------------------------------------- itens
export type LineMode = "sale" | "purchase" | "quote" | "order";
// O valor unitário fica em reais enquanto está no campo; só vira centavos no
// envio.
type Line = { key: string; productId: string; quantity: number; price: number };
export function useLines(
  mode: LineMode,
  products: Product[],
  initial: { productId?: string; quantity?: number; unitPrice?: number }[],
) {
  const unitFor = (p?: Product) =>
    (mode === "purchase" ? (p?.cost ?? 0) : (p?.price ?? 0)) / 100;
  const makeLine = (from: (typeof initial)[number]): Line => {
    const p = products.find((x) => x.id === from.productId);
    return {
      key: crypto.randomUUID(),
      // Um item arquivado volta em branco, para escolher outro.
      productId: p?.id ?? "",
      quantity: from.quantity ?? 1,
      // NaN é o campo ainda vazio: apagar para digitar outro valor não vira zero.
      price: from.unitPrice === undefined ? unitFor(p) : from.unitPrice / 100,
    };
  };
  const [lines, setLines] = useState<Line[]>(() => initial.map(makeLine));
  const patch = (key: string, next: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...next } : l)));
  const items = lines.map((l) => ({
    productId: l.productId,
    quantity: l.quantity,
    unitPrice: Math.round((l.price || 0) * 100),
  }));
  // O mesmo produto pode repetir em duas linhas, então o estoque é conferido
  // pelo total pedido, não linha a linha.
  const requested = new Map<string, number>();
  for (const l of lines)
    requested.set(l.productId, (requested.get(l.productId) ?? 0) + l.quantity);
  const short =
    mode === "purchase"
      ? undefined
      : [...requested.entries()]
          .map(([id, q]) => ({ p: products.find((x) => x.id === id), q }))
          .find(({ p, q }) => p && !p.service && q > p.stock);
  return {
    mode,
    products,
    lines,
    items,
    short,
    total: items.reduce((a, i) => a + i.quantity * i.unitPrice, 0),
    quantity: lines.reduce((a, l) => a + l.quantity, 0),
    incomplete: lines.some((l) => !l.productId),
    patch,
    pick: (key: string, productId: string) =>
      patch(key, { productId, price: unitFor(products.find((p) => p.id === productId)) }),
    // O produto sugerido é escolhido dentro do atualizador: dois cliques
    // seguidos enxergam as linhas já adicionadas, em vez de repetir o item.
    add: () =>
      setLines((ls) => {
        if (ls.length >= 20) return ls;
        const used = new Set(ls.map((l) => l.productId));
        const next = products.find((p) => !used.has(p.id)) ?? products[0];
        return next ? [...ls, makeLine({ productId: next.id })] : ls;
      }),
    drop: (key: string) => setLines((ls) => ls.filter((l) => l.key !== key)),
  };
}
export function LineItems({
  list,
  optional = false,
  onRestock,
}: {
  list: ReturnType<typeof useLines>;
  // Dar entrada sem sair da venda, quando falta estoque.
  onRestock?: (product: Product) => void;
  // Uma ordem de serviço pode começar sem itens.
  optional?: boolean;
}) {
  const { mode, products, lines } = list;
  return (
    <>
      {lines.length > 0 && (
        <div className="line-table">
          <div className="line-head" aria-hidden="true">
            <span>Item</span>
            <span>{mode === "purchase" ? "Produto" : "Produto ou serviço"}</span>
            <span>Quant.</span>
            <span>{mode === "purchase" ? "Custo (R$)" : "Preço (R$)"}</span>
            <span>Subtotal</span>
            <span />
          </div>
          {lines.map((l, i) => {
            const lp = products.find((p) => p.id === l.productId);
            // O aviso fica junto do produto que falta, não no fim da tela.
            const missing = list.short?.p && list.short.p.id === l.productId ? list.short : undefined;
            return (
              <div className={`line-row ${missing && mode === "sale" ? "is-short" : ""}`} key={l.key}>
                <span className="line-index">{i + 1}</span>
                <label>
                  <span className="line-label">
                    {mode === "purchase" ? "Produto" : "Produto ou serviço"}
                    <span className="sr-only"> do item {i + 1}</span>
                  </span>
                  <select
                    autoFocus={i === 0 && !optional}
                    value={l.productId}
                    onChange={(e) => list.pick(l.key, e.target.value)}
                    required
                  >
                    <option value="" disabled>
                      Selecione
                    </option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {itemName(p)} ({p.service ? "serviço" : p.stock ? `${p.stock} em estoque` : "sem estoque"})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="line-label">
                    Quantidade<span className="sr-only"> do item {i + 1}</span>
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={l.quantity || ""}
                    onChange={(e) => list.patch(l.key, { quantity: Number(e.target.value) })}
                    min="1"
                    max={mode === "sale" && lp && !lp.service && !missing ? lp.stock : 100000}
                    step="1"
                    required
                  />
                </label>
                <label>
                  <span className="line-label">
                    {mode === "purchase" ? "Custo de cada (R$)" : "Preço de cada (R$)"}
                    <span className="sr-only"> do item {i + 1}</span>
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={Number.isNaN(l.price) ? "" : l.price}
                    onChange={(e) =>
                      list.patch(l.key, { price: e.target.value === "" ? NaN : Number(e.target.value) })
                    }
                    min="0"
                    max="1000000"
                    step="0.01"
                    required
                  />
                </label>
                <span className="line-subtotal">
                  <span className="line-label">Subtotal </span>
                  {money(Math.round((l.price || 0) * 100) * l.quantity)}
                </span>
                <button
                  type="button"
                  className="icon-button line-remove"
                  onClick={() => list.drop(l.key)}
                  disabled={!optional && lines.length === 1}
                  aria-label={`Remover item ${i + 1}`}
                  title="Remover item"
                >
                  <Trash2 size={17} />
                </button>
                {missing?.p && (
                  <div className={mode === "sale" ? "line-short" : "line-short soft"} role="alert">
                    <span>
                      {missing.p.stock
                        ? `Você tem ${missing.p.stock} em estoque e pediu ${missing.q}.`
                        : "Este produto está sem estoque."}{" "}
                      {mode === "sale" ? "" : "Reponha antes de registrar a venda."}
                    </span>
                    {onRestock && (
                      <button type="button" onClick={() => onRestock(missing.p!)}>
                        <Plus size={15} /> Dar entrada no estoque
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {lines.length < 20 && lines.length < products.length && (
        <button type="button" className="line-add" onClick={list.add}>
          <Plus size={15} />
          {lines.length ? "Adicionar outro item" : "Adicionar produto ou serviço"}
        </button>
      )}
    </>
  );
}
export function LineTotal({ list, label }: { list: ReturnType<typeof useLines>; label: string }) {
  return (
    <div className="form-total">
      <span>
        {label} · {list.quantity} un. em {list.lines.length}{" "}
        {list.lines.length === 1 ? "item" : "itens"}
      </span>
      <strong>{money(list.total)}</strong>
    </div>
  );
}
export const itemsOf = (items: Item[]) =>
  items.map(({ productId, quantity, unitPrice }) => ({ productId, quantity, unitPrice }));

// ----------------------------------------------------------------- pagamento
type Part = { dueDate: string; amount: string | null; paid: boolean };
// Forma e prazo. Sem mexer no valor, cada parcela divide igualmente o que falta
// para o total; um valor digitado (a entrada, por exemplo) fica fixo.
export function usePayment(total: number, date: string, direction: "in" | "out") {
  const [method, setMethod] = useState<PaymentMethod>("pix");
  const [parts, setParts] = useState<Part[] | null>(null);
  const monthly = (n: number, first: string): Part[] =>
    Array.from({ length: n }, (_, i) => ({ dueDate: addMonths(first, i), amount: null, paid: false }));
  const fixed = (parts ?? []).filter((p) => p.amount !== null);
  const rest = total - fixed.reduce((a, p) => a + Math.round(Number(p.amount) * 100), 0);
  const shares = splitAmount(Math.max(0, rest), Math.max(1, (parts?.length ?? 0) - fixed.length));
  let next = 0;
  const amounts = (parts ?? []).map((p) =>
    p.amount === null ? shares[next++] : Math.round(Number(p.amount) * 100),
  );
  const sum = amounts.reduce((a, v) => a + v, 0);
  const problem =
    !parts || !total
      ? ""
      : sum !== total
        ? `As parcelas somam ${money(sum)}, e o total é ${money(total)}. Ajuste os valores.`
        : amounts.some((v) => v <= 0)
          ? "Cada parcela precisa ter um valor."
          : "";
  const payment: Payment | undefined = !total
    ? undefined
    : {
        method,
        installments: parts
          ? parts.map((p, i) => ({ dueDate: p.paid ? date : p.dueDate, amount: amounts[i], paid: p.paid }))
          : [{ dueDate: date, amount: total, paid: true }],
      };
  return { total, date, direction, method, setMethod, parts, setParts, monthly, amounts, problem, payment };
}
// Frase para o orçamento em PDF.
export function paymentText({ method, installments }: Payment) {
  const name = PAYMENT_METHODS[method];
  const open = installments.filter((p) => !p.paid);
  if (!open.length) return `${name} à vista`;
  const entry = installments.filter((p) => p.paid).reduce((a, p) => a + p.amount, 0);
  const list = open.map((p) => `${displayDate(p.dueDate)} (${money(p.amount)})`).join(", ");
  const text = `${name}${entry ? ` · entrada de ${money(entry)}` : ""} · ${open.length === 1 ? "vencimento" : `${open.length} parcelas:`} ${list}`;
  // Muitas parcelas não cabem na linha de condições do documento.
  return text.length <= 240
    ? text
    : `${name} · ${open.length} parcelas, de ${displayDate(open[0].dueDate)} a ${displayDate(open.at(-1)!.dueDate)}`;
}
export function PaymentFields({ plan }: { plan: ReturnType<typeof usePayment> }) {
  const { parts, setParts, direction } = plan;
  if (!plan.total) return null;
  const done = direction === "in" ? "recebido" : "pago";
  const patch = (index: number, next: Partial<Part>) =>
    setParts(parts!.map((p, i) => (i === index ? { ...p, ...next } : p)));
  return (
    <fieldset className="payment">
      <legend>Pagamento</legend>
      <div className="form-grid stack">
        <label>
          Como paga
          <MethodSelect value={plan.method} onChange={plan.setMethod} />
        </label>
        <label>
          Quando paga
          <select
            value={parts ? String(parts.length) : "now"}
            onChange={(e) =>
              setParts(
                e.target.value === "now"
                  ? null
                  : plan.monthly(Number(e.target.value), parts?.[0]?.dueDate ?? addMonths(plan.date, 1)),
              )
            }
          >
            <option value="now">À vista, já {done}</option>
            <option value="1">Depois, em 1 vez</option>
            {Array.from({ length: 23 }, (_, i) => (
              <option key={i} value={i + 2}>
                {i + 2} parcelas
              </option>
            ))}
          </select>
        </label>
      </div>
      {parts && (
        <ol className="installments">
          {parts.map((p, i) => (
            <li key={i}>
              <span className="line-index">
                {i + 1}/{parts.length}
              </span>
              <label>
                <span className="sr-only">Vencimento da parcela {i + 1}</span>
                <input
                  type="date"
                  value={p.paid ? plan.date : p.dueDate}
                  min="2000-01-01"
                  max="2100-12-31"
                  required
                  disabled={p.paid}
                  onChange={(e) => {
                    const dueDate = e.target.value;
                    // A primeira data puxa as seguintes, mês a mês.
                    if (i === 0 && isDate(dueDate))
                      setParts(parts.map((x, j) => ({ ...x, dueDate: addMonths(dueDate, j) })));
                    else patch(i, { dueDate });
                  }}
                />
              </label>
              <label>
                <span className="sr-only">Valor da parcela {i + 1} em reais</span>
                <input
                  type="number"
                  value={p.amount ?? (plan.amounts[i] / 100).toFixed(2)}
                  min="0.01"
                  max="100000000"
                  step="0.01"
                  required
                  onChange={(e) => patch(i, { amount: e.target.value })}
                />
              </label>
              <label className="installment-paid">
                <input type="checkbox" checked={p.paid} onChange={(e) => patch(i, { paid: e.target.checked })} />
                Já {direction === "in" ? "recebida" : "paga"}
              </label>
            </li>
          ))}
        </ol>
      )}
      {plan.problem && (
        <p className="form-error" role="alert">
          {plan.problem}{" "}
          <button
            type="button"
            className="text-button"
            onClick={() => setParts(parts!.map((p) => ({ ...p, amount: null })))}
          >
            Dividir igualmente
          </button>
        </p>
      )}
    </fieldset>
  );
}
export function MethodSelect({
  value,
  onChange,
}: {
  value: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as PaymentMethod)}>
      {Object.entries(PAYMENT_METHODS).map(([key, label]) => (
        <option key={key} value={key}>
          {label}
        </option>
      ))}
    </select>
  );
}

// ------------------------------------------------------------------- rodapé
export function FormFooter({
  error,
  busy,
  submit,
  back = "Cancelar",
  disabled = false,
  danger = false,
  children,
}: {
  error: string;
  busy: boolean;
  submit: string;
  back?: string;
  disabled?: boolean;
  danger?: boolean;
  children?: ReactNode;
}) {
  const { close } = useShop();
  const leave = useModalClose();
  return (
    <>
      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}
      <div className="form-actions">
        {children}
        <button type="button" onClick={leave ?? close}>
          {back}
        </button>
        <button className={danger ? "danger" : "primary"} type="submit" disabled={busy || disabled}>
          {busy ? "Salvando…" : submit}
        </button>
      </div>
    </>
  );
}
