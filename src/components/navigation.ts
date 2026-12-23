"use client";
import { useEffect, useRef, useState } from "react";
import { placeOf, placeQuery, type Place } from "@/lib/pages";
import { modalGuard } from "./primitives";

// Histórico do navegador. Cada tela ocupa uma entrada; uma janela aberta (ou o
// menu do celular) ocupa outra, para o botão Voltar fechar a janela antes de
// trocar de tela.
//
// `extra` diz o que é a entrada atual: nada além da tela, uma janela aberta ou
// a sobra de uma janela já fechada, que a próxima navegação reaproveita.
type Extra = "none" | "window" | "spent";

export function useNavigation(initial: Place, overlay: boolean, closeOverlay: () => void) {
  const [place, setPlace] = useState(initial);
  const current = useRef(initial);
  const extra = useRef<Extra>("none");
  const opened = useRef(overlay);
  opened.current = overlay;
  const close = useRef(closeOverlay);
  close.current = closeOverlay;

  useEffect(() => {
    if (overlay) {
      if (extra.current === "none") window.history.pushState({ janela: true }, "");
      extra.current = "window";
    } else if (extra.current === "window") extra.current = "spent";
  }, [overlay]);

  useEffect(() => {
    const back = () => {
      if (extra.current === "window" && opened.current) {
        // Há algo digitado: a janela pergunta antes de fechar e segue aberta.
        if (modalGuard.current?.()) window.history.pushState({ janela: true }, "");
        else {
          extra.current = "none";
          close.current();
        }
        return;
      }
      const spent = extra.current === "spent";
      extra.current = "none";
      const next = placeOf(new URLSearchParams(window.location.search));
      const same = next.page === current.current.page && next.customer === current.current.customer;
      // A sobra de uma janela fechada levaria à mesma tela: volta mais uma.
      if (spent && same) return window.history.back();
      current.current = next;
      setPlace(next);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);

  function navigate(next: Place, replace = false) {
    const same = next.page === current.current.page && next.customer === current.current.customer;
    if (!same) {
      const url = `${window.location.pathname}${placeQuery(next)}`;
      if (replace || extra.current !== "none") window.history.replaceState(null, "", url);
      else window.history.pushState(null, "", url);
      extra.current = "none";
      window.scrollTo(0, 0);
    }
    current.current = next;
    setPlace(next);
  }
  return { place, navigate };
}
