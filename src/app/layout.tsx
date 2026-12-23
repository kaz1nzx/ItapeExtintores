import type { Metadata } from "next";
import { connection } from "next/server";
import { Archivo, IBM_Plex_Mono } from "next/font/google";
import { siteUrl } from "@/lib/site";
import "./globals.css";
const display = Archivo({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});
const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});
// Fora das buscas por padrão; as páginas públicas se liberam uma a uma
// (publicPage em src/lib/site.ts).
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: "ExtinPro · Sistema para lojas de extintores",
  description: "Estoque, vendas, orçamentos e aviso de recarga para lojas de extintores. No celular ou no computador.",
  robots: { index: false, follow: false },
  // Código que o Google Search Console pede para confirmar que o site é seu.
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION?.trim() || undefined },
};
export default async function Layout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Toda página é gerada por requisição: é o que permite o nonce do CSP
  // (src/proxy.ts) chegar aos scripts. Página estática não teria o nonce.
  await connection();
  return (
    <html lang="pt-BR" className={`${display.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
