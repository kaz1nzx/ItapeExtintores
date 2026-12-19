"use client";
import { CreditCard, MessageCircle } from "lucide-react";
import { money } from "@/lib/domain";
import { supportLink } from "@/lib/admin";
import { dueLabel, localMoment, subscribeMessage, type Subscription } from "@/lib/subscription";
import { PanelHeading } from "./primitives";

const display = (date: string) => date.split("-").reverse().join("/");

export default function SubscriptionPanel({
  subscription,
  support,
  email,
  company,
  now,
}: {
  subscription: Subscription;
  support: string | null;
  email: string;
  company?: string | null;
  now: string;
}) {
  const { status, paidUntil, monthlyFee, trialEndsAt, blocksOn } = subscription;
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
          {support ? (
            <a
              className={`button ${trial ? "primary" : ""}`}
              href={supportLink(
                support,
                trial
                  ? subscribeMessage(email, company)
                  : `Olá! Preciso de ajuda com a assinatura do ExtinPro da conta ${email}.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={16} />
              {trial ? "Assinar pelo WhatsApp" : "Falar sobre a assinatura"}
            </a>
          ) : (
            trial && (
              <p>
                Para assinar, fale com o responsável pelo ExtinPro que atende a
                sua loja e informe a conta {email}.
              </p>
            )
          )}
        </div>
        <div>
          <div className="setting-row">
            <span>Mensalidade</span>
            <strong>{monthlyFee > 0 ? money(monthlyFee) : trial ? "Consulte o valor" : "Sem cobrança"}</strong>
          </div>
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
