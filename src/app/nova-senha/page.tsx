import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signedIn } from "@/lib/supabase";
import { supportNumber } from "@/lib/admin";
import { NewPasswordForm } from "@/components/password-forms";
export const metadata: Metadata = { title: "ExtinPro · Nova senha" };
export default async function Page() {
  const client = await signedIn();
  if (!client) redirect("/login?aviso=recuperar");
  const { data } = await client.auth.getUser();
  return <NewPasswordForm email={data.user?.email ?? ""} support={supportNumber(process.env.SUPPORT_WHATSAPP)} />;
}
