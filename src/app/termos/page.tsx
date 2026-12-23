import { publicPage } from "@/lib/site";
import Legal from "@/components/legal";
import { supportNumber } from "@/lib/admin";
import { currentPlan } from "@/lib/supabase";
import { daysText } from "@/lib/signup";
export const metadata = publicPage("/termos", "ExtinPro · Termos de uso", "As regras para usar o ExtinPro, em palavras simples.");
export default async function Page() {
  const { trialDays } = await currentPlan();
  return (
    <Legal
      title="Termos de uso"
      lead="As regras para usar o ExtinPro, em palavras simples."
      updated="23 de dezembro de 2026"
      support={supportNumber(process.env.SUPPORT_WHATSAPP)}
    >
      <h2>O que é o ExtinPro</h2>
      <p>
        Um sistema na internet para lojas de extintores controlarem estoque, vendas, orçamentos, ordens de serviço,
        validades e contas.
      </p>
      <h2>Sua conta</h2>
      <ul>
        <li>Use dados verdadeiros da sua empresa e um e-mail que você acessa.</li>
        <li>Não passe a sua senha para outras pessoas. O que for feito com ela conta como feito por você.</li>
      </ul>
      <h2>Teste e assinatura</h2>
      <ul>
        {trialDays > 0 && (
          <li>O teste grátis dura {daysText(trialDays)}, com tudo liberado, uma vez por CNPJ. Não pedimos cartão.</li>
        )}
        <li>Os preços ficam na página de planos. O pagamento é por Pix, combinado pelo WhatsApp, e não há cobrança automática.</li>
        <li>
          Sem pagamento, o acesso pausa. Seus registros continuam guardados e voltam quando a assinatura for
          regularizada.
        </li>
      </ul>
      <h2>O que o sistema não faz</h2>
      <ul>
        <li>Os PDFs de orçamento, venda e ordem de serviço não são nota fiscal.</li>
        <li>
          Impostos e resultado são estimativas, feitas com o que você digitou. Para decisões fiscais, consulte o seu
          contador.
        </li>
        <li>
          Os avisos de validade ajudam a lembrar, mas não substituem a inspeção nem as normas que a sua loja precisa
          seguir.
        </li>
      </ul>
      <h2>Seus registros</h2>
      <p>
        O que você cadastra é seu. Confira os dados antes de enviar um documento ao cliente e baixe uma cópia de tempos em
        tempos, em Configurações.
      </p>
      <h2>Mudanças</h2>
      <p>Se estes termos mudarem, a data no fim desta página muda junto.</p>
    </Legal>
  );
}
