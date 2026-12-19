import { z } from "zod";
import { DEFAULT_PRICES, type PlanPrices } from "@/lib/plans";
import { companySchema } from "@/lib/domain";
import { formatCnpj, validCnpj } from "@/lib/document";

export const PASSWORD_MIN = 8;
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `A senha precisa ter pelo menos ${PASSWORD_MIN} caracteres.`)
  .max(72, "A senha pode ter até 72 caracteres.");
const filled = (max: number, message: string) =>
  z.string().trim().min(1, message).max(max, message);

// Os mesmos campos de Configurações → Sua empresa. Lá só o nome é obrigatório;
// no cadastro também o que identifica a empresa e permite falar com ela.
export const signupSchema = z.object({
  email: z.email("Informe um e-mail de acesso válido.").max(254).transform((v) => v.toLowerCase()),
  password: passwordSchema,
  company: companySchema.extend({
    name: filled(120, "Informe o nome da empresa."),
    cnpj: z
      .string()
      .trim()
      .max(30, "Informe um CNPJ válido.")
      .refine(validCnpj, "Informe um CNPJ válido. Confira os números digitados.")
      .transform(formatCnpj),
    contact: filled(120, "Informe o nome do responsável."),
    address: filled(240, "Informe o endereço da empresa."),
    city: filled(120, "Informe a cidade, a UF e o CEP."),
    email: z.union([z.literal(""), z.email("Informe um e-mail da empresa válido.").max(254)]),
    phone: companySchema.shape.phone.refine(
      (v) => [10, 11, 12, 13].includes(v.replace(/\D/g, "").length),
      "Informe um telefone válido, com DDD.",
    ),
  }),
});
export type Signup = z.input<typeof signupSchema>;
// Primeira mensagem em português; o detalhe técnico do validador não vai à tela.
export const signupProblem = (error: z.ZodError) =>
  error.issues.map((i) => i.message).find((m) => /^(Informe|A senha)/.test(m)) ??
  "Confira os campos do cadastro.";

// Condições do plano (tabela itape_plan). Os padrões valem enquanto o banco não
// tiver a atualização.
export type Plan = PlanPrices & { trialDays: number };
export const DEFAULT_PLAN: Plan = { ...DEFAULT_PRICES, trialDays: 3 };
export const daysText = (days: number) => (days === 1 ? "1 dia" : `${days} dias`);

// Destino depois do link do e-mail. Só caminhos conhecidos: um endereço externo
// no link levaria a pessoa, já conectada, para outro site.
export const safeNext = (next: string | null) =>
  next === "/nova-senha" ? next : "/app";

// Erros do Supabase Auth em linguagem de quem está se cadastrando.
export function signupError(error: { code?: string; status?: number }) {
  switch (error.code) {
    case "user_already_exists":
    case "email_exists":
      return "Este e-mail já tem uma conta. Entre com ela ou recupere a senha.";
    case "weak_password":
      return "Escolha uma senha mais forte, com letras e números.";
    case "email_address_invalid":
      return "Informe um e-mail de acesso válido.";
    case "signup_disabled":
    case "email_provider_disabled":
      return "O cadastro pelo site está fechado no momento. Fale com o suporte.";
    case "email_address_not_authorized":
      return "Não foi possível enviar o e-mail de confirmação. Fale com o suporte para liberar sua conta.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Muitos cadastros neste momento. Aguarde alguns minutos e tente de novo.";
    default:
      return error.status === 429
        ? "Muitos cadastros neste momento. Aguarde alguns minutos e tente de novo."
        : "Não foi possível criar a conta agora. Tente novamente em instantes.";
  }
}
