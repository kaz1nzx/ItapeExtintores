"use client";
import { useState } from "react";
import { Info, Plus } from "lucide-react";
import { firstFixedDue, fixedDue, money, type FixedExpense } from "@/lib/domain";
import { Form } from "./operation-form";
import { Empty, PanelHeading, displayDate } from "./primitives";
import { useShop } from "./shop";

const SUGGESTIONS = ["Aluguel", "Salário", "Luz", "Água", "Internet", "Telefone", "Contador", "Seguro", "Parcela do veículo"];

// Despesas de todo mês. O banco lança cada conta em A pagar quando o mês chega.
export default function FixedPanel() {
  const { store, open, busy } = useShop();
  const list = [...(store.settings.fixed ?? [])].sort((a, b) => a.day - b.day);
  const add = (
    <button className="primary" disabled={busy} onClick={() => open({ type: "fixed" })}>
      <Plus size={17} /> Nova despesa fixa
    </button>
  );
  return (
    <section className="panel">
      <PanelHeading
        title="Despesas fixas"
        subtitle="Cadastre uma vez. Todo mês a conta entra sozinha em A pagar."
      />
      {list.length ? (
        <>
          <div className="table-scroll cards">
            <table>
              <thead>
                <tr>
                  <th>Descrição</th>
                  <th>Vencimento</th>
                  <th>Valor por mês</th>
                  <th>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((f) => (
                  <tr key={f.id}>
                    <td className="strong cell-title">{f.description}</td>
                    <td data-label="Vencimento">Todo dia {f.day}</td>
                    <td data-label="Valor por mês" className="strong">{money(f.amount)}</td>
                    <td className="cell-actions">
                      <div className="row-actions">
                        <button
                          className="text-button"
                          disabled={busy}
                          onClick={() => open({ type: "fixed", fixed: f })}
                          aria-label={`Alterar despesa fixa ${f.description}`}
                        >
                          Alterar
                        </button>
                        <button
                          className="text-button"
                          disabled={busy}
                          onClick={() => open({ type: "fixed-remove", fixed: f })}
                          aria-label={`Encerrar despesa fixa ${f.description}`}
                        >
                          Encerrar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="fixed-total">
            <span>Total por mês</span>
            <strong>{money(list.reduce((a, f) => a + f.amount, 0))}</strong>
          </div>
        </>
      ) : (
        <Empty
          title="Nenhuma despesa fixa"
          description="Cadastre o que você paga todo mês, como aluguel, salário e internet."
        >
          {add}
        </Empty>
      )}
    </section>
  );
}

export function FixedForm({ fixed }: { fixed?: FixedExpense }) {
  const { now } = useShop();
  const [day, setDay] = useState(fixed ? String(fixed.day) : "");
  const [thisMonth, setThisMonth] = useState(false);
  const n = Number(day);
  const valid = Number.isInteger(n) && n >= 1 && n <= 31;
  const due = valid ? fixedDue(now, n) : "";
  const passed = !fixed && valid && due < now;
  const include = passed && thisMonth;
  return (
    <Form
      title={fixed ? "Alterar despesa fixa" : "Nova despesa fixa"}
      subtitle={fixed ? undefined : "Para o que você paga todo mês"}
      command={({ text, cents }) => ({
        kind: "fixed",
        ...(fixed ? { id: fixed.id } : {}),
        description: text("description"),
        amount: cents("amount"),
        day: n,
        ...(include ? { thisMonth: true } : {}),
      })}
    >
      <label>
        Descrição
        <input
          name="description"
          list="fixed-suggestions"
          defaultValue={fixed?.description}
          autoFocus
          required
          maxLength={120}
          placeholder="Ex.: Aluguel, salário do João"
        />
        <datalist id="fixed-suggestions">
          {SUGGESTIONS.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </label>
      <div className="form-grid">
        <label>
          Valor por mês (R$)
          <input
            name="amount"
            type="number"
            defaultValue={fixed ? (fixed.amount / 100).toFixed(2) : undefined}
            min="0.01"
            max="1000000"
            step="0.01"
            required
          />
        </label>
        <label>
          Dia do vencimento
          <input
            type="number"
            value={day}
            onChange={(e) => setDay(e.target.value)}
            min="1"
            max="31"
            step="1"
            required
            placeholder="Ex.: 5"
          />
        </label>
      </div>
      {passed && (
        <label className="check">
          <input type="checkbox" checked={thisMonth} onChange={(e) => setThisMonth(e.target.checked)} />
          <span>
            <strong>Lançar também a deste mês</strong>Venceu em {displayDate(due)}. Não marque se você já registrou.
          </span>
        </label>
      )}
      <p className="hint">
        <Info size={16} />
        <span>
          {fixed
            ? "A mudança vale para as próximas contas. As que já estão em A pagar ficam como estão."
            : valid
              ? `A primeira conta vence em ${displayDate(firstFixedDue(n, include, now))}. Depois, entra uma por mês, sozinha.`
              : "Depois de salvar, entra uma conta por mês em A pagar, sozinha."}{" "}
          Se o valor mudar em algum mês, altere só aquela conta em A pagar.
        </span>
      </p>
    </Form>
  );
}

export function FixedRemoveForm({ fixed }: { fixed: FixedExpense }) {
  return (
    <Form
      title="Encerrar despesa fixa"
      subtitle={`${fixed.description} · ${money(fixed.amount)} por mês`}
      submitLabel="Encerrar despesa"
      command={() => ({ kind: "fixed_remove", fixedId: fixed.id })}
    >
      <p className="lead">
        Ela deixa de entrar nos próximos meses. O que já foi lançado continua no Financeiro: se houver uma conta em
        aberto que você não vai pagar, cancele em <strong>A pagar</strong>.
      </p>
    </Form>
  );
}
