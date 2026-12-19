"use client";
import { Hourglass } from "lucide-react";
import { money } from "@/lib/domain";
import { localMoment, trialEnding, trialLabel } from "@/lib/subscription";

// Da véspera do fim do teste em diante, sem opção de fechar: ninguém deve ser
// pego de surpresa pelo fim do acesso. Antes disso, o prazo fica em
// Configurações.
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
  if (!trialEnding(trialEndsAt, now)) return null;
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
