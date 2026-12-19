import type { NextRequest } from "next/server";
import { configured, supabase } from "@/lib/supabase";
import { safeNext } from "@/lib/signup";

// Chegada dos links de e-mail (confirmar cadastro e recuperar senha). Aceita o
// formato padrão do Supabase (?code=) e o de modelos personalizados
// (?token_hash=&type=), que funciona também em outro aparelho.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNext(params.get("next"));
  // Endereço relativo: request.url pode trazer outro nome para o mesmo servidor
  // (localhost no lugar de 127.0.0.1), e a sessão recém-criada ficaria para trás.
  const go = (path: string) =>
    new Response(null, {
      status: 303,
      headers: { Location: path, "Cache-Control": "private, no-store" },
    });
  if (!configured()) return go("/login");
  const client = await supabase();
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  if (tokenHash && (type === "email" || type === "signup" || type === "recovery")) {
    const { error } = await client.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) return go(type === "recovery" ? "/nova-senha" : next);
  } else if (code) {
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (!error) return go(next);
    // O e-mail já foi confirmado antes de voltar para cá; só a entrada
    // automática falhou (link aberto em outro navegador). Basta entrar.
    if (next === "/app") return go("/login?aviso=confirmado");
  }
  return go(`/login?aviso=${next === "/nova-senha" ? "recuperar" : "link"}`);
}
