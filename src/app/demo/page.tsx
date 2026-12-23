import Workspace from "@/components/workspace";
import { demoStore } from "@/lib/demo";
import { requested } from "@/lib/pages";
export const dynamic = "force-dynamic";
export default async function Demo({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Workspace
      initial={demoStore()}
      demo
      place={await requested(searchParams)}
      user={{ id: "demo", name: "Administrador", role: "admin" }}
    />
  );
}
