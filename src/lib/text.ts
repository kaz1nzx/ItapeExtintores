// Busca como a pessoa digita: sem diferença de maiúscula, acento ou número
// pequeno (CO₂ = co2). O banco faz o mesmo em itape_private.fold.
export const fold = (text: string) =>
  text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// Todas as palavras digitadas precisam aparecer, em qualquer ordem.
export const matches = (text: string, search: string) => {
  const inside = fold(text);
  return fold(search).split(/\s+/).every((word) => inside.includes(word));
};
