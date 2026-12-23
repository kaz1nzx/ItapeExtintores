import type { Page } from "./pages";

// Texto do tutorial de navegação. Cada parte abre a tela de que fala. O começo
// de cada tela também vira a dica da primeira visita (screen-tip). Mudou um
// botão ou campo do sistema? Mude aqui também.
type Item = readonly [name: string, text: string];
export type TutorialStep = {
  page: Page;
  title: string;
  // Para que serve a tela, em uma ou duas frases.
  text: string;
  groups: { title: string; items: Item[] }[];
  // O erro mais comum naquela tela.
  care?: string;
};

// Primeira vez no sistema: só o que é preciso para começar.
export const TUTORIAL_START: TutorialStep[] = [
  {
    page: "overview",
    title: "Bem-vindo ao ExtinPro",
    text: "Aqui você cuida do estoque, das vendas e avisa o cliente na hora da recarga. São só três partes.",
    groups: [
      {
        title: "Onde fica cada coisa",
        items: [
          ["Menu", "Leva a todas as telas. No celular, toque em Menu, no alto à esquerda."],
          ["Botão vermelho", "É a ação principal de cada tela, como Nova venda ou Novo produto."],
        ],
      },
    ],
  },
  {
    page: "overview",
    title: "Por onde começar",
    text: "Siga o quadro Primeiros passos, na Visão geral. Ele leva você a cada um destes.",
    groups: [
      {
        title: "A ordem certa",
        items: [
          ["1. Produtos", "Cadastre o que você vende, com o preço."],
          ["2. Entrada de estoque", "Informe quantos você tem hoje. Sem isso, a venda não é aceita."],
          ["3. Primeira venda", "O estoque baixa e o comprovante em PDF sai sozinho."],
        ],
      },
    ],
  },
  {
    page: "overview",
    title: "Se tiver dúvida",
    text: "Cada tela mostra uma dica curta na primeira vez que você abre.",
    groups: [
      {
        title: "Onde pedir ajuda",
        items: [
          ["Tutorial", "No fim do menu. Explica cada tela, botão por botão, quando você quiser."],
          ["Errou um registro?", "Vendas e compras podem ser canceladas em Entradas e saídas. Tudo volta como estava."],
        ],
      },
    ],
  },
];

