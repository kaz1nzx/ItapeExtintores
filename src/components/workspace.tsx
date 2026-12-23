"use client";
import { useState, useMemo, useRef, useEffect, type ReactNode } from "react";
import Link from "next/link";
import {
  Flame,
  BookOpen,
  LayoutDashboard,
  Boxes,
  ArrowLeftRight,
  Wallet,
  FileChartColumn,
  FileText,
  Settings2,
  ChevronRight,
  Plus,
  ArrowUpRight,
  ArrowDownLeft,
  Download,
  Search,
  Bell,
  LogOut,
  CalendarDays,
  TrendingUp,
  CircleDollarSign,
  TriangleAlert,
  RefreshCw,
  Printer,
  Check,
  X,
  Menu,
  Pencil,
  Archive,
  ShieldCheck,
  MessageCircle,
  ArrowRight,
  CalendarClock,
  ShieldUser,
  ClipboardList,
  Info,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import {
  type Command,
  type Expense,
  type Bill,
  type Movement,
  type Order,
  type Product,
  type Quotation,
  type Store,
  type User,
  ALERT_DAYS,
  checkCommand,
  documentNumber,
  itemName,
  mergeRecords,
  money,
  operationOf,
  summarize,
  today,
  daysBefore,
  daysBetween,
  withDefaults,
  reminderNeedsAttention,
} from "@/lib/domain";
import { applyCommand } from "@/lib/apply";
import { matches } from "@/lib/text";
import type { Page, Place } from "@/lib/pages";
import { supportLink } from "@/lib/admin";
import { HOURS_SHORT } from "@/lib/site";
import {
  ArchiveForm,
  DismissForm,
  ExpenseForm,
  ProductForm,
  PurchaseForm,
  RenewForm,
  ValidityForm,
} from "./operation-form";
import CompanyForm from "./company-form";
import { Empty, Extinguisher, Metric, PanelHeading, Pagination, Tabs, TrendLine, displayDate, download, problem } from "./primitives";
import { CountUp, Reveal } from "./motion";
import Chart from "./chart";
import ValidityPage, { ValidityStrip, ValidityUpgradeNotice } from "./validity";
import { goalFor, monthChunks, monthName, neededRange, previousPeriod } from "@/lib/insights";
import GoalPanel from "./goal";
import RechargeForecast from "./forecast";
import Onboarding, { type Step } from "./onboarding";
import BillingNotice from "./billing-notice";
import TrialNotice from "./trial-notice";
import SubscriptionPanel from "./subscription-panel";
import Tutorial from "./tutorial";
import ScreenTip from "./screen-tip";
import { useNavigation } from "./navigation";
import { planName } from "@/lib/plans";
import { NO_SUBSCRIPTION, dueLabel, trialOver, type Subscription } from "@/lib/subscription";
import AmountDialog from "./amount-dialog";
import { ShopProvider, type Dialog, type Saved } from "./shop";
import SaleForm, { SellDialog } from "./sale-forms";
import QuotesPage, { QuotationDialog } from "./quotes";
import {
  AdjustDialog,
  CancelDialog,
  MOVEMENTS,
  OperationDialog,
  ReturnDialog,
} from "./operations";
import BillsPanel, { DueDialog, PayDialog, ReceivableDialog } from "./bills";
import FixedPanel, { FixedForm, FixedRemoveForm } from "./fixed";
import CustomersPage, {
  CustomerArchiveDialog,
  CustomerDialog,
  UnitArchiveDialog,
  UnitDialog,
} from "./customers";
import OrdersPage, { FinishDialog, OrderDialog, OrderForm } from "./orders";

const nav = [
  { id: "overview", label: "Visão geral", icon: LayoutDashboard },
  { id: "customers", label: "Clientes", icon: Users },
  { id: "orders", label: "Ordens de serviço", icon: ClipboardList },
  { id: "stock", label: "Estoque", icon: Boxes },
  { id: "movements", label: "Entradas e saídas", icon: ArrowLeftRight },
  { id: "validity", label: "Validades", icon: CalendarClock },
  { id: "finance", label: "Financeiro", icon: Wallet },
  { id: "reports", label: "Relatórios", icon: FileChartColumn },
  { id: "quotations", label: "Orçamentos", icon: FileText },
  { id: "settings", label: "Configurações", icon: Settings2 },
] as const satisfies readonly { id: Page; label: string; icon: unknown }[];
const subtitles: Record<Page, string> = {
  overview: "O resumo da sua loja e o que precisa de atenção hoje.",
  customers: "Quem compra de você, com histórico, extintores e o que falta receber.",
  orders: "Do extintor que chega para recarga até a entrega ao cliente.",
  stock: "Seus produtos e serviços, com preço e quantidade.",
  movements: "Tudo o que entrou e saiu: vendas, compras, devoluções e ajustes.",
  quotations: "Da proposta à venda: envie, acompanhe a resposta e registre.",
  validity: "Os extintores dos seus clientes que estão para vencer.",
  finance: "Quanto entrou, quanto saiu e quem falta pagar.",
  reports: "O resumo da semana ou do mês, para conferir ou imprimir.",
  settings: "Os dados da empresa, a assinatura e a sua conta.",
};
// Nessas a tela já tem tudo para mostrar o resultado antes da resposta do
// servidor. As demais dependem de registros fora da janela de dados.
const INSTANT = new Set<Command["kind"]>([
  "company", "goal", "recharge_price", "reminder", "reminder_complete", "product", "archive", "adjustment",
  "sale", "purchase", "batch", "expense", "validity", "validity_renew", "validity_dismiss",
  "fixed", "fixed_remove",
]);
// Formatadores estáveis para o contador animado (CountUp recebe a função pronta).
const integer = (n: number) => String(Math.round(n));
const units = (n: number) => `${Math.round(n)} un.`;
const signed = (n: number) =>
  `${Math.round(n) > 0 ? "+" : ""}${Math.round(n)}`;
export default function Workspace({
  initial,
  user,
  demo = false,
  admin = false,
  subscription = NO_SUBSCRIPTION,
  support = null,
  tutorial = false,
  place: start = { page: "overview", customer: null },
}: {
  initial: Store;
  user: User;
  demo?: boolean;
  admin?: boolean;
  // Assinatura da própria conta, registrada no painel do administrador.
  subscription?: Subscription;
  support?: string | null;
  // A conta ainda não leu o tutorial de navegação.
  tutorial?: boolean;
  // Tela pedida no endereço, para recarregar cair no mesmo lugar.
  place?: Place;
}) {
  const [store, setStore] = useState(() => withDefaults(initial));
  // Um banco sem database/upgrade.sql não devolve a lista de validades. Nesse
  // caso o calendário fica guardado e a venda não promete um lembrete que o
  // banco não teria como gravar.
  const [ready, setReady] = useState(() => Array.isArray(initial.validities));
  const [remindersReady, setRemindersReady] = useState(() => demo || Array.isArray(initial.reminders));
  const [calendarToday, setCalendarToday] = useState(today);
  const trialEndsAt = subscription.status === "trial" ? (subscription.trialEndsAt ?? null) : null;
  useEffect(() => {
    const update = () => {
      // O teste terminou com a tela aberta: /app mostra como assinar. O banco
      // já recusa qualquer registro a partir deste instante.
      if (trialEndsAt && trialOver(trialEndsAt)) window.location.assign("/app");
      else setCalendarToday(today());
    };
    const timer = window.setInterval(update, 60_000);
    window.addEventListener("focus", update);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", update); };
  }, [trialEndsAt]);
  function receive(data: Store) {
    setReady(Array.isArray(data.validities));
    setRemindersReady(Array.isArray(data.reminders));
    setStore(withDefaults(data));
  }
  const [calendarView, setCalendarView] = useState(0);
  const [period, setPeriod] = useState<"week" | "month">("month");
  const [anchor, setAnchor] = useState(today());
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [movementKind, setMovementKind] = useState("all");
  const [tablePage, setTablePage] = useState(0);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [stockTab, setStockTab] = useState<"products" | "services">("products");
  const [financeTab, setFinanceTab] = useState<"result" | "in" | "out" | "fixed">("result");
  const [notice, setNotice] = useState<{
    message: string;
    error?: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  // Comprovante da última venda, só na tela em que ela terminou.
  const [receipt, setReceipt] = useState<{ quotation: Quotation; page: Page } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const pdfLock = useRef(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [amountDialog, setAmountDialog] = useState<"goal" | "recharge" | null>(null);
  const {
    place: { page, customer },
    navigate,
  } = useNavigation(start, !!dialog || !!amountDialog || mobileMenu, () => {
    setDialog(null);
    setAmountDialog(null);
    setMobileMenu(false);
  });
  const label = nav.find((n) => n.id === page)!.label;
  useEffect(() => {
    document.title = `${label} · ExtinPro`;
  }, [label]);
  // Voltar do navegador também recomeça a paginação da tela.
  useEffect(() => setTablePage(0), [page]);
  const [refreshing, setRefreshing] = useState(false);
  const [synced, setSynced] = useState<string | null>(null);
  const busy = useRef(false);
  // Conta sem data combinada (cortesia, administrador) não mostra vencimento.
  const planDue = demo ? null : dueLabel(subscription, calendarToday);
  // Abre sozinho só em conta nova: quem já usa o sistema encontra no menu.
  const [guide, setGuide] = useState<"first" | "review" | null>(null);
  const guideFrom = useRef<Page>("overview");
  // Dica da tela, na primeira visita. Quem já tem bastante venda não precisa.
  const tips = (store.counts?.sales ?? store.movements.length) < 20;
  const guideKey = `extinpro:tutorial:${user.id}`;
  useEffect(() => {
    if (demo || !tutorial || initial.products.length || initial.movements.length || initial.counts?.sales) return;
    try {
      if (localStorage.getItem(guideKey)) return;
    } catch {
      /* Sem armazenamento: vale só o que está salvo na conta. */
    }
    setGuide("first");
    // Só ao abrir o sistema.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function closeGuide() {
    if (guide === "first") {
      try {
        localStorage.setItem(guideKey, "lido");
      } catch {
        /* A conta guarda a leitura logo abaixo. */
      }
      // Se falhar, este navegador já sabe; em outro, o tutorial aparece de novo.
      void fetch("/api/auth/tutorial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      }).catch(() => {});
    }
    show(guide === "review" ? guideFrom.current : "overview");
    setGuide(null);
  }
  function review(from: Page) {
    setMobileMenu(false);
    guideFrom.current = from;
    setGuide("review");
  }
  useEffect(() => {
    if (!notice || notice.error) return;
    const id = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(id);
  }, [notice]);
  const to =
    period === "week"
      ? anchor
      : [
          new Date(
            Number(anchor.slice(0, 4)),
            Number(anchor.slice(5, 7)),
            0,
            12,
          )
            .toISOString()
            .slice(0, 10),
          today(),
        ].sort()[0];
  const from =
    period === "week" ? daysBefore(anchor, 6) : `${anchor.slice(0, 7)}-01`;
  const previous = previousPeriod(period, from, to);
  // A meta é mensal: vale o mês da data escolhida, também na visão semanal.
  const goalMonth = anchor.slice(0, 7);
  // Janela de dados: o store traz o mês atual e o anterior. Um período mais
  // antigo vem de /api/store?from=&to= e se junta à janela em `view`.
  const need = neededRange(from, to, previous.from, goalMonth, calendarToday);
  const windowed = !demo && !!store.since;
  const inWindow = !windowed || need.from >= store.since!;
  const [history, setHistory] = useState<{
    from: string;
    to: string;
    movements: Movement[];
    expenses: Expense[];
    bills: Bill[];
  } | null>(null);
  const [failedRange, setFailedRange] = useState<string | null>(null);
  const historyReady =
    !!history && history.from <= need.from && history.to >= need.to;
  const loadingPeriod = !inWindow && !historyReady;
  const view = useMemo(
    () =>
      inWindow || !history
        ? store
        : {
            ...store,
            movements: mergeRecords(history.movements, store.movements),
            expenses: mergeRecords(history.expenses, store.expenses),
            bills: [...new Map([...history.bills, ...store.bills].map((b) => [b.id, b])).values()],
          },
    [store, history, inWindow],
  );
  useEffect(() => {
    const range = `${need.from}:${need.to}`;
    if (!loadingPeriod || failedRange === range) return;
    const controller = new AbortController();
    fetch(`/api/store?from=${need.from}&to=${need.to}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          if (data.suspended) window.location.assign("/app");
          throw new Error(data.error);
        }
        setHistory({
          from: need.from,
          to: need.to,
          movements: data.movements,
          expenses: data.expenses,
          bills: data.bills ?? [],
        });
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        setFailedRange(range);
        setNotice({ error: true, message: `${problem(e)} Use Atualizar para carregar o período.` });
      });
    return () => controller.abort();
  }, [loadingPeriod, failedRange, need.from, need.to]);
  const stats = useMemo(() => summarize(view, from, to), [view, from, to]);
  const before = useMemo(
    () => summarize(view, previous.from, previous.to),
    [view, previous.from, previous.to],
  );
  // Serviços não têm estoque: ficam em uma lista própria.
  const products = store.products.filter((p) => p.active && !p.service);
  const services = store.products.filter((p) => p.active && p.service);
  const lateBills = store.bills.filter((b) => b.status === "open" && b.dueDate < calendarToday);
  const low = products.filter((p) => p.stock <= p.minimum);
  // Clientes a contatar: vencidos ou vencendo dentro da janela de aviso.
  const dueSoon = store.validities.filter(
    (v) => v.status === "pending" && daysBetween(calendarToday, v.dueDate) <= ALERT_DAYS,
  );
  const reminderAlerts = store.reminders.filter((r) => reminderNeedsAttention(r, calendarToday));
  const calendarAlerts = dueSoon.length + reminderAlerts.length;
  const quotationCount = store.counts?.quotations ?? store.quotations.length;
  const openQuotes =
    store.counts?.openQuotations ??
    (store.legacy
      ? quotationCount
      : store.quotations.filter((q) => q.status === "open" || q.status === "approved").length);
  const openOrders = store.orders.filter((o) => o.status !== "done" && o.status !== "cancelled").length;
  const stockUnits = products.reduce((a, p) => a + p.stock, 0);
  const stockValue = products.reduce((a, p) => a + p.stock * p.cost, 0);
  const filteredProducts = (stockTab === "services" ? services : products).filter(
    (p) =>
      matches(`${p.name} ${p.sku} ${p.type} ${p.capacity}`, query) &&
      (filter === "all" ||
        (filter === "low" ? p.stock <= p.minimum : p.type === filter)),
  );
  const movements = [...view.movements]
    .filter(
      (m) =>
        m.date >= from &&
        m.date <= to &&
        (movementKind === "all" ||
          m.kind === movementKind ||
          (movementKind === "adjustment" && (m.kind === "loss" || m.kind === "gain"))),
    )
    .reverse();
  function go(next: Page, customer: string | null = null, replace = false) {
    navigate({ page: next, customer }, replace);
    setTablePage(0);
    setReceipt(null);
    if (next === "stock") setStockTab("products");
    setMobileMenu(false);
  }
  // Troca de tela feita pelo tutorial: não enche o histórico do navegador.
  function show(next: Page) {
    go(next, null, true);
  }
  function openCustomer(id: string) {
    setDialog(null);
    go("customers", id);
  }
  function openLowStock() {
    setFilter("low");
    setQuery("");
    go("stock");
  }
  function openCalendarAlerts() {
    setCalendarView((value) => value + 1);
    go("validity");
  }
  function open(next: Dialog) {
    if (!busy.current) setDialog(next);
  }
  function startStep(step: Step) {
    if (step === "company") go("settings");
    else if (step === "goal") setAmountDialog("goal");
    else open({ type: step });
  }
  async function downloadPdf(create: () => Promise<void>, failure: string) {
    if (pdfLock.current) return;
    pdfLock.current = true;
    setPdfBusy(true);
    try {
      await create();
    } catch {
      setNotice({ error: true, message: failure });
    } finally {
      pdfLock.current = false;
      setPdfBusy(false);
    }
  }
  const downloadQuotation = (quotation: Quotation) =>
    downloadPdf(async () => {
      const { downloadQuotationPdf } = await import("@/lib/quotation-pdf");
      await downloadQuotationPdf(quotation, demo);
    }, "O registro está salvo, mas não foi possível baixar o PDF. Tente de novo em Orçamentos.");
  const downloadOrder = (order: Order) =>
    downloadPdf(async () => {
      const { downloadOrderPdf } = await import("@/lib/order-pdf");
      await downloadOrderPdf(order, demo);
    }, "A ordem está salva, mas não foi possível baixar o PDF. Abra a ordem e tente de novo.");
  async function save(command: Command, requestId: string): Promise<Saved> {
    if (busy.current) throw new Error("Aguarde a operação em andamento.");
    const before = store;
    let recovery: Store | undefined;
    checkCommand(command);
    let confirmed =
      demo || INSTANT.has(command.kind) ? applyCommand(before, command, user, requestId) : before;
    // itape_apply devolve à parte o orçamento e a ordem desta operação: a
    // janela de dados não traz todos.
    let saved: Saved = { quotation: null, order: null };
    busy.current = true;
    setSaving(true);
    setStore(confirmed);
    try {
      if (!demo) {
        const response = await fetch("/api/store", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ command, requestId, version: before.version }),
          signal: AbortSignal.timeout(20000),
        });
        const result = await response.json();
        if (!response.ok) {
          // O administrador suspendeu a conta: /app mostra o aviso.
          if (result.suspended) window.location.assign("/app");
          if (response.status === 409) {
            const refreshed = await fetch("/api/store", { cache: "no-store" });
            if (refreshed.ok) recovery = await refreshed.json();
          }
          throw new Error(result.error);
        }
        receive(result);
        confirmed = withDefaults(result);
        saved = { quotation: result.quotation ?? null, order: result.order ?? null };
        // Uma venda com data antiga muda o período antigo carregado.
        setHistory(null);
        setFailedRange(null);
        setSynced(
          new Date().toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        );
      }
      setNotice({
        message: demo
          ? "Registro atualizado na demonstração."
          : "Registro salvo com sucesso.",
      });
    } catch (e) {
      if (recovery) receive(recovery);
      else setStore(before);
      // A lost response can mean the database committed. Repeating the same
      // requestId is safe: the database records and deduplicates every command.
      if (
        !(e instanceof Error) ||
        e.name === "TimeoutError" ||
        e instanceof TypeError ||
        e instanceof SyntaxError
      ) {
        throw new Error(
          "Sem confirmação do servidor. Verifique a conexão e tente salvar novamente; a operação não será duplicada.",
        );
      }
      throw e;
    } finally {
      busy.current = false;
      setSaving(false);
    }
    if (demo) {
      const target =
        "quotationId" in command ? command.quotationId : "id" in command && command.id ? command.id : requestId;
      const order = confirmed.orders.find(
        (o) => o.id === ("orderId" in command ? command.orderId : target),
      );
      saved = {
        order: order ?? null,
        quotation:
          confirmed.quotations.find(
            (q) => q.id === (command.kind === "order_finish" ? order?.quotationId : target),
          ) ?? null,
      };
    }
    const selling = command.kind === "sale" || (command.kind === "batch" && command.operation === "sale");
    if (selling || command.kind === "quote_sell" || command.kind === "order_finish") {
      const quotation = saved.quotation ?? confirmed.quotations.find((q) => q.id === requestId);
      if (quotation) {
        if (selling) go("quotations");
        setReceipt({ quotation, page: selling ? "quotations" : page });
        if (selling) await downloadQuotation(quotation);
      } else if (selling)
        setNotice({ error: true, message: "Venda salva. O comprovante em PDF ainda não está liberado nesta conta. Fale com o suporte." });
    }
    return saved;
  }
  async function refresh() {
    if (busy.current || demo) return;
    setRefreshing(true);
    try {
      const res = await fetch("/api/store", {
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.suspended) window.location.assign("/app");
        throw new Error(data.error);
      }
      receive(data);
      setHistory(null);
      setFailedRange(null);
      setSynced(
        new Date().toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
      setNotice({ message: "Dados atualizados." });
    } catch (e) {
      setNotice({ message: problem(e), error: true });
    } finally {
      setRefreshing(false);
    }
  }
  // Ajuda abre a conversa já dizendo de qual loja e de qual tela.
  const help =
    support &&
    supportLink(
      support,
      `Olá! Preciso de ajuda com o ExtinPro, na tela ${label}. Minha conta é ${user.name}${store.company?.name ? ` (${store.company.name})` : ""}.`,
    );
  const sold = (store.counts?.sales ?? 0) > 0 || store.movements.some((m) => m.kind === "sale");
  const [exporting, setExporting] = useState<string | null>(null);
  // Cópia de tudo. Com a janela de dados, o histórico vem mês a mês (três por
  // vez), para nenhuma resposta passar do limite da hospedagem.
  async function exportList<K extends "customers" | "units">(list: K): Promise<Store[K]> {
    const all: unknown[] = [];
    for (let page = 0, total = 1; all.length < total; page++) {
      const res = await fetch(`/api/store?list=${list}&filter=every&size=500&page=${page}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(30000),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      all.push(...body.items);
      total = body.items.length ? body.total : 0;
    }
    return all as Store[K];
  }
  async function exportData() {
    if (exporting) return;
    let data: Store = store;
    if (windowed) {
      const first = store.counts?.firstDate;
      const chunks = first ? monthChunks(first, calendarToday) : [];
      const parts: Partial<Pick<Store, "movements" | "expenses" | "quotations" | "validities" | "reminders" | "bills" | "orders">>[] = [];
      let customers = store.customers;
      let clientUnits = store.units;
      setExporting(`0/${chunks.length}`);
      try {
        for (let i = 0; i < chunks.length; i += 3) {
          const batch = await Promise.all(
            chunks.slice(i, i + 3).map(async ({ from, to }) => {
              const res = await fetch(`/api/store?from=${from}&to=${to}&full=1`, {
                cache: "no-store",
                signal: AbortSignal.timeout(30000),
              });
              const body = await res.json();
              if (!res.ok) throw new Error(body.error);
              return body;
            }),
          );
          parts.push(...batch);
          setExporting(`${parts.length}/${chunks.length}`);
        }
        if (!store.legacy) {
          customers = await exportList("customers");
          clientUnits = await exportList("units");
        }
      } catch (e) {
        setExporting(null);
        setNotice({ error: true, message: problem(e) });
        return;
      }
      setExporting(null);
      data = {
        version: store.version,
        company: store.company,
        settings: store.settings,
        products: store.products,
        movements: parts.flatMap((p) => p.movements ?? []),
        // Despesas fixas que ainda vão vencer só existem na janela.
        expenses: mergeRecords(parts.flatMap((p) => p.expenses ?? []), store.expenses),
        quotations: parts.flatMap((p) => p.quotations ?? []),
        validities: parts.flatMap((p) => p.validities ?? []),
        // Lembretes com data futura só existem na janela.
        reminders: mergeRecords(parts.flatMap((p) => p.reminders ?? []), store.reminders),
        customers,
        units: clientUnits,
        orders: parts.flatMap((p) => p.orders ?? []),
        // Parcelas a vencer só existem na janela.
        bills: [...new Map([...parts.flatMap((p) => p.bills ?? []), ...store.bills].map((b) => [b.id, b])).values()],
      };
    }
    download(
      `extinpro-dados-${today()}.json`,
      JSON.stringify(
        { format: "itape-export-v1", exportedAt: new Date().toISOString(), demo, data },
        null,
        2,
      ),
      "application/json",
    );
  }
  async function logout() {
    if (demo) {
      window.location.assign("/login");
      return;
    }
    try {
      const r = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
      if (!r.ok) throw new Error();
      window.location.assign("/login");
    } catch {
      setNotice({
        message:
          "Não foi possível sair. Verifique a conexão e tente novamente.",
        error: true,
      });
    }
  }
  const productTable = (items: Product[], compact = false) =>
    items.length ? (
      <div className="table-scroll cards stock-cards">
        <table>
          <thead>
            <tr>
              <th>Produto</th>
              <th>Custo</th>
              <th>Preço de venda</th>
              <th>Estoque</th>
              <th>Situação</th>
              {!compact && (
                <th>
                  <span className="sr-only">Ações</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id}>
                <td className="cell-title">
                  <div className="product-name">
                    <Extinguisher type={p.type} />
                    <span>
                      <strong>
                        {p.name} <span className="capacity">{p.capacity}</span>
                      </strong>
                      <small>
                        {p.sku} · {p.type}
                      </small>
                    </span>
                  </div>
                </td>
                <td data-label="Custo" className="cell-cost">{money(p.cost)}</td>
                <td data-label="Preço de venda" className="strong">{money(p.price)}</td>
                <td data-label="Em estoque" className="cell-stock">
                  <strong>{p.stock}</strong> <span className="muted">un.</span>
                  <span className="stock-track">
                    <i
                      style={{
                        width: `${Math.min(100, (p.stock / Math.max(1, p.minimum * 4)) * 100)}%`,
                        background:
                          p.stock <= p.minimum ? "#df9c36" : "#329887",
                      }}
                    />
                  </span>
                </td>
                <td className="cell-badge">
                  <span
                    className={`badge ${p.stock <= p.minimum ? "warning" : "success"}`}
                  >
                    {p.stock === 0
                      ? "Sem estoque"
                      : p.stock <= p.minimum
                        ? "Estoque baixo"
                        : "Em estoque"}
                  </span>
                </td>
                {!compact && (
                  <td className="cell-actions">
                    <div className="row-actions">
                      <button
                        className="icon-button"
                        onClick={() => open({ type: "purchase", product: p })}
                        aria-label={`Dar entrada em ${p.name} ${p.sku}`}
                        title="Dar entrada no estoque"
                      >
                        <Plus size={16} />
                        <span className="action-text">Dar entrada</span>
                      </button>
                      {!store.legacy && (
                        <button
                          className="icon-button"
                          onClick={() => open({ type: "adjust", product: p })}
                          aria-label={`Ajustar estoque de ${p.name} ${p.sku}`}
                          title="Ajustar estoque"
                        >
                          <SlidersHorizontal size={15} />
                          <span className="action-text">Ajustar</span>
                        </button>
                      )}
                      <button
                        className="icon-button"
                        onClick={() => open({ type: "product", product: p })}
                        aria-label={`Editar ${p.name} ${p.sku}`}
                        title="Editar produto"
                      >
                        <Pencil size={15} />
                        <span className="action-text">Editar</span>
                      </button>
                      {p.stock === 0 && (
                        <button
                          className="icon-button"
                          onClick={() => open({ type: "archive", product: p })}
                          aria-label={`Arquivar ${p.name} ${p.sku}`}
                          title="Arquivar produto"
                        >
                          <Archive size={15} />
                          <span className="action-text">Arquivar</span>
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <Empty
        title="Nenhum produto encontrado"
        description={
          products.length
            ? "Tente outro nome, código ou filtro."
            : "Cadastre seu primeiro extintor para começar o controle."
        }
      >
        {!products.length && (
          <button onClick={() => open({ type: "product" })}>
            <Plus size={16} />
            Cadastrar produto
          </button>
        )}
      </Empty>
    );
  const serviceTable = (items: Product[]) =>
    items.length ? (
      <div className="table-scroll cards">
        <table>
          <thead>
            <tr>
              <th>Serviço</th>
              <th>Custo</th>
              <th>Preço</th>
              <th>Sobra por serviço</th>
              <th>Próximo aviso</th>
              <th>
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id}>
                <td className="cell-title">
                  <strong>
                    {p.name} <span className="capacity">{p.capacity}</span>
                  </strong>
                  <small className="muted block">
                    {p.sku} · {p.type}
                  </small>
                </td>
                <td data-label="Custo">{money(p.cost)}</td>
                <td data-label="Preço" className="strong">{money(p.price)}</td>
                <td data-label="Sobra por serviço">{money(p.price - p.cost - Math.round((p.price * p.tax) / 100))}</td>
                <td data-label="Próximo aviso">{p.validityMonths ? `${p.validityMonths} meses depois` : "Não agenda"}</td>
                <td className="cell-actions">
                  <div className="row-actions">
                    <button
                      className="icon-button"
                      onClick={() => open({ type: "product", product: p })}
                      aria-label={`Editar ${p.name} ${p.sku}`}
                      title="Editar serviço"
                    >
                      <Pencil size={15} />
                      <span className="action-text">Editar</span>
                    </button>
                    <button
                      className="icon-button"
                      onClick={() => open({ type: "archive", product: p })}
                      aria-label={`Arquivar ${p.name} ${p.sku}`}
                      title="Arquivar serviço"
                    >
                      <Archive size={15} />
                      <span className="action-text">Arquivar</span>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <Empty
        title={query ? "Nenhum serviço encontrado" : "Nenhum serviço cadastrado"}
        description={
          query
            ? "Tente outro nome ou código."
            : "Cadastre recargas, manutenções e testes hidrostáticos para vender sem mexer no estoque."
        }
      >
        {!query && (
          <button onClick={() => open({ type: "product", service: true })}>
            <Plus size={16} /> Cadastrar serviço
          </button>
        )}
      </Empty>
    );
  // Ações do topo de cada página: a principal por último.
  const actions: Partial<Record<Page, [string, Dialog][]>> = store.legacy
    ? {
        stock: [["Entrada de estoque", { type: "purchase" }], ["Novo produto", { type: "product" }]],
        finance: [["Nova despesa", { type: "expense" }]],
        validity: ready ? [["Registrar validade", { type: "validity" }]] : [],
        overview: [["Nova venda", { type: "sale" }]],
        movements: [["Nova venda", { type: "sale" }]],
        reports: [["Nova venda", { type: "sale" }]],
        quotations: [["Nova venda", { type: "sale" }]],
      }
    : {
        overview: [["Novo orçamento", { type: "quote" }], ["Nova venda", { type: "sale" }]],
        customers: customer ? [] : [["Novo cliente", { type: "customer" }]],
        orders: [["Nova ordem", { type: "order" }]],
        stock:
          stockTab === "services"
            ? [["Novo serviço", { type: "product", service: true }]]
            : [["Entrada de estoque", { type: "purchase" }], ["Novo produto", { type: "product" }]],
        movements: [["Entrada de estoque", { type: "purchase" }], ["Nova venda", { type: "sale" }]],
        validity: [["Registrar validade", { type: "validity" }]],
        finance:
          financeTab === "fixed"
            ? [["Nova despesa fixa", { type: "fixed" }]]
            : [["Nova conta a receber", { type: "receivable" }], ["Nova despesa", { type: "expense" }]],
        reports: [["Nova venda", { type: "sale" }]],
        quotations: [["Nova venda", { type: "sale" }], ["Novo orçamento", { type: "quote" }]],
      };
  return (
    <ShopProvider
      value={{
        store,
        demo,
        now: calendarToday,
        busy: saving,
        save,
        open,
        close: () => setDialog(null),
        openCustomer,
        downloadQuotation,
        downloadOrder,
        pdfBusy,
        fail: (e) => setNotice({ error: true, message: problem(e) }),
      }}
    >
    <div className="workspace">
      <a className="skip-link" href="#content">
        Pular para o conteúdo
      </a>
      {mobileMenu && (
        <button
          className="sidebar-scrim"
          aria-label="Fechar menu"
          onClick={() => setMobileMenu(false)}
        />
      )}
      <aside className={`sidebar ${mobileMenu ? "is-open" : ""}`}>
        <div className="sidebar-top">
          <button className="brand" onClick={() => go("overview")} aria-label="ExtinPro: ir para a Visão geral">
            <span className="brand-mark">
              <Flame strokeWidth={2} />
            </span>
            <span>
              ExtinPro<span className="brand-sub">GESTÃO</span>
            </span>
          </button>
          <button className="menu-close mobile-only" onClick={() => setMobileMenu(false)}>
            <X size={18} /> Fechar
          </button>
        </div>
        <button className="workspace-switch" onClick={() => go("settings")} aria-label="Configurar sua empresa">
          <span className="store-avatar">{store.company?.name.slice(0, 2).toUpperCase() || "EP"}</span>
          <span>
            <strong>{store.company?.name || "Sua empresa"}</strong>
            <small>{store.company?.cnpj || (demo ? "Loja de exemplo" : "Preencher os dados")}</small>
          </span>
          <ChevronRight size={15} />
        </button>
        <nav aria-label="Navegação principal">
          {nav
            .filter((n) => n.id !== "settings")
            .map((n) => (
              <button
                key={n.id}
                className={page === n.id ? "active" : ""}
                onClick={() => go(n.id)}
                aria-current={page === n.id ? "page" : undefined}
              >
                <n.icon size={19} />
                {n.label}
                {n.id === "stock" && (
                  <span className="nav-count">{products.length}</span>
                )}
                {n.id === "quotations" && openQuotes > 0 && (
                  <span className="nav-count" title={store.legacy ? "Emitidos" : "Em aberto"}>
                    {openQuotes}
                  </span>
                )}
                {n.id === "orders" && openOrders > 0 && (
                  <span className="nav-count" title="Em andamento">
                    {openOrders}
                  </span>
                )}
                {n.id === "finance" && lateBills.length > 0 && (
                  <span className="nav-count alert" aria-label={`${lateBills.length} contas vencidas`}>
                    {lateBills.length}
                  </span>
                )}
                {n.id === "validity" && calendarAlerts > 0 && (
                  <span
                    className="nav-count alert"
                    aria-label={`${calendarAlerts} alertas de validades e lembretes`}
                  >
                    {calendarAlerts}
                  </span>
                )}
              </button>
            ))}
        </nav>
        <div className="sidebar-bottom">
          {planDue && (
            <div className="sidebar-note">
              <strong>{trialEndsAt ? "Teste grátis" : planName(subscription.periodMonths)}</strong>
              <p className="plan-note">{planDue}</p>
              <Link className="plan-link" href="/assinatura">
                Ver planos
              </Link>
            </div>
          )}
          {admin && (
            <Link className="settings-link admin-link" href="/admin">
              <ShieldUser size={19} />
              Administração
            </Link>
          )}
          <button
            className="settings-link tutorial-link"
            onClick={() => review(page)}
          >
            <BookOpen size={19} />
            Tutorial
          </button>
          {help && (
            <a className="settings-link help-link" href={help} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={19} />
              <span>
                Ajuda no WhatsApp
                <small>{HOURS_SHORT}</small>
              </span>
            </a>
          )}
          <button
            className={`settings-link ${page === "settings" ? "active" : ""}`}
            onClick={() => go("settings")}
          >
            <Settings2 size={19} />
            Configurações
          </button>
          <div className="user-card">
            <span className="user-email">{demo ? "Demonstração" : user.name}</span>
            <button onClick={logout} disabled={saving} aria-label="Sair da conta">
              <LogOut size={16} /> Sair
            </button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="menu-open mobile-only"
              aria-label="Abrir menu"
              aria-expanded={mobileMenu}
              onClick={() => setMobileMenu(true)}
            >
              <Menu size={20} /> Menu
            </button>
            <span>{store.company?.name || "Sua empresa"}</span>
            <ChevronRight size={14} />
            <strong>{label}</strong>
          </div>
          <div className="topbar-right">
            <span className="sync-state">
              <span className={`dot ${saving ? "pending" : ""}`} />
              {demo
                ? "Demonstração"
                : saving
                  ? "Salvando…"
                  : synced
                    ? `Tudo salvo às ${synced}`
                    : "Tudo salvo"}
            </span>
            {low.length > 0 && (
              <button
                className="notification"
                aria-label={`Repor: ${low.length} ${low.length === 1 ? "produto" : "produtos"} com estoque baixo`}
                title="Produtos com estoque baixo"
                onClick={openLowStock}
              >
                <Boxes size={18} /> Repor <b>{low.length}</b>
              </button>
            )}
            {calendarAlerts > 0 && (
              <button
                className="notification"
                aria-label={`Avisos: ${calendarAlerts} ${calendarAlerts === 1 ? "alerta" : "alertas"} de validades e lembretes`}
                title="Validades e lembretes"
                onClick={openCalendarAlerts}
              >
                <CalendarClock size={18} /> Avisos <b>{calendarAlerts}</b>
              </button>
            )}
          </div>
        </header>
        {/* key={page} remonta o bloco: o título recorta e os números recontam
            a cada troca de seção. */}
        <main
          id="content"
          className="content page-swap"
          key={page}
          aria-busy={loadingPeriod || undefined}
        >
          {trialEndsAt && page !== "settings" && (
            <TrialNotice
              trialEndsAt={trialEndsAt}
              now={calendarToday}
            />
          )}
          {!demo && !trialEndsAt && (
            <BillingNotice
              paidUntil={subscription.paidUntil}
              blocksOn={subscription.blocksOn ?? null}
              monthlyFee={subscription.monthlyFee}
              periodMonths={subscription.periodMonths}
              now={calendarToday}
              support={support}
              email={user.name}
            />
          )}
          {receipt?.page === page && (
            <section className="sale-pdf-notice" aria-label="Comprovante da venda registrada">
              <div>
                <strong>Venda registrada · {receipt.quotation.client}</strong>
                <p>
                  O comprovante {documentNumber(receipt.quotation.number, receipt.quotation.date)} fica guardado em
                  Orçamentos.
                </p>
              </div>
              <button onClick={() => open({ type: "quotation", quotation: receipt.quotation })}>
                <FileText size={16} /> Abrir venda
              </button>
              <button disabled={pdfBusy} onClick={() => downloadQuotation(receipt.quotation)}>
                <Download size={16} /> {pdfBusy ? "Gerando PDF…" : "Baixar comprovante"}
              </button>
              <button className="icon-button" aria-label="Fechar aviso da venda" onClick={() => setReceipt(null)}>
                <X size={18} />
              </button>
            </section>
          )}
          {reminderAlerts.length > 0 && (
            <div className="reminder-notification" role="status">
              <Bell size={20} aria-hidden="true" />
              <div><strong>{reminderAlerts.length === 1 ? "Você tem 1 lembrete que precisa de atenção" : `Você tem ${reminderAlerts.length} lembretes que precisam de atenção`}</strong><p>Agendados para menos de 30 dias ou com a data já passada.</p></div>
              <button onClick={openCalendarAlerts}>Ver lembretes <ArrowRight size={16} /></button>
            </div>
          )}
          {demo && (
            <div className="demo-banner">
              <span>
                <strong>Modo demonstração</strong> · Dados fictícios. As
                alterações são descartadas ao recarregar.
              </span>
              <Link href="/login">
                Acessar minha conta <ArrowRight size={14} />
              </Link>
            </div>
          )}
          <div className="page-heading">
            <div>
              <h1>
                <span>{label}</span>
              </h1>
              <p>{subtitles[page]}</p>
            </div>
            <div className="heading-actions">
              {(actions[page] ?? []).map(([label, next], i, all) => (
                <button
                  key={label}
                  className={i === all.length - 1 ? "primary" : "secondary"}
                  onClick={() => open(next)}
                  disabled={saving}
                >
                  <Plus size={17} />
                  {label}
                </button>
              ))}
            </div>
          </div>
          {tips && !guide && !(page === "customers" && customer) && (
            <ScreenTip key={page} page={page} userId={user.id} onMore={() => review(page)} />
          )}
          {page === "overview" && (
            <Onboarding
              store={store}
              userId={user.id}
              busy={saving}
              onStep={startStep}
            />
          )}
          {["overview", "movements", "finance", "reports"].includes(page) && (
            <div className="period-bar">
              <div className="segmented" data-active={period}>
                {/* Indicador que desliza entre as opções em vez de piscar. */}
                <span className="segmented-thumb" aria-hidden="true" />
                <button
                  className={period === "week" ? "selected" : ""}
                  onClick={() => {
                    setPeriod("week");
                    setTablePage(0);
                  }}
                >
                  Semanal
                </button>
                <button
                  className={period === "month" ? "selected" : ""}
                  onClick={() => {
                    setPeriod("month");
                    setTablePage(0);
                  }}
                >
                  Mensal
                </button>
              </div>
              <div className="period-date">
                <CalendarDays size={15} />
                <label>
                  <span className="sr-only">
                    {period === "week"
                      ? "Data final da semana"
                      : "Mês do relatório"}
                  </span>
                  <input
                    type={period === "week" ? "date" : "month"}
                    value={period === "week" ? anchor : anchor.slice(0, 7)}
                    min={period === "week" ? "2000-01-07" : "2000-01"}
                    max={period === "week" ? today() : today().slice(0, 7)}
                    onChange={(e) => {
                      if (e.target.value && e.target.validity.valid) {
                        setAnchor(
                          period === "week"
                            ? e.target.value
                            : `${e.target.value}-01`,
                        );
                        setTablePage(0);
                      }
                    }}
                  />
                </label>
                <span>
                  {displayDate(from)} — {displayDate(to)}
                </span>
                {loadingPeriod && (
                  <span className="period-loading" role="status">
                    <RefreshCw size={13} className="spin" /> Carregando período…
                  </span>
                )}
              </div>
              {!demo && (
                <button
                  className="refresh-button"
                  disabled={saving || refreshing}
                  onClick={refresh}
                >
                  <RefreshCw size={14} className={refreshing ? "spin" : ""} />
                  Atualizar
                </button>
              )}
            </div>
          )}
          {page === "finance" && !store.legacy && (
            <div className="page-tabs">
              <Tabs
                tabs={[
                  ["result", "Resultado"],
                  ["in", "A receber"],
                  ["out", "A pagar"],
                  ...(store.settings.fixed ? [["fixed", "Despesas fixas"] as const] : []),
                ]}
                value={financeTab}
                onChange={setFinanceTab}
                label="Parte do financeiro"
              />
            </div>
          )}
          {page === "finance" && financeTab === "fixed" && <FixedPanel />}
          {page === "finance" && (financeTab === "in" || financeTab === "out") && (
            <BillsPanel key={financeTab} direction={financeTab} bills={view.bills} from={from} to={to} />
          )}
          {(page === "overview" ||
            (page === "finance" && financeTab === "result") ||
            page === "reports") && (
            <section className="metrics" aria-label="Indicadores do período">
              <Metric
                title="Custos e despesas"
                value={
                  <CountUp
                    value={stats.cogs + stats.expenses + stats.taxes + stats.losses}
                    format={money}
                  />
                }
                detail="Itens vendidos, despesas e impostos"
                icon={ArrowDownLeft}
                color="orange"
                trend={
                  <TrendLine
                    current={stats.cogs + stats.expenses + stats.taxes + stats.losses}
                    previous={before.cogs + before.expenses + before.taxes + before.losses}
                    label={previous.label}
                    upIsGood={false}
                  />
                }
              />
              <Metric
                title="Receita de vendas"
                value={<CountUp value={stats.revenue} format={money} />}
                detail={`${stats.salesCount} ${stats.salesCount === 1 ? "venda" : "vendas"} no período`}
                icon={CircleDollarSign}
                color="red"
                trend={
                  <TrendLine
                    current={stats.revenue}
                    previous={before.revenue}
                    label={previous.label}
                    upIsGood
                  />
                }
              />
              <Metric
                title="Resultado estimado"
                value={<CountUp value={stats.profit} format={money} />}
                detail={
                  !stats.revenue
                    ? "Sem vendas no período"
                    : stats.profit < 0
                      ? "Os custos passaram das vendas"
                      : `Sobram ${((stats.profit / stats.revenue) * 100).toFixed(1).replace(".", ",")}% do que você vendeu`
                }
                icon={TrendingUp}
                color={stats.profit < 0 ? "red" : "green"}
                highlight
                negative={stats.profit < 0}
                trend={
                  <TrendLine
                    current={stats.profit}
                    previous={before.profit}
                    label={previous.label}
                    upIsGood
                  />
                }
              />
              <Metric
                title={
                  page === "overview"
                    ? "Produtos em estoque"
                    : "Compras de estoque"
                }
                value={
                  page === "overview" ? (
                    <CountUp value={stockUnits} format={units} />
                  ) : (
                    <CountUp value={stats.purchases} format={money} />
                  )
                }
                detail={
                  page === "overview"
                    ? `${products.length} produtos · ${money(stockValue)} em custo`
                    : "Entradas de mercadorias no período"
                }
                icon={Boxes}
                color="blue"
                trend={
                  page === "overview" ? (
                    <span className="metric-trend muted">Saldo de hoje, sem comparação</span>
                  ) : (
                    <TrendLine
                      current={stats.purchases}
                      previous={before.purchases}
                      label={previous.label}
                    />
                  )
                }
              />
            </section>
          )}
          {page === "overview" && (
            <>
              <GoalPanel
                store={view}
                month={goalMonth}
                now={calendarToday}
                busy={saving}
                onEdit={() => setAmountDialog("goal")}
              />
              {ready && (
                <ValidityStrip
                  validities={store.validities}
                  onOpen={() => go("validity")}
                />
              )}
              <div className={`overview-grid ${sold ? "" : "single"}`}>
                {sold && <section className="panel chart-panel">
                  <PanelHeading
                    title="Evolução financeira"
                    subtitle="Receita e resultado ao longo do período"
                  />
                  <div className="chart-summary">
                    <strong>
                      <CountUp value={stats.revenue} format={money} />
                    </strong>
                    <span>em vendas no período</span>
                  </div>
                  <Chart store={view} from={from} to={to} />
                </section>}
                <section className="panel attention-panel">
                  <PanelHeading
                    title="Atenção ao estoque"
                    subtitle="Antecipe a próxima reposição"
                    extra={<span className="count-badge">{low.length}</span>}
                  />
                  {low.length ? (
                    <div className="attention-list">
                      {low.slice(0, 3).map((p) => (
                        <button key={p.id} onClick={() => open({ type: "purchase", product: p })}>
                          <Extinguisher type={p.type} />
                          <span>
                            <strong>{p.name}</strong>
                            <small>
                              {p.capacity} · mínimo {p.minimum} un.
                            </small>
                          </span>
                          <span className="low-count">
                            {p.stock}
                            <small>unidades</small>
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="stock-good">
                      <ShieldCheck size={35} />
                      <strong>Estoque em equilíbrio</strong>
                      <p>Nenhum produto abaixo do mínimo.</p>
                    </div>
                  )}
                  <button
                    className="attention-footer"
                    onClick={openLowStock}
                  >
                    Ver produtos para repor <ArrowRight size={15} />
                  </button>
                </section>
              </div>
              <Reveal>
              <section className="panel inventory-overview">
                <PanelHeading
                  title="Seu estoque"
                  subtitle="Os primeiros produtos da lista, com preço e quantidade"
                  extra={
                    <button
                      className="text-button"
                      onClick={() => {
                        setFilter("all");
                        go("stock");
                      }}
                    >
                      Ver todos <ArrowUpRight size={15} />
                    </button>
                  }
                />
                {productTable(products.slice(0, 5), true)}
              </section>
              </Reveal>
            </>
          )}
          {store.legacy && (page === "customers" || page === "orders") && (
            <ValidityUpgradeNotice what="O cadastro de clientes e de ordens de serviço" />
          )}
          {!store.legacy && page === "customers" && (
            <CustomersPage key={customer} selected={customer} onSelect={(id) => go("customers", id)} />
          )}
          {!store.legacy && page === "orders" && <OrdersPage />}
          {page === "quotations" && <QuotesPage total={quotationCount} />}
          {page === "validity" && !ready && <ValidityUpgradeNotice />}
          {page === "validity" && ready && (
            <ValidityPage
              key={calendarView}
              validities={store.validities}
              reminders={store.reminders}
              remindersReady={remindersReady}
              onSaveReminder={async (command, id) => void (await save(command, id))}
              now={calendarToday}
              demo={demo}
              busy={saving}
              onCreate={() => open({ type: "validity" })}
              onRenew={(validity) => open({ type: "renew", validity })}
              onDismiss={(validity) => open({ type: "dismiss", validity })}
              forecast={
                <RechargeForecast
                  validities={store.validities}
                  now={calendarToday}
                  price={store.settings.rechargePrice ?? 0}
                  busy={saving}
                  onEditPrice={() => setAmountDialog("recharge")}
                />
              }
            />
          )}
          {page === "stock" && (
            <>
              <section className="stock-summary">
                <div>
                  <Boxes />
                  <span>
                    Unidades disponíveis
                    <strong>
                      <CountUp value={stockUnits} format={integer} />
                    </strong>
                  </span>
                </div>
                <div>
                  <Wallet />
                  <span>
                    Valor do estoque a custo
                    <strong>
                      <CountUp value={stockValue} format={money} />
                    </strong>
                  </span>
                </div>
                <div>
                  <TriangleAlert />
                  <span>
                    Produtos para repor
                    <strong>
                      <CountUp value={low.length} format={integer} />{" "}
                      <small>de {products.length} {products.length === 1 ? "produto" : "produtos"}</small>
                    </strong>
                  </span>
                </div>
              </section>
              <section className="panel">
                {!store.legacy && (
                  <Tabs
                    tabs={[
                      ["products", `Produtos (${products.length})`],
                      ["services", `Serviços (${services.length})`],
                    ]}
                    value={stockTab}
                    onChange={(next) => {
                      setStockTab(next);
                      setFilter("all");
                      setTablePage(0);
                    }}
                    label="Produtos ou serviços"
                  />
                )}
                <div className="stock-toolbar">
                  <div className="search-field">
                    <Search size={17} />
                    <input
                      aria-label={stockTab === "services" ? "Buscar serviço" : "Buscar produto"}
                      placeholder="Buscar por nome, código ou tipo…"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setTablePage(0);
                      }}
                    />
                  </div>
                  <select
                    aria-label="Filtrar estoque"
                    value={filter}
                    onChange={(e) => {
                      setFilter(e.target.value);
                      setTablePage(0);
                    }}
                  >
                    <option value="all">
                      {stockTab === "services" ? "Todos os serviços" : "Todos os produtos"}
                    </option>
                    {stockTab === "products" && <option value="low">Estoque baixo</option>}
                    {Array.from(new Set((stockTab === "services" ? services : products).map((p) => p.type))).map(
                      (type) => (
                        <option key={type}>{type}</option>
                      ),
                    )}
                  </select>
                  <span className="muted">
                    {filteredProducts.length} {stockTab === "services" ? "serviços" : "produtos"}
                  </span>
                </div>
                {(stockTab === "services" ? serviceTable : productTable)(
                  filteredProducts.slice(tablePage * 10, tablePage * 10 + 10),
                )}
                <Pagination
                  count={filteredProducts.length}
                  page={tablePage}
                  setPage={setTablePage}
                />
              </section>
              <div className="info-line">
                <ShieldCheck size={16} />O custo de cada produto é calculado
                sozinho a cada compra. As vendas já feitas não mudam.
              </div>
            </>
          )}
          {page === "movements" && (
            <section className="panel">
              <PanelHeading
                title="Histórico de entradas e saídas"
                subtitle={`${movements.length} registros no período selecionado`}
              />
              <Tabs
                tabs={[
                  ["all", "Todas"],
                  ["sale", "Vendas"],
                  ["purchase", "Entradas"],
                  ...(store.legacy
                    ? []
                    : ([["return", "Devoluções"], ["adjustment", "Ajustes"]] as const)),
                ]}
                value={movementKind}
                label="Filtrar entradas e saídas"
                onChange={(value) => {
                  setMovementKind(value);
                  setTablePage(0);
                }}
              />
              {movements.length ? (
                <div className="table-scroll cards">
                  <table>
                    <thead>
                      <tr>
                        <th>Tipo</th>
                        <th>Produto</th>
                        <th>Cliente / fornecedor</th>
                        <th>Data</th>
                        <th>Quantidade</th>
                        <th>Total</th>
                        {!store.legacy && (
                          <th>
                            <span className="sr-only">Ações</span>
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {movements
                        .slice(tablePage * 10, tablePage * 10 + 10)
                        .map((m) => (
                          <tr key={m.id} className={m.cancelledAt ? "cancelled" : ""}>
                            <td className="cell-wide">
                              <span className={`movement-label ${m.kind}`}>
                                {m.kind === "sale" || m.kind === "loss" ? (
                                  <ArrowUpRight size={16} />
                                ) : (
                                  <ArrowDownLeft size={16} />
                                )}
                                {MOVEMENTS[m.kind]}
                              </span>
                            </td>
                            <td className="strong cell-title">{m.productName}</td>
                            <td data-label={m.kind === "purchase" ? "Fornecedor" : "Cliente"} className="cell-wide">
                              {m.party}
                              {m.cancelledAt && <span className="badge off">Cancelada</span>}
                            </td>
                            <td data-label="Data">{displayDate(m.date)}</td>
                            <td data-label="Quantidade">{m.quantity} un.</td>
                            <td data-label="Total" className="strong">
                              {money(m.quantity * (m.kind === "loss" || m.kind === "gain" ? m.unitCost : m.unitPrice))}
                            </td>
                            {!store.legacy && (
                              <td className="cell-actions">
                                <button
                                  className="text-button row-open"
                                  onClick={() => open({ type: "operation", operation: operationOf(m) })}
                                  aria-label={`Abrir ${MOVEMENTS[m.kind].toLowerCase()} de ${m.productName}, ${displayDate(m.date)}`}
                                >
                                  Abrir
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              ) : loadingPeriod ? (
                <p className="loading-line" role="status">Carregando período…</p>
              ) : (
                <Empty description="Nada entrou nem saiu neste período. Registre uma venda ou uma compra." />
              )}
              <Pagination
                count={movements.length}
                page={tablePage}
                setPage={setTablePage}
              />
            </section>
          )}
          {page === "finance" && financeTab === "result" && (
            <>
              <div className="finance-grid">
                <section className="panel">
                  <PanelHeading
                    title="Composição do resultado"
                    subtitle="Receitas menos custos, impostos e despesas"
                  />
                  <div className="statement">
                    <Statement
                      label="Receita de vendas"
                      value={stats.revenue}
                    />
                    <Statement
                      label="Custo dos itens vendidos"
                      value={-stats.cogs}
                    />
                    <Statement
                      label="Impostos estimados"
                      value={-stats.taxes}
                    />
                    <Statement
                      label="Despesas operacionais"
                      value={-stats.expenses}
                    />
                    {stats.losses !== 0 && (
                      <Statement label="Perdas de estoque" value={-stats.losses} />
                    )}
                    <Statement
                      label="Resultado estimado"
                      value={stats.profit}
                      total
                    />
                  </div>
                </section>
                <section className="panel">
                  <PanelHeading
                    title="Dinheiro que entrou e saiu"
                    subtitle={store.legacy ? "Considerando pagamentos à vista" : "Só o que já foi recebido ou pago no período"}
                  />
                  <div className="statement">
                    <Statement label="Recebido" value={stats.received} />
                    <Statement label="Pago" value={-stats.paid} />
                    <Statement label="Saldo do período" value={stats.cash} total />
                  </div>
                  <p className="panel-note">
                    {store.legacy
                      ? "Não representa saldo bancário. Compras entram no resultado conforme os produtos são vendidos."
                      : "Difere do resultado porque vendas a prazo só entram aqui quando o cliente paga, e as compras de estoque contam no dia do pagamento. Não é o saldo do banco."}
                  </p>
                </section>
              </div>
              <section className="panel">
                <PanelHeading
                  title="Despesas operacionais"
                  subtitle="Gastos do negócio fora das compras de estoque"
                  extra={
                    <button
                      className="text-button"
                      onClick={() => open({ type: "expense" })}
                    >
                      <Plus size={16} />
                      Nova despesa
                    </button>
                  }
                />
                {view.expenses.filter((e) => e.date >= from && e.date <= to)
                  .length ? (
                  <div className="table-scroll cards">
                    <table>
                      <thead>
                        <tr>
                          <th>Descrição</th>
                          <th>Data</th>
                          <th>Valor</th>
                          {!store.legacy && (
                            <th>
                              <span className="sr-only">Ações</span>
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {view.expenses
                          .filter((e) => e.date >= from && e.date <= to)
                          .slice()
                          .reverse()
                          .map((e) => (
                            <tr key={e.id} className={e.cancelledAt ? "cancelled" : ""}>
                              <td className="strong cell-title">
                                {e.description}
                                {e.cancelledAt && <span className="badge off">Cancelada</span>}
                              </td>
                              <td data-label="Data">{displayDate(e.date)}</td>
                              <td data-label="Valor" className="strong">{money(e.amount)}</td>
                              {!store.legacy && (
                                <td className="cell-actions">
                                  {!e.cancelledAt && (
                                    <button
                                      className="text-button"
                                      onClick={() =>
                                        open({ type: "cancel", operation: e.id, what: `a despesa ${e.description}, de ${money(e.amount)}` })
                                      }
                                      aria-label={`Cancelar despesa ${e.description}`}
                                    >
                                      Cancelar despesa
                                    </button>
                                  )}
                                </td>
                              )}
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                ) : loadingPeriod ? (
                  <p className="loading-line" role="status">Carregando período…</p>
                ) : (
                  <Empty
                    title="Nenhuma despesa neste período"
                    description="Registre gastos como aluguel, transporte e materiais."
                  />
                )}
              </section>
            </>
          )}
          {page === "reports" && (
            <section className="panel report">
              <PanelHeading
                title={`Relatório ${period === "week" ? "semanal" : "mensal"}`}
                subtitle={`${displayDate(from)} a ${displayDate(to)}${demo ? " · DEMONSTRAÇÃO" : ""}`}
                extra={
                  <div className="heading-actions">
                      <button onClick={() => window.print()}>
                      <Printer size={16} />
                      Imprimir / PDF
                    </button>
                  </div>
                }
              />
              <div className="report-brand">
                {store.company?.name || "EXTINPRO"} · RELATÓRIO FINANCEIRO
              </div>
              <div className="volume-band">
                <div>
                  <span>Extintores vendidos</span>
                  <strong>
                    <CountUp value={stats.unitsSold} format={integer} />
                    <small>un.</small>
                  </strong>
                  <small>
                    em {stats.salesCount}{" "}
                    {stats.salesCount === 1 ? "venda" : "vendas"}
                    {stats.servicesSold > 0 && ` · mais ${stats.servicesSold} ${stats.servicesSold === 1 ? "serviço" : "serviços"}`}
                  </small>
                </div>
                <div>
                  <span>Extintores comprados</span>
                  <strong>
                    <CountUp value={stats.unitsBought} format={integer} />
                    <small>un.</small>
                  </strong>
                  <small>
                    em {stats.purchasesCount}{" "}
                    {stats.purchasesCount === 1 ? "entrada" : "entradas"}
                  </small>
                </div>
                <div>
                  <span>Variação do estoque</span>
                  <strong
                    className={
                      stats.stockChange < 0
                        ? "negative"
                        : "positive"
                    }
                  >
                    <CountUp
                      value={stats.stockChange}
                      format={signed}
                    />
                    <small>un.</small>
                  </strong>
                  <small>compras, vendas, devoluções e ajustes</small>
                </div>
              </div>
              <Chart store={view} from={from} to={to} />
              <div className="report-totals">
                <Statement label="Receita" value={stats.revenue} />
                <Statement
                  label="Custo dos itens vendidos"
                  value={-stats.cogs}
                />
                <Statement label="Impostos estimados" value={-stats.taxes} />
                <Statement label="Despesas" value={-stats.expenses} />
                {stats.losses !== 0 && (
                  <Statement label="Perdas de estoque" value={-stats.losses} />
                )}
                <Statement
                  label="Resultado estimado"
                  value={stats.profit}
                  total
                />
              </div>
              <div className="table-scroll cards">
                <table>
                  <thead>
                    <tr>
                      <th>Produto ou serviço</th>
                      <th>Un. vendidas</th>
                      <th>Un. compradas</th>
                      <th>Receita</th>
                      <th>Custo dos itens</th>
                      <th>Impostos</th>
                      <th>Sobra após impostos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {store.products.map((p) => {
                      const bought = stats.restocks
                        .filter((m) => m.productId === p.id)
                        .reduce((a, m) => a + m.quantity, 0);
                      const sales = stats.sales.filter((s) => s.productId === p.id);
                      const returns = stats.returns.filter((s) => s.productId === p.id);
                      // O produto entra no relatório se teve qualquer
                      // movimentação no período, comprada ou vendida.
                      if (!sales.length && !returns.length && !bought) return null;
                      const net = (get: (m: Movement) => number) =>
                        sales.reduce((a, s) => a + get(s), 0) - returns.reduce((a, s) => a + get(s), 0);
                      const qty = net((s) => s.quantity),
                        revenue = net((s) => s.quantity * s.unitPrice),
                        cost = net((s) => s.quantity * s.unitCost),
                        tax = net((s) => Math.round((s.quantity * s.unitPrice * s.tax) / 100));
                      return (
                        <tr key={p.id}>
                          <td className="strong cell-title">
                            {itemName(p)}
                          </td>
                          <td data-label="Un. vendidas" className="units-cell">{qty}</td>
                          <td data-label="Un. compradas" className="units-cell">{p.service ? "—" : bought}</td>
                          <td data-label="Receita">{money(revenue)}</td>
                          <td data-label="Custo dos itens">{money(cost)}</td>
                          <td data-label="Impostos">{money(tax)}</td>
                          <td
                            data-label="Sobra após impostos"
                            className={
                              revenue - cost - tax < 0 ? "negative" : "positive"
                            }
                          >
                            {money(revenue - cost - tax)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td className="strong cell-title">Total do período</td>
                      <td data-label="Un. vendidas" className="units-cell">{stats.unitsSold + stats.servicesSold}</td>
                      <td data-label="Un. compradas" className="units-cell">{stats.unitsBought}</td>
                      <td data-label="Receita">{money(stats.revenue)}</td>
                      <td data-label="Custo dos itens">{money(stats.cogs)}</td>
                      <td data-label="Impostos">{money(stats.taxes)}</td>
                      <td
                        data-label="Sobra após impostos"
                        className={
                          stats.revenue - stats.cogs - stats.taxes < 0
                            ? "negative"
                            : "positive"
                        }
                      >
                        {money(stats.revenue - stats.cogs - stats.taxes)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              {!loadingPeriod && !stats.sales.length && !stats.restocks.length && (
                <Empty
                  title="Nenhuma venda ou compra no período"
                  description="Selecione outra semana ou mês para consultar o histórico."
                />
              )}
              <p className="panel-note">
                Como calculamos o resultado estimado: vendas, já sem as devoluções, menos o custo do que foi
                vendido, os impostos informados, as despesas da loja e as perdas de estoque. Só entra o que
                foi registrado no sistema. A sobra de cada produto não desconta as despesas da loja.
              </p>
            </section>
          )}
          {page === "settings" && (
            <div className="settings-grid">
              {!demo && (
                <SubscriptionPanel
                  subscription={subscription}
                  support={support}
                  email={user.name}
                  now={calendarToday}
                />
              )}
              <section className="panel company-panel">
                <PanelHeading title="Sua empresa" subtitle="Dados exclusivos desta conta" />
                <CompanyForm company={store.company} saving={saving || refreshing} onSave={async (command, id) => void (await save(command, id))} />
              </section>
              <section className="panel">
                <PanelHeading
                  title="Sua conta"
                  subtitle="O e-mail que você usa para entrar"
                />
                <div className="settings-body">
                  <h3>{store.company?.name || "Sua empresa"}</h3>
                  <p className="account-email">{demo ? "Demonstração" : user.name}</p>
                  <button onClick={logout} disabled={saving}>
                    <LogOut size={16} />
                    Sair da conta
                  </button>
                </div>
              </section>
              <section className="panel">
                <PanelHeading
                  title="Cópia dos seus dados"
                  subtitle="Para guardar com você, sempre que quiser"
                />
                <div className="settings-body">
                  <p>
                    Baixa um arquivo com clientes, produtos, vendas, contas, orçamentos e ordens. Guarde em um lugar
                    seguro: ele serve como cópia de segurança e quem cuida do sistema consegue abrir.
                  </p>
                  <button
                    className="primary"
                    onClick={exportData}
                    disabled={saving || !!exporting}
                  >
                    <Download size={16} />
                    {exporting ? `Preparando ${exporting} meses…` : "Baixar cópia dos dados"}
                  </button>
                </div>
              </section>
            </div>
          )}
          <footer className="page-footer">
            <span>
              ExtinPro <i /> Feito para simplificar sua gestão.
            </span>
            <span className="footer-links">
              {help && (
                <a href={help} target="_blank" rel="noopener noreferrer">
                  Ajuda no WhatsApp
                </a>
              )}
              <Link href="/privacidade">Privacidade</Link>
              <Link href="/termos">Termos de uso</Link>
            </span>
          </footer>
        </main>
      </div>
      {dialog && <div key={dialogKey(dialog)}>{dialogs(dialog)}</div>}
      {guide && <Tutorial
          first={guide === "first"}
          from={guideFrom.current}
          onPage={show}
          onClose={closeGuide}
        />}
      {amountDialog === "goal" && (
        <AmountDialog
          title="Meta de vendas"
          subtitle={`A partir de ${monthName(goalMonth)} de ${goalMonth.slice(0, 4)}`}
          label="Meta do mês (R$)"
          hint={`Vale para ${monthName(goalMonth)} e para os meses seguintes, até você definir outra. Os meses anteriores mantêm a meta que tinham.`}
          initial={goalFor(store.settings, goalMonth)}
          saving={saving}
          command={(amount) => ({ kind: "goal", month: goalMonth, amount })}
          onSave={async (command, id) => void (await save(command, id))}
          close={() => setAmountDialog(null)}
          removeLabel="Remover meta"
        />
      )}
      {amountDialog === "recharge" && (
        <AmountDialog
          title="Valor da recarga"
          subtitle="Média cobrada por extintor"
          label="Valor médio da recarga (R$)"
          hint="Usado para estimar o potencial da previsão de recargas. Use a média do que você cobra por extintor; os preços reais continuam nas vendas."
          initial={store.settings.rechargePrice ?? 0}
          saving={saving}
          command={(amount) => ({ kind: "recharge_price", amount })}
          onSave={async (command, id) => void (await save(command, id))}
          close={() => setAmountDialog(null)}
        />
      )}
      {notice && (
        <div
          role={notice.error ? "alert" : "status"}
          className={`toast ${notice.error ? "error" : ""}`}
        >
          {notice.error ? <TriangleAlert size={18} /> : <Check size={18} />}
          <span>{notice.message}</span>
          <button
            className="icon-button"
            aria-label="Fechar aviso"
            onClick={() => setNotice(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
    </ShopProvider>
  );
  function dialogs(d: Dialog): ReactNode {
    switch (d.type) {
      case "product": return <ProductForm product={d.product} service={d.service} />;
      case "purchase": return <PurchaseForm product={d.product} />;
      case "archive": return <ArchiveForm product={d.product!} />;
      case "adjust": return <AdjustDialog product={d.product} />;
      case "expense": return <ExpenseForm />;
      case "validity": return <ValidityForm />;
      case "renew": return <RenewForm validity={d.validity} />;
      case "dismiss": return <DismissForm validity={d.validity} />;
      case "sale": return <SaleForm kind="sale" customer={d.customer} validity={d.validity} />;
      case "quote": return <SaleForm kind="quote" quotation={d.quotation} copy={d.copy} customer={d.customer} />;
      case "quotation": return <QuotationDialog quotation={d.quotation} />;
      case "sell": return <SellDialog quotation={d.quotation} />;
      case "operation": return <OperationDialog operation={d.operation} />;
      case "return": return <ReturnDialog operation={d.operation} />;
      case "cancel": return <CancelDialog operation={d.operation} what={d.what} />;
      case "customer": return <CustomerDialog customer={d.customer} />;
      case "customer-archive": return <CustomerArchiveDialog customer={d.customer} onDone={() => go("customers")} />;
      case "unit": return <UnitDialog customer={d.customer} unit={d.unit} />;
      case "unit-archive": return <UnitArchiveDialog unit={d.unit} />;
      case "order": return <OrderForm order={d.order} quotation={d.quotation} customer={d.customer} />;
      case "order-detail": return <OrderDialog order={d.order} />;
      case "finish": return <FinishDialog order={d.order} />;
      case "receivable": return <ReceivableDialog customer={d.customer} />;
      case "pay": return <PayDialog bill={d.bill} />;
      case "due": return <DueDialog bill={d.bill} />;
      case "fixed": return <FixedForm fixed={d.fixed} />;
      case "fixed-remove": return <FixedRemoveForm fixed={d.fixed} />;
    }
  }
}
// Trocar de janela recomeça os campos; salvar com a mesma aberta, não.
const dialogKey = (d: Dialog) =>
  [d.type, "order" in d && d.order?.status, "copy" in d && d.copy].join(":");
function Statement({
  label,
  value,
  total = false,
}: {
  label: string;
  value: number;
  total?: boolean;
}) {
  return (
    <div className={`statement-row ${total ? "total" : ""}`}>
      <span>{label}</span>
      <strong className={total ? (value < 0 ? "negative" : "positive") : ""}>
        {money(value)}
      </strong>
    </div>
  );
}
