import type { Metadata } from "next";
import { supportNumber } from "@/lib/admin";
import { RecoverForm } from "@/components/password-forms";
export const metadata: Metadata = { title: "ExtinPro · Recuperar senha" };
export default function Page() {
  return <RecoverForm support={supportNumber(process.env.SUPPORT_WHATSAPP)} />;
}
