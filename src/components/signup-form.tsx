"use client";
import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, Database, MailCheck, ShieldCheck } from "lucide-react";
import { money, QUOTATION_COMPANY } from "@/lib/domain";
import { daysText, signupProblem, signupSchema, type Plan } from "@/lib/signup";
import { planOptions } from "@/lib/plans";
import AuthShell, { PasswordField, ResendButton, post } from "./auth-shell";
import CompanyFields, { readCompany } from "./company-fields";
import { problem } from "./primitives";

export default function SignupForm({ plan }: { plan: Plan }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  const lock = useRef(false);
  const trial = plan.trialDays > 0;
  const options = planOptions(plan);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current) return;
    setError("");
    const f = new FormData(e.currentTarget);
    const values = {
      email: String(f.get("email") ?? "").trim(),
      password: String(f.get("password") ?? ""),
      company: readCompany(f),
    };
    // A mesma regra do servidor, para avisar sem esperar a resposta.
    const parsed = signupSchema.safeParse(values);
    if (!parsed.success) {
      setError(signupProblem(parsed.error));
      return;
    }
    lock.current = true;
    setBusy(true);
    try {
      const result = await post("/api/auth/signup", values);
      if (result.confirm) {
        setConfirm(values.email);
        window.scrollTo({ top: 0 });
      } else {
        window.location.assign("/app");
        return;
      }
    } catch (e) {
      setError(problem(e));
    }
    lock.current = false;
    setBusy(false);
  }
  return (
    <AuthShell
      wide
      title={trial ? ["Teste", "por", daysText(plan.trialDays)] : ["Sua loja", "sob", "controle"]}
      text={
        trial
          ? "Use o sistema completo com os dados da sua loja. Se assinar depois, tudo o que você cadastrou continua lá."
          : "Estoque, vendas, validades e financeiro da sua loja de extintores em um só lugar."
      }
      specs={[
        {
          label: trial ? `${daysText(plan.trialDays)} com tudo liberado` : "Todas as funções liberadas ao assinar",
          icon: CalendarClock,
        },
        { label: trial ? "Sem cartão de crédito" : "Acesso protegido à sua gestão", icon: ShieldCheck },
        { label: "Seus dados ficam guardados", icon: Database },
      ]}
    >
      {confirm ? (
        <>
          <span className="pill">
            <span className="dot" /> Falta um passo
          </span>
          <h2>Confirme seu e-mail.</h2>
          <p>
            Enviamos um link para <strong>{confirm}</strong>. Abra neste mesmo
            navegador para entrar
            {trial ? `: os ${daysText(plan.trialDays)} de teste começam no primeiro acesso` : ""}.
          </p>
          <div className="auth-notice">
            <MailCheck size={18} aria-hidden="true" />
            <span>
              Não chegou? Veja a caixa de spam. Se este e-mail já tiver uma
              conta, <Link href="/login">entre com ela</Link> ou{" "}
              <Link href="/recuperar-senha">recupere a senha</Link>.
            </span>
          </div>
          <ResendButton email={confirm} />
          <p className="login-note">
            <button type="button" className="link-button" onClick={() => setConfirm(null)}>
              Corrigir o e-mail
            </button>
          </p>
        </>
      ) : null}
      {/* Continua montado: voltar para corrigir o e-mail não apaga os campos. */}
      <div hidden={!!confirm}>
        <span className="pill">
          <span className="dot" /> {trial ? `${daysText(plan.trialDays)} grátis` : "Nova conta"}
        </span>
        <h2>Crie sua conta.</h2>
        <p className="auth-lead">
          Os dados da empresa saem nos seus orçamentos e podem ser alterados
          depois em Configurações.
          {options.length > 0 && (
            <>
              {" "}
              {trial ? "Depois do teste" : "Planos"}, a partir de{" "}
              {money(Math.min(...options.map((o) => o.perMonth)))} por mês.{" "}
              <Link href="/assinatura">Ver planos</Link>
            </>
          )}
        </p>
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <legend>Sua empresa</legend>
            <CompanyFields company={QUOTATION_COMPANY} required />
          </fieldset>
          <fieldset disabled={busy}>
            <legend>Seu acesso</legend>
            <div className="form-grid">
              <label>
                E-mail de acesso
                <input
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="voce@empresa.com.br"
                  required
                  maxLength={254}
                />
              </label>
              <PasswordField label="Crie uma senha" isNew />
            </div>
          </fieldset>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="primary full" disabled={busy}>
            {busy ? "Criando conta…" : trial ? "Começar teste grátis" : "Criar conta"}
            <ArrowRight size={18} />
          </button>
        </form>
        <p className="login-note">
          Já tem conta? <Link href="/login">Entrar</Link>
        </p>
      </div>
    </AuthShell>
  );
}
