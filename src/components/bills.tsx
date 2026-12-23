"use client";
import { useState, type FormEvent } from "react";
import { CalendarClock, Check, Info, MessageCircle, Plus, Search, Undo2 } from "lucide-react";
import {
  PAYMENT_METHODS,
  daysBetween,
  money,
  type Bill,
  type Customer,
  type PaymentMethod,
  type Store,
} from "@/lib/domain";
import { whatsappLink } from "@/lib/whatsapp";
import { matches } from "@/lib/text";
import { BuyerFields, FormFooter, MethodSelect, buyerCommand, buyerOf } from "./fields";
import { Empty, Modal, PanelHeading, Pagination, Tabs, displayDate } from "./primitives";
import { useShop, useSubmit } from "./shop";

const FILTERS = [
  ["open", "Em aberto"],
  ["late", "Vencidas"],
  ["paid", "Pagas no período"],
] as const;
const sum = (list: Bill[]) => list.reduce((a, b) => a + b.amount, 0);

// Despesa inteira em aberto: o valor ainda pode mudar (a conta de luz do mês).
const changeable = (store: Store, b: Bill) =>
  !!store.settings.fixed &&
  b.direction === "out" &&
  b.installments === 1 &&
  store.expenses.some((e) => e.id === b.operationId && !e.cancelledAt && e.amount === b.amount);

