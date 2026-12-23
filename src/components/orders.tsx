"use client";
import { useState, type FormEvent } from "react";
import { Download, FileText, MessageCircle, Pencil, Plus, Search, Truck, UserRound } from "lucide-react";
import {
  HYDRO_MONTHS,
  addMonths,
  documentNumber,
  itemsTotal,
  money,
  type Customer,
  type Order,
  type OrderStatus,
  type Quotation,
} from "@/lib/domain";
import { whatsappLink } from "@/lib/whatsapp";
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
import { Empty, Modal, PanelHeading, Pagination, Tabs, displayDate } from "./primitives";
import { ItemSummary } from "./sale-forms";
import { useCustomer, useList, useShop, useSubmit } from "./shop";

export const ORDER_STATUS: Record<OrderStatus, [string, string]> = {
  open: ["Aberta", "pending"],
  doing: ["Em serviço", "warning"],
  ready: ["Pronta", "success"],
  done: ["Entregue", "success"],
  cancelled: ["Cancelada", "off"],
};
export function OrderBadge({ status }: { status: OrderStatus }) {
  const [label, tone] = ORDER_STATUS[status];
  return <span className={`badge ${tone}`}>{label}</span>;
}
const isOpen = (o: Order) => o.status !== "done" && o.status !== "cancelled";
const FILTERS = [
  ["pending", "Em andamento"],
  ["ready", "Prontas"],
  ["done", "Entregues"],
  ["cancelled", "Canceladas"],
  ["all", "Todas"],
] as const;

