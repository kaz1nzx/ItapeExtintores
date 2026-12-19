"use client";
import { useRef, useState, type FormEvent } from "react";
import { companySchema, QUOTATION_COMPANY, type Company, type Command } from "@/lib/domain";
import CompanyFields, { readCompany } from "./company-fields";

export default function CompanyForm({ company, saving, onSave }: {
  company: Company | null;
  saving: boolean;
  onSave: (command: Command, requestId: string) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const pending = useRef<{ payload: string; id: string } | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");
    const parsed = companySchema.safeParse(readCompany(new FormData(event.currentTarget)));
    if (!parsed.success) {
      setError("Confira o nome da empresa, o e-mail e os demais campos.");
      return;
    }
    const command = { kind: "company" as const, company: parsed.data };
    const payload = JSON.stringify(command);
    if (pending.current?.payload !== payload) pending.current = { payload, id: crypto.randomUUID() };
    try {
      await onSave(command, pending.current.id);
      pending.current = null;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar a empresa.");
    }
  }
  return (
    <form className="company-form settings-body" onSubmit={submit}>
      <p>Esses dados identificam sua empresa no painel e nos novos orçamentos. Documentos já emitidos mantêm as informações da emissão.</p>
      <fieldset disabled={saving}>
        <CompanyFields company={company ?? QUOTATION_COMPANY} />
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary" type="submit">{saving ? "Salvando…" : "Salvar dados da empresa"}</button>
      </fieldset>
    </form>
  );
}
