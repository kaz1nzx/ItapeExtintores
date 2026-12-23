"use client";
import { useState, type FormEvent } from "react";
import { Info, RotateCcw, Trash2 } from "lucide-react";
import {
  PAYMENT_METHODS,
  itemName,
  money,
  type Bill,
  type Movement,
  type MovementKind,
  type Product,
} from "@/lib/domain";
import { FormFooter } from "./fields";
import { Modal, displayDate } from "./primitives";
import { useOperation, useShop, useSubmit } from "./shop";

export const MOVEMENTS: Record<MovementKind, string> = {
  sale: "Venda",
  purchase: "Entrada",
  return: "Devolução",
  loss: "Perda",
  gain: "Sobra",
};
// Quantidade que ainda pode voltar de cada linha vendida.
const remaining = (movements: Movement[]) =>
  movements
    .filter((m) => m.kind === "sale" && !m.cancelledAt)
    .map((sale) => ({
      sale,
      left:
        sale.quantity -
        movements.filter((m) => m.originId === sale.id).reduce((a, m) => a + m.quantity, 0),
    }));

export function BillLine({ bill }: { bill: Bill }) {
  const { now } = useShop();
  return (
    <li className={bill.status === "cancelled" ? "cancelled" : ""}>
      <span>
        {bill.installments > 1 && `${bill.installment}/${bill.installments} · `}
        {bill.direction === "out" && bill.description === "Devolução ao cliente" && "Devolvido ao cliente · "}
        {bill.status === "paid"
          ? `pago em ${displayDate(bill.paidOn!)}`
          : bill.status === "open"
            ? `vence em ${displayDate(bill.dueDate)}`
            : "cancelada"}
        {bill.method && ` · ${PAYMENT_METHODS[bill.method]}`}
      </span>
      {bill.status === "open" && bill.dueDate < now && <span className="badge warning">Vencida</span>}
      <strong>{money(bill.amount)}</strong>
    </li>
  );
}

// Pagamentos, devoluções e as ações que desfazem uma venda ou compra.
// O nome do botão diz o que será desfeito: uma venda, uma compra…
const cancelLabel = (kind?: Movement["kind"]) =>
  kind === "sale" ? "Cancelar venda" : kind === "purchase" ? "Cancelar compra" : "Cancelar registro";
export function OperationSummary({ operation, what }: { operation: string; what: string }) {
  const { open } = useShop();
  const { data, loading, failed } = useOperation(operation);
  if (!data)
    return (
      <p className="loading-line" role="status">
        {failed ? "Não foi possível carregar os pagamentos." : loading && "Carregando pagamentos…"}
      </p>
    );
  const returns = data.movements.filter((m) => m.kind === "return");
  const cancelled = data.movements.find((m) => m.cancelledAt);
  const active = data.movements.some(
    (m) => !m.cancelledAt && (m.kind === "sale" || m.kind === "purchase"),
  );
  const canReturn = remaining(data.movements).some((r) => r.left > 0);
  return (
    <>
      {data.bills.length > 0 && (
        <>
          <h3 className="detail-title">
            {data.bills[0].direction === "in" ? "Recebimentos" : "Pagamentos"}
          </h3>
          <ul className="bill-lines">
            {data.bills.map((b) => (
              <BillLine key={b.id} bill={b} />
            ))}
          </ul>
        </>
      )}
      {returns.length > 0 && (
        <>
          <h3 className="detail-title">Devoluções</h3>
          <ul className="bill-lines">
            {returns.map((m) => (
              <li key={m.id}>
                <span>
                  {displayDate(m.date)} · {m.quantity}× {m.productName}
                  {m.note && ` · ${m.note}`}
                </span>
                <strong>{money(m.quantity * m.unitPrice)}</strong>
              </li>
            ))}
          </ul>
        </>
      )}
      {cancelled && (
        <p className="detail-note">
          <strong>Cancelada:</strong> {cancelled.note}
        </p>
      )}
      {active && (
        <div className="detail-actions">
          {canReturn && (
            <button onClick={() => open({ type: "return", operation })}>
              <RotateCcw size={16} /> Registrar devolução
            </button>
          )}
          {!returns.length && (
            <button onClick={() => open({ type: "cancel", operation, what })}>
              <Trash2 size={16} />{" "}
              {cancelLabel(data.movements.find((m) => m.kind === "sale" || m.kind === "purchase")?.kind)}
            </button>
          )}
        </div>
      )}
    </>
  );
}

