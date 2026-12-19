import { documentNumber, itemsTotal, money, type Order } from "./domain";
import { createDocument, display, type Column, type Fonts } from "./pdf";
import { ITEM_COLUMNS, itemRows } from "./quotation-pdf";

export const orderFilename = (o: Order) => `ordem-de-servico-${o.openedOn.slice(0, 4)}-${String(o.number).padStart(4, "0")}.pdf`;

// Antes da entrega, o comprovante de retirada; depois, o relatório do que foi
// feito em cada extintor.
export async function createOrderPdf(o: Order, fonts?: Fonts, demo = false) {
  const done = o.status === "done";
  const number = documentNumber(o.number, o.openedOn);
  const pdf = await createDocument({
    kind: [o.status === "cancelled" ? "ORDEM CANCELADA" : "ORDEM DE SERVIÇO", "Ordem de serviço"],
    number,
    subject: `Serviço para ${o.client}`,
    company: o.company,
    demo,
    fonts,
  });
  pdf.paragraph(`Recebido em: ${display(o.openedOn)}`, 10, true);
  if (o.finishedOn) pdf.paragraph(`Entregue em: ${display(o.finishedOn)}`, 10, true);
  else if (o.promisedOn) pdf.paragraph(`Previsão de entrega: ${display(o.promisedOn)}`, 10, true);
  pdf.paragraph(`Cliente: ${o.client}`);
  if (o.phone) pdf.paragraph(`Telefone: ${o.phone}`);
  if (o.technician) pdf.paragraph(`Técnico responsável: ${o.technician}`);
  pdf.demoNotice();
  pdf.space(8);
  if (o.units.length) {
    const columns: Column[] = done
      ? [
          { title: "Extintor", width: 36 }, { title: "Cilindro", width: 28 }, { title: "Local", width: 34 },
          { title: "Manutenção", width: 30 }, { title: "Selo", width: 24 }, { title: "Resultado", width: 26 },
        ]
      : [{ title: "Extintor", width: 60 }, { title: "Cilindro", width: 50 }, { title: "Local", width: 68 }];
    pdf.table(columns, o.units.map((u) => {
      const base = [`${u.type} ${u.capacity}`, u.serial || "—", u.location || "—"];
      return done
        ? [...base, `${u.level}º nível${u.hydro ? " com teste" : ""}`, u.seal || "—", u.result === "condemned" ? "Condenado" : "Aprovado"]
        : base;
    }));
    const tests = o.units.filter((u) => u.hydro && u.nextHydro);
    if (tests.length) {
      pdf.space(4);
      pdf.paragraph(`Próximo teste hidrostático: ${[...new Set(tests.map((u) => display(u.nextHydro!)))].join(", ")}`, 9);
    }
    pdf.space(8);
  }
  if (o.items.length) {
    pdf.table(ITEM_COLUMNS, itemRows(o.items));
    pdf.total(done ? "TOTAL" : "TOTAL PREVISTO", money(itemsTotal(o.items)));
  }
  if (o.notes) pdf.section("Observações", o.notes);
  pdf.signatures(["Responsável pelo serviço", done ? "Recebido pelo cliente" : "Entregue pelo cliente"]);
  return pdf.finish(`Ordem de serviço ${number}`);
}

export async function downloadOrderPdf(o: Order, demo = false) {
  const doc = await createOrderPdf(o, undefined, demo);
  await doc.save(orderFilename(o), { returnPromise: true });
}
