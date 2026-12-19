import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentPlan, signedIn } from "@/lib/supabase";
import SignupForm from "@/components/signup-form";
export const metadata: Metadata = { title: "ExtinPro · Criar conta" };
export default async function Page() {
  if (await signedIn()) redirect("/app");
  return <SignupForm plan={await currentPlan()} />;
}
