import { z } from "zod";
import { configured, supabase } from "@/lib/supabase";
import { clientIp, json, readForm, tooMany } from "@/lib/http";
import { createLimiter } from "@/lib/rate-limit";
import { signupError, signupProblem, signupSchema } from "@/lib/signup";

// Cada pedido pode enviar um e-mail, então todos contam, não só os que falham.
const HOUR = 60 * 60_000;
const byIp = createLimiter({ limit: 10, windowMs: HOUR });
const byEmail = createLimiter({ limit: 4, windowMs: HOUR });

export async function POST(request: Request) {
  const form = await readForm(request);
  if ("failure" in form) return form.failure;
  if (!configured())
    return json({ error: "Configure a conexão com o Supabase no arquivo .env.local." }, 503);

  const resend = z
    .object({ action: z.literal("resend"), email: z.email().max(254) })
    .safeParse(form.value);
  const parsed = signupSchema.safeParse(form.value);
  if (!resend.success && !parsed.success)
    return json({ error: signupProblem(parsed.error) }, 400);
  const email = (resend.data ?? parsed.data)!.email.toLowerCase();

  const ip = clientIp(request);
  const wait = Math.max(byEmail.wait(email), ip ? byIp.wait(ip) : 0);
  if (wait) return tooMany("cadastro", wait);
  byEmail.fail(email);
  if (ip) byIp.fail(ip);

  const client = await supabase();
  // A origem já foi conferida contra APP_ORIGIN. O link volta para o mesmo
  // endereço em que a pessoa está, onde ficou o cookie que valida o código.
  const emailRedirectTo = `${request.headers.get("origin")}/auth/callback`;

  if (resend.success) {
    const { error } = await client.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo },
    });
    return error ? json({ error: signupError(error) }, 400) : json({ ok: true });
  }

  const { company, password } = parsed.data!;
  const { data, error } = await client.auth.signUp({
    email,
    password,
    // A empresa vai junto do usuário; itape_start_trial grava o cadastro e
    // começa o teste no primeiro acesso, depois de confirmar o e-mail.
    options: {
      emailRedirectTo,
      data: { company: { ...company, email: company.email || email } },
    },
  });
  if (error) {
    console.error("Cadastro recusado pelo Supabase Auth:", error.code ?? error.status);
    return json({ error: signupError(error) }, error.status === 429 ? 429 : 400);
  }
  // Sem sessão, falta confirmar o e-mail. É também a resposta do Supabase para
  // um e-mail que já tem conta: a tela não revela quem é cliente.
  if (!data.session) return json({ confirm: true });
  const started = await client.rpc("itape_start_trial");
  // Falhou agora: /app tenta de novo ao abrir.
  if (started.error) console.error("Teste não iniciado no cadastro:", started.error.code);
  return json({ ok: true });
}
