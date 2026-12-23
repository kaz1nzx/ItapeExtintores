"use client";
import { useState, type FormEvent } from "react";
import {
  Archive,
  ArrowLeft,
  ClipboardList,
  FileText,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
} from "lucide-react";
import {
  ALERT_DAYS,
  HYDRO_MONTHS,
  VALIDITY_MONTHS,
  addMonths,
  daysBetween,
  documentNumber,
  itemsTotal,
  money,
  type Customer,
  type Unit,
} from "@/lib/domain";
import { formatDocument, normalizeCnpj, validDocument } from "@/lib/document";
import { HYDRO_ALERT_DAYS } from "@/lib/search";
import { STATES } from "@/lib/company";
import { whatsappLink } from "@/lib/whatsapp";
import { matches } from "@/lib/text";
import { FormFooter, PhoneInput } from "./fields";
import { BillLine } from "./operations";
import { OrderBadge } from "./orders";
import { Empty, Extinguisher, Modal, PanelHeading, Pagination, Tabs, displayDate } from "./primitives";
import { QuoteBadge } from "./quotes";
import { useCustomer, useList, useShop, useSubmit } from "./shop";

export const UNIT_TYPES = ["Pó ABC", "Pó BC", "CO₂", "Água", "Espuma", "Outro"];

