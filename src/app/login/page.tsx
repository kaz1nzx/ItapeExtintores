import { currentPlan } from "@/lib/supabase";
import LoginForm from "@/components/login-form";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ aviso?: string | string[] }>;
}) {
  const [{ aviso }, plan] = await Promise.all([searchParams, currentPlan()]);
  return (
    <LoginForm
      notice={typeof aviso === "string" ? aviso : undefined}
      trialDays={plan.trialDays}
    />
  );
}