// Detalhe a partir de Entradas e saídas.
export function OperationDialog({ operation }: { operation: string }) {
  const { close } = useShop();
  const { data } = useOperation(operation);
  const lines = (data?.movements ?? []).filter((m) => m.kind !== "return");
  const first = lines[0];
  const label = first ? MOVEMENTS[first.kind] : "Registro";
  const adjustment = first?.kind === "loss" || first?.kind === "gain";
  return (
    <Modal
      title={label}
      subtitle={first && `${first.party} · ${displayDate(first.date)}`}
      close={close}
      busy={false}
    >
      <div className="detail">
        {first && (
          <table className="item-summary">
            <tbody>
              {lines.map((m) => (
                <tr key={m.id}>
                  <td>
                    {m.quantity}× {m.productName}
                  </td>
                  <td>{money(m.quantity * (adjustment ? m.unitCost : m.unitPrice))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {adjustment ? (
          <p className="detail-note">
            Ajuste de estoque, valorizado ao custo.{first.note && ` ${first.note}.`} Para desfazer, faça
            outro ajuste.
          </p>
        ) : (
          <OperationSummary
            operation={operation}
            what={
              first
                ? `a ${label.toLowerCase()} de ${displayDate(first.date)}, ${first.party}`
                : "este registro"
            }
          />
        )}
      </div>
    </Modal>
  );
}

export function CancelDialog({ operation, what }: { operation: string; what: string }) {
  const { close } = useShop();
  const { busy, error, submit } = useSubmit();
  return (
    <Modal title="Cancelar registro" subtitle="Para registros feitos por engano" close={close} busy={busy}>
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const reason = String(new FormData(e.currentTarget).get("reason") ?? "");
          submit({ kind: "operation_cancel", operationId: operation, reason });
        }}
      >
        <fieldset disabled={busy}>
          <p className="lead">
            Cancelar {what}? Estoque, parcelas e lembretes voltam a ser como antes, e os relatórios do
            período deixam de contar este registro. Ele continua no histórico, marcado como cancelado.
          </p>
          <label>
            Motivo
            <input name="reason" required maxLength={240} autoFocus placeholder="Ex.: Registrei duas vezes" />
          </label>
          <p className="hint">
            <Info size={16} />
            <span>
              Se o cliente recebeu e depois devolveu, use Registrar devolução: ela conta na data em que os
              itens voltaram.
            </span>
          </p>
          <FormFooter error={error} busy={busy} submit="Sim, cancelar" back="Voltar" danger />
        </fieldset>
      </form>
    </Modal>
  );
}

export function ReturnDialog({ operation }: { operation: string }) {
  const { close, now } = useShop();
  const { data } = useOperation(operation);
  const { busy, error, submit } = useSubmit();
  const rows = remaining(data?.movements ?? []);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [restock, setRestock] = useState(true);
  const first = rows[0]?.sale;
  const value = rows.reduce((a, { sale }) => a + (quantities[sale.id] || 0) * sale.unitPrice, 0);
  const owed = (data?.bills ?? [])
    .filter((b) => b.direction === "in" && b.status === "open")
    .reduce((a, b) => a + b.amount, 0);
  return (
    <Modal
      title="Registrar devolução"
      subtitle={first && `${first.party} · venda de ${displayDate(first.date)}`}
      close={close}
      busy={busy}
    >
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          submit({
            kind: "sale_return",
            operationId: operation,
            date: String(f.get("date")),
            items: Object.entries(quantities)
              .filter(([, quantity]) => quantity > 0)
              .map(([movementId, quantity]) => ({ movementId, quantity })),
            restock,
            reason: String(f.get("reason") ?? ""),
          });
        }}
      >
        <fieldset disabled={busy}>
          {rows.map(({ sale, left }) => (
            <label key={sale.id} className="return-row">
              <span>
                <strong>{sale.productName}</strong>
                {left} de {sale.quantity} un. · {money(sale.unitPrice)} cada
              </span>
              <input
                type="number"
                aria-label={`Quantidade devolvida de ${sale.productName}`}
                value={quantities[sale.id] ?? 0}
                min="0"
                max={left}
                step="1"
                disabled={!left}
                onChange={(e) => setQuantities({ ...quantities, [sale.id]: Number(e.target.value) })}
              />
            </label>
          ))}
          <div className="form-grid">
            <label>
              Data da devolução
              <input type="date" name="date" defaultValue={now} min={first?.date} max={now} required />
            </label>
            <label>
              Motivo <span className="optional">(opcional)</span>
              <input name="reason" maxLength={240} placeholder="Ex.: Comprou a mais" />
            </label>
          </div>
          <label className="check">
            <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} />
            <span>
              <strong>Devolver os produtos ao estoque</strong>
              Desmarque se voltaram sem condição de venda: o custo continua no resultado.
            </span>
          </label>
          <div className="form-total">
            <span>Valor devolvido</span>
            <strong>{money(value)}</strong>
          </div>
          {value > 0 && (
            <p className="hint">
              <Info size={16} />
              <span>
                {owed >= value
                  ? "Será abatido das parcelas que o cliente ainda deve."
                  : owed > 0
                    ? `${money(owed)} abatem as parcelas em aberto, e ${money(value - owed)} saem do caixa como devolução ao cliente.`
                    : "O valor sai do caixa como devolução ao cliente."}
              </span>
            </p>
          )}
          <FormFooter
            error={error}
            busy={busy}
            submit="Registrar devolução"
            disabled={!Object.values(quantities).some((q) => q > 0)}
          />
        </fieldset>
      </form>
    </Modal>
  );
}

const REASONS = ["Contagem de estoque", "Avaria ou perda", "Uso próprio", "Furto ou extravio", "Outro"];
// A pessoa informa o que contou; o sistema calcula a diferença.
export function AdjustDialog({ product }: { product?: Product }) {
  const { store, close } = useShop();
  const products = store.products.filter((p) => p.active && !p.service);
  const [id, setId] = useState(product?.id ?? products[0]?.id ?? "");
  const p = products.find((x) => x.id === id);
  const [counted, setCounted] = useState(String(p?.stock ?? 0));
  const { busy, error, submit } = useSubmit();
  const delta = Number(counted) - (p?.stock ?? 0);
  return (
    <Modal
      title="Ajustar estoque"
      subtitle="Para corrigir a contagem, dar baixa em avarias ou no que a loja usou"
      close={close}
      busy={busy}
    >
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          submit({
            kind: "adjustment",
            productId: id,
            delta,
            reason: String(f.get("reason")),
            notes: String(f.get("notes") ?? ""),
          });
        }}
      >
        <fieldset disabled={busy}>
          <label>
            Produto
            <select
              value={id}
              onChange={(e) => {
                setId(e.target.value);
                setCounted(String(products.find((x) => x.id === e.target.value)?.stock ?? 0));
              }}
              required
            >
              {products.map((x) => (
                <option key={x.id} value={x.id}>
                  {itemName(x)} ({x.stock} no sistema)
                </option>
              ))}
            </select>
          </label>
          <div className="form-grid">
            <label>
              Quantidade real agora
              <input
                type="number"
                value={counted}
                onChange={(e) => setCounted(e.target.value)}
                min="0"
                max="100000"
                step="1"
                required
                autoFocus
              />
            </label>
            <label>
              Motivo
              <select name="reason">
                {REASONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Observação <span className="optional">(opcional)</span>
            <input name="notes" maxLength={240} />
          </label>
          <div className="form-total">
            <span>
              {delta < 0 ? "Saem do estoque" : delta > 0 ? "Entram no estoque" : "Sem diferença"}
            </span>
            <strong>{Math.abs(delta)} un.</strong>
          </div>
          {p && delta !== 0 && (
            <p className="hint">
              <Info size={16} />
              <span>
                {delta < 0 ? "A perda" : "A sobra"} de {money(Math.abs(delta) * p.cost)}, pelo preço médio de compra,
                entra no resultado do mês.
              </span>
            </p>
          )}
          <FormFooter error={error} busy={busy} submit="Salvar ajuste" disabled={!delta || !p} />
        </fieldset>
      </form>
    </Modal>
  );
}
