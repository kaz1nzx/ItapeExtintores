"use client";
import { useState, type FormEvent } from "react";
import { Info } from "lucide-react";
import { PurchaseForm } from "./operation-form";
import {
  ALERT_DAYS,
  VALIDITY_MONTHS,
  addMonths,
  daysBefore,
  documentNumber,
  itemName,
  itemsTotal,
  money,
  type Command,
  type Customer,
  type Product,
  type Quotation,
  type Validity,
} from "@/lib/domain";
import {
  BuyerFields,
  FormFooter,
  LineItems,
  LineTotal,
  PaymentFields,
  buyerCommand,
  buyerOf,
  isDate,
  itemsOf,
  paymentText,
  useLines,
  usePayment,
} from "./fields";
import { Modal, displayDate } from "./primitives";
import { ShopProvider, useShop, useSubmit } from "./shop";

const QUOTE_DAYS = 15;
const TERMS = "A combinar";

// Venda ou orçamento: os mesmos itens e cliente. A venda baixa o estoque e
// registra o pagamento; o orçamento só guarda a proposta, até ser aprovado.
export default function SaleForm({
  kind,
  quotation,
  copy = false,
  customer,
  validity,
}: {
  kind: "sale" | "quote";
  // Orçamento a editar ou, com `copy`, a usar como modelo.
  quotation?: Quotation;
  copy?: boolean;
  customer?: Customer;
  // Aviso de recarga que esta venda atende.
  validity?: Validity;
}) {
  const shop = useShop();
  const { store, close, now, downloadQuotation } = shop;
  // Entrada de estoque por cima da venda: nada do que foi digitado se perde.
  const [restock, setRestock] = useState<Product | null>(null);
  const selling = kind === "sale";
  const editing = quotation && !copy ? quotation : undefined;
  const products = store.products.filter((p) => p.active);
  const recharge = products.find((p) => p.service && /recarga/i.test(p.name)) ?? products[0];
  const list = useLines(
    kind,
    products,
    quotation?.items ?? [
      validity
        ? { productId: recharge?.id, quantity: validity.quantity }
        : { productId: products[0]?.id },
    ],
  );
  const [buyer, setBuyer] = useState(() => {
    const name = quotation?.client ?? validity?.client;
    const known =
      customer ??
      store.customers.find((c) =>
        quotation?.customerId ? c.id === quotation.customerId : c.active && c.name === name,
      );
    return known ? buyerOf(known) : { party: name ?? "", phone: quotation?.phone ?? validity?.phone ?? "" };
  });
  const [date, setDate] = useState(editing?.date ?? now);
  const [validUntil, setValidUntil] = useState(editing?.validUntil ?? daysBefore(now, -QUOTE_DAYS));
  const [track, setTrack] = useState(true);
  const plan = usePayment(list.total, date, "in");
  // Na venda, as condições do documento acompanham o pagamento escolhido até
  // alguém escrever outra coisa. No orçamento, repetem as do último da loja.
  const [usual] = useState(
    () =>
      store.quotations
        .filter((q) => q.status && q.status !== "sold")
        .sort((a, b) => b.date.localeCompare(a.date) || b.number - a.number)[0]?.paymentTerms || TERMS,
  );
  const [typedTerms, setTerms] = useState<string | null>(quotation?.paymentTerms ?? null);
  const terms =
    typedTerms ??
    (selling && !store.legacy && plan.payment ? paymentText(plan.payment) : usual);
  const { busy, error, submit } = useSubmit((saved) => {
    if (!selling && saved.quotation) downloadQuotation(saved.quotation);
  });

  // Aviso de retorno: cada item tem o próprio prazo.
  const months = [
    ...new Set(
      list.lines
        .map((l) => products.find((p) => p.id === l.productId)?.validityMonths ?? VALIDITY_MONTHS)
        .filter((m) => m > 0),
    ),
  ].sort((a, b) => a - b);
  const tax = list.items.reduce((a, i) => {
    const p = products.find((x) => x.id === i.productId);
    return a + Math.round((i.unitPrice * i.quantity * (p?.tax ?? 0)) / 100);
  }, 0);

  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const notes = String(new FormData(e.currentTarget).get("notes") ?? "").trim();
    const who = buyerCommand(buyer);
    let command: Command;
    if (!selling)
      command = {
        kind: "quote",
        ...(editing ? { id: editing.id } : {}),
        ...who,
        date,
        validUntil,
        paymentTerms: terms,
        notes,
        items: list.items,
      };
    else {
      const shared = {
        date,
        ...who,
        track: track && months.length > 0,
        quotation: { paymentTerms: terms, notes },
        ...(plan.payment && !store.legacy ? { payment: plan.payment } : {}),
        ...(validity ? { validityId: validity.id } : {}),
      };
      // Item único continua usando o comando simples, que já existe no banco.
      command =
        list.items.length === 1
          ? { kind: "sale", ...list.items[0], ...shared }
          : { kind: "batch", operation: "sale", items: list.items, ...shared };
    }
    submit(command);
  }

  return (
    <>
    <Modal
      title={
        selling
          ? "Registrar venda"
          : editing
            ? `Editar orçamento ${documentNumber(editing.number, editing.date)}`
            : "Novo orçamento"
      }
      subtitle={
        validity
          ? `Recarga de ${validity.client}: ao salvar, o aviso atual é encerrado.`
          : selling
            ? "Ao salvar, o estoque baixa, o pagamento é registrado e o comprovante sai em PDF."
            : "É só a proposta: o estoque e o dinheiro não mudam até você registrar a venda."
      }
      close={close}
      busy={busy}
      wide
    >
      <form onSubmit={send}>
        <fieldset disabled={busy}>
          <LineItems list={list} onRestock={selling ? setRestock : undefined} />
          <div className="form-grid stack">
            <BuyerFields buyer={buyer} setBuyer={setBuyer} />
            <label>
              Data
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                min={validity?.startDate ?? "2000-01-01"}
                max={now}
                required
                readOnly={!!editing}
              />
            </label>
            {!selling && (
              <label>
                Válido até
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  min={date}
                  max="2100-12-31"
                  required
                />
              </label>
            )}
          </div>
          {selling && !store.legacy && <PaymentFields plan={plan} />}
          <label>
            {selling ? "Pagamento escrito no comprovante" : "Condições de pagamento"}
            <input value={terms} onChange={(e) => setTerms(e.target.value)} required maxLength={240} />
          </label>
          <label>
            Observações <span className="optional">(opcional)</span>
            <textarea
              name="notes"
              rows={2}
              maxLength={1000}
              defaultValue={quotation?.notes}
              placeholder="Ex.: Prazo de entrega e detalhes combinados com o cliente"
            />
          </label>
          {selling && months.length > 0 && (
            <label className="check">
              <input type="checkbox" checked={track} onChange={(e) => setTrack(e.target.checked)} />
              <span>
                <strong>Lembrar quando estiver perto de vencer</strong>
                {isDate(date) &&
                  `Vence em ${months.map((m) => displayDate(addMonths(date, m))).join(" e ")}. `}
                O sistema avisa você {ALERT_DAYS} dias antes.
              </span>
            </label>
          )}
          <LineTotal list={list} label={selling ? "Total da venda" : "Total do orçamento"} />
          {selling && list.short?.p && (
            <div className="form-error" role="alert">
              Falta estoque de {itemName(list.short.p)}. Dê entrada ou diminua a quantidade para salvar.
            </div>
          )}
          {!store.legacy && store.company && !store.company.address && (
            <p className="hint">
              <Info size={16} />
              <span>
                O PDF vai sair sem o endereço da sua empresa. Para incluir nos próximos, preencha em
                Configurações.
              </span>
            </p>
          )}
          {selling && tax > 0 && (
            <p className="hint">
              <Info size={16} />
              <span>Imposto estimado sobre esta venda: {money(tax)}.</span>
            </p>
          )}
          <FormFooter
            error={error}
            busy={busy}
            submit={selling ? "Salvar venda e gerar PDF" : "Salvar e baixar PDF"}
            disabled={list.incomplete || !list.lines.length || (selling && (!!list.short || !!plan.problem))}
          />
        </fieldset>
      </form>
    </Modal>
    {restock && (
      <ShopProvider value={{ ...shop, close: () => setRestock(null) }}>
        <PurchaseForm product={restock} />
      </ShopProvider>
    )}
    </>
  );
}

