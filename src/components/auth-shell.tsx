"use client";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { Eye, EyeOff, Flame, type LucideIcon } from "lucide-react";
import EmberField from "./ember-field";
import { Magnetic } from "./motion";
import { PASSWORD_MIN } from "@/lib/signup";
import { FieldNote } from "./form-field";
import { SUPPORT_HOURS } from "@/lib/site";
import HelpLink from "./help-link";

// Índice de sequência das animações de entrada, lido pelo CSS.
const step = (i: number) => ({ "--i": i }) as CSSProperties;
const ticker = [
  "Estoque em tempo real",
  "Financeiro conectado",
  "Relatórios prontos para impressão",
  "Acesso individual protegido",
];

// Moldura das páginas de acesso: apresentação à esquerda, formulário à direita.
export default function AuthShell({
  title,
  text,
  specs,
  support,
  children,
}: {
  // WhatsApp de quem atende, para quem tem dúvida antes de entrar.
  support: string | null;
  // Linhas do título; a última sai em destaque.
  title: string[];
  text: string;
  specs: { label: string; icon: LucideIcon }[];
  children: ReactNode;
}) {
  return (
    <main className="login-page">
      <section className="login-story">
        <EmberField />
        <div className="story-grid" aria-hidden="true" />
        <div className="story-top">
          <Link href="/" className="brand">
            <Magnetic strength={7}>
              <span className="brand-mark">
                <Flame />
              </span>
            </Magnetic>
            <span>
              ExtinPro<span className="brand-sub">GESTÃO</span>
            </span>
          </Link>
          <span className="story-code" aria-hidden="true">
            GESTÃO DE EXTINTORES
            <br />
            EXTINPRO · BRASIL
          </span>
        </div>
        <div className="story-main">
          <span className="eyebrow">Mais controle. Mais tranquilidade.</span>
          <h1 className="display-xl">
            {title.map((line, i) => (
              <span className="line" style={step(i)} key={line}>
                <span>{i === title.length - 1 ? <em>{line}</em> : line}</span>
              </span>
            ))}
          </h1>
          <p>{text}</p>
          <ul className="spec-list">
            {specs.map((s, i) => (
              <li key={s.label} style={step(i)}>
                <span className="spec-n">{String(i + 1).padStart(2, "0")}</span>
                {s.label}
                <s.icon aria-hidden="true" />
              </li>
            ))}
          </ul>
        </div>
        <div className="story-foot">
          <div className="story-ticker" aria-hidden="true">
            <div className="ticker-track">
              {[...ticker, ...ticker].map((t, i) => (
                <span key={i}>{t}</span>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="login-form">
        <div className="login-box">
          {children}
          <HelpLink support={support} className="button full help-button" />
          {support && <p className="login-note help-hours">{SUPPORT_HOURS}</p>}
        </div>
        <small className="login-footer">
          <Link href="/">Conhecer o sistema</Link>
          <Link href="/assinatura">Planos e preços</Link>
          <Link href="/privacidade">Privacidade</Link>
          <Link href="/termos">Termos</Link>
        </small>
      </section>
    </main>
  );
}

export function PasswordField({
  label = "Senha",
  isNew = false,
  error,
  note,
}: {
  label?: string;
  error?: string;
  note?: string;
  // Nova senha: o navegador sugere uma forte e exige o tamanho mínimo.
  isNew?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  return (
    <label className={error ? "has-error" : undefined}>
      {label}
      <div className="password-field">
        <input
          name="password"
          type={visible ? "text" : "password"}
          autoComplete={isNew ? "new-password" : "current-password"}
          placeholder={isNew ? `Pelo menos ${PASSWORD_MIN} caracteres` : "Digite sua senha"}
          required
          aria-invalid={!!error || undefined}
          aria-describedby={error || note ? id : undefined}
          minLength={isNew ? PASSWORD_MIN : undefined}
          maxLength={isNew ? 72 : 128}
        />
        <button
          type="button"
          className="icon-button"
          aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
      <FieldNote id={id} error={error} note={note} />
    </label>
  );
}

// Erro de uma resposta da API, com o corpo dela junto: a tela de login precisa
// saber se a conta só não confirmou o e-mail.
export class RequestError extends Error {
  constructor(message: string, readonly body: Record<string, unknown>) {
    super(message);
  }
}
export async function post(url: string, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const result = await response.json();
  if (!response.ok) throw new RequestError(result.error, result);
  return result;
}

// Reenvio do e-mail de confirmação, usado depois do cadastro e no login.
export function ResendButton({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState("");
  async function resend() {
    setState("busy");
    setError("");
    try {
      await post("/api/auth/signup", { action: "resend", email });
      setState("sent");
    } catch (e) {
      setError(e instanceof RequestError ? e.message : "Sem resposta do servidor. Tente novamente.");
      setState("idle");
    }
  }
  return (
    <>
      <button type="button" className="button full" onClick={resend} disabled={state !== "idle"}>
        {state === "busy" ? "Enviando…" : state === "sent" ? "E-mail reenviado" : "Reenviar e-mail"}
      </button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </>
  );
}
