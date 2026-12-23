"use client";
import { createContext, useContext, useEffect, useRef, useId, useState, type ReactNode } from "react";
import {
  X,
  FireExtinguisher,
  PackageOpen,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  ChevronLeft,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import { money } from "@/lib/domain";
import { formatPercent, trend } from "@/lib/insights";
// Janela aberta por cima: responde se ainda não pode fechar (há algo digitado
// ou um envio em andamento). O botão Voltar do celular pergunta antes.
export const modalGuard: { current: (() => boolean) | null } = { current: null };
const ModalClose = createContext<(() => void) | null>(null);
// Fechar a janela pelo caminho que pergunta antes de descartar.
export const useModalClose = () => useContext(ModalClose);
export function Modal({
  title,
  subtitle,
  children,
  close,
  busy,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  close: () => void;
  busy: boolean;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const typed = useRef(false);
  const [asking, setAsking] = useState(false);
  // Devolve true quando a janela continua aberta.
  const hold = () => {
    if (busy) return true;
    if (typed.current) setAsking(true);
    return typed.current;
  };
  const leave = () => {
    if (!hold()) close();
  };
  const holding = useRef(hold);
  holding.current = hold;
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    const below = modalGuard.current;
    const guard = () => holding.current();
    modalGuard.current = guard;
    return () => {
      modalGuard.current = below;
      d?.close();
    };
  }, []);
  return (
    <ModalClose.Provider value={leave}>
    <dialog
      ref={ref}
      className={`modal ${wide ? "modal-wide" : ""}`}
      aria-labelledby={titleId}
      onInput={() => (typed.current = true)}
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      // O navegador fecha no segundo Esc mesmo com o cancelamento recusado.
      onClose={(e) => {
        const d = ref.current;
        if (d && e.target === d && d.isConnected && !d.open) d.showModal();
      }}
      onClick={(e) => {
        if (e.target === ref.current) leave();
      }}
    >
      <div className="modal-inner">
        <div className="modal-heading">
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={leave}
            disabled={busy}
            aria-label="Fechar janela"
          >
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
    {asking && <Discard onKeep={() => setAsking(false)} onDiscard={close} />}
    </ModalClose.Provider>
  );
}
function Discard({ onKeep, onDiscard }: { onKeep: () => void; onDiscard: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal discard"
      role="alertdialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onKeep();
      }}
    >
      <div className="modal-inner">
        <h2 id={titleId}>Descartar o que você digitou?</h2>
        <p>Se sair agora, estas informações não serão salvas.</p>
        <div className="discard-actions">
          <button type="button" className="primary" onClick={onKeep} autoFocus>
            Continuar preenchendo
          </button>
          <button type="button" onClick={onDiscard}>
            Descartar e sair
          </button>
        </div>
      </div>
    </dialog>
  );
}
export function Extinguisher({
  type,
  large = false,
}: {
  type: string;
  large?: boolean;
}) {
  return (
    <span
      className={`extinguisher ${large ? "large" : ""} ${type === "CO₂" ? "carbon" : type === "Água" ? "water" : type === "Espuma" ? "foam" : ""}`}
    >
      <FireExtinguisher strokeWidth={1.6} aria-hidden="true" />
    </span>
  );
}
export function Empty({
  title = "Nenhum registro por aqui.",
  description = "Os registros aparecerão aqui assim que você começar.",
  children,
}: {
  title?: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <PackageOpen size={38} strokeWidth={1.3} />
      <h3>{title}</h3>
      <p>{description}</p>
      {children}
    </div>
  );
}
export function Metric({
  title,
  value,
  detail,
  icon: Icon,
  color,
  highlight = false,
  negative = false,
  trend,
}: {
  title: string;
  value: ReactNode;
  detail: string;
  icon: LucideIcon;
  color: string;
  highlight?: boolean;
  negative?: boolean;
  trend?: ReactNode;
}) {
  return (
    <article className={`metric ${highlight ? "highlight" : ""} ${negative ? "negative" : ""}`}>
      <div className="metric-heading">
        <span>{title}</span>
        <span className={`metric-icon ${color}`}>
          <Icon size={18} />
        </span>
      </div>
      <strong>{value}</strong>
      {trend}
      <small>
        {highlight && <span className="dot" />}
        {detail}
      </small>
    </article>
  );
}
// Variação contra o período anterior. A cor diz se a mudança é boa (receita
// subindo) ou ruim (custo subindo); a seta e o sinal dizem a direção, então a
// leitura não depende só da cor.
export function TrendLine({
  current,
  previous,
  label,
  upIsGood,
}: {
  current: number;
  previous: number;
  label: string;
  upIsGood?: boolean;
}) {
  if (!current && !previous)
    return <span className="metric-trend muted">Sem movimento nos dois períodos</span>;
  const t = trend(current, previous);
  const Arrow = t.direction === "up" ? ArrowUpRight : t.direction === "down" ? ArrowDownRight : Minus;
  const tone =
    t.direction === "flat" || upIsGood === undefined
      ? "neutral"
      : (t.direction === "up") === upIsGood
        ? "good"
        : "bad";
  const amount =
    t.direction === "flat"
      ? "Igual"
      : t.percent !== null
        ? formatPercent(t.percent)
        : `${t.difference > 0 ? "+" : "−"}${money(Math.abs(t.difference))}`;
  return (
    <span className={`metric-trend ${tone}`}>
      <Arrow size={14} aria-hidden="true" />
      <b>{amount}</b> {label}
    </span>
  );
}
export function PanelHeading({
  title,
  subtitle,
  extra,
}: {
  title: string;
  subtitle: string;
  extra?: ReactNode;
}) {
  return (
    <div className="panel-heading">
      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      {extra}
    </div>
  );
}
// Mensagem de erro para a tela. As do servidor já vêm em português; queda de
// rede, tempo esgotado ou uma página de erro no lugar dos dados geram erros
// técnicos do navegador, em inglês, que viram um aviso claro.
export const problem = (e: unknown) =>
  e instanceof Error &&
  e.message &&
  e.name !== "TimeoutError" &&
  e.name !== "AbortError" &&
  !(e instanceof TypeError) &&
  !(e instanceof SyntaxError)
    ? e.message
    : "Sem resposta do servidor. Verifique a conexão e tente novamente.";
export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const displayDate = (date: string) => date.split("-").reverse().join("/");
// Abas sublinhadas no topo de um painel ou de uma página.
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="table-tabs" role="group" aria-label={label}>
      {tabs.map(([key, text]) => (
        <button
          key={key}
          className={value === key ? "active" : ""}
          aria-pressed={value === key}
          onClick={() => onChange(key)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
export function Pagination({
  count,
  page,
  setPage,
}: {
  count: number;
  page: number;
  setPage: (p: number) => void;
}) {
  return (
    <div className="pagination">
      <span>
        {count <= 10
          ? `${count} ${count === 1 ? "registro" : "registros"}`
          : `${page * 10 + 1}–${Math.min(count, page * 10 + 10)} de ${count} registros`}
      </span>
      {count > 10 && (
        <div>
          <button disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Página anterior">
            <ChevronLeft size={16} />
          </button>
          <span>Página {page + 1}</span>
          <button disabled={(page + 1) * 10 >= count} onClick={() => setPage(page + 1)} aria-label="Próxima página">
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