// Orçamento aprovado vira venda: mesmos itens e número, agora com estoque e
// pagamento.
export function SellDialog({ quotation }: { quotation: Quotation }) {
  const { store, close, now } = useShop();
  const products = store.products.filter((p) => p.active);
  const list = useLines("sale", products, itemsOf(quotation.items));
  const [date, setDate] = useState(now);
  const [track, setTrack] = useState(true);
  const plan = usePayment(itemsTotal(quotation.items), date, "in");
  const { busy, error, submit } = useSubmit();
  const tracked = list.lines.some(
    (l) => (products.find((p) => p.id === l.productId)?.validityMonths ?? VALIDITY_MONTHS) > 0,
  );
  return (
    <Modal
      title="Registrar venda do orçamento"
      subtitle={`${documentNumber(quotation.number, quotation.date)} · ${quotation.client}`}
      close={close}
      busy={busy}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit({
            kind: "quote_sell",
            quotationId: quotation.id,
            date,
            track: track && tracked,
            ...(plan.payment ? { payment: plan.payment } : {}),
          });
        }}
      >
        <fieldset disabled={busy}>
          <ItemSummary items={quotation.items} />
          <label>
            Data da venda
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              min={quotation.date}
              max={now}
              required
            />
          </label>
          <PaymentFields plan={plan} />
          {tracked && (
            <label className="check">
              <input type="checkbox" checked={track} onChange={(e) => setTrack(e.target.checked)} />
              <span>
                <strong>Lembrar quando estiver perto de vencer</strong>O sistema avisa você {ALERT_DAYS} dias
                antes do vencimento.
              </span>
            </label>
          )}
          {(list.short?.p || list.incomplete) && (
            <div className="form-error" role="alert">
              {list.short?.p
                ? `Falta estoque de ${itemName(list.short.p)}: a venda pede ${list.short.q} e você tem ${list.short.p.stock}. Dê entrada em Estoque e volte aqui.`
                : "Um item deste orçamento foi arquivado. Edite o orçamento e escolha outro produto."}
            </div>
          )}
          <FormFooter
            error={error}
            busy={busy}
            submit="Registrar venda"
            disabled={!!list.short || list.incomplete || !!plan.problem}
          />
        </fieldset>
      </form>
    </Modal>
  );
}
export function ItemSummary({ items }: { items: Quotation["items"] }) {
  return (
    <table className="item-summary">
      <tbody>
        {items.map((item, i) => (
          <tr key={i}>
            <td>
              {item.quantity}× {item.name}
            </td>
            <td>{money(item.unitPrice * item.quantity)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td>Total</td>
          <td>{money(itemsTotal(items))}</td>
        </tr>
      </tfoot>
    </table>
  );
}
