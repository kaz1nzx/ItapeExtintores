import type { Metadata } from "next";

// Atendimento no WhatsApp e forma de pagar a assinatura, como aparecem no site.
export const HOURS = "de segunda a sábado, das 13h às 19h";
export const HOURS_SHORT = "seg. a sáb., 13h às 19h";
export const SUPPORT_HOURS = `Atendimento ${HOURS}.`;
export const PIX_ONLY = "O pagamento é só por Pix.";
// Quem faz o sistema, no rodapé e nas páginas de Privacidade e Termos.
export const MAKER = "Duka Devs";
export const MAKER_CITY = "Itapetininga, SP";
export const MADE_BY = `Feito pela ${MAKER}, em ${MAKER_CITY}`;

// Endereço público do site, para o Google e para a prévia dos links. Sem
// APP_ORIGIN, vale o endereço de produção que a Vercel informa.
export function siteUrl() {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  try {
    return new URL(process.env.APP_ORIGIN || (vercel ? `https://${vercel}` : "")).origin;
  } catch {
    return "http://127.0.0.1:3000";
  }
}

// Páginas que o Google pode mostrar. As demais continuam fora das buscas
// (robots em src/app/layout.tsx).
export const PUBLIC_PAGES = ["/", "/assinatura", "/cadastro", "/login", "/privacidade", "/termos"] as const;
export const publicPage = (
  path: (typeof PUBLIC_PAGES)[number],
  title: string,
  description: string,
): Metadata => ({
  title,
  description,
  robots: { index: true, follow: true },
  alternates: { canonical: path },
  openGraph: {
    title,
    description,
    url: path,
    siteName: "ExtinPro",
    locale: "pt_BR",
    type: "website",
    images: [{ url: "/tela-computador.jpg", width: 1920, height: 1140, alt: "Tela do ExtinPro no computador" }],
  },
});
