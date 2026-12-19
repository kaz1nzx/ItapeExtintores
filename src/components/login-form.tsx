"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Boxes, ChartNoAxesCombined, ShieldCheck } from "lucide-react";
import AuthShell, { PasswordField, RequestError, ResendButton, post } from "./auth-shell";
import { problem } from "./primitives";
import { daysText } from "@/lib/signup";

const notices: Record<string, string> = {
  confirmado: "E-mail confirmado. Entre com a senha que você criou.",
  link: "Este link expirou ou já foi usado. Entre com sua senha; se ainda não confirmou o e-mail, você poderá pedir outro link.",
  recuperar: "Este link expirou ou foi aberto em outro navegador. Peça um novo em Esqueci minha senha e abra no mesmo aparelho.",
};

export default function LoginForm({
  notice,
  trialDays,
}: {
  notice?: string;
  trialDays: number;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // E-mail que acertou a senha mas ainda não confirmou o cadastro.
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setUnconfirmed(null);
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "");
    try {
      await post("/api/auth", { email, password: f.get("password") });
      window.location.assign("/app");
    } catch (e) {
      setError(problem(e));
      if (e instanceof RequestError && e.body.unconfirmed) setUnconfirmed(email);
      setBusy(false);
    }
  }
  return (
    <AuthShell
      title={["Sua operação", "sob", "controle"]}
      text="Do primeiro extintor em estoque ao resultado do mês. Tudo conectado, tudo no seu controle."
      specs={[
        { label: "Estoque sempre à vista", icon: Boxes },
        { label: "Clareza para suas decisões", icon: ChartNoAxesCombined },
        { label: "Acesso protegido à sua gestão", icon: ShieldCheck },
      ]}
    >
      <span className="pill">
        <span className="dot" /> Seu espaço de gestão
      </span>
      <h2>Bom ter você aqui.</h2>
      <p>Entre na sua conta para cuidar do que importa.</p>
      {notice && notices[notice] && (
        <div className="auth-notice" role="status">{notices[notice]}</div>
      )}
      <form onSubmit={submit}>
        <label>
          E-mail
          <input
            name="email"
            type="email"
            autoComplete="username"
            placeholder="voce@empresa.com.br"
            required
            maxLength={254}
          />
        </label>
        <PasswordField />
        <Link className="forgot-link" href="/recuperar-senha">
          Esqueci minha senha
        </Link>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {unconfirmed && <ResendButton key={unconfirmed} email={unconfirmed} />}
        <button className="primary full" disabled={busy}>
          {busy ? "Entrando…" : "Entrar no painel"}
          <ArrowRight size={18} />
        </button>
      </form>
      <div className="login-divider">Ainda não tem conta?</div>
      <Link className="button full" href="/cadastro">
        {trialDays > 0 ? `Criar conta · ${daysText(trialDays)} grátis` : "Criar conta"}
        <ArrowRight size={16} />
      </Link>
      <p className="login-note">
        Veja os <Link href="/assinatura">planos e preços</Link> ou{" "}
        <Link href="/demo">explore a demonstração</Link>, com dados fictícios.
      </p>
    </AuthShell>
  );
}
