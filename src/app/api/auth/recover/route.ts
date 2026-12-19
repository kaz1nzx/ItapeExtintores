import { z } from "zod";
import { configured, supabase } from "@/lib/supabase";
import { clientIp, json, readForm, tooMany } from "@/lib/http";
import { createLimiter } from "@/lib/rate-limit";

const HOUR = 60 * 60_000;
const byIp = createLimiter({ limit: 15, windowMs: HOUR });
const byEmail = createLimiter({ limit: 4, windowMs: HOUR });

export async function POST(request: Request) {
  const form = await readForm(request, 2048);
  if ("failure" in form) return form.failure;
  if (!configured())
    return json({ error: "Configure a conexão com o Supabase no arquivo .env.local." }, 503);
  const parsed = z.object({ email: z.email().max(254) }).safeParse(form.value);
  if (!parsed.success) return json({ error: "Informe um e-mail válido." }, 400);
  const email = parsed.data.email.toLowerCase();
  const ip = clientIp(request);
  const wait = Math.max(byEmail.wait(email), ip ? byIp.wait(ip) : 0);
  if (wait) return tooMany("recuperação", wait);
  byEmail.fail(email);
  if (ip) byIp.fail(ip);
  const client = await supabase();
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo: `${request.headers.get("origin")}/auth/callback?next=/nova-senha`,
  });
  if (error) {
    console.error("Recuperação de senha:", error.code ?? error.status);
    if (!error.status || error.status >= 500 || error.status === 429)
      return json({ error: "Não foi possível enviar o e-mail agora. Tente novamente em alguns minutos." }, 502);
  }
  // Mesma resposta com ou sem conta: a tela não revela quem é cliente.
  return json({ ok: true });
}
