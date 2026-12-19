"use client";
import Link from "next/link";
import { Hourglass } from "lucide-react";
import { localMoment, trialEnding, trialLabel } from "@/lib/subscription";

// Da véspera do fim do teste em diante, sem opção de fechar: ninguém deve ser
// pego de surpresa pelo fim do acesso. Antes disso, o prazo fica em
// Configurações.
export default function TrialNotice({
  trialEndsAt,
  now,
}: {
  trialEndsAt: string;
  now: string;
}) {
  if (!trialEnding(trialEndsAt, now)) return null;
  return (
    <div className="billing-notice" role="status">
      <Hourglass size={20} aria-hidden="true" />
      <div>
        <strong>Seu teste grátis {trialLabel(trialEndsAt, now)}</strong>
        <p>
          Tudo liberado até {localMoment(trialEndsAt)}. Escolha um plano para
          continuar; o que você cadastrou fica guardado de qualquer forma.
        </p>
      </div>
      <Link className="button primary" href="/assinatura">
        Assinar
      </Link>
    </div>
  );
}
