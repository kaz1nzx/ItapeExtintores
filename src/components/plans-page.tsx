import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  CalendarClock,
  ClipboardList,
  FileText,
  Flame,
  MessageCircle,
  ShoppingCart,
  Target,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { money } from "@/lib/domain";
import { supportLink } from "@/lib/admin";
import { MADE_BY, PIX_ONLY, SUPPORT_HOURS } from "@/lib/site";
import HelpLink from "./help-link";
import { daysText } from "@/lib/signup";
import { planMonths, planName, planPrice, type PlanOption } from "@/lib/plans";
import { dueLabel, paymentMessage, subscribeMessage, type Subscription } from "@/lib/subscription";

export type PlansAccount = {
  email: string;
  company: string | null;
  subscription: Subscription;
  unstarted: boolean;
  reused: boolean;
};

export const included: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Boxes, title: "Estoque e serviços", text: "Quantidade e preço de cada item, com aviso do que precisa repor." },
  { icon: ShoppingCart, title: "Vendas", text: "À vista ou em parcelas, com baixa no estoque na hora." },
  { icon: FileText, title: "Orçamentos em PDF", text: "Com os dados da sua empresa, do envio à aprovação." },
  { icon: ClipboardList, title: "Ordens de serviço", text: "Da retirada do extintor até a entrega ao cliente." },
  { icon: Users, title: "Clientes", text: "Histórico, extintores e contas de cada um em uma ficha." },
  { icon: CalendarClock, title: "Validades", text: "Calendário de vencimentos e aviso pronto para o WhatsApp." },
  { icon: Wallet, title: "Financeiro", text: "Contas a pagar e a receber, despesas fixas e resultado do mês." },
  { icon: Target, title: "Metas e relatórios", text: "Semana ou mês, comparados com o período anterior." },
];

// Situação da conta no topo da página, só para quem está com a sessão aberta.
function standing(account: PlansAccount, today: string) {
  const { subscription: s } = account;
  const due = dueLabel(s, today);
  switch (s.status) {
    case "trial":
      return { title: "Teste grátis", due, text: "Assine quando quiser: os dias de teste que faltam não são perdidos." };
    case "trial_expired":
      return account.reused
        ? { title: "Este CNPJ já usou o teste grátis", due: null, text: "Escolha um plano para liberar esta conta." }
        : { title: "Seu teste grátis terminou", due: null, text: "Seus dados estão guardados. Escolha um plano para continuar de onde parou." };
    case "expired":
      return { title: "Sua assinatura venceu", due, text: "Seus dados estão guardados e voltam assim que o pagamento for registrado." };
    case "suspended":
      return { title: "Acesso suspenso", due, text: "Seus dados estão guardados e voltam quando a assinatura for regularizada." };
    case "pending":
      return account.unstarted
        ? { title: "Seu teste grátis ainda não começou", due: null, text: "Ele começa quando você abre o sistema pela primeira vez." }
        : { title: "Conta aguardando ativação", due: null, text: "O acesso ainda não foi liberado." };
    default:
      return s.monthlyFee > 0
        ? { title: planName(s.periodMonths), due, text: planPrice(s.monthlyFee, s.periodMonths) }
        : { title: "Acesso liberado", due, text: "Esta conta não tem cobrança registrada." };
  }
}

