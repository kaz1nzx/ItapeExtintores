"use client";
import { useState, type FormEvent } from "react";
import { Info } from "lucide-react";
import {
  ALERT_DAYS,
  DEFAULT_PAYMENT_TERMS,
  VALIDITY_MONTHS,
  addMonths,
  daysBefore,
  documentNumber,
  itemName,
  itemsTotal,
  money,
  type Command,
  type Customer,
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
import { useShop, useSubmit } from "./shop";

const QUOTE_DAYS = 15;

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
  const { store, close, now, downloadQuotation } = useShop();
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
  // alguém escrever outra coisa.
  const [typedTerms, setTerms] = useState<string | null>(quotation?.paymentTerms ?? null);
  const terms =
    typedTerms ??
    (selling && !store.legacy && plan.payment ? paymentText(plan.payment) : DEFAULT_PAYMENT_TERMS);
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
            ? "Produtos e serviços juntos: a venda, a baixa de estoque e o recebimento são registrados de uma vez."
            : "Nada sai do estoque nem entra no financeiro até o cliente aprovar e você registrar a venda."
      }
      close={close}
      busy={busy}
      wide
    >
      <form onSubmit={send}>
        <fieldset disabled={busy}>
          <LineItems list={list} />
          <div className="form-grid">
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
            Condições de pagamento no documento
            <input value={terms} onChange={(e) => setTerms(e.target.value)} required maxLength={240} />
          </label>
          <label>
            Observações do orçamento <span className="optional">(opcional)</span>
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
                <strong>Agendar lembrete de validade</strong>
                {isDate(date) &&
                  `Próximo vencimento em ${months.map((m) => displayDate(addMonths(date, m))).join(" e ")}. `}
                O cliente aparece no calendário {ALERT_DAYS} dias antes.
              </span>
            </label>
          )}
          <LineTotal list={list} label={selling ? "Total da venda" : "Total do orçamento"} />
          {list.short?.p &&
            (selling ? (
              <div className="form-error" role="alert">
                Estoque insuficiente de {itemName(list.short.p)}: {list.short.q} unidades pedidas,{" "}
                {list.short.p.stock} disponíveis.
              </div>
            ) : (
              <p className="hint">
                <Info size={16} />
                <span>
                  Hoje há {list.short.p.stock} un. de {itemName(list.short.p)} em estoque, menos do que este
                  orçamento pede. Reponha antes de registrar a venda.
                </span>
              </p>
            ))}
          {selling && !list.short && (
            <p className="hint">
              <Info size={16} />
              <span>
                Imposto estimado sobre a venda: {money(tax)}. Ao confirmar, o orçamento é baixado em PDF.
              </span>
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
                <strong>Agendar lembrete de validade</strong>O cliente aparece no calendário {ALERT_DAYS} dias
                antes do vencimento.
              </span>
            </label>
          )}
          {(list.short?.p || list.incomplete) && (
            <div className="form-error" role="alert">
              {list.short?.p
                ? `Estoque insuficiente de ${itemName(list.short.p)}: ${list.short.q} unidades pedidas, ${list.short.p.stock} disponíveis.`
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
