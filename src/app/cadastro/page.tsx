import { publicPage } from "@/lib/site";
import { redirect } from "next/navigation";
import { currentPlan, signedIn } from "@/lib/supabase";
import { supportNumber } from "@/lib/admin";
import SignupForm from "@/components/signup-form";
export const metadata = publicPage(
  "/cadastro",
  "ExtinPro · Criar conta",
  "Crie a conta da sua loja de extintores em poucos minutos, sem cartão de crédito.",
);
export default async function Page() {
  if (await signedIn()) redirect("/app");
  return <SignupForm plan={await currentPlan()} support={supportNumber(process.env.SUPPORT_WHATSAPP)} />;
}
