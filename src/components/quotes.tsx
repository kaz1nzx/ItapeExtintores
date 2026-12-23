"use client";
import { useRef, useState } from "react";
import {
  Check,
  ClipboardList,
  Copy,
  Download,
  MessageCircle,
  Pencil,
  RotateCcw,
  Plus,
  Search,
  ShoppingCart,
  UserRound,
  X,
} from "lucide-react";
import {
  documentNumber,
  itemsTotal,
  money,
  type Quotation,
  type QuotationStatus,
} from "@/lib/domain";
import { whatsappLink } from "@/lib/whatsapp";
import { Empty, Modal, PanelHeading, Pagination, Tabs, displayDate } from "./primitives";
import { ItemSummary } from "./sale-forms";
import { OperationSummary } from "./operations";
import { useList, useShop, useSubmit } from "./shop";

const STATUS: Record<QuotationStatus, [string, string]> = {
  open: ["Aguardando", "pending"],
  approved: ["Aprovado", "success"],
  rejected: ["Recusado", "off"],
  sold: ["Vendido", "success"],
  cancelled: ["Cancelado", "off"],
};
export const quoteStatus = (q: Quotation) => q.status ?? "sold";
const expired = (q: Quotation, now: string) =>
  quoteStatus(q) === "open" && !!q.validUntil && q.validUntil < now;
export function QuoteBadge({ q }: { q: Quotation }) {
  const { now } = useShop();
  const [label, tone] = expired(q, now) ? ["Prazo vencido", "warning"] : STATUS[quoteStatus(q)];
  return <span className={`badge ${tone}`}>{label}</span>;
}

const FILTERS = [
  ["all", "Todos"],
  ["pending", "Em aberto"],
  ["sold", "Vendidos"],
  ["rejected", "Recusados"],
  ["cancelled", "Cancelados"],
] as const;

