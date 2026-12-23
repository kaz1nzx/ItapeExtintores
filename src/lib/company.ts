// Cidade, UF e CEP são três campos na tela e uma linha só no cadastro e nos
// documentos: "São Paulo / SP / 01000-000".
export const STATES =
  "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

export function splitCity(line: string) {
  const parts = line.split("/").map((p) => p.trim());
  const zip = /^\d{5}-?\d{3}$/.test(parts.at(-1) ?? "") ? parts.pop()! : "";
  const last = (parts.at(-1) ?? "").toUpperCase();
  const state = parts.length > 1 && STATES.includes(last) ? (parts.pop(), last) : "";
  // O que não seguir o formato fica inteiro no campo da cidade: nada se perde.
  return { city: parts.filter(Boolean).join(" / "), state, zip };
}
export const joinCity = (city: string, state: string, zip: string) =>
  [city, state, zip.replace(/^(\d{5})(\d{3})$/, "$1-$2")]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(" / ");
