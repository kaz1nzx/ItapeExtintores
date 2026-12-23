import { jsPDF } from "jspdf";
import type { Company } from "./domain";

// Base dos documentos em PDF: fonte, cabeçalho, tabela, quebra de página e
// rodapé.
export type Fonts = { regular: string; bold: string };
let fontsPromise: Promise<Fonts> | undefined;
async function loadFonts(): Promise<Fonts> {
  async function load(name: string) {
    const response = await fetch(`/fonts/NotoSans-${name}.ttf`);
    if (!response.ok) throw new Error("Não foi possível carregar a fonte do PDF.");
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192)
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(binary);
  }
  fontsPromise ??= Promise.all([load("Regular"), load("Bold")])
    .then(([regular, bold]) => ({ regular, bold }))
    .catch((error) => { fontsPromise = undefined; throw error; });
  return fontsPromise;
}

export const display = (date: string) => date.split("-").reverse().join("/");
const clean = (text: string) => text.normalize("NFC").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
const LEFT = 16, RIGHT = 194, BOTTOM = 271;
export type Column = { title: string; width: number; right?: boolean };

export async function createDocument(
  { kind, number, subject, company, demo, fonts }: {
    // "ORÇAMENTO / VENDA", no alto à direita; e o nome curto, nas demais páginas.
    kind: [title: string, short: string];
    number: string;
    subject: string;
    company: Company;
    demo: boolean;
    fonts?: Fonts;
  },
) {
  const embedded = fonts ?? await loadFonts();
  const doc = new jsPDF({ format: "a4", unit: "mm", putOnlyUsedFonts: true, compress: true });
  doc.addFileToVFS("NotoSans-Regular.ttf", embedded.regular);
  doc.addFileToVFS("NotoSans-Bold.ttf", embedded.bold);
  doc.addFont("NotoSans-Regular.ttf", "NotoSans", "normal");
  doc.addFont("NotoSans-Bold.ttf", "NotoSans", "bold");
  doc.setProperties({ title: `${kind[1]} ${number}`, subject, author: company.name || "ExtinPro" });
  let y = 20;
  const font = (size: number, bold = false) => {
    doc.setFont("NotoSans", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(30, 34, 38);
  };
  const newPage = () => {
    doc.addPage();
    y = 20;
    font(10, true);
    doc.text(`${company.name || "ExtinPro"} · ${kind[1]} ${number}`, LEFT, y);
    y += 12;
  };
  const ensure = (height: number) => { if (y + height > BOTTOM) newPage(); };
  function paragraph(text: string, size = 10, bold = false) {
    font(size, bold);
    for (const line of doc.splitTextToSize(clean(text), RIGHT - LEFT) as string[]) {
      ensure(6);
      font(size, bold);
      doc.text(line, LEFT, y);
      y += 5.5;
    }
  }
  // Quem recebe o documento conhece a loja, não o sistema: o nome dela abre a
  // página. Nome comprido diminui antes de quebrar em mais linhas.
  const name = clean([company.name, company.suffix].filter(Boolean).join(" ")) || "ExtinPro";
  let size = 20, title: string[];
  do {
    font(size, true);
    title = doc.splitTextToSize(name, 118) as string[];
  } while (title.length > 1 && (size -= 2) >= 14);
  const step = size * 0.45;
  doc.setFillColor(221, 53, 25);
  doc.rect(LEFT, y - 6, 3, Math.max(16, title.length * step + 6), "F");
  title.forEach((line, i) => doc.text(line, LEFT + 8, y + (title.length > 1 ? 0 : 3) + i * step));
  font(9);
  doc.text(kind[0], RIGHT, y, { align: "right" });
  doc.text(number, RIGHT, y + 6, { align: "right" });
  y += Math.max(20, title.length * step + 10);
  const address = [company.address, company.city].filter(Boolean).join(" · ");
  const contact = [company.email, company.contact && `Contato: ${company.contact}`].filter(Boolean).join(" · ");
  if (company.cnpj) paragraph(`CNPJ: ${company.cnpj}`, 9);
  if (address) paragraph(address, 9);
  if (contact) paragraph(contact, 9);
  if (company.phone) paragraph(`Telefone: ${company.phone}`, 9);
  y += 6;

  // Colunas em ordem; o que passa da largura quebra a linha dentro da célula.
  function table(columns: Column[], rows: string[][]) {
    const starts = columns.map((_, i) => LEFT + columns.slice(0, i).reduce((a, c) => a + c.width, 0));
    const place = (column: Column, start: number) =>
      column.right ? { x: start + column.width - 3, options: { align: "right" as const } } : { x: start + 3, options: {} };
    const heading = () => {
      ensure(14);
      doc.setFillColor(30, 34, 38);
      doc.rect(LEFT, y - 5, RIGHT - LEFT, 10, "F");
      font(9, true);
      doc.setTextColor(255, 255, 255);
      columns.forEach((c, i) => { const p = place(c, starts[i]); doc.text(c.title, p.x, y + 1, p.options); });
      y += 12;
    };
    heading();
    for (const row of rows) {
      font(9);
      const cells = row.map((text, i) => doc.splitTextToSize(clean(text), columns[i].width - 6) as string[]);
      const height = Math.max(12, Math.max(...cells.map((c) => c.length)) * 5 + 6);
      if (y + height > BOTTOM) { newPage(); heading(); }
      font(9);
      cells.forEach((lines, i) => {
        const p = place(columns[i], starts[i]);
        doc.text(lines, p.x, y, { ...p.options, lineHeightFactor: 1.55 });
      });
      y += height;
      doc.setDrawColor(222, 222, 222);
      doc.line(LEFT, y - 5, RIGHT, y - 5);
    }
  }
  return {
    doc,
    paragraph,
    table,
    space: (height: number) => { y += height; },
    section(title: string, text: string) {
      ensure(18);
      paragraph(title, 10, true);
      paragraph(text);
    },
    demoNotice() { if (demo) paragraph("DEMONSTRAÇÃO · DADOS FICTÍCIOS", 9, true); },
    total(label: string, value: string) {
      ensure(25);
      y += 4;
      font(13, true);
      doc.text(label, LEFT, y);
      doc.text(value, RIGHT - 3, y, { align: "right" });
      y += 15;
    },
    signatures(labels: string[]) {
      ensure(30);
      y += 18;
      const width = (RIGHT - LEFT - 10 * (labels.length - 1)) / labels.length;
      doc.setDrawColor(120, 120, 120);
      labels.forEach((label, i) => {
        const x = LEFT + i * (width + 10);
        doc.line(x, y, x + width, y);
        font(8);
        doc.text(label, x, y + 5);
      });
      y += 10;
    },
    finish(note: string) {
      const pages = doc.getNumberOfPages();
      for (let page = 1; page <= pages; page++) {
        doc.setPage(page);
        doc.setDrawColor(222, 222, 222);
        doc.line(LEFT, 280, RIGHT, 280);
        font(8);
        doc.text(note, LEFT, 286);
        doc.text(`${page} / ${pages}`, RIGHT, 286, { align: "right" });
      }
      return doc;
    },
  };
}
