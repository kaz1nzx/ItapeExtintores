import Link from "next/link";
import { ArrowRight, Boxes, CalendarClock, Check, Flame, ShoppingCart } from "lucide-react";
import { money } from "@/lib/domain";
import { daysText } from "@/lib/signup";
import type { PlanOption } from "@/lib/plans";
import { MADE_BY, PIX_ONLY, SUPPORT_HOURS } from "@/lib/site";
import HelpLink from "./help-link";
import { included } from "./plans-page";

const benefits = [
  {
    icon: CalendarClock,
    title: "O cliente volta na hora da recarga",
    text: "O sistema guarda a validade de cada extintor vendido e avisa você 30 dias antes. Um toque abre o WhatsApp do cliente com a mensagem pronta.",
  },
  {
    icon: ShoppingCart,
    title: "Venda registrada em um minuto",
    text: "Escolha o cliente e os produtos. O estoque baixa, o pagamento fica anotado e o comprovante sai em PDF com o nome da sua loja.",
  },
  {
    icon: Boxes,
    title: "Estoque sem caderno",
    text: "Veja quanto você tem de cada extintor e receba o aviso do que está acabando.",
  },
];

// Página de entrada para quem ainda não tem conta. As imagens são do próprio
// sistema, com os dados fictícios da demonstração.
export default function Landing({
  trialDays,
  options,
  support,
}: {
  trialDays: number;
  options: PlanOption[];
  support: string | null;
}) {
  const trial = trialDays > 0;
  const start = trial ? `Testar ${daysText(trialDays)} grátis` : "Criar conta";
  const from = options.length ? Math.min(...options.map((o) => o.perMonth)) : 0;
  const steps = [
    ["Crie sua conta", "São 5 campos: empresa, CNPJ, WhatsApp, e-mail e senha."],
    ["Siga o tutorial", "Ele abre sozinho na primeira vez e mostra o que fazer, um passo de cada vez."],
    trial
      ? ["Use de verdade", `São ${daysText(trialDays)} com tudo liberado. Se assinar, continua de onde parou.`]
      : ["Escolha o plano", "Mensal, semestral ou anual, com as mesmas funções."],
  ];
  return (
    <div className="plans-page landing">
      <header className="plans-hero">
        <div className="plans-bar">
          <Link href="/" className="brand">
            <span className="brand-mark">
              <Flame />
            </span>
            <span>
              ExtinPro<span className="brand-sub">GESTÃO</span>
            </span>
          </Link>
          <nav aria-label="Conta">
            <Link className="plans-login only-wide" href="/assinatura">
              Planos
            </Link>
            <Link className="button" href="/login">
              Entrar
            </Link>
          </nav>
        </div>
        <div className="landing-intro">
          <div>
            <h1>Sistema para lojas de extintores</h1>
            <p>
              Controle o estoque, registre as vendas e avise o cliente na hora da recarga. Funciona no celular e no
              computador, sem instalar nada.
            </p>
            <div className="landing-actions">
              <Link className="button primary" href="/cadastro">
                {start} <ArrowRight size={18} />
              </Link>
              <Link className="button" href="/demo">
                Ver demonstração
              </Link>
            </div>
            <ul className="landing-points">
              {[trial ? "Sem cartão de crédito" : "Funciona no celular", "Seus dados não são apagados", "Tutorial que explica cada tela"].map((t) => (
                <li key={t}>
                  <Check size={17} aria-hidden="true" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <img
            className="landing-phone"
            src="/tela-celular.jpg"
            width={390}
            height={780}
            alt="Tela de estoque no celular, com a quantidade e o preço de cada extintor"
          />
        </div>
      </header>
      <main className="plans-main">
        <section className="landing-benefits" aria-label="O que o sistema faz por você">
          {benefits.map((b) => (
            <div key={b.title}>
              <b.icon size={26} aria-hidden="true" />
              <h2>{b.title}</h2>
              <p>{b.text}</p>
            </div>
          ))}
        </section>
        <figure className="landing-shot">
          <img
            src="/tela-computador.jpg"
            width={1280}
            height={760}
            loading="lazy"
            alt="Visão geral no computador, com as vendas do mês, os custos e o resultado"
          />
          <figcaption>
            Tela do sistema com dados de exemplo. <Link href="/demo">Abrir a demonstração</Link>
          </figcaption>
        </figure>
        <section className="plans-included" aria-labelledby="incluso">
          <h2 id="incluso">Tudo o que vem no sistema</h2>
          <ul>
            {included.map((f) => (
              <li key={f.title}>
                <f.icon size={21} aria-hidden="true" />
                <div>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section className="landing-steps" aria-labelledby="como">
          <h2 id="como">Como começar</h2>
          <ol>
            {steps.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className="plans-ask">
          <div>
            <h2>{trial ? "Teste antes de pagar" : "Comece agora"}</h2>
            <p>
              {from > 0 && `${trial ? "Depois, planos" : "Planos"} a partir de ${money(from)} por mês. `}
              {PIX_ONLY} <Link href="/assinatura">Ver planos e preços</Link>
            </p>
            {support && <p>Dúvidas no WhatsApp: {SUPPORT_HOURS.toLowerCase()}</p>}
          </div>
          <div className="landing-actions">
            <Link className="button primary" href="/cadastro">
              {start} <ArrowRight size={18} />
            </Link>
            <Link className="button" href="/demo">
              Ver demonstração
            </Link>
            <HelpLink support={support} message="Olá! Quero conhecer o ExtinPro." className="button whatsapp" />
          </div>
        </section>
        <footer className="plans-foot">
          <span>ExtinPro · {MADE_BY}</span>
          <span className="footer-links">
            <Link href="/privacidade">Privacidade</Link>
            <Link href="/termos">Termos de uso</Link>
          </span>
        </footer>
      </main>
    </div>
  );
}
