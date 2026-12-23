"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import type {
  Bill,
  Command,
  Customer,
  FixedExpense,
  Order,
  Product,
  Quotation,
  Store,
  Unit,
  Validity,
} from "@/lib/domain";
import {
  PAGE_SIZE,
  customerCard,
  operationCard,
  searchStore,
  type CustomerCard,
  type ListKind,
  type Listing,
  type OperationCard,
} from "@/lib/search";

// Janelas do sistema. Uma de cada vez: abrir outra substitui a atual.
export type Dialog =
  | { type: "product"; product?: Product; service?: boolean }
  | { type: "purchase" | "archive" | "adjust"; product?: Product }
  | { type: "expense" | "validity" }
  | { type: "renew" | "dismiss"; validity: Validity }
  | { type: "sale"; customer?: Customer; validity?: Validity }
  | { type: "quote"; quotation?: Quotation; copy?: boolean; customer?: Customer }
  | { type: "quotation" | "sell"; quotation: Quotation }
  | { type: "operation" | "return"; operation: string }
  | { type: "cancel"; operation: string; what: string }
  | { type: "customer"; customer?: Customer }
  | { type: "customer-archive"; customer: Customer }
  | { type: "unit"; customer: Pick<Customer, "id" | "name">; unit?: Unit }
  | { type: "unit-archive"; unit: Unit }
  | { type: "order"; order?: Order; quotation?: Quotation; customer?: Customer }
  | { type: "order-detail" | "finish"; order: Order }
  | { type: "receivable"; customer?: Customer }
  | { type: "fixed"; fixed?: FixedExpense }
  | { type: "fixed-remove"; fixed: FixedExpense }
  | { type: "pay" | "due"; bill: Bill };

// Documentos que a operação gravou, para baixar o PDF.
export type Saved = { quotation: Quotation | null; order: Order | null };
export type Shop = {
  store: Store;
  demo: boolean;
  // Data de hoje, atualizada com a tela aberta.
  now: string;
  busy: boolean;
  save: (command: Command, requestId: string) => Promise<Saved>;
  open: (dialog: Dialog) => void;
  close: () => void;
  openCustomer: (id: string) => void;
  downloadQuotation: (quotation: Quotation) => void;
  downloadOrder: (order: Order) => void;
  pdfBusy: boolean;
  fail: (error: unknown) => void;
};
const ShopContext = createContext<Shop | null>(null);
export const ShopProvider = ShopContext.Provider;
export function useShop() {
  const shop = useContext(ShopContext);
  if (!shop) throw new Error("useShop fora do painel.");
  return shop;
}

// Envio de uma janela: trava o segundo clique, mostra o erro sem perder os
// campos e repete com o mesmo identificador, para nada ser gravado em dobro.
export function useSubmit(after?: (saved: Saved) => void) {
  const { save, close } = useShop();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const retry = useRef<{ payload: string; id: string } | null>(null);
  const lock = useRef(false);
  async function submit(command: Command) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const payload = JSON.stringify(command);
    if (retry.current?.payload !== payload)
      retry.current = { payload, id: crypto.randomUUID() };
    try {
      const saved = await save(command, retry.current.id);
      close();
      after?.(saved);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Falha na conexão. Seus campos foram mantidos. Tente novamente.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, setError, submit };
}

// Consulta ao servidor, refeita a cada gravação. Na demonstração a resposta sai
// dos dados da tela. Enquanto a próxima chega, a anterior continua visível.
function useRemote<T>(query: string | null, local: () => T | null, delay = 0) {
  const { store, demo, fail } = useShop();
  const [answer, setAnswer] = useState<{ key: string; data: T } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // Sem janela de dados, a tela já recebeu tudo.
  const here = demo || !store.since;
  const key = `${query}|${store.version}`;
  const failure = useRef(fail);
  failure.current = fail;
  useEffect(() => {
    if (here || query === null) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/store?${query}`, { cache: "no-store", signal: controller.signal })
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) {
            if (data.suspended) window.location.assign("/app");
            throw new Error(data.error);
          }
          setAnswer({ key, data });
          setFailed(null);
        })
        .catch((e) => {
          if (controller.signal.aborted) return;
          setFailed(key);
          failure.current(e);
        });
    }, delay);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [here, query, key, delay]);
  if (query === null) return { data: null, loading: false, failed: false };
  if (here) {
    const data = local();
    return { data, loading: false, failed: data === null };
  }
  return {
    data: answer?.data ?? null,
    loading: answer?.key !== key && failed !== key,
    failed: failed === key,
  };
}

export function useList<K extends ListKind>(
  kind: K,
  search: string,
  filter: string,
  page: number,
): Listing<K> & { loading: boolean } {
  const { store } = useShop();
  const query = new URLSearchParams({ list: kind, q: search.trim(), filter, page: String(page) });
  const { data, loading } = useRemote<Listing<K>>(
    query.toString(),
    () => searchStore(store, kind, search, filter, page, PAGE_SIZE),
    250,
  );
  return { total: data?.total ?? 0, items: data?.items ?? [], loading };
}
export function useCustomer(id: string | null) {
  const { store } = useShop();
  const result = useRemote<CustomerCard>(id && `customer=${id}`, () =>
    store.customers.some((c) => c.id === id) ? customerCard(store, id!) : null,
  );
  // A ficha anterior não serve para outro cliente.
  return result.data?.customer.id === id ? result : { ...result, data: null };
}
export function useOperation(id: string) {
  const { store } = useShop();
  return useRemote<OperationCard>(`operation=${id}`, () => operationCard(store, id));
}
