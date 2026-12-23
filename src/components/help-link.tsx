import { MessageCircle } from "lucide-react";
import { supportLink } from "@/lib/admin";

// Contato pelo WhatsApp (SUPPORT_WHATSAPP). Sem número configurado, não aparece.
export default function HelpLink({
  support,
  message = "Olá! Tenho uma dúvida sobre o ExtinPro.",
  children = "Tirar dúvida no WhatsApp",
  className = "button full",
}: {
  support: string | null;
  message?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  if (!support) return null;
  return (
    <a className={className} href={supportLink(support, message)} target="_blank" rel="noopener noreferrer">
      <MessageCircle size={18} /> {children}
    </a>
  );
}
