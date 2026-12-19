"use client";
import Link from "next/link";
import { ArrowRight, CreditCard, MessageCircle } from "lucide-react";
import { supportLink } from "@/lib/admin";
import { planName, planPrice } from "@/lib/plans";
import { dueLabel, localMoment, type Subscription } from "@/lib/subscription";
import { PanelHeading } from "./primitives";

const display = (date: string) => date.split("-").reverse().join("/");

export default function SubscriptionPanel({
  subscription,
  support,
  email,
  now,
}: {
  subscription: Subscription;
  support: string | null;
  email: string;
  now: string;
}) {
  const { status, paidUntil, monthlyFee, periodMonths, trialEndsAt, blocksOn } = subscription;
  const trial = status === "trial";
  const due = dueLabel(subscription, now);
  return (
    <section className="panel company-panel" id="assinatura">
      <PanelHeading title="Assinatura" subtitle="Seu plano e o acesso ao sistema" />
      <div className="settings-body subscription-body">
        <div>
          <CreditCard className="settings-data-icon" />
          <h3>{trial ? "Teste grátis" : "Assinatura ativa"}</h3>
          {due && <strong className="plan-due">{due}</strong>}
          <p>
            {trial
              ? "Todas as funções estão liberadas durante o teste. Ao terminar, o acesso pausa até você assinar e nenhum dado é apagado."
              : "Todas as funções estão liberadas para a sua empresa."}
          </p>
          <div className="subscription-actions">
            <Link className={`button ${trial ? "primary" : ""}`} href="/assinatura">
              {trial ? "Escolher um plano" : "Ver planos"}
              <ArrowRight size={16} />
            </Link>
            {support && (
              <a
                className="button"
                href={supportLink(
                  support,
                  `Olá! Preciso de ajuda com a assinatura do ExtinPro da conta ${email}.`,
                )}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={16} />
                Falar sobre a assinatura
              </a>
            )}
          </div>
        </div>
        <div>
          {!trial && (
            <div className="setting-row">
              <span>{monthlyFee > 0 ? planName(periodMonths) : "Plano"}</span>
              <strong>{monthlyFee > 0 ? planPrice(monthlyFee, periodMonths) : "Sem cobrança"}</strong>
            </div>
          )}
          {trial && trialEndsAt && (
            <div className="setting-row">
              <span>Teste até</span>
              <strong>{localMoment(trialEndsAt)}</strong>
            </div>
          )}
          {!trial && paidUntil && (
            <div className="setting-row">
              <span>Próximo vencimento</span>
              <strong>{display(paidUntil)}</strong>
            </div>
          )}
          {!trial && blocksOn && (
            <div className="setting-row">
              <span>Sem pagamento, o acesso pausa em</span>
              <strong>{display(blocksOn)}</strong>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
