import { publicPage } from "@/lib/site";
import Legal from "@/components/legal";
import { supportNumber } from "@/lib/admin";
export const metadata = publicPage(
  "/privacidade",
  "ExtinPro · Política de privacidade",
  "Quais informações o ExtinPro guarda, para que servem e quem pode ver.",
);
export default function Page() {
  return (
    <Legal
      title="Política de privacidade"
      lead="Quais informações o ExtinPro guarda, para que servem e quem pode ver."
      updated="23 de dezembro de 2026"
      support={supportNumber(process.env.SUPPORT_WHATSAPP)}
    >
      <h2>O que guardamos</h2>
      <ul>
        <li>
          <strong>Da sua conta:</strong> e-mail e senha. A senha é guardada embaralhada: ninguém consegue ler, nem nós.
        </li>
        <li>
          <strong>Da sua empresa:</strong> nome, CNPJ e telefone, pedidos no cadastro. Endereço, responsável e e-mail da
          empresa, se você preencher.
        </li>
        <li>
          <strong>Do seu dia a dia:</strong> o que você registra no sistema, como produtos, vendas, contas, orçamentos,
          ordens de serviço e os dados dos seus clientes.
        </li>
      </ul>
      <h2>Para que usamos</h2>
      <ul>
        <li>Para o sistema funcionar: mostrar seus registros, fazer as contas e gerar os documentos em PDF.</li>
        <li>Para falar com você sobre a sua conta, o teste grátis e a assinatura.</li>
        <li>O CNPJ também serve para liberar um teste grátis por empresa.</li>
      </ul>
      <p>O site não mostra propaganda e não usa ferramentas de rastreamento.</p>
      <h2>Quem pode ver</h2>
      <ul>
        <li>Cada conta só enxerga os próprios registros. Uma loja não vê os dados de outra.</li>
        <li>
          O painel de quem administra o ExtinPro mostra o cadastro da empresa, a situação da assinatura e a quantidade
          de registros. Ele não mostra os valores das suas vendas nem os seus clientes.
        </li>
        <li>
          Os dados ficam em serviços contratados para isso: o Supabase guarda o banco de dados e a Vercel hospeda o
          site.
        </li>
        <li>
          Quando você toca em um botão do WhatsApp, a conversa abre no aplicativo com a mensagem escrita. Só é enviada
          se você confirmar.
        </li>
      </ul>
      <h2>No seu aparelho</h2>
      <p>
        O navegador guarda um cookie para manter você conectado e pequenas anotações, como quais dicas você já leu. Ao
        sair da conta, a conexão é encerrada.
      </p>
      <h2>Por quanto tempo</h2>
      <p>
        Os registros continuam guardados mesmo quando o teste ou a assinatura termina, para você voltar de onde parou. Em
        Configurações, você baixa uma cópia quando quiser.
      </p>
      <h2>Seus direitos</h2>
      <p>
        Pela Lei Geral de Proteção de Dados (LGPD), você pode pedir para ver, corrigir ou excluir os seus dados. Sobre os
        dados dos seus clientes, quem decide é a sua loja: você os cadastra, corrige e responde por eles.
      </p>
    </Legal>
  );
}
