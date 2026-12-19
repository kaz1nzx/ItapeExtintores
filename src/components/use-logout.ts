"use client";
import { useState } from "react";

// Sair nas telas sem painel (acesso suspenso e assinatura).
export function useLogout() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
      if (!r.ok) throw new Error();
      window.location.assign("/login");
    } catch {
      setError("Não foi possível sair. Verifique a conexão e tente novamente.");
      setBusy(false);
    }
  }
  return { busy, error, logout };
}
