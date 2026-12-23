"use client";
import { useRef, useState, type FormEvent } from "react";
import { companySchema, QUOTATION_COMPANY, type Company, type Command } from "@/lib/domain";
import CompanyFields, { readCompany } from "./company-fields";
import { fieldErrors, useFieldErrors } from "./form-field";

const MESSAGES: Record<string, string> = {
  name: "Informe o nome da empresa.",
  email: "Confira o e-mail. Ele precisa ter @ e o final, como loja@empresa.com.br.",
  phone: "Confira o telefone. Use só números, com o DDD.",
};

export default function CompanyForm({ company, saving, onSave }: {
  company: Company | null;
  saving: boolean;
  onSave: (command: Command, requestId: string) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const { errors, show, clear, reset } = useFieldErrors();
  const pending = useRef<{ payload: string; id: string } | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError("");
    const parsed = companySchema.safeParse(readCompany(new FormData(event.currentTarget)));
    if (!parsed.success)
      return show(fieldErrors(parsed.error, (path) => MESSAGES[path] ?? "Confira este campo."), event.currentTarget);
    reset();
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
    <form
      className="company-form settings-body"
      onSubmit={submit}
      onInput={(e) => {
        const { name } = e.target as HTMLInputElement;
        clear(name === "companyEmail" ? "email" : name === "cityName" ? "city" : name);
      }}
      noValidate
    >
      <p>Estes dados saem nos seus orçamentos, comprovantes e ordens de serviço. Os documentos já emitidos não mudam.</p>
      <fieldset disabled={saving}>
        <CompanyFields company={company ?? QUOTATION_COMPANY} errors={errors} />
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary" type="submit">{saving ? "Salvando…" : "Salvar dados da empresa"}</button>
      </fieldset>
    </form>
  );
}
