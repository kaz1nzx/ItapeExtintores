import type { Metadata } from "next";
import { RecoverForm } from "@/components/password-forms";
export const metadata: Metadata = { title: "ExtinPro · Recuperar senha" };
export default function Page() {
  return <RecoverForm />;
}
