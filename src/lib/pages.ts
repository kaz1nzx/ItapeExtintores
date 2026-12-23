// Telas do sistema e o endereço de cada uma (/app?tela=estoque). É o que faz
// Voltar do celular e recarregar funcionarem como em qualquer site.
export const PAGES = {
  overview: "inicio",
  customers: "clientes",
  orders: "ordens",
  stock: "estoque",
  movements: "movimentacoes",
  validity: "validades",
  finance: "financeiro",
  reports: "relatorios",
  quotations: "orcamentos",
  settings: "configuracoes",
} as const;
export type Page = keyof typeof PAGES;
// Tela aberta e, em Clientes, a ficha de quem.
export type Place = { page: Page; customer: string | null };

export function placeOf(search: URLSearchParams): Place {
  const slug = search.get("tela");
  const page = (Object.keys(PAGES) as Page[]).find((p) => PAGES[p] === slug) ?? "overview";
  const customer = search.get("cliente");
  return {
    page,
    customer: page === "customers" && customer && /^[\w-]{1,64}$/.test(customer) ? customer : null,
  };
}
export function placeQuery({ page, customer }: Place) {
  if (page === "overview") return "";
  return `?tela=${PAGES[page]}${page === "customers" && customer ? `&cliente=${customer}` : ""}`;
}
// Tela pedida no endereço, lida no servidor: a página já abre no lugar certo.
export async function requested(params: Promise<Record<string, string | string[] | undefined>>) {
  const entries = Object.entries(await params).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  );
  return placeOf(new URLSearchParams(entries));
}
