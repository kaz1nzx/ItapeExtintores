"use client";
import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, Database, MailCheck, ShieldCheck } from "lucide-react";
import { money } from "@/lib/domain";
import { daysText, PASSWORD_MIN, signupSchema, type Plan } from "@/lib/signup";
import { planOptions } from "@/lib/plans";
import AuthShell, { PasswordField, ResendButton, post } from "./auth-shell";
import { phoneProps, punctuate, readCompany } from "./company-fields";
import { Field, fieldErrors, useFieldErrors } from "./form-field";
import { problem } from "./primitives";

export default function SignupForm({ plan, support }: { plan: Plan; support: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { errors, show, clear, reset } = useFieldErrors();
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
    if (!parsed.success)
      return show(
        fieldErrors(parsed.error, (_, text) => (/^(Informe|A senha)/.test(text) ? text : "Confira este campo.")),
        e.currentTarget,
      );
    reset();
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
      support={support}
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
        { label: trial ? "Sem cartão de crédito" : "Só você entra na sua conta", icon: ShieldCheck },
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
        <h2>Crie sua conta</h2>
        <p className="auth-lead">
          São só 5 campos.
          {trial && " Você não precisa de cartão de crédito."}
          {options.length > 0 && (
            <>
              {" "}
              {trial ? "Depois do teste" : "Planos"}, a partir de{" "}
              {money(Math.min(...options.map((o) => o.perMonth)))} por mês.{" "}
              <Link href="/assinatura">Ver planos</Link>
            </>
          )}
        </p>
        <form onSubmit={submit} onInput={(e) => clear((e.target as HTMLInputElement).name)} noValidate>
          <fieldset disabled={busy}>
            <Field label="Nome da empresa" name="name" error={errors.name} required maxLength={120} autoComplete="organization" placeholder="Ex.: Extintores Silva" />
            <Field label="CNPJ" name="cnpj" error={errors.cnpj} required maxLength={30} inputMode="numeric" autoComplete="off" placeholder="00.000.000/0000-00" onBlur={(e) => punctuate(e.currentTarget)} />
            <Field label="WhatsApp" name="phone" error={errors.phone} required {...phoneProps} />
            <Field label="E-mail" name="email" type="email" error={errors.email} required maxLength={254} autoComplete="username" placeholder="voce@empresa.com.br" note="É com ele que você vai entrar no sistema." />
            <PasswordField label="Crie uma senha" isNew error={errors.password} note={`Pelo menos ${PASSWORD_MIN} letras ou números.`} />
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
          <p className="login-note">
            Ao criar a conta, você concorda com os <Link href="/termos">termos de uso</Link> e a{" "}
            <Link href="/privacidade">política de privacidade</Link>.
          </p>
        </form>
        <p className="login-note">
          Já tem conta? <Link href="/login">Entrar</Link>
        </p>
      </div>
    </AuthShell>
  );
}