function PlanCard({
  option,
  account,
  trial,
  support,
}: {
  option: PlanOption;
  account: PlansAccount | null;
  trial: boolean;
  support: string | null;
}) {
  const { months, total, perMonth, savings, percent } = option;
  const s = account?.subscription;
  const best = months === 12;
  const own =
    !!s &&
    (s.status === "active" || s.status === "expired") &&
    s.monthlyFee > 0 &&
    planMonths(s.periodMonths) === months;
  return (
    <li className={`plan-card ${best ? "is-best" : ""}`}>
      <div className="plan-card-top">
        <h2>{option.name}</h2>
        {own ? (
          <span className="plan-tag">Seu plano</span>
        ) : (
          percent > 0 && <span className="plan-tag">{percent}% mais barato</span>
        )}
      </div>
      <p className="plan-card-price">
        <strong>{money(perMonth)}</strong> por mês
      </p>
      <p className="plan-card-total">
        {months === 1 ? (
          "Você paga todo mês."
        ) : (
          <>
            Você paga <strong>{money(total)}</strong> a cada {months} meses.
          </>
        )}
      </p>
      <p className="plan-card-saving">
        {savings > 0
          ? `Você economiza ${money(savings)} em ${months} meses.`
          : months === 1
            ? "Para começar sem compromisso longo."
            : ""}
      </p>
      {!account ? (
        <Link className={`button full ${best ? "primary" : ""}`} href="/cadastro">
          {trial ? "Começar teste grátis" : "Criar conta"}
          <ArrowRight size={17} />
        </Link>
      ) : (
        support && (
          <a
            className={`button full ${best ? "primary" : ""}`}
            href={supportLink(
              support,
              own
                ? paymentMessage(s, account.email, account.company)
                : subscribeMessage(option, account.email, account.company),
            )}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${own ? "Renovar" : "Assinar"} o plano ${option.name.toLowerCase()} pelo WhatsApp`}
          >
            <MessageCircle size={17} />
            {own ? "Renovar" : `Assinar ${option.name.toLowerCase()}`}
          </a>
        )
      )}
    </li>
  );
}

// Planos mensal, semestral e anual. Aberta a visitantes e a quem já tem conta,
// mesmo com o acesso pausado.
export default function PlansPage({
  options,
  trialDays,
  account,
  support,
  today,
}: {
  options: PlanOption[];
  trialDays: number;
  account: PlansAccount | null;
  support: string | null;
  today: string;
}) {
  const now = account && standing(account, today);
  const trial = trialDays > 0;
  const steps = account
    ? [
        ["Escolha o plano", support ? "O botão abre uma conversa no WhatsApp com a mensagem pronta." : "Mensal, semestral ou anual. O sistema é o mesmo."],
        ["Pague por Pix", support ? `Você recebe a chave pelo WhatsApp. ${SUPPORT_HOURS}` : "Peça a chave a quem atende você."],
        ["Use o sistema", "Com o pagamento registrado, o acesso fica liberado até o novo vencimento."],
      ]
    : [
        ["Crie sua conta", trial ? `Você testa o sistema completo por ${daysText(trialDays)}, sem pagar nada.` : "Com os dados da sua empresa, em poucos minutos."],
        ["Escolha o plano", `Mensal, semestral ou anual. ${PIX_ONLY}`],
        ["Continue de onde parou", "Tudo o que você cadastrou no teste continua lá."],
      ];
  const questions = [
    ["Muda alguma função de um plano para outro?", "Não. Os três têm o sistema completo. Muda só de quanto em quanto tempo você paga, e quanto economiza."],
    // Quem já assina não precisa das perguntas sobre o teste.
    ...(trial && (!account || ["trial", "trial_expired", "pending"].includes(account.subscription.status))
      ? [
          ["Se eu assinar antes do fim do teste, perco os dias que faltam?", "Não. O plano começa a contar quando o teste termina."],
          ["O que acontece se eu não assinar?", "O acesso pausa no fim do teste. Nada do que você cadastrou é apagado, e tudo volta quando você assinar."],
        ]
      : []),
    ["Quais são as formas de pagamento?", `${PIX_ONLY} ${support ? "A chave é enviada pelo WhatsApp." : "Peça a chave a quem atende você."}`],
    ["A cobrança é automática?", "Não. O sistema avisa 3 dias antes do vencimento e você decide se renova."],
    ["Posso trocar de plano depois?", "Sim. Na hora de renovar, escolha outro plano. Ele começa a contar do seu vencimento atual."],
  ];
  return (
    <div className="plans-page">
      <header className="plans-hero">
        <div className="plans-bar">
          <Link href={account ? "/app" : "/"} className="brand">
            <span className="brand-mark">
              <Flame />
            </span>
            <span>
              ExtinPro<span className="brand-sub">GESTÃO</span>
            </span>
          </Link>
          <nav aria-label="Conta">
            {account ? (
              <a className="button" href="/app">
                <ArrowLeft size={16} />
                {now && ["trial_expired", "expired", "suspended"].includes(account.subscription.status) ? "Voltar" : "Voltar ao sistema"}
              </a>
            ) : (
              <>
                <Link className="plans-login" href="/login">
                  Entrar
                </Link>
                <Link className="button" href="/cadastro">
                  Criar conta
                </Link>
              </>
            )}
          </nav>
        </div>
        <div className="plans-intro">
          <span className="eyebrow">Planos e assinatura</span>
          <h1>O sistema completo. Você escolhe o período.</h1>
          <p>
            Os três planos têm as mesmas funções. Quanto maior o período, menor
            o valor por mês.
            {!account && trial && ` Antes, teste ${daysText(trialDays)} de graça.`}
          </p>
        </div>
      </header>
      <main className="plans-main">
        {now && (
          <section className="plans-standing" aria-label="Sua assinatura">
            <div>
              <span className="eyebrow">{account.company || account.email}</span>
              <strong>{now.title}</strong>
              <p>{now.text}</p>
            </div>
            {now.due && <span className="plan-due">{now.due}</span>}
          </section>
        )}
        {options.length ? (
          <ul className="plans-grid" aria-label="Planos">
            {options.map((option) => (
              <PlanCard key={option.months} option={option} account={account} trial={trial} support={support} />
            ))}
          </ul>
        ) : (
          <section className="plans-standing">
            <div>
              <strong>Consulte o valor</strong>
              <p>Os preços são informados por quem atende a sua loja.</p>
            </div>
          </section>
        )}
        {account && !support && (
          <p className="plans-contact">
            Para assinar, fale com o responsável pelo ExtinPro que atende a sua
            loja e informe a conta <strong>{account.email}</strong>.
          </p>
        )}
        <section className="plans-included" aria-labelledby="incluso">
          <h2 id="incluso">Tudo isto em qualquer plano</h2>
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
        <div className="plans-help">
          <section aria-labelledby="como">
            <h2 id="como">Como funciona</h2>
            <ol>
              {steps.map(([title, text]) => (
                <li key={title}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ol>
          </section>
          <section aria-labelledby="duvidas">
            <h2 id="duvidas">Dúvidas comuns</h2>
            {questions.map(([question, answer]) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </section>
        </div>
        {!account && (
          <section className="plans-ask">
            <div>
              <h2>Ficou com dúvida?</h2>
              <p>
                {support
                  ? `Fale com uma pessoa pelo WhatsApp antes de decidir. ${SUPPORT_HOURS}`
                  : `Crie a conta e teste. ${PIX_ONLY}`}
              </p>
            </div>
            <HelpLink support={support} message="Olá! Tenho uma dúvida sobre os planos do ExtinPro." className="button whatsapp" />
          </section>
        )}
        <footer className="plans-foot">
          {account ? (
            <span>Conectado como {account.email}</span>
          ) : (
            <span>
              Só quer conhecer? <Link href="/demo">Explore a demonstração</Link>,
              com dados fictícios. {MADE_BY}.
            </span>
          )}
          <span className="footer-links">
            <Link href="/privacidade">Privacidade</Link>
            <Link href="/termos">Termos de uso</Link>
          </span>
        </footer>
      </main>
    </div>
  );
}
