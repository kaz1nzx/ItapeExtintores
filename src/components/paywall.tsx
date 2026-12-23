"use client";
import Link from "next/link";
import { ArrowRight, Check, Database, Lock, LogOut, MessageCircle, RefreshCw } from "lucide-react";
import { money } from "@/lib/domain";
import { supportLink } from "@/lib/admin";
import { planName, planPrice, type PlanOption } from "@/lib/plans";
import { paymentMessage, type Access } from "@/lib/subscription";
import { PIX_ONLY, SUPPORT_HOURS } from "@/lib/site";
import { useLogout } from "./use-logout";

const features = [
  "Estoque com custo médio e alerta de reposição",
  "Vendas com orçamento em PDF",
  "Calendário de validades com aviso pelo WhatsApp",
  "Financeiro, metas e relatórios",
];

// No lugar do painel quando o teste terminou ou a mensalidade passou da
// tolerância. Quem bloqueia é o banco; aqui a pessoa vê que os dados continuam
// guardados e como voltar.
export default function Paywall({
  access,
  email,
  support,
  options,
}: {
  access: Access;
  email: string;
  support: string | null;
  // Planos à venda, para quem ainda vai assinar.
  options: PlanOption[];
}) {
  const { busy, error, logout } = useLogout();
  const late = access.status === "expired";
  const company = access.company;
  const stored = access.stored;
  const counts = stored
    ? [
        { value: stored.products, one: "produto", many: "produtos" },
        { value: stored.sales, one: "venda", many: "vendas" },
        { value: stored.quotations, one: "orçamento", many: "orçamentos" },
        { value: stored.validities, one: "validade", many: "validades" },
      ]
    : [];
  const anything = counts.some((c) => c.value > 0);
  return (
    <main className="paywall">
      <span className="suspended-mark" aria-hidden="true">
        <Lock size={26} />
      </span>
      <span className="eyebrow">ExtinPro · Assinatura</span>
      <h1>
        {late
          ? "Sua assinatura venceu"
          : access.trialReused
            ? "Este CNPJ já usou o teste grátis"
            : "Seu teste grátis terminou"}
      </h1>
      <p>
        {late ? (
          <>Renove o plano para voltar a usar o sistema de onde parou.</>
        ) : access.trialReused ? (
          <>
            O teste vale uma vez por empresa. Assine para liberar esta conta ou
            entre com a conta que sua empresa já usava.
          </>
        ) : (
          <>Escolha um plano para liberar as funções e continuar de onde parou.</>
        )}
      </p>
      <div className="paywall-grid">
        {late ? (
          <section className="panel paywall-plan" aria-label="Seu plano">
            <span className="eyebrow">{planName(access.periodMonths)}</span>
            <strong className="paywall-price">
              {access.monthlyFee > 0 ? planPrice(access.monthlyFee, access.periodMonths) : "Consulte o valor"}
            </strong>
            <ul>
              {features.map((f) => (
                <li key={f}>
                  <Check size={16} aria-hidden="true" /> {f}
                </li>
              ))}
            </ul>
            {support ? (
              <a
                className="button primary full"
                href={supportLink(support, paymentMessage(access, email, company))}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={17} />
                Pagar pelo WhatsApp
              </a>
            ) : (
              <p className="panel-note">
                Fale com o responsável pelo ExtinPro que atende a sua loja e
                informe a conta {email}.
              </p>
            )}
            {support && (
              <p className="panel-note">
                {PIX_ONLY} {SUPPORT_HOURS}
              </p>
            )}
            <Link className="plan-link" href="/assinatura">
              Ver os outros planos
            </Link>
          </section>
        ) : (
          <section className="panel paywall-plan" aria-label="Planos">
            <span className="eyebrow">Planos</span>
            {options.length ? (
              <dl className="paywall-options">
                {options.map((o) => (
                  <div key={o.months}>
                    <dt>
                      {o.name}
                      {o.savings > 0 && <small>Economia de {money(o.savings)}</small>}
                    </dt>
                    <dd>{planPrice(o.total, o.months)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <strong className="paywall-price">Consulte o valor</strong>
            )}
            <Link className="button primary full" href="/assinatura">
              Escolher meu plano
              <ArrowRight size={17} />
            </Link>
          </section>
        )}
        <section className="panel paywall-data" aria-label="Seus dados guardados">
          <Database size={24} aria-hidden="true" />
          <h2>{anything ? "Nada foi apagado" : "Sua conta continua aqui"}</h2>
          <p>
            {anything
              ? `O que ${company || "sua empresa"} registrou está guardado e volta a aparecer assim que o acesso for liberado.`
              : `O cadastro de ${company || "sua empresa"} está guardado e fica pronto para usar assim que o acesso for liberado.`}
          </p>
          {anything && (
            <dl>
              {counts.map((c) => (
                <div key={c.many}>
                  <dd>{c.value.toLocaleString("pt-BR")}</dd>
                  <dt>{c.value === 1 ? c.one : c.many}</dt>
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="suspended-actions">
        <a className="button" href="/app">
          <RefreshCw size={16} />
          Já assinei, verificar acesso
        </a>
        <button onClick={logout} disabled={busy}>
          <LogOut size={16} />
          {busy ? "Saindo…" : "Sair da conta"}
        </button>
      </div>
      <p className="paywall-account">Conectado como {email}</p>
    </main>
  );
}