// Contas a receber ou a pagar. Em aberto aparecem todas, de qualquer data; as
// pagas seguem o período escolhido no topo.
export default function BillsPanel({
  direction,
  bills,
  from,
  to,
}: {
  direction: Bill["direction"];
  bills: Bill[];
  from: string;
  to: string;
}) {
  const { store, demo, now, open, busy } = useShop();
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("open");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const { submit, error, busy: reopening } = useSubmit();
  const receiving = direction === "in";
  const mine = bills.filter((b) => b.direction === direction);
  const pending = mine.filter((b) => b.status === "open");
  const late = pending.filter((b) => b.dueDate < now);
  const soon = pending.filter((b) => b.dueDate >= now && daysBetween(now, b.dueDate) <= 7);
  const paid = mine.filter((b) => b.status === "paid" && b.paidOn! >= from && b.paidOn! <= to);
  const needle = search.trim();
  const rows = (filter === "open" ? pending : filter === "late" ? late : paid)
    .filter((b) => matches(`${b.party} ${b.description}`, search))
    .sort((a, b) =>
      filter === "paid" ? b.paidOn!.localeCompare(a.paidOn!) : a.dueDate.localeCompare(b.dueDate),
    );
  const phoneOf = (b: Bill) => store.customers.find((c) => c.id === b.customerId)?.phone ?? "";
  const reminder = (b: Bill) =>
    `Olá, ${b.party}! ${b.dueDate < now ? "Consta em aberto" : "Lembrando que vence"} ` +
    `${b.installments > 1 ? `a parcela ${b.installment}/${b.installments}` : "o pagamento"} de ${money(b.amount)} ` +
    `(${b.description}), com vencimento em ${displayDate(b.dueDate)}. Precisa dos dados para pagamento?`;
  const cards: [string, Bill[], string, string][] = [
    [receiving ? "Clientes em atraso" : "Contas vencidas", late, "vencida", "vencidas"],
    ["Próximos 7 dias", soon, "a vencer", "a vencer"],
    [receiving ? "Total a receber" : "Total a pagar", pending, "em aberto", "em aberto"],
    [receiving ? "Recebido no período" : "Pago no período", paid, "lançamento", "lançamentos"],
  ];
  return (
    <>
      <section className="bill-summary" aria-label={receiving ? "Resumo a receber" : "Resumo a pagar"}>
        {cards.map(([label, list, one, many], i) => (
          <div key={label} className={i === 0 && list.length ? "late" : ""}>
            <span>{label}</span>
            <strong>{money(sum(list))}</strong>
            <small>
              {list.length} {list.length === 1 ? one : many}
            </small>
          </div>
        ))}
      </section>
      <section className="panel">
        <PanelHeading
          title={receiving ? "Contas a receber" : "Contas a pagar"}
          subtitle={
            receiving
              ? "Parcelas das vendas e outros valores que os clientes devem"
              : "Compras de estoque e despesas a vencer ou já pagas"
          }
          extra={
            <button
              className="text-button"
              disabled={busy}
              onClick={() => open(receiving ? { type: "receivable" } : { type: "expense" })}
            >
              <Plus size={16} /> {receiving ? "Nova conta a receber" : "Nova despesa"}
            </button>
          }
        />
        <Tabs
          tabs={FILTERS}
          value={filter}
          label="Filtrar contas"
          onChange={(next) => {
            setFilter(next);
            setPage(0);
          }}
        />
        <div className="stock-toolbar">
          <div className="search-field">
            <Search size={16} />
            <input
              aria-label="Buscar conta"
              placeholder={receiving ? "Buscar cliente ou venda…" : "Buscar fornecedor ou despesa…"}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </div>
          <span className="muted">{money(sum(rows))}</span>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {rows.length ? (
          <div className="table-scroll cards">
            <table>
              <thead>
                <tr>
                  <th>{receiving ? "Cliente" : "Para quem"}</th>
                  <th>Referente a</th>
                  <th>{filter === "paid" ? "Pago em" : "Vencimento"}</th>
                  <th>Forma</th>
                  <th>Valor</th>
                  <th>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(page * 10, page * 10 + 10).map((b) => (
                  <tr key={b.id}>
                    <td className="strong cell-title">{b.party}</td>
                    <td data-label="Referente a" className="cell-wide">
                      {b.description}
                      {b.installments > 1 && (
                        <small className="muted">
                          {" "}
                          · {b.installment}/{b.installments}
                        </small>
                      )}
                    </td>
                    <td data-label={b.status === "paid" ? "Pago em" : "Vencimento"}>
                      {displayDate(b.status === "paid" ? b.paidOn! : b.dueDate)}{" "}
                      {b.status === "open" && b.dueDate < now && (
                        <small className="late-note">
                          {daysBetween(b.dueDate, now) === 1 ? "1 dia" : `${daysBetween(b.dueDate, now)} dias`} de atraso
                        </small>
                      )}
                    </td>
                    <td data-label="Forma" className={b.method ? "" : "cell-empty"}>{b.method ? PAYMENT_METHODS[b.method] : "—"}</td>
                    <td data-label="Valor" className="strong">{money(b.amount)}</td>
                    <td className="cell-actions">
                      <div className="row-actions">
                        {b.status === "open" ? (
                          <>
                            {receiving && (
                              <a
                                className="icon-button"
                                href={whatsappLink(phoneOf(b), reminder(b), demo)}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Lembrar ${b.party} pelo WhatsApp`}
                                title="Lembrar pelo WhatsApp"
                              >
                                <MessageCircle size={16} />
                                <span className="action-text">Lembrar</span>
                              </a>
                            )}
                            <button
                              className="icon-button"
                              onClick={() => open({ type: "due", bill: b })}
                              aria-label={`${changeable(store, b) ? "Mudar valor ou vencimento" : "Mudar vencimento"} de ${b.party}`}
                              title={changeable(store, b) ? "Mudar valor ou vencimento" : "Mudar vencimento"}
                            >
                              <CalendarClock size={16} />
                              <span className="action-text">{changeable(store, b) ? "Alterar" : "Mudar data"}</span>
                            </button>
                            <button
                              className="text-button"
                              onClick={() => open({ type: "pay", bill: b })}
                              aria-label={`${receiving ? "Receber de" : "Pagar"} ${b.party}, ${money(b.amount)}`}
                            >
                              <Check size={15} /> {receiving ? "Receber" : "Pagar"}
                            </button>
                          </>
                        ) : (
                          b.description !== "Devolução ao cliente" && (
                            <button
                              className="icon-button"
                              disabled={reopening || busy}
                              onClick={() => submit({ kind: "bill_reopen", billId: b.id })}
                              aria-label={`Desfazer baixa de ${b.party}, ${money(b.amount)}`}
                              title="Desfazer: volta para em aberto"
                            >
                              <Undo2 size={16} />
                              <span className="action-text">Desfazer</span>
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title={
              needle ? "Nenhuma conta encontrada" : filter === "paid" ? "Nada neste período" : "Tudo em dia"
            }
            description={
              needle
                ? "Tente outro nome."
                : filter === "paid"
                  ? "Escolha outro mês ou semana para ver o que já foi pago."
                  : receiving
                    ? "As vendas a prazo aparecem aqui até o cliente pagar."
                    : "As compras e despesas a prazo aparecem aqui até você pagar."
            }
          />
        )}
        <Pagination count={rows.length} page={page} setPage={setPage} />
      </section>
    </>
  );
}

export function PayDialog({ bill }: { bill: Bill }) {
  const { store, close, open, now } = useShop();
  const { busy, error, submit } = useSubmit();
  const [method, setMethod] = useState<PaymentMethod>(bill.method || "pix");
  const [amount, setAmount] = useState((bill.amount / 100).toFixed(2));
  const receiving = bill.direction === "in";
  const cents = Math.round(Number(amount) * 100);
  return (
    <Modal
      title={receiving ? "Registrar recebimento" : "Registrar pagamento"}
      subtitle={`${bill.party} · ${bill.description}`}
      close={close}
      busy={busy}
    >
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const date = String(new FormData(e.currentTarget).get("date"));
          submit({ kind: "bill_pay", billId: bill.id, date, method, amount: cents });
        }}
      >
        <fieldset disabled={busy}>
          <label>
            Valor {receiving ? "recebido" : "pago"} (R$)
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              min="0.01"
              max={(bill.amount / 100).toFixed(2)}
              step="0.01"
              required
              autoFocus
            />
          </label>
          <div className="form-grid">
            <label>
              Data
              <input type="date" name="date" defaultValue={now} min="2000-01-01" max={now} required />
            </label>
            <label>
              Forma
              <MethodSelect value={method} onChange={setMethod} />
            </label>
          </div>
          {changeable(store, bill) && (
            <p className="hint">
              <Info size={16} />
              <span>
                A conta deste mês veio com outro valor?{" "}
                <button type="button" className="text-button" onClick={() => open({ type: "due", bill })}>
                  Mudar o valor
                </button>
              </span>
            </p>
          )}
          {cents > 0 && cents < bill.amount && (
            <div className="form-total">
              <span>Continua em aberto</span>
              <strong>{money(bill.amount - cents)}</strong>
            </div>
          )}
          <FormFooter
            error={error}
            busy={busy}
            submit={receiving ? "Confirmar recebimento" : "Confirmar pagamento"}
          >
            <button
              type="button"
              className="text-button push-left"
              onClick={() =>
                open({
                  type: "cancel",
                  operation: bill.operationId,
                  what: `${bill.description.toLowerCase()} · ${bill.party}`,
                })
              }
            >
              Foi lançada por engano?
            </button>
          </FormFooter>
        </fieldset>
      </form>
    </Modal>
  );
}
export function DueDialog({ bill }: { bill: Bill }) {
  const { store, close } = useShop();
  const { busy, error, submit } = useSubmit();
  const priced = changeable(store, bill);
  return (
    <Modal title={priced ? "Mudar valor ou vencimento" : "Mudar vencimento"} subtitle={`${bill.party} · ${money(bill.amount)}`} close={close} busy={busy}>
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          submit({
            kind: "bill_update",
            billId: bill.id,
            dueDate: String(f.get("dueDate")),
            ...(priced ? { amount: Math.round(Number(f.get("amount")) * 100) } : {}),
          });
        }}
      >
        <fieldset disabled={busy}>
          {priced && (
            <label>
              Valor desta conta (R$)
              <input
                type="number"
                name="amount"
                defaultValue={(bill.amount / 100).toFixed(2)}
                min="0.01"
                max="1000000"
                step="0.01"
                required
                autoFocus
              />
            </label>
          )}
          <label>
            {priced ? "Vencimento" : "Novo vencimento"}
            <input
              type="date"
              name="dueDate"
              defaultValue={bill.dueDate}
              min="2000-01-01"
              max="2100-12-31"
              required
              autoFocus={!priced}
            />
          </label>
          <FormFooter error={error} busy={busy} submit={priced ? "Salvar conta" : "Salvar vencimento"} />
        </fieldset>
      </form>
    </Modal>
  );
}
export function ReceivableDialog({ customer }: { customer?: Customer }) {
  const { close, now } = useShop();
  const { busy, error, submit } = useSubmit();
  const [buyer, setBuyer] = useState(buyerOf(customer));
  return (
    <Modal
      title="Nova conta a receber"
      subtitle="Para valores que não vieram de uma venda no sistema"
      close={close}
      busy={busy}
    >
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          submit({
            kind: "receivable",
            ...buyerCommand(buyer),
            description: String(f.get("description")),
            amount: Math.round(Number(f.get("amount")) * 100),
            dueDate: String(f.get("dueDate")),
          });
        }}
      >
        <fieldset disabled={busy}>
          <div className="form-grid">
            <BuyerFields buyer={buyer} setBuyer={setBuyer} autoFocus />
          </div>
          <label>
            Referente a
            <input name="description" required maxLength={120} placeholder="Ex.: Saldo do caderno" />
          </label>
          <div className="form-grid">
            <label>
              Valor (R$)
              <input type="number" name="amount" min="0.01" max="1000000" step="0.01" required />
            </label>
            <label>
              Vencimento
              <input
                type="date"
                name="dueDate"
                defaultValue={now}
                min="2000-01-01"
                max="2100-12-31"
                required
              />
            </label>
          </div>
          <FormFooter error={error} busy={busy} submit="Salvar conta" />
        </fieldset>
      </form>
    </Modal>
  );
}
