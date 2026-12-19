"use client";
import { Hourglass } from "lucide-react";
import { money } from "@/lib/domain";
import { localMoment, trialLabel } from "@/lib/subscription";

// Sempre visível durante o teste: são poucos dias, e ninguém deve ser pego de
// surpresa pelo fim do acesso.
export default function TrialNotice({
  trialEndsAt,
  monthlyFee,
  now,
  onSubscribe,
}: {
  trialEndsAt: string;
  monthlyFee: number;
  now: string;
  onSubscribe: () => void;
}) {
  return (
    <div className="billing-notice" role="status">
      <Hourglass size={20} aria-hidden="true" />
      <div>
        <strong>Seu teste grátis {trialLabel(trialEndsAt, now)}</strong>
        <p>
          Tudo liberado até {localMoment(trialEndsAt)}. Assine
          {monthlyFee > 0 ? ` por ${money(monthlyFee)} ao mês` : ""} para
          continuar; o que você cadastrou fica guardado de qualquer forma.
        </p>
      </div>
      <button className="primary" onClick={onSubscribe}>
        Assinar
      </button>
    </div>
  );
}
