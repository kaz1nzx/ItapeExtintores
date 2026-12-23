"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, TriangleAlert, X } from "lucide-react";
import { TUTORIAL, TUTORIAL_START } from "@/lib/tutorial";
import type { Page } from "@/lib/pages";

// Guia do sistema. Na primeira vez são poucas partes, com o essencial para
// começar; cada tela explica o resto na primeira visita (screen-tip). Pelo menu
// abre o guia completo, direto no assunto da tela em que a pessoa está.
export default function Tutorial({
  first,
  from,
  onPage,
  onClose,
}: {
  first: boolean;
  from: Page;
  onPage: (page: Page) => void;
  onClose: () => void;
}) {
  const steps = first ? TUTORIAL_START : TUTORIAL;
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [index, setIndex] = useState(() =>
    first || from === "overview" ? 0 : Math.max(0, steps.findIndex((s) => s.page === from)),
  );
  const step = steps[index];
  const last = index === steps.length - 1;

  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  const showPage = useRef(onPage);
  showPage.current = onPage;
  useEffect(() => {
    showPage.current(steps[index].page);
    body.current?.scrollTo(0, 0);
    heading.current?.focus();
  }, [index, steps]);

  return (
    <dialog
      ref={dialog}
      className="tutorial"
      aria-labelledby="tutorial-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header className="tutorial-top">
        <div>
          <span className="eyebrow">
            {first ? "Como funciona" : "Tutorial"} · parte {index + 1} de {steps.length}
          </span>
          <button type="button" className="tutorial-skip" onClick={onClose}>
            {first ? "Pular" : "Fechar"} <X size={16} />
          </button>
        </div>
        <div className="tutorial-track" aria-hidden="true">
          <i style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
        </div>
        {!first && (
          <label className="tutorial-jump">
            <span className="sr-only">Ir para o assunto</span>
            <select value={index} onChange={(e) => setIndex(Number(e.target.value))}>
              {steps.map((s, i) => (
                <option key={s.title} value={i}>
                  {i + 1}. {s.title}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>
      <div className="tutorial-body" ref={body} tabIndex={0} role="region" aria-labelledby="tutorial-title">
        <h2 id="tutorial-title" ref={heading} tabIndex={-1}>
          {step.title}
        </h2>
        <p className="tutorial-text">{step.text}</p>
        {step.groups.map((g) => (
          <section key={g.title}>
            <h3>{g.title}</h3>
            <dl>
              {g.items.map(([name, text]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        {step.care && (
          <p className="tutorial-care">
            <TriangleAlert size={18} aria-hidden="true" />
            <span>
              <strong>Atenção:</strong> {step.care}
            </span>
          </p>
        )}
      </div>
      <footer className="tutorial-actions">
        {index > 0 && (
          <button type="button" onClick={() => setIndex(index - 1)}>
            <ArrowLeft size={16} /> Voltar
          </button>
        )}
        <button type="button" className="primary" onClick={() => (last ? onClose() : setIndex(index + 1))}>
          {last ? (
            <>
              {first ? "Começar a usar" : "Concluir"} <Check size={16} />
            </>
          ) : (
            <>
              Próximo <ArrowRight size={16} />
            </>
          )}
        </button>
      </footer>
    </dialog>
  );
}
