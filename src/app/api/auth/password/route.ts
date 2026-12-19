import { z } from "zod";
import { signedIn } from "@/lib/supabase";
import { json, readForm } from "@/lib/http";
import { passwordSchema, signupProblem } from "@/lib/signup";

// Nova senha para quem chegou pelo link de recuperação, já com sessão.
export async function POST(request: Request) {
  const form = await readForm(request, 2048);
  if ("failure" in form) return form.failure;
  const client = await signedIn();
  if (!client)
    return json({ error: "O link expirou. Peça um novo em Esqueci minha senha." }, 401);
  const parsed = z.object({ password: passwordSchema }).safeParse(form.value);
  if (!parsed.success) return json({ error: signupProblem(parsed.error) }, 400);
  const { error } = await client.auth.updateUser({ password: parsed.data.password });
  if (error)
    return json(
      {
        error:
          error.code === "same_password"
            ? "Escolha uma senha diferente da atual."
            : error.code === "weak_password"
              ? "Escolha uma senha mais forte, com letras e números."
              : "Não foi possível salvar a senha. Peça um novo link e tente de novo.",
      },
      400,
    );
  // Quem tinha a senha antiga em outro aparelho precisa entrar de novo.
  await client.auth.signOut({ scope: "others" });
  return json({ ok: true });
}