export default function OrdersPage() {
  const { open, now } = useShop();
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("pending");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const list = useList("orders", search, filter, page);
  return (
    <section className="panel">
      <PanelHeading
        title="Ordens de serviço"
        subtitle="Da retirada à entrega, com cada extintor identificado"
      />
      <Tabs
        tabs={FILTERS}
        value={filter}
        label="Filtrar ordens"
        onChange={(next) => {
          setFilter(next);
          setPage(0);
        }}
      />
      <div className="stock-toolbar">
        <div className="search-field">
          <Search size={16} />
          <input
            aria-label="Buscar ordem de serviço"
            placeholder="Cliente, número, cilindro ou selo…"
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
                <th>Extintores</th>
                <th>Entrega</th>
                <th>Total</th>
                <th>Situação</th>
                <th>
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((o) => {
                const number = documentNumber(o.number, o.openedOn);
                return (
                  <tr key={o.id}>
                    <td className="strong cell-title">{o.client}</td>
                    <td data-label="Número">{number}</td>
                    <td data-label="Extintores" className={o.units.length ? "" : "cell-empty"}>{o.units.length || "—"}</td>
                    <td data-label={o.finishedOn ? "Entregue em" : "Entrega"}>
                      {o.finishedOn
                        ? displayDate(o.finishedOn)
                        : o.promisedOn
                          ? displayDate(o.promisedOn)
                          : "Sem previsão"}{" "}
                      {isOpen(o) && o.promisedOn && o.promisedOn < now && (
                        <span className="badge warning">Atrasada</span>
                      )}
                    </td>
                    <td data-label="Total" className={`strong ${o.items.length ? "" : "cell-empty"}`}>
                      {o.items.length ? money(itemsTotal(o.items)) : "—"}
                    </td>
                    <td className="cell-badge">
                      <OrderBadge status={o.status} />
                    </td>
                    <td className="cell-actions">
                      <button
                        className="text-button row-open"
                        onClick={() => open({ type: "order-detail", order: o })}
                        aria-label={`Abrir ordem ${number} de ${o.client}`}
                      >
                        Abrir
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : list.loading ? (
        <p className="loading-line" role="status">
          Carregando ordens…
        </p>
      ) : (
        <Empty
          title={search ? "Nenhuma ordem encontrada" : "Nenhuma ordem por aqui"}
          description={
            search
              ? "Tente outro cliente, número ou cilindro."
              : "Abra uma ordem quando receber extintores para recarga ou manutenção."
          }
        >
          {!search && (
            <button onClick={() => open({ type: "order" })}>
              <Plus size={16} /> Nova ordem
            </button>
          )}
        </Empty>
      )}
      <Pagination count={list.total} page={page} setPage={setPage} />
    </section>
  );
}

// Abre ou edita uma ordem. A partir de um orçamento, traz cliente e itens.
export function OrderForm({
  order,
  quotation,
  customer,
}: {
  order?: Order;
  quotation?: Quotation;
  customer?: Customer;
}) {
  const { store, close, now, open } = useShop();
  const from = order ?? quotation;
  const products = store.products.filter((p) => p.active);
  const list = useLines("order", products, from ? itemsOf(from.items) : []);
  const [buyer, setBuyer] = useState(() => {
    const known = customer ?? store.customers.find((c) => c.id === from?.customerId);
    return known ? buyerOf(known) : { party: from?.client ?? "", phone: from?.phone ?? "" };
  });
  // Os extintores vêm do cadastro do cliente escolhido.
  const card = useCustomer(buyer.customerId ?? null);
  const units = card.data?.units ?? [];
  const [chosen, setChosen] = useState<string[]>(() => order?.units.map((u) => u.unitId) ?? []);
  const unitIds = chosen.filter((id) => units.some((u) => u.id === id));
  const { busy, error, submit } = useSubmit((saved) => {
    if (saved.order) open({ type: "order-detail", order: saved.order });
  });
  return (
    <Modal
      title={order ? `Editar ordem ${documentNumber(order.number, order.openedOn)}` : "Nova ordem de serviço"}
      subtitle={
        quotation
          ? `A partir do orçamento ${documentNumber(quotation.number, quotation.date)}`
          : "Registre o que chegou. A venda só é lançada na entrega."
      }
      close={close}
      busy={busy}
      wide
    >
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const text = (name: string) => String(f.get(name) ?? "");
          submit({
            kind: "order",
            ...(order ? { id: order.id } : {}),
            ...buyerCommand(buyer),
            ...(quotation ? { quotationId: quotation.id } : {}),
            date: text("date"),
            promisedOn: text("promisedOn") || null,
            technician: text("technician"),
            notes: text("notes"),
            items: list.items,
            unitIds,
          });
        }}
      >
        <fieldset disabled={busy}>
          <div className="form-grid">
            <BuyerFields buyer={buyer} setBuyer={setBuyer} locked={!!quotation} autoFocus={!from} />
          </div>
          <div className="form-grid three">
            <label>
              Recebido em
              <input
                type="date"
                name="date"
                defaultValue={order?.openedOn ?? now}
                min={quotation?.date ?? "2000-01-01"}
                max={now}
                required
                readOnly={!!order}
              />
            </label>
            <label>
              Previsão de entrega
              <input type="date" name="promisedOn" defaultValue={order?.promisedOn ?? ""} min="2000-01-01" max="2100-12-31" />
            </label>
            <label>
              Técnico responsável
              <input name="technician" defaultValue={order?.technician} maxLength={120} />
            </label>
          </div>
          <div className="unit-picker">
            <span className="form-label">Extintores desta ordem</span>
            {units.length ? (
              <>
                <ul>
                  {units.map((u) => (
                    <li key={u.id}>
                      <label>
                        <input
                          type="checkbox"
                          checked={chosen.includes(u.id)}
                          onChange={(e) =>
                            setChosen(
                              e.target.checked ? [...chosen, u.id] : chosen.filter((id) => id !== u.id),
                            )
                          }
                        />
                        <span>
                          <strong>
                            {u.type} {u.capacity}
                          </strong>
                          {[u.serial && `nº ${u.serial}`, u.location].filter(Boolean).join(" · ")}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setChosen(unitIds.length === units.length ? [] : units.map((u) => u.id))}
                >
                  {unitIds.length === units.length ? "Desmarcar todos" : `Marcar todos (${units.length})`}
                </button>
              </>
            ) : (
              <p>
                {card.loading
                  ? "Carregando extintores…"
                  : buyer.customerId
                    ? "Este cliente não tem extintores cadastrados. Você pode abrir a ordem assim mesmo e cadastrar depois, na ficha dele."
                    : "Escolha um cliente cadastrado para marcar os extintores dele."}
              </p>
            )}
          </div>
          <span className="form-label">Serviços e produtos</span>
          <LineItems list={list} optional />
          {list.lines.length > 0 && <LineTotal list={list} label="Total previsto" />}
          <label>
            Observações <span className="optional">(opcional)</span>
            <textarea
              name="notes"
              rows={2}
              maxLength={1000}
              defaultValue={order?.notes ?? quotation?.notes}
              placeholder="Ex.: Extintor reserva deixado na recepção"
            />
          </label>
          <FormFooter
            error={error}
            busy={busy}
            submit={order ? "Salvar ordem" : "Abrir ordem de serviço"}
            disabled={list.incomplete}
          />
        </fieldset>
      </form>
    </Modal>
  );
}

const STEPS = [
  ["open", "Aberta"],
  ["doing", "Em serviço"],
  ["ready", "Pronta"],
] as const;
export function OrderDialog({ order: given }: { order: Order }) {
  const { store, demo, close, open, openCustomer, downloadOrder, pdfBusy } = useShop();
  // Mudar a situação mantém a janela aberta, com os dados novos.
  const { busy, error, submit } = useSubmit((saved) => {
    if (saved.order) open({ type: "order-detail", order: saved.order });
  });
  const [cancelling, setCancelling] = useState(false);
  const o = store.orders.find((x) => x.id === given.id) ?? given;
  const number = documentNumber(o.number, o.openedOn);
  const pending = isOpen(o);
  const message =
    `Olá, ${o.client}! ` +
    (o.status === "ready"
      ? `Seus extintores da ordem de serviço ${number} estão prontos. Podemos combinar a entrega?`
      : `Recebemos seus extintores na ordem de serviço ${number}.${o.promisedOn ? ` Previsão de entrega: ${displayDate(o.promisedOn)}.` : ""}`);
  return (
    <Modal title={`Ordem de serviço ${number}`} subtitle={o.client} close={close} busy={busy} wide={o.units.length > 0}>
      <div className="detail">
        {pending ? (
          <div className="chips steps" role="group" aria-label="Situação da ordem">
            {STEPS.map(([status, label]) => (
              <button
                key={status}
                className={o.status === status ? "selected" : ""}
                aria-pressed={o.status === status}
                disabled={busy || o.status === status}
                onClick={() => submit({ kind: "order_status", orderId: o.id, status })}
              >
                {label}
              </button>
            ))}
          </div>
        ) : (
          <OrderBadge status={o.status} />
        )}
        <dl className="facts">
          <div>
            <dt>Recebido em</dt>
            <dd>{displayDate(o.openedOn)}</dd>
          </div>
          <div>
            <dt>{o.finishedOn ? "Entregue em" : "Previsão"}</dt>
            <dd>
              {o.finishedOn
                ? displayDate(o.finishedOn)
                : o.promisedOn
                  ? displayDate(o.promisedOn)
                  : "Sem previsão"}
            </dd>
          </div>
          {o.technician && (
            <div>
              <dt>Técnico</dt>
              <dd>{o.technician}</dd>
            </div>
          )}
          {o.phone && (
            <div>
              <dt>WhatsApp</dt>
              <dd>{o.phone}</dd>
            </div>
          )}
        </dl>
        {o.units.length > 0 && (
          <div className="table-scroll compact cards">
            <table>
              <thead>
                <tr>
                  <th>Extintor</th>
                  <th>Cilindro</th>
                  <th>Local</th>
                  {o.status === "done" && (
                    <>
                      <th>Nível</th>
                      <th>Selo</th>
                      <th>Resultado</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {o.units.map((u) => (
                  <tr key={u.unitId}>
                    <td className="strong cell-title">
                      {u.type} {u.capacity}
                    </td>
                    <td data-label="Cilindro">{u.serial || "—"}</td>
                    <td data-label="Local" className={u.location ? "" : "cell-empty"}>{u.location || "—"}</td>
                    {o.status === "done" && (
                      <>
                        <td data-label="Nível">
                          {u.level}º{u.hydro && " + teste"}
                        </td>
                        <td data-label="Selo">{u.seal || "—"}</td>
                        <td data-label="Resultado">
                          <span className={`badge ${u.result === "condemned" ? "warning" : "success"}`}>
                            {u.result === "condemned" ? "Condenado" : "Aprovado"}
                          </span>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {o.items.length > 0 && <ItemSummary items={o.items} />}
        {o.notes && (
          <p className="detail-note">
            <strong>Observações:</strong> {o.notes}
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="detail-actions">
          <button disabled={pdfBusy} onClick={() => downloadOrder(o)}>
            <Download size={16} /> Baixar PDF
          </button>
          {pending && (
            <>
              <a
                className="button whatsapp"
                href={whatsappLink(o.phone, message, demo)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={16} /> Avisar cliente
              </a>
              <button onClick={() => open({ type: "order", order: o })}>
                <Pencil size={16} /> Editar
              </button>
            </>
          )}
          <button onClick={() => openCustomer(o.customerId)}>
            <UserRound size={16} /> Ver cliente
          </button>
        </div>
        {pending && (
          <div className="form-actions">
            <button
              className="text-button push-left"
              disabled={busy}
              onClick={() => (cancelling ? submit({ kind: "order_status", orderId: o.id, status: "cancelled" }) : setCancelling(true))}
            >
              {cancelling ? "Confirmar cancelamento da ordem" : "Cancelar ordem"}
            </button>
            <button className="primary" onClick={() => open({ type: "finish", order: o })}>
              <Truck size={16} /> Registrar entrega
            </button>
          </div>
        )}
        {o.status === "done" && o.items.length > 0 && (
          <p className="detail-note">
            <FileText size={14} /> A venda desta ordem está em Orçamentos, com os pagamentos.
          </p>
        )}
      </div>
    </Modal>
  );
}

type Work = { level: number; seal: string; hydro: boolean; nextHydro: string; result: "approved" | "condemned" };
// Entrega: o serviço feito em cada extintor e o pagamento.
export function FinishDialog({ order: o }: { order: Order }) {
  const { store, close, now, downloadOrder } = useShop();
  const [date, setDate] = useState(now);
  const [track, setTrack] = useState(true);
  const [work, setWork] = useState<Record<string, Work>>(() =>
    Object.fromEntries(
      o.units.map((u) => [
        u.unitId,
        { level: 2, seal: "", hydro: false, nextHydro: addMonths(now, HYDRO_MONTHS), result: "approved" as const },
      ]),
    ),
  );
  const total = itemsTotal(o.items);
  const plan = usePayment(total, date, "in");
  const products = store.products.filter((p) => p.active);
  const list = useLines("sale", products, itemsOf(o.items));
  const { busy, error, submit } = useSubmit((saved) => {
    if (saved.order) downloadOrder(saved.order);
  });
  const patch = (id: string, next: Partial<Work>) => setWork({ ...work, [id]: { ...work[id], ...next } });
  return (
    <Modal
      title="Registrar entrega"
      subtitle={`Ordem ${documentNumber(o.number, o.openedOn)} · ${o.client}`}
      close={close}
      busy={busy}
      wide
    >
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          submit({
            kind: "order_finish",
            orderId: o.id,
            date,
            ...(plan.payment ? { payment: plan.payment, paymentTerms: paymentText(plan.payment) } : {}),
            track,
            units: o.units.map((u) => {
              const w = work[u.unitId];
              return { unitId: u.unitId, ...w, nextHydro: w.hydro ? w.nextHydro || null : null };
            }),
          });
        }}
      >
        <fieldset disabled={busy}>
          <label>
            Data da entrega
            <input
              type="date"
              value={date}
              min={o.openedOn}
              max={now}
              required
              onChange={(e) => {
                setDate(e.target.value);
                if (isDate(e.target.value))
                  setWork(
                    Object.fromEntries(
                      Object.entries(work).map(([id, w]) => [
                        id,
                        { ...w, nextHydro: addMonths(e.target.value, HYDRO_MONTHS) },
                      ]),
                    ),
                  );
              }}
            />
          </label>
          {o.units.length > 0 && (
            <ul className="unit-work">
              {o.units.map((u) => {
                const w = work[u.unitId];
                const name = `${u.type} ${u.capacity}${u.serial ? ` nº ${u.serial}` : ""}`;
                return (
                  <li key={u.unitId}>
                    <p>
                      <strong>{name}</strong> {u.location}
                    </p>
                    <div>
                      <label>
                        Manutenção
                        <select
                          aria-label={`Nível de manutenção de ${name}`}
                          value={w.level}
                          onChange={(e) => {
                            const level = Number(e.target.value);
                            // O terceiro nível inclui o teste do cilindro.
                            patch(u.unitId, { level, hydro: level === 3 || w.hydro });
                          }}
                        >
                          <option value={1}>1º nível</option>
                          <option value={2}>2º nível (recarga)</option>
                          <option value={3}>3º nível (teste)</option>
                        </select>
                      </label>
                      <label>
                        Selo novo
                        <input
                          aria-label={`Selo novo de ${name}`}
                          value={w.seal}
                          maxLength={60}
                          onChange={(e) => patch(u.unitId, { seal: e.target.value })}
                        />
                      </label>
                      <label>
                        Resultado
                        <select
                          aria-label={`Resultado de ${name}`}
                          value={w.result}
                          onChange={(e) => patch(u.unitId, { result: e.target.value as Work["result"] })}
                        >
                          <option value="approved">Aprovado</option>
                          <option value="condemned">Condenado</option>
                        </select>
                      </label>
                      <label className="installment-paid">
                        <input
                          type="checkbox"
                          checked={w.hydro}
                          onChange={(e) => patch(u.unitId, { hydro: e.target.checked })}
                        />
                        Teste hidrostático
                      </label>
                      {w.hydro && (
                        <label>
                          Próximo teste
                          <input
                            type="date"
                            aria-label={`Próximo teste de ${name}`}
                            value={w.nextHydro}
                            min={date}
                            max="2100-12-31"
                            required
                            onChange={(e) => patch(u.unitId, { nextHydro: e.target.value })}
                          />
                        </label>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {o.items.length > 0 ? (
            <>
              <ItemSummary items={o.items} />
              <PaymentFields plan={plan} />
              <label className="check">
                <input type="checkbox" checked={track} onChange={(e) => setTrack(e.target.checked)} />
                <span>
                  <strong>Agendar lembrete de validade</strong>O cliente aparece no calendário antes do próximo
                  vencimento.
                </span>
              </label>
            </>
          ) : (
            <p className="hint">
              <span>Esta ordem não tem itens cobrados: a entrega não gera venda nem conta a receber.</span>
            </p>
          )}
          {(list.short?.p || list.incomplete) && (
            <div className="form-error" role="alert">
              {list.short?.p
                ? `Estoque insuficiente de ${list.short.p.name}: ${list.short.q} unidades pedidas, ${list.short.p.stock} disponíveis.`
                : "Um item desta ordem foi arquivado. Edite a ordem e escolha outro produto."}
            </div>
          )}
          <FormFooter
            error={error}
            busy={busy}
            submit={o.items.length ? "Entregar e registrar venda" : "Registrar entrega"}
            disabled={!!plan.problem || !!list.short || list.incomplete}
          />
        </fieldset>
      </form>
    </Modal>
  );
}
