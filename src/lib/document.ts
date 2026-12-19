// CPF e CNPJ: limpar, conferir e formatar.

// CNPJ sem pontuação. Desde julho de 2026 as 12 primeiras posições podem ter
// letras; os dois dígitos verificadores continuam numéricos.
export const normalizeCnpj = (raw: string) =>
  raw.replace(/[^0-9a-z]/gi, "").toUpperCase();
// Módulo 11 com pesos de 2 a 9, da direita para a esquerda. Cada caractere vale
// o código ASCII menos 48, então a conta é a mesma para o CNPJ só de números.
// O CPF usa a mesma conta, com pesos que não voltam ao 2.
const checkDigit = (text: string, weights = 8) => {
  const sum = [...text]
    .reverse()
    .reduce((total, c, i) => total + (c.charCodeAt(0) - 48) * (2 + (i % weights)), 0);
  return sum % 11 < 2 ? 0 : 11 - (sum % 11);
};
export function validCnpj(raw: string) {
  const cnpj = normalizeCnpj(raw);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(cnpj) || /^(.)\1{13}$/.test(cnpj)) return false;
  const base = cnpj.slice(0, 12);
  const first = checkDigit(base);
  return cnpj.endsWith(`${first}${checkDigit(`${base}${first}`)}`);
}
export function validCpf(raw: string) {
  const cpf = raw.replace(/\D/g, "");
  if (cpf.length !== 11 || /^(.)\1{10}$/.test(cpf)) return false;
  const base = cpf.slice(0, 9);
  const first = checkDigit(base, 10);
  return cpf.endsWith(`${first}${checkDigit(`${base}${first}`, 10)}`);
}
export const formatCnpj = (raw: string) =>
  normalizeCnpj(raw).replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5");
// Documento de cliente: CPF ou CNPJ, pelo tamanho.
export const formatDocument = (raw: string) =>
  normalizeCnpj(raw).length === 11
    ? normalizeCnpj(raw).replace(/^(.{3})(.{3})(.{3})(.{2})$/, "$1.$2.$3-$4")
    : formatCnpj(raw);
export const validDocument = (raw: string) => validCpf(raw) || validCnpj(raw);
