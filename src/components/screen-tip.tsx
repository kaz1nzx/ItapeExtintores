"use client";
import { useEffect, useState } from "react";
import { Lightbulb } from "lucide-react";
import { TUTORIAL } from "@/lib/tutorial";
import type { Page } from "@/lib/pages";

// Dica curta na primeira visita a cada tela. "Entendi" vale para este
// navegador; o guia completo continua no menu.
export default function ScreenTip({
  page,
  userId,
  onMore,
}: {
  page: Page;
  userId: string;
  onMore: () => void;
}) {
  const key = `extinpro:dicas:${userId}`;
  // null até ler o navegador: quem já viu não vê a dica piscar.
  const [seen, setSeen] = useState<string[] | null>(null);
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
      setSeen(Array.isArray(saved) ? saved.map(String) : []);
    } catch {
      setSeen([]);
    }
  }, [key]);
  const tip = page === "overview" ? undefined : TUTORIAL.find((s) => s.page === page);
  if (!tip || !seen || seen.includes(page)) return null;
  function done() {
    const next = [...(seen ?? []), page];
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Sem armazenamento: some só até recarregar. */
    }
    setSeen(next);
  }
  return (
    <section className="screen-tip" aria-label="Dica desta tela">
      <Lightbulb size={22} aria-hidden="true" />
      <div>
        <p>
          <strong>{tip.text}</strong>
        </p>
        {tip.care && <p>{tip.care}</p>}
      </div>
      <div className="screen-tip-actions">
        <button onClick={done}>Entendi</button>
        <button className="text-button" onClick={onMore}>
          Ver passo a passo
        </button>
      </div>
    </section>
  );
}
