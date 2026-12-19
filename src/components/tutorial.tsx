"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, TriangleAlert, X } from "lucide-react";
import { TUTORIAL, type TutorialPage } from "@/lib/tutorial";

// Tempo mínimo em cada parte, só na primeira leitura.
const HOLD_SECONDS = 4;

// Tutorial ao lado da tela de que fala. Na primeira vez (required) não fecha:
// cada parte precisa ser lida até o fim. Depois, pelo menu, é livre.
export default function Tutorial({
  required,
  onPage,
  onClose,
}: {
  required: boolean;
  onPage: (page: TutorialPage) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [index, setIndex] = useState(0);
  // Quantas partes já foram lidas: voltar a uma delas não espera de novo.
  const [read, setRead] = useState(0);
  const [wait, setWait] = useState(HOLD_SECONDS);
  const [atEnd, setAtEnd] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const step = TUTORIAL[index];
  const last = index === TUTORIAL.length - 1;
  const holding = required && index >= read;

  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  const showPage = useRef(onPage);
  showPage.current = onPage;
  useEffect(() => {
    showPage.current(TUTORIAL[index].page);
    body.current?.scrollTo(0, 0);
    heading.current?.focus();
    setWait(HOLD_SECONDS);
    const timer = window.setInterval(() => setWait((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [index]);
  // Chegou ao fim do texto, inclusive quando ele cabe inteiro na tela.
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    setAtEnd(false);
    const measure = () => {
      if (el.scrollHeight - el.scrollTop - el.clientHeight < 24) setAtEnd(true);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [index]);

  const blocked = holding && (wait > 0 || !atEnd);
  function next() {
    setRead((r) => Math.max(r, index + 1));
    if (last) onClose();
    else setIndex(index + 1);
  }
  return (
    <dialog
      ref={dialog}
      className="tutorial"
      aria-labelledby="tutorial-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!required) onClose();
      }}
      // O navegador fecha no segundo Esc mesmo com o cancelamento recusado.
      onClose={() => {
        if (required) dialog.current?.showModal();
      }}
    >
      <header className="tutorial-top">
        <div>
          <span className="eyebrow">
            Tutorial · parte {index + 1} de {TUTORIAL.length}
          </span>
          {!required && (
            <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar tutorial">
              <X size={18} />
            </button>
          )}
        </div>
        <div className="tutorial-track" aria-hidden="true">
          <i style={{ width: `${((index + 1) / TUTORIAL.length) * 100}%` }} />
        </div>
        {!required && (
          <label className="tutorial-jump">
            <span className="sr-only">Ir para o assunto</span>
            <select value={index} onChange={(e) => setIndex(Number(e.target.value))}>
              {TUTORIAL.map((s, i) => (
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
        {last && required && (
          <label className="tutorial-agree">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>
              <strong>Li o tutorial com atenção</strong>
              Sei onde colocar cada informação e onde rever o tutorial.
            </span>
          </label>
        )}
      </div>
      <footer className="tutorial-actions">
        <button type="button" onClick={() => setIndex(index - 1)} disabled={index === 0}>
          <ArrowLeft size={16} /> Voltar
        </button>
        <button type="button" className="primary" onClick={next} disabled={blocked || (last && required && !agreed)}>
          {holding && !atEnd ? (
            "Role até o fim do texto"
          ) : blocked ? (
            `Leia com atenção · ${wait}`
          ) : last ? (
            <>
              {required ? "Começar a usar" : "Concluir"} <Check size={16} />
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
