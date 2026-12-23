"use client";
import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import type { ZodError } from "zod";

// Campo com o aviso logo abaixo dele. O leitor de tela lê o aviso junto.
export function Field({
  label,
  error,
  note,
  optional = false,
  ...input
}: {
  label: ReactNode;
  error?: string;
  note?: ReactNode;
  optional?: boolean;
} & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <label className={error ? "has-error" : undefined}>
      {label} {optional && <span className="optional">(opcional)</span>}
      <input {...input} aria-invalid={!!error || undefined} aria-describedby={error || note ? id : undefined} />
      <FieldNote id={id} error={error} note={note} />
    </label>
  );
}
export function FieldNote({ id, error, note }: { id: string; error?: string; note?: ReactNode }) {
  if (error)
    return (
      <span className="field-error" id={id}>
        {error}
      </span>
    );
  return note ? (
    <span className="field-note" id={id}>
      {note}
    </span>
  ) : null;
}

export type FieldErrors = Record<string, string>;
// Uma mensagem por campo, com o nome do campo na tela.
export function fieldErrors(error: ZodError, message: (path: string, text: string) => string) {
  const list: FieldErrors = {};
  for (const issue of error.issues) {
    const name = String(issue.path.at(-1) ?? "");
    list[name] ??= message(issue.path.join("."), issue.message);
  }
  return list;
}
// Mostra todos os avisos de uma vez, leva a pessoa ao primeiro e apaga cada um
// assim que ela mexe no campo.
export function useFieldErrors() {
  const [errors, setErrors] = useState<FieldErrors>({});
  function show(next: FieldErrors, form: HTMLFormElement) {
    setErrors(next);
    window.requestAnimationFrame(() => {
      const field = form.querySelector<HTMLElement>('[aria-invalid="true"]');
      field?.focus({ preventScroll: true });
      field?.closest("label")?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }
  function clear(name: string) {
    setErrors((now) => {
      if (!now[name]) return now;
      const { [name]: _, ...rest } = now;
      return rest;
    });
  }
  return { errors, show, clear, reset: () => setErrors({}) };
}
