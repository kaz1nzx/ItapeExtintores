"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Boxes, ChartNoAxesCombined, MailCheck, ShieldCheck } from "lucide-react";
import AuthShell, { PasswordField, post } from "./auth-shell";
import { problem } from "./primitives";

const story = {
  title: ["Sua loja", "sob", "controle"],
  text: "Estoque, vendas e aviso de recarga da sua loja de extintores, no celular ou no computador.",
  specs: [
    { label: "Veja o estoque na hora", icon: Boxes },
    { label: "Saiba quanto vendeu no mês", icon: ChartNoAxesCombined },
    { label: "Só você entra na sua conta", icon: ShieldCheck },
  ],
};

export function RecoverForm({ support }: { support: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    try {
      await post("/api/auth/recover", { email });
      setSent(email);
    } catch (e) {
      setError(problem(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell {...story} support={support}>
      <span className="pill">
        <span className="dot" /> Recuperar acesso
      </span>
      <h2>Esqueceu a senha?</h2>
      <p>Informe seu e-mail de acesso para receber o link e criar outra.</p>
      {sent ? (
        <div className="auth-notice" role="status">
          <MailCheck size={18} aria-hidden="true" />
          <span>
            Se <strong>{sent}</strong> tiver uma conta, o link chega em alguns
            minutos. Abra neste mesmo navegador e confira também o spam.
          </span>
        </div>
      ) : (
        <form onSubmit={submit}>
          <label>
            E-mail
            <input name="email" type="email" autoComplete="username" placeholder="voce@empresa.com.br" required maxLength={254} autoFocus />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary full" disabled={busy}>
            {busy ? "Enviando…" : "Enviar link"}
            <ArrowRight size={18} />
          </button>
        </form>
      )}
      <p className="login-note">
        <Link href="/login">Voltar para o login</Link>
      </p>
    </AuthShell>
  );
}

export function NewPasswordForm({ email, support }: { email: string; support: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await post("/api/auth/password", { password: new FormData(e.currentTarget).get("password") });
      window.location.assign("/app");
    } catch (e) {
      setError(problem(e));
      setBusy(false);
    }
  }
  return (
    <AuthShell {...story} support={support}>
      <span className="pill">
        <span className="dot" /> Recuperar acesso
      </span>
      <h2>Crie uma nova senha.</h2>
      <p>
        Para a conta <strong>{email}</strong>. Os outros aparelhos conectados
        precisarão entrar de novo.
      </p>
      <form onSubmit={submit}>
        {/* Para o gerenciador de senhas atualizar a conta certa. */}
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        <PasswordField label="Nova senha" isNew />
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary full" disabled={busy}>
          {busy ? "Salvando…" : "Salvar e entrar"}
          <ArrowRight size={18} />
        </button>
      </form>
    </AuthShell>
  );
}
