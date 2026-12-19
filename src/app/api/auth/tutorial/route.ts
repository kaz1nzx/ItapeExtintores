import { signedIn } from "@/lib/supabase";
import { json, readForm } from "@/lib/http";

// Marca na própria conta que o tutorial foi lido: não reaparece em outro
// aparelho. Só decide se a tela abre sozinha; não libera nem bloqueia nada.
export async function POST(request: Request) {
  const form = await readForm(request, 64);
  if ("failure" in form) return form.failure;
  const client = await signedIn();
  if (!client) return json({ error: "Entre novamente." }, 401);
  const { error } = await client.auth.updateUser({ data: { tutorial: 1 } });
  return error ? json({ error: "Não foi possível salvar." }, 400) : json({ ok: true });
}
