"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, MessageCircle, TriangleAlert, X } from "lucide-react";
import { subscriptionNotice, supportLink } from "@/lib/admin";
import { planName, planPrice } from "@/lib/plans";
import { paymentMessage } from "@/lib/subscription";

const display = (date: string) => date.split("-").reverse().join("/");

// Aviso da mensalidade para o cliente, com o vencimento que o administrador
// registra no painel. Fechar vale só para o dia: no seguinte, volta.
export default function BillingNotice({
  paidUntil,
  blocksOn,
  monthlyFee,
  periodMonths,
  now,
  support,
  email,
}: {
  paidUntil: string | null;
  // Primeiro dia sem acesso, nas contas com bloqueio automático.
  blocksOn: string | null;
  monthlyFee: number;
  periodMonths?: number;
  now: string;
  support: string | null;
  email: string;
}) {
  const notice = subscriptionNotice(paidUntil, now);
  const key = notice
    ? `extinpro:aviso-mensalidade:${paidUntil}:${now}`
    : "";
  const [closed, setClosed] = useState<string | null>(null);
  useEffect(() => {
    if (!key) return;
    try {
      setClosed(localStorage.getItem(key) ? key : "");
    } catch {
      setClosed("");
    }
  }, [key]);
  // Espera ler o navegador para não piscar um aviso já fechado.
  if (!notice || closed === null || closed === key) return null;
  const { days, overdue } = notice;
  const when = overdue
    ? days === -1
      ? "venceu ontem"
      : `venceu há ${-days} dias`
    : days === 0
      ? "vence hoje"
      : days === 1
        ? "vence amanhã"
        : `vence em ${days} dias`;
  function close() {
    try {
      localStorage.setItem(key, "fechado");
    } catch {
      /* Sem armazenamento: fecha até recarregar. */
    }
    setClosed(key);
  }
  return (
    <div className={`billing-notice ${overdue ? "overdue" : ""}`} role="status">
      {overdue ? <TriangleAlert size={20} aria-hidden="true" /> : <CalendarClock size={20} aria-hidden="true" />}
      <div>
        <strong>Seu plano {when}</strong>
        <p>
          Vencimento em {display(paidUntil!)}
          {monthlyFee ? ` · ${planName(periodMonths)}, ${planPrice(monthlyFee, periodMonths)}` : ""}.{" "}
          {blocksOn
            ? `Sem o pagamento, o acesso pausa em ${display(blocksOn)}.`
            : overdue
              ? "Regularize o pagamento para manter o acesso ao sistema."
              : "Pague até a data para seguir usando o sistema sem interrupção."}
        </p>
      </div>
      <Link className="button" href="/assinatura">
        Ver planos
      </Link>
      {support && (
        <a
          className="button"
          href={supportLink(support, paymentMessage({ monthlyFee, periodMonths }, email))}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle size={16} />
          Falar sobre o pagamento
        </a>
      )}
      <button className="icon-button" onClick={close} aria-label="Fechar aviso da mensalidade">
        <X size={16} />
      </button>
    </div>
  );
}
