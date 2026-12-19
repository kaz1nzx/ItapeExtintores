// Abre o WhatsApp com a mensagem pronta. Números com DDD (10 ou 11 dígitos)
// ganham o código do Brasil. Na demonstração os telefones são fictícios, então
// o WhatsApp abre para escolher o contato.
export function whatsappLink(phone: string, text: string, demo: boolean) {
  let digits = demo ? "" : phone.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

// Só pontua o que tem cara de telefone brasileiro com DDD; o resto fica como está.
export const formatPhone = (raw: string) => {
  const digits = raw.replace(/\D/g, "");
  return /^[1-9]\d{9,10}$/.test(digits) && /^[\d\s().-]+$/.test(raw)
    ? digits.replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3")
    : raw;
};