export default function QuotesPage({ total }: { total: number }) {
  const { store, open, busy, downloadQuotation, pdfBusy } = useShop();
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const list = useList("quotations", search, filter, page);
  const searching = !!search.trim() || filter !== "all";
  return (
    <section className="panel">
      <PanelHeading
        title="Orçamentos e vendas"
        subtitle={`${total} ${total === 1 ? "documento" : "documentos"} · todos os períodos`}
      />
      {!store.legacy && (
        <Tabs
          tabs={FILTERS}
          value={filter}
          label="Filtrar orçamentos"
          onChange={(next) => {
            setFilter(next);
            setPage(0);
          }}
        />
      )}
      <div className="stock-toolbar">
        <div className="search-field">
          <Search size={16} />
          <input
            aria-label="Buscar orçamento por cliente ou número"
            placeholder="Buscar cliente ou número do orçamento…"
            value={search}
            maxLength={120}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
        </div>
      </div>
      {list.items.length ? (
        <div className="table-scroll cards" aria-busy={list.loading || undefined}>
          <table>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Número</th>
                <th>Data</th>
                <th>Total</th>
                <th>Situação</th>
                <th>
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((q) => {
                const number = documentNumber(q.number, q.date);
                return (
                  <tr key={q.id}>
                    <td className="strong cell-title">{q.client}</td>
                    <td data-label="Número">{number}</td>
                    <td data-label="Data">{displayDate(q.date)}</td>
                    <td data-label="Total" className="strong">{money(itemsTotal(q.items))}</td>
                    <td className="cell-badge">
                      <QuoteBadge q={q} />
                    </td>
                    <td className="cell-actions">
                      <div className="row-actions">
                        <button
                          className="icon-button"
                          disabled={pdfBusy}
                          onClick={() => downloadQuotation(q)}
                          aria-label={`Baixar PDF do orçamento ${number} de ${q.client}`}
                          title="Baixar PDF"
                        >
                          <Download size={16} />
                          <span className="action-text">PDF</span>
                        </button>
                        <button
                          className="text-button row-open"
                          onClick={() => open({ type: "quotation", quotation: q })}
                          aria-label={`Abrir orçamento ${number} de ${q.client}`}
                        >
                          Abrir
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : list.loading ? (
        <p className="loading-line" role="status">
          Carregando orçamentos…
        </p>
      ) : (
        <Empty
          title={searching ? "Nenhum orçamento encontrado" : "Nenhum orçamento salvo ainda"}
          description={
            searching
              ? "Tente outro cliente, número ou situação."
              : "Monte um orçamento para enviar ao cliente. As vendas também ficam guardadas aqui, com o PDF."
          }
        >
          {!searching && (
            <button onClick={() => open(store.legacy ? { type: "sale" } : { type: "quote" })} disabled={busy}>
              <Plus size={16} /> {store.legacy ? "Registrar venda" : "Novo orçamento"}
            </button>
          )}
        </Empty>
      )}
      <Pagination count={list.total} page={page} setPage={setPage} />
    </section>
  );
}

export function QuotationDialog({ quotation: q }: { quotation: Quotation }) {
  const { store, demo, close, open, openCustomer, downloadQuotation, pdfBusy } = useShop();
  // Depois de aprovar, o próximo passo (venda ou ordem) está nesta janela.
  const { busy, error, submit } = useSubmit((saved) => {
    if (next.current === "approved") open({ type: "quotation", quotation: saved.quotation ?? { ...q, status: "approved" } });
  });
  const next = useRef("");
  const status = quoteStatus(q);
  const pending = status === "open" || status === "approved";
  const number = documentNumber(q.number, q.date);
  const order = store.orders.find(
    (o) => o.quotationId === q.id && ["open", "doing", "ready"].includes(o.status),
  );
  const mark = (status: "open" | "approved" | "rejected") => {
    next.current = status;
    return submit({ kind: "quote_status", quotationId: q.id, status });
  };
  const message =
    `Olá, ${q.client}! Segue o orçamento ${number}, no total de ${money(itemsTotal(q.items))}: ` +
    `${q.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}. ` +
    `Pagamento: ${q.paymentTerms}.${q.validUntil ? ` Válido até ${displayDate(q.validUntil)}.` : ""} Posso confirmar?`;
  return (
    <Modal title={`${status === "sold" || status === "cancelled" ? "Venda" : "Orçamento"} ${number}`} subtitle={q.client} close={close} busy={busy}>
      <div className="detail">
        <dl className="facts">
          <div>
            <dt>Situação</dt>
            <dd>
              <QuoteBadge q={q} />
            </dd>
          </div>
          <div>
            <dt>Emitido em</dt>
            <dd>{displayDate(q.date)}</dd>
          </div>
          {q.validUntil && (
            <div>
              <dt>Válido até</dt>
              <dd>{displayDate(q.validUntil)}</dd>
            </div>
          )}
          {q.soldOn && q.soldOn !== q.date && (
            <div>
              <dt>Vendido em</dt>
              <dd>{displayDate(q.soldOn)}</dd>
            </div>
          )}
          {q.phone && (
            <div>
              <dt>WhatsApp</dt>
              <dd>{q.phone}</dd>
            </div>
          )}
        </dl>
        <ItemSummary items={q.items} />
        <p className="detail-note">
          <strong>Pagamento:</strong> {q.paymentTerms}
        </p>
        {q.notes && (
          <p className="detail-note">
            <strong>Observações:</strong> {q.notes}
          </p>
        )}
        {order && (
          <p className="detail-note">
            Em andamento na ordem de serviço {documentNumber(order.number, order.openedOn)}. A venda é
            registrada ao concluir a ordem.
          </p>
        )}
        {!store.legacy && (status === "sold" || status === "cancelled") && (
          <OperationSummary operation={q.id} what={`a venda ${number}, de ${q.client}`} />
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {/* O próximo passo mais comum em destaque; o resto em Mais opções. */}
        <div className="detail-main">
          {order ? (
            <button className="primary" onClick={() => open({ type: "order-detail", order })}>
              <ClipboardList size={17} /> Abrir ordem de serviço
            </button>
          ) : pending ? (
            <button className="primary" onClick={() => open({ type: "sell", quotation: q })}>
              <ShoppingCart size={17} /> Registrar venda
            </button>
          ) : (
            status === "rejected" && (
              <button className="primary" disabled={busy} onClick={() => mark("open")}>
                <RotateCcw size={17} /> Reabrir orçamento
              </button>
            )
          )}
          {pending && (
            <a
              className="button whatsapp"
              href={whatsappLink(q.phone, message, demo)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={17} /> Enviar no WhatsApp
            </a>
          )}
          <button disabled={pdfBusy} onClick={() => downloadQuotation(q)}>
            <Download size={17} /> {status === "sold" ? "Baixar comprovante" : "Baixar PDF"}
          </button>
        </div>
        {!store.legacy && (
          <details className="more-actions">
            <summary>Mais opções</summary>
            <div className="detail-actions">
              {status === "open" && !order && (
                <button disabled={busy} onClick={() => mark("approved")}>
                  <Check size={16} /> Cliente aprovou
                </button>
              )}
              {pending && !order && (
                <>
                  <button disabled={busy} onClick={() => mark("rejected")}>
                    <X size={16} /> Cliente recusou
                  </button>
                  <button onClick={() => open({ type: "order", quotation: q })}>
                    <ClipboardList size={16} /> Abrir ordem de serviço
                  </button>
                </>
              )}
              {(pending || status === "rejected") && !order && (
                <button onClick={() => open({ type: "quote", quotation: q })}>
                  <Pencil size={16} /> Editar
                </button>
              )}
              <button onClick={() => open({ type: "quote", quotation: q, copy: true })}>
                <Copy size={16} /> Usar como modelo
              </button>
              {q.customerId && (
                <button onClick={() => openCustomer(q.customerId!)}>
                  <UserRound size={16} /> Ver cliente
                </button>
              )}
            </div>
          </details>
        )}
      </div>
    </Modal>
  );
}
