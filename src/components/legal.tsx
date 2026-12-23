import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Flame } from "lucide-react";
import { MAKER, MAKER_CITY, SUPPORT_HOURS } from "@/lib/site";
import HelpLink from "./help-link";

// Moldura de Privacidade e Termos de uso.
export default function Legal({
  title,
  lead,
  updated,
  support,
  children,
}: {
  title: string;
  lead: string;
  updated: string;
  support: string | null;
  children: ReactNode;
}) {
  return (
    <main className="legal">
      <Link href="/" className="brand">
        <span className="brand-mark">
          <Flame />
        </span>
        <span>ExtinPro</span>
      </Link>
      <h1>{title}</h1>
      <p className="legal-lead">{lead}</p>
      {children}
      <h2>Quem faz o ExtinPro</h2>
      <p>
        O ExtinPro é feito e mantido pela {MAKER}, de {MAKER_CITY}.
      </p>
      <h2>Dúvidas e pedidos</h2>
      <p>
        {support
          ? `Fale com a gente pelo WhatsApp. Diga o e-mail da sua conta para encontrarmos mais rápido. ${SUPPORT_HOURS}`
          : "Fale com quem atende a sua loja no ExtinPro e informe o e-mail da sua conta."}
      </p>
      <HelpLink support={support} className="button whatsapp">
        Falar no WhatsApp
      </HelpLink>
      <p className="legal-date">Atualizado em {updated}.</p>
      <Link className="button" href="/">
        <ArrowLeft size={16} /> Voltar ao início
      </Link>
    </main>
  );
}
