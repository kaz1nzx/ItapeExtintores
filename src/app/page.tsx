import { redirect } from "next/navigation";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  // Sem /auth/callback na lista de endereços permitidos do Supabase, o link do
  // e-mail volta para a raiz do site com o código.
  const { code } = await searchParams;
  redirect(typeof code === "string" ? `/auth/callback?code=${encodeURIComponent(code)}` : "/app");
}
