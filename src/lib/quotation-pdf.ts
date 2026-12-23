import { documentNumber, itemsTotal, money, type Item, type Quotation } from "./domain";
import { createDocument, display, type Column, type Fonts } from "./pdf";

export const quotationNumber = (q: Quotation) => documentNumber(q.number, q.date);
export const quotationTotal = (q: Quotation) => itemsTotal(q.items);
const isSale = (q: Quotation) => ["sold", "cancelled"].includes(q.status ?? "sold");
export const quotationFilename = (q: Quotation) => `${isSale(q) ? "venda" : "orcamento"}-${q.date.slice(0, 4)}-${String(q.number).padStart(4, "0")}.pdf`;
export const ITEM_COLUMNS: Column[] = [
  { title: "Produto ou serviço", width: 88 },
  { title: "Qtd.", width: 16, right: true },
  { title: "Valor unitário", width: 36, right: true },
  { title: "Subtotal", width: 38, right: true },
];
export const itemRows = (items: Item[]) =>
  items.map((item, i) => [
    `${i + 1}. ${item.name}`, String(item.quantity), money(item.unitPrice), money(item.quantity * item.unitPrice),
  ]);

export async function createQuotationPdf(q: Quotation, fonts?: Fonts, demo = false) {
  const status = q.status ?? "sold";
  const sold = status === "sold";
  const number = quotationNumber(q);
  const pdf = await createDocument({
    kind: [sold ? "VENDA" : status === "cancelled" ? "VENDA CANCELADA" : "ORÇAMENTO", isSale(q) ? "Venda" : "Orçamento"],
    number,
    subject: `${sold ? "Venda" : "Proposta"} para ${q.client}`,
    company: q.company,
    demo,
    fonts,
  });
  const soldOn = q.soldOn ?? q.date;
  if (sold) pdf.paragraph(`Data da venda: ${display(soldOn)}`, 10, true);
  else {
    pdf.paragraph(`Data: ${display(q.date)}`, 10, true);
    if (q.validUntil && status !== "cancelled") pdf.paragraph(`Válido até: ${display(q.validUntil)}`, 10, true);
  }
  pdf.paragraph(`Cliente: ${q.client}`);
  if (q.phone) pdf.paragraph(`Telefone: ${q.phone}`);
  pdf.demoNotice();
  pdf.space(8);
  pdf.table(ITEM_COLUMNS, itemRows(q.items));
  pdf.total(sold ? "TOTAL DA VENDA" : "TOTAL", money(quotationTotal(q)));
  pdf.section("Condições de pagamento", q.paymentTerms);
  if (q.notes) {
    pdf.space(7);
    pdf.section("Observações", q.notes);
  }
  return pdf.finish(`${isSale(q) ? "Venda" : "Orçamento"} ${number} · ${sold ? `Registrada em ${display(soldOn)}` : `Emitido em ${display(q.date)}`}`);
}

export async function downloadQuotationPdf(q: Quotation, demo = false) {
  const doc = await createQuotationPdf(q, undefined, demo);
  await doc.save(quotationFilename(q), { returnPromise: true });
}