// Guia completo, na ordem do menu.
export const TUTORIAL: TutorialStep[] = [
  {
    page: "overview",
    title: "Bem-vindo ao ExtinPro",
    text: "Este guia mostra onde colocar cada informação e o que cada botão faz. Escolha o assunto no alto ou siga na ordem.",
    groups: [
      {
        title: "Como se localizar",
        items: [
          ["Menu", "Fica à esquerda e leva a todas as telas. No celular, toque em Menu, no alto da tela."],
          ["Botões do topo", "Cada tela tem seus botões de cadastro à direita do título. O vermelho é o mais usado."],
          ["Repor e Avisos", "Aparecem no alto quando há algo a fazer. Repor mostra produtos acabando; Avisos, extintores a vencer e lembretes."],
        ],
      },
    ],
  },
  {
    page: "settings",
    title: "Configurações: sua empresa",
    text: "Estes dados saem nos seus orçamentos e nas ordens de serviço.",
    groups: [
      {
        title: "O que preencher",
        items: [
          ["Sua empresa", "Nome, CNPJ, endereço, telefone e e-mail. Confira tudo e toque em Salvar dados da empresa."],
        ],
      },
    ],
    care: "Os documentos já emitidos guardam os dados antigos. Corrija a empresa antes de enviar o primeiro orçamento.",
  },
  {
    page: "stock",
    title: "Estoque: produtos e serviços",
    text: "Tudo o que você vende precisa estar cadastrado aqui antes da primeira venda.",
    groups: [
      {
        title: "O que preencher",
        items: [
          ["Novo produto", "Para o que tem quantidade, como extintores, placas e suportes. Informe o nome, o tamanho, quanto você paga e o preço de venda."],
          ["Avisar quando restarem", "É o estoque mínimo. Quando a quantidade chega nesse número, o sistema avisa que é hora de repor."],
          ["Aba Serviços → Novo serviço", "Para recarga, manutenção, teste e visita. Serviço não tem quantidade."],
          ["Avisar o cliente depois de (meses)", "Quando o cliente deve voltar. Use 12 para recarga e 0 para não avisar."],
        ],
      },
      {
        title: "O que cada botão faz",
        items: [
          ["Entrada de estoque ou Dar entrada", "Registra a compra do fornecedor: soma as quantidades e atualiza o custo."],
          ["Ajustar estoque", "Junto de cada produto. Corrige a contagem ou dá baixa em perda, avaria e uso da loja."],
        ],
      },
    ],
    care: "O produto começa com estoque zero. Registre uma Entrada de estoque, senão a venda não é aceita.",
  },
  {
    page: "customers",
    title: "Clientes",
    text: "A ficha de cada cliente, com o que ele comprou, o que deve e os extintores que tem.",
    groups: [
      {
        title: "O que preencher",
        items: [
          ["Novo cliente", "Só o nome é obrigatório, mas coloque o WhatsApp: é por ele que você avisa do vencimento."],
          ["Extintores deste cliente", "Dentro da ficha. Cadastre o número do cilindro, o selo, o local e as datas de manutenção."],
        ],
      },
      {
        title: "O que cada botão faz",
        items: [
          ["Abrir", "Mostra a ficha completa, com botões para vender, orçar ou abrir uma ordem já com o nome do cliente."],
          ["Aba Extintores dos clientes", "Lista os extintores de todos e filtra os que estão com manutenção ou teste a vencer."],
        ],
      },
    ],
    care: "Se você vender para um nome novo, o cliente é criado sozinho. Escreva sempre igual para não duplicar.",
  },
  {
    page: "quotations",
    title: "Orçamentos",
    text: "A proposta que você envia antes de vender. Aqui também ficam os documentos das vendas feitas.",
    groups: [
      {
        title: "O que preencher",
        items: [
          ["Novo orçamento", "Escolha o cliente, os itens, as quantidades, os preços e até quando a proposta vale."],
        ],
      },
      {
        title: "O que cada botão faz",
        items: [
          ["Enviar no WhatsApp", "Abre a conversa com a mensagem pronta. Para mandar o documento, use Baixar PDF."],
          ["Cliente aprovou ou Cliente recusou", "Em Mais opções. Anota a resposta, para você saber o que ainda está em aberto."],
          ["Registrar venda", "Transforma o orçamento em venda, sem digitar de novo."],
          ["Abrir ordem de serviço", "Em Mais opções. Use quando ainda há serviço a fazer antes de entregar."],
        ],
      },
    ],
    care: "Orçamento não mexe no estoque nem no dinheiro. Isso só acontece em Registrar venda ou na entrega da ordem.",
  },
  {
    page: "orders",
    title: "Ordens de serviço",
    text: "Para o extintor que fica na loja para recarga ou manutenção, da chegada à entrega.",
    groups: [
      {
        title: "O que preencher",
        items: [
          ["Nova ordem", "Informe o cliente, os extintores que chegaram, os serviços, o técnico e a previsão de entrega."],
        ],
      },
      {
        title: "O que cada botão faz",
        items: [
          ["Aberta, Em serviço e Pronta", "Mostram em que ponto o trabalho está. Mude conforme ele avança."],
          ["Avisar cliente", "Abre o WhatsApp com a mensagem sobre a ordem."],
          ["Registrar entrega", "Encerra a ordem. Informe o nível da manutenção, o selo novo e o resultado de cada extintor."],
        ],
      },
    ],
    care: "A venda é lançada na hora da entrega. Não registre outra venda para a mesma ordem.",
  },
  {
    page: "movements",
    title: "Entradas, saídas e vendas",
    text: "O histórico de tudo o que entrou e saiu: vendas, compras, devoluções e ajustes.",
    groups: [
      {
        title: "O que preencher",
        items: [
          ["Nova venda", "Para a venda direta, sem orçamento antes. Informe o cliente, os itens e a data."],
          ["Pagamento", "À vista, a prazo ou em parcelas. O que ficar a prazo vai sozinho para Financeiro → A receber."],
          ["Lembrar quando estiver perto de vencer", "Deixe marcado para o sistema avisar quando o extintor do cliente vencer."],
        ],
      },
      {
        title: "O que cada botão faz",
        items: [
          ["Abrir", "Mostra os itens e os pagamentos daquele registro."],
          ["Cancelar venda", "Só para o que foi registrado por engano. O estoque e o dinheiro voltam como estavam."],
          ["Registrar devolução", "Para quando o cliente traz o item de volta."],
        ],
      },
    ],
    care: "A tela mostra uma semana ou um mês por vez. Não achou um registro? Troque a data no alto.",
  },
  {
    page: "validity",
    title: "Validades",
    text: "O calendário que traz o cliente de volta. Mostra quais extintores estão para vencer.",
    groups: [
      {
        title: "O que preencher",
        items: [
          ["Registrar validade", "Para extintores vendidos ou recarregados fora do sistema. Os vendidos aqui entram sozinhos."],
          ["Lembrete", "Toque em um dia do calendário para anotar um compromisso, como uma visita."],
        ],
      },
      {
        title: "O que cada botão faz",
        items: [
          ["Avisar", "Abre o WhatsApp do cliente com a mensagem de vencimento pronta."],
          ["Renovar", "O cliente voltou: registra a recarga e agenda o próximo vencimento."],
          ["Dispensar", "O cliente não vai renovar: tira o aviso da lista."],
        ],
      },
    ],
    care: "O cliente aparece 30 dias antes do vencimento. Abra esta tela toda semana para não perder a recarga.",
  },
  {
    page: "finance",
    title: "Financeiro",
    text: "Mostra se a loja deu lucro, quem falta pagar e o que você tem a pagar.",
    groups: [
      {
        title: "O que preencher",
        items: [
          ["Despesas fixas", "O que você paga todo mês, como aluguel e salário. Cadastre uma vez e a conta entra sozinha em A pagar."],
          ["Nova despesa", "Gastos que não se repetem, como combustível, conserto e material."],
          ["Nova conta a receber", "Só para valores que não vieram de uma venda no sistema."],
        ],
      },
      {
        title: "O que cada aba mostra",
        items: [
          ["Resultado", "Vendas menos custos, impostos e despesas. Ao lado, o dinheiro que de fato entrou e saiu."],
          ["A receber", "Parcelas dos clientes. Quando pagarem, registre o recebimento, mesmo que seja só uma parte."],
          ["A pagar", "Compras e despesas a vencer. Registre o pagamento quando pagar."],
        ],
      },
    ],
    care: "Não lance a compra de extintores como despesa: ela já entra por Entrada de estoque e seria contada duas vezes.",
  },
  {
    page: "reports",
    title: "Relatórios",
    text: "O resumo da semana ou do mês, para conferir ou entregar ao contador. Você não preenche nada aqui.",
    groups: [
      {
        title: "O que cada botão faz",
        items: [
          ["Semanal ou Mensal", "Escolhe o período. Ao lado, troque a data para ver meses anteriores."],
          ["Imprimir / PDF", "Imprime ou salva. Para salvar, escolha Salvar como PDF na janela de impressão."],
        ],
      },
    ],
  },
  {
    page: "settings",
    title: "Assinatura e cópia dos dados",
    text: "Também em Configurações, você acompanha o seu plano e guarda uma cópia do que registrou.",
    groups: [
      {
        title: "Onde encontrar",
        items: [
          ["Assinatura", "Mostra até quando o seu teste ou plano vale. A mesma data fica sempre à vista no menu."],
          ["Ver planos", "Abre a página com os planos mensal, semestral e anual, e o botão para assinar ou renovar."],
          ["Baixar cópia dos dados", "Baixa uma cópia dos seus registros para guardar."],
          ["Tutorial", "Ficou com dúvida? Abra este tutorial de novo pelo botão Tutorial, no fim do menu."],
        ],
      },
    ],
    care: "Se o prazo terminar, o acesso pausa até você assinar. Nada do que você cadastrou é apagado.",
  },
  {
    page: "overview",
    title: "Por onde começar",
    text: "Siga esta ordem no primeiro dia. O quadro Primeiros passos, na Visão geral, leva você a cada uma.",
    groups: [
      {
        title: "A ordem certa",
        items: [
          ["1. Empresa", "Confira os dados em Configurações."],
          ["2. Produtos e serviços", "Cadastre o que você vende em Estoque."],
          ["3. Entrada de estoque", "Informe as quantidades que você tem hoje e quanto custaram."],
          ["4. Primeira venda", "Use Nova venda ou Novo orçamento."],
          ["5. Meta do mês", "Defina quanto quer vender e acompanhe na Visão geral."],
        ],
      },
    ],
  },
];