export default function CustomersPage({
  selected,
  onSelect,
}: {
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const [tab, setTab] = useState<"customers" | "units">("customers");
  if (selected) return <CustomerPanel id={selected} onBack={() => onSelect(null)} />;
  return (
    <section className="panel">
      <Tabs
        tabs={[
          ["customers", "Clientes"],
          ["units", "Extintores dos clientes"],
        ]}
        value={tab}
        onChange={setTab}
        label="Clientes ou extintores"
      />
      {tab === "customers" ? <CustomerList onSelect={onSelect} /> : <UnitList onSelect={onSelect} />}
    </section>
  );
}

// No cartão do celular, o que não foi preenchido não ocupa espaço.
const blank = (value: string) => (value ? "" : "cell-empty");
function CustomerList({ onSelect }: { onSelect: (id: string) => void }) {
  const { store, now, open } = useShop();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const needle = search.trim();
  const bare = normalizeCnpj(search);
  const digits = search.replace(/\D/g, "");
  const owed = new Map<string, { total: number; late: boolean }>();
  for (const b of store.bills)
    if (b.direction === "in" && b.status === "open" && b.customerId) {
      const before = owed.get(b.customerId);
      owed.set(b.customerId, {
        total: (before?.total ?? 0) + b.amount,
        late: before?.late || b.dueDate < now,
      });
    }
  const rows = store.customers
    .filter(
      (c) =>
        c.active &&
        (matches(`${c.name} ${c.phone} ${c.city}`, search) ||
          (!!bare && c.document.includes(bare)) ||
          (digits.length > 3 && c.phone.replace(/\D/g, "").includes(digits))),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return (
    <>
      <div className="stock-toolbar">
        <div className="search-field">
          <Search size={16} />
          <input
            aria-label="Buscar cliente"
            placeholder="Nome, CPF/CNPJ, telefone ou cidade…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
        </div>
        <span className="muted">{rows.length} clientes</span>
      </div>
      {rows.length ? (
        <div className="table-scroll cards">
          <table>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>CPF / CNPJ</th>
                <th>WhatsApp</th>
                <th>Cidade</th>
                <th>A receber</th>
                <th>
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(page * 10, page * 10 + 10).map((c) => {
                const debt = owed.get(c.id);
                return (
                  <tr key={c.id}>
                    <td className="strong cell-title">{c.name}</td>
                    <td data-label="CPF / CNPJ" className={blank(c.document)}>{formatDocument(c.document) || "—"}</td>
                    <td data-label="WhatsApp" className={blank(c.phone)}>{c.phone || "—"}</td>
                    <td data-label="Cidade" className={blank(c.city)}>{c.city || "—"}</td>
                    <td data-label="A receber" className={debt ? "" : "cell-empty"}>
                      {debt ? <strong>{money(debt.total)}</strong> : "—"}{" "}
                      {debt?.late && <span className="badge warning">Em atraso</span>}
                    </td>
                    <td className="cell-actions">
                      <button
                        className="text-button row-open"
                        onClick={() => onSelect(c.id)}
                        aria-label={`Abrir cliente ${c.name}`}
                      >
                        Abrir
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          title={needle ? "Nenhum cliente encontrado" : "Nenhum cliente ainda"}
          description={
            needle
              ? "Tente outro nome, documento ou telefone."
              : "Cada venda ou orçamento cria o cliente sozinho. Você também pode cadastrar antes."
          }
        >
          {!needle && (
            <button onClick={() => open({ type: "customer" })}>
              <Plus size={16} /> Novo cliente
            </button>
          )}
        </Empty>
      )}
      <Pagination count={rows.length} page={page} setPage={setPage} />
    </>
  );
}

// Vencida, vencendo dentro do prazo de aviso ou em dia.
function DueBadge({ date, days }: { date: string | null; days: number }) {
  const { now } = useShop();
  if (!date) return <span className="muted">—</span>;
  const left = daysBetween(now, date);
  return (
    <span className={left < 0 ? "due late" : left <= days ? "due soon" : "due"}>
      {displayDate(date)}
      {left < 0 && <small>vencida</small>}
    </span>
  );
}
function UnitTable({ units, onSelect }: { units: Unit[]; onSelect?: (id: string) => void }) {
  const { open, store } = useShop();
  return (
    <div className="table-scroll cards">
      <table>
        <thead>
          <tr>
            <th>Extintor</th>
            {onSelect && <th>Cliente</th>}
            <th>Cilindro / selo</th>
            <th>Próxima manutenção</th>
            <th>Teste hidrostático</th>
            <th>
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {units.map((u) => {
            const name = u.client ?? store.customers.find((c) => c.id === u.customerId)?.name ?? "";
            const label = `${u.type} ${u.capacity}${u.serial ? ` nº ${u.serial}` : ""}`;
            return (
              <tr key={u.id}>
                <td className="cell-title">
                  <div className="product-name">
                    <Extinguisher type={u.type} />
                    <span>
                      <strong>
                        {u.type} <span className="capacity">{u.capacity}</span>
                      </strong>
                      <small>{u.location || "Local não informado"}</small>
                    </span>
                  </div>
                </td>
                {onSelect && (
                  <td data-label="Cliente" className="cell-wide">
                    <button className="text-button" onClick={() => onSelect(u.customerId)}>
                      {name}
                    </button>
                  </td>
                )}
                <td data-label="Cilindro" className="cell-wide">
                  {u.serial || "—"}
                  <small className="muted block">{u.seal ? `Selo ${u.seal}` : "Sem selo"}</small>
                </td>
                <td data-label="Próxima manutenção">
                  <DueBadge date={u.nextService} days={ALERT_DAYS} />
                </td>
                <td data-label="Teste hidrostático">
                  <DueBadge date={u.nextHydro} days={HYDRO_ALERT_DAYS} />
                </td>
                <td className="cell-actions">
                  <div className="row-actions">
                    <button
                      className="icon-button"
                      onClick={() => open({ type: "unit", customer: { id: u.customerId, name }, unit: u })}
                      aria-label={`Editar extintor ${label}`}
                      title="Editar"
                    >
                      <Pencil size={15} />
                      <span className="action-text">Editar</span>
                    </button>
                    <button
                      className="icon-button"
                      onClick={() => open({ type: "unit-archive", unit: u })}
                      aria-label={`Dar baixa no extintor ${label}`}
                      title="Dar baixa"
                    >
                      <Archive size={15} />
                      <span className="action-text">Dar baixa</span>
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
const UNIT_FILTERS = [
  ["all", "Todos"],
  ["service", "Manutenção a vencer"],
  ["hydro", "Teste a vencer"],
] as const;
function UnitList({ onSelect }: { onSelect: (id: string) => void }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<(typeof UNIT_FILTERS)[number][0]>("all");
  const [page, setPage] = useState(0);
  const list = useList("units", search, filter, page);
  return (
    <>
      <div className="stock-toolbar">
        <div className="search-field">
          <Search size={16} />
          <input
            aria-label="Buscar extintor"
            placeholder="Nº do cilindro, selo, cliente ou local…"
            value={search}
            maxLength={120}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
        </div>
        <div className="chips" role="group" aria-label="Filtrar extintores">
          {UNIT_FILTERS.map(([key, label]) => (
            <button
              key={key}
              className={filter === key ? "selected" : ""}
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                setPage(0);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {list.items.length ? (
        <UnitTable units={list.items} onSelect={onSelect} />
      ) : list.loading ? (
        <p className="loading-line" role="status">
          Carregando extintores…
        </p>
      ) : (
        <Empty
          title={search || filter !== "all" ? "Nenhum extintor encontrado" : "Nenhum extintor cadastrado"}
          description={
            search || filter !== "all"
              ? "Tente outra busca ou filtro."
              : "Abra um cliente e cadastre os extintores dele, com o número do cilindro, o selo e as datas."
          }
        />
      )}
      <Pagination count={list.total} page={page} setPage={setPage} />
    </>
  );
}

// Ficha do cliente: cadastro, extintores, histórico e o que ele deve.
function CustomerPanel({ id, onBack }: { id: string; onBack: () => void }) {
  const { open, demo, now } = useShop();
  const { data, loading, failed } = useCustomer(id);
  const back = (
    <button className="text-button" onClick={onBack}>
      <ArrowLeft size={15} /> Todos os clientes
    </button>
  );
  if (!data)
    return (
      <section className="panel">
        <div className="back-line">{back}</div>
        <p className="loading-line" role="status">
          {failed ? "Não foi possível abrir este cliente." : loading && "Carregando cliente…"}
        </p>
      </section>
    );
  const { customer: c, units, quotations, sales, orders, bills, bought, lastSale } = data;
  const owed = bills.reduce((a, b) => a + b.amount, 0);
  const late = bills.filter((b) => b.dueDate < now).reduce((a, b) => a + b.amount, 0);
  const address = [
    [c.street, c.number].filter(Boolean).join(", "),
    c.complement,
    c.district,
    [c.city, c.state].filter(Boolean).join(" / "),
    c.zip && c.zip.replace(/^(\d{5})(\d{3})$/, "$1-$2"),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <div className="back-line">{back}</div>
      <section className="panel customer-card">
        <div className="panel-heading">
          <div>
            <h2>{c.name}</h2>
            <p>{[formatDocument(c.document), c.phone, c.email].filter(Boolean).join(" · ") || "Cadastro só com o nome"}</p>
            {address && <p>{address}</p>}
            {c.notes && <p className="customer-notes">{c.notes}</p>}
          </div>
          {c.active && (
            <div className="heading-actions">
              <a
                className="button whatsapp"
                href={whatsappLink(c.phone, `Olá, ${c.name}! `, demo)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={16} /> WhatsApp
              </a>
              <button onClick={() => open({ type: "customer", customer: c })}>
                <Pencil size={16} /> Editar
              </button>
              <button
                className="icon-button"
                onClick={() => open({ type: "customer-archive", customer: c })}
                aria-label={`Arquivar cliente ${c.name}`}
                title="Arquivar cliente"
              >
                <Archive size={16} />
              </button>
            </div>
          )}
        </div>
        <div className="bill-summary">
          <div>
            <span>Total comprado</span>
            <strong>{money(bought)}</strong>
            <small>{lastSale ? `última compra em ${displayDate(lastSale)}` : "nenhuma compra ainda"}</small>
          </div>
          <div className={late ? "late" : ""}>
            <span>A receber</span>
            <strong>{money(owed)}</strong>
            <small>{late ? `${money(late)} em atraso` : "nada em atraso"}</small>
          </div>
          <div>
            <span>Extintores</span>
            <strong>{units.length}</strong>
            <small>em uso, com ficha</small>
          </div>
        </div>
        {c.active && (
          <div className="detail-actions">
            <button className="primary" onClick={() => open({ type: "sale", customer: c })}>
              <ShoppingCart size={16} /> Nova venda
            </button>
            <button onClick={() => open({ type: "quote", customer: c })}>
              <FileText size={16} /> Orçamento
            </button>
            <button onClick={() => open({ type: "order", customer: c })}>
              <ClipboardList size={16} /> Ordem de serviço
            </button>
            <button onClick={() => open({ type: "receivable", customer: c })}>
              <Plus size={16} /> Conta a receber
            </button>
          </div>
        )}
      </section>
      <section className="panel customer-units">
        <PanelHeading
          title="Extintores deste cliente"
          subtitle="Número do cilindro, selo e datas de manutenção"
          extra={
            c.active && (
              <button className="text-button" onClick={() => open({ type: "unit", customer: c })}>
                <Plus size={16} /> Cadastrar extintor
              </button>
            )
          }
        />
        {units.length ? (
          <UnitTable units={units} />
        ) : (
          <Empty
            title="Nenhum extintor cadastrado"
            description="Com a ficha de cada extintor, a ordem de serviço já sai com o cilindro e o selo certos."
          />
        )}
      </section>
      <div className="finance-grid">
        <section className="panel">
          <PanelHeading title="Orçamentos e vendas" subtitle="Os 20 mais recentes" />
          <HistoryList
            empty="Nenhum orçamento ou venda."
            rows={[
              ...quotations.map((q) => ({
                id: q.id,
                number: documentNumber(q.number, q.date),
                date: q.date,
                badge: <QuoteBadge q={q} />,
                total: itemsTotal(q.items),
                onOpen: () => open({ type: "quotation", quotation: q }),
              })),
              ...sales.map((s) => ({
                id: s.operation,
                number: "Venda",
                date: s.date,
                badge: <span className="badge success">Vendido</span>,
                total: s.total,
                onOpen: () => open({ type: "operation", operation: s.operation }),
              })),
            ]
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 20)}
          />
        </section>
        <section className="panel">
          <PanelHeading title="Ordens de serviço" subtitle="As 20 mais recentes" />
          <HistoryList
            empty="Nenhuma ordem de serviço."
            rows={orders.map((o) => ({
              id: o.id,
              number: documentNumber(o.number, o.openedOn),
              date: o.openedOn,
              badge: <OrderBadge status={o.status} />,
              total: itemsTotal(o.items),
              onOpen: () => open({ type: "order-detail", order: o }),
            }))}
          />
          {bills.length > 0 && (
            <div className="detail">
              <h3 className="detail-title">Parcelas em aberto</h3>
              <ul className="bill-lines">
                {bills.map((b) => (
                  <BillLine key={b.id} bill={b} />
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
function HistoryList({
  rows,
  empty,
}: {
  rows: {
    id: string;
    number: string;
    date: string;
    badge: React.ReactNode;
    total: number;
    onOpen: () => void;
  }[];
  empty: string;
}) {
  if (!rows.length) return <p className="loading-line">{empty}</p>;
  return (
    <ul className="history-list">
      {rows.map((r) => (
        <li key={r.id}>
          <button onClick={r.onOpen}>
            <strong>{r.number}</strong>
            <span>{displayDate(r.date)}</span>
            {r.badge}
            <b>{money(r.total)}</b>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function CustomerDialog({ customer }: { customer?: Customer }) {
  const { close } = useShop();
  const { busy, error, submit } = useSubmit();
  const field = (
    name: keyof Customer,
    label: string,
    max: number,
    extra: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label>
      {label}
      <input name={name} defaultValue={String(customer?.[name] ?? "")} maxLength={max} autoComplete="off" {...extra} />
    </label>
  );
  return (
    <Modal
      title={customer ? "Editar cliente" : "Novo cliente"}
      subtitle="Só o nome é obrigatório."
      close={close}
      busy={busy}
      wide
    >
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const text = (name: string) => String(f.get(name) ?? "");
          submit({
            kind: "customer",
            ...(customer ? { id: customer.id } : {}),
            name: text("name"),
            document: text("document"),
            stateRegistration: text("stateRegistration"),
            phone: text("phone"),
            email: text("email"),
            zip: text("zip"),
            street: text("street"),
            number: text("number"),
            complement: text("complement"),
            district: text("district"),
            city: text("city"),
            state: text("state"),
            notes: text("notes"),
          });
        }}
      >
        <fieldset disabled={busy}>
          {field("name", "Nome ou razão social", 120, { required: true, autoFocus: true })}
          <div className="form-grid three">
            {field("document", "CPF ou CNPJ", 30, {
              defaultValue: formatDocument(customer?.document ?? ""),
              onBlur: (e) => {
                if (validDocument(e.currentTarget.value))
                  e.currentTarget.value = formatDocument(e.currentTarget.value);
              },
            })}
            {field("stateRegistration", "Inscrição estadual", 20, { placeholder: "Só empresas" })}
            <label>
              WhatsApp
              <PhoneInput name="phone" defaultValue={customer?.phone} />
            </label>
          </div>
          <div className="form-grid three">
            {field("email", "E-mail", 254, { type: "email" })}
            {field("zip", "CEP", 9, { inputMode: "numeric", placeholder: "00000-000" })}
            {field("district", "Bairro", 60)}
          </div>
          <div className="form-grid three address">
            {field("street", "Rua", 120)}
            {field("number", "Número", 20)}
            {field("complement", "Complemento", 60)}
          </div>
          <div className="form-grid">
            {field("city", "Cidade", 60)}
            <label>
              UF
              <select name="state" defaultValue={customer?.state ?? ""}>
                <option value="">—</option>
                {STATES.map((uf) => (
                  <option key={uf}>{uf}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Observações
            <textarea name="notes" rows={2} maxLength={1000} defaultValue={customer?.notes} />
          </label>
          <FormFooter error={error} busy={busy} submit="Salvar cliente" />
        </fieldset>
      </form>
    </Modal>
  );
}
export function CustomerArchiveDialog({ customer, onDone }: { customer: Customer; onDone: () => void }) {
  const { close } = useShop();
  const { busy, error, submit } = useSubmit(onDone);
  return (
    <Modal title="Arquivar cliente" close={close} busy={busy}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit({ kind: "customer_archive", customerId: customer.id });
        }}
      >
        <p className="lead">
          Arquivar <strong>{customer.name}</strong>? Ele sai da lista e das buscas. As vendas, os orçamentos e as
          ordens de serviço continuam guardados.
        </p>
        <FormFooter error={error} busy={busy} submit="Arquivar cliente" />
      </form>
    </Modal>
  );
}

export function UnitDialog({ customer, unit }: { customer: Pick<Customer, "id" | "name">; unit?: Unit }) {
  const { close, now } = useShop();
  const { busy, error, submit } = useSubmit();
  const [dates, setDates] = useState({
    lastService: unit?.lastService ?? "",
    nextService: unit?.nextService ?? "",
    lastHydro: unit?.lastHydro ?? "",
    nextHydro: unit?.nextHydro ?? "",
  });
  // A última data sugere a próxima; as duas podem ser corrigidas.
  const date = (
    name: keyof typeof dates,
    label: string,
    next?: { name: keyof typeof dates; months: number },
  ) => (
    <label>
      {label}
      <input
        type="date"
        value={dates[name]}
        min="2000-01-01"
        max={next ? now : "2100-12-31"}
        onChange={(e) => {
          const value = e.target.value;
          setDates({
            ...dates,
            [name]: value,
            ...(next && /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= "2000-01-01"
              ? { [next.name]: addMonths(value, next.months) }
              : {}),
          });
        }}
      />
    </label>
  );
  return (
    <Modal title={unit ? "Editar extintor" : "Cadastrar extintor"} subtitle={customer.name} close={close} busy={busy} wide>
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const text = (name: string) => String(f.get(name) ?? "");
          submit({
            kind: "unit",
            ...(unit ? { id: unit.id } : {}),
            customerId: customer.id,
            type: text("type"),
            capacity: text("capacity"),
            serial: text("serial"),
            brand: text("brand"),
            madeYear: text("madeYear") ? Number(text("madeYear")) : null,
            seal: text("seal"),
            location: text("location"),
            lastService: dates.lastService || null,
            nextService: dates.nextService || null,
            lastHydro: dates.lastHydro || null,
            nextHydro: dates.nextHydro || null,
            notes: text("notes"),
          });
        }}
      >
        <fieldset disabled={busy}>
          <div className="form-grid three">
            <label>
              Tipo
              <select name="type" defaultValue={unit?.type ?? "Pó ABC"}>
                {[...new Set([...UNIT_TYPES, ...(unit ? [unit.type] : [])])].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Capacidade
              <input name="capacity" defaultValue={unit?.capacity} required maxLength={60} placeholder="4 kg" autoFocus />
            </label>
            <label>
              Local
              <input name="location" defaultValue={unit?.location} maxLength={120} placeholder="Ex.: Recepção" />
            </label>
          </div>
          <div className="form-grid three">
            <label>
              Nº do cilindro
              <input name="serial" defaultValue={unit?.serial} maxLength={60} />
            </label>
            <label>
              Nº do selo
              <input name="seal" defaultValue={unit?.seal} maxLength={60} />
            </label>
            <label>
              Fabricante
              <input name="brand" defaultValue={unit?.brand} maxLength={60} />
            </label>
          </div>
          <div className="form-grid three">
            <label>
              Ano de fabricação
              <input name="madeYear" type="number" min="1950" max="2100" step="1" defaultValue={unit?.madeYear ?? ""} />
            </label>
            {date("lastService", "Última manutenção", { name: "nextService", months: VALIDITY_MONTHS })}
            {date("nextService", "Próxima manutenção")}
          </div>
          <div className="form-grid">
            {date("lastHydro", "Último teste hidrostático", { name: "nextHydro", months: HYDRO_MONTHS })}
            {date("nextHydro", "Próximo teste hidrostático")}
          </div>
          <label>
            Observações
            <textarea name="notes" rows={2} maxLength={1000} defaultValue={unit?.notes} />
          </label>
          <FormFooter error={error} busy={busy} submit="Salvar extintor" />
        </fieldset>
      </form>
    </Modal>
  );
}
export function UnitArchiveDialog({ unit }: { unit: Unit }) {
  const { close } = useShop();
  const { busy, error, submit } = useSubmit();
  return (
    <Modal title="Dar baixa no extintor" close={close} busy={busy}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit({ kind: "unit_archive", unitId: unit.id });
        }}
      >
        <p className="lead">
          Dar baixa em{" "}
          <strong>
            {unit.type} {unit.capacity}
            {unit.serial && `, cilindro ${unit.serial}`}
          </strong>
          ? Use quando o cliente não tem mais este extintor. As ordens de serviço antigas continuam guardadas.
        </p>
        <FormFooter error={error} busy={busy} submit="Dar baixa" />
      </form>
    </Modal>
  );
}
