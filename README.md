
ExtinPro é um sistema de estoque e financeiro construído em Next.js App Router, React, TypeScript e Supabase. O ZIP original serviu de referência funcional; a estrutura Vite foi substituída por Next.js e a interface foi redesenhada.

Orçamentos fica no fim do menu principal, após Relatórios. Cada conta possui uma empresa, cadastrada em **Configurações → Sua empresa**, com nome, final da razão social, CNPJ, endereço, cidade/UF/CEP, e-mail, responsável e telefone. O painel identifica a empresa conectada, e os novos orçamentos preservam uma cópia do cadastro na emissão. Editar o cadastro não modifica documentos antigos. Contas novas começam sem empresa predefinida.

## Abrir o projeto

Requisito: Node.js 24 ou superior. Na pasta do projeto:

```sh
npm ci
npm run dev
```

Abra **http://127.0.0.1:3000/demo** para experimentar com dados fictícios ou **http://127.0.0.1:3000/login** para acessar a conta real. As alterações da demonstração existem apenas durante a visita e desaparecem ao recarregar.

Para usar a versão otimizada:

```sh
npm run build
npm start
```

Em uso local, `localhost`, `127.0.0.1` e `[::1]` são aceitos como origens equivalentes, desde que o protocolo e a porta sejam os mesmos de `APP_ORIGIN`. A aplicação inicia restrita ao computador local. Para publicar depois, configure `APP_ORIGIN` com a origem HTTPS exata do site e o servidor de hospedagem. Domínios externos não recebem essa equivalência.

## Supabase já integrado

- Projeto: `itapextintores`, referência `ezddplxugvhqwaeyupmf`.
- As tabelas, funções, índices e políticas de acesso já foram criados nesse projeto.
- `.env.local` contém a URL e a chave **publishable**, sem chave secreta ou `service_role`. A chave publishable é um identificador de projeto; o acesso depende da sessão e das regras no banco.
- Esse arquivo está ignorado pelo Git. Em outra instalação, copie `.env.example` para `.env.local` e preencha a URL e a chave publishable do painel Supabase.
- Uma nova empresa cria a própria conta em **/cadastro**, com cinco campos, e testa o sistema por 14 dias (veja **Cadastro, teste e assinatura**). Criar o usuário em **Authentication → Users** continua funcionando; nesse caso ele aguarda a sua ativação. A mensalidade e o acesso de cada conta ficam em **Administração**.
- Cada conta vê somente sua própria empresa, produtos e registros. Não há compartilhamento entre logins nem várias empresas no mesmo login nesta versão. A conta `teste@gmail.com` foi vinculada à ItapeExtintores, com os dados disponíveis em seus orçamentos anteriores.

## Como começar

1. Crie a conta em **/cadastro** ou entre na que já existe.
2. Em **Estoque → Novo produto**, informe nome, tamanho, quanto paga, preço de venda e com quantas unidades o sistema deve avisar. O código já vem sugerido (EXT-001). Recargas, manutenções, testes e visitas entram em **Estoque → Serviços**, sem quantidade.
3. Em **Entrada de estoque**, registre as quantidades, o custo de compra e, se quiser, o fornecedor. O cadastro começa com estoque zero.
4. Use **Nova venda** para registrar cliente, quantidade, preço e data. A baixa de estoque acontece na mesma transação da venda. Informe o WhatsApp do cliente e mantenha **Lembrar quando estiver perto de vencer** marcado: os extintores vendidos entram no calendário com vencimento em 12 meses.
   Preencha também as condições de pagamento e, se necessário, as observações. Ao clicar em **Salvar venda e gerar PDF**, o sistema baixa um comprovante numerado, com o nome da loja no alto e os dados da empresa, cliente, data, todos os produtos, quantidades, valores unitários, subtotais e total e abre a aba **Orçamentos** no menu esquerdo. Nela ficam reunidos os orçamentos de todos os períodos, com busca por cliente ou número e botão **Baixar PDF**. O orçamento preserva os dados da venda mesmo que o cadastro do produto seja alterado depois. Se o download falhar, tente novamente pela aba Orçamentos, sem registrar outra venda.
5. Em **Validades**, acompanhe quem precisa de contato: o cliente aparece 30 dias antes do vencimento, com **Avisar** (abre o WhatsApp com a mensagem pronta), **Renovar** (registra a recarga e abre o próximo ciclo de 12 meses) e dispensa. Recargas feitas fora do sistema entram por **Registrar validade**.
6. Cadastre aluguel, salários e o que mais se paga todo mês em **Financeiro → Despesas fixas**: a conta entra sozinha em **A pagar**. Outros gastos vão em **Financeiro → Nova despesa**. Não lance a compra de extintores novamente como despesa. As parcelas ficam em **Financeiro → A receber** e **A pagar**.
7. Em **Relatórios**, selecione semana ou mês e use **Imprimir / PDF**. Para gerar PDF, escolha “Salvar como PDF” na janela de impressão.
8. Em **Configurações**, use **Baixar cópia dos dados** quando quiser guardar os registros (arquivo JSON).

Em **Validades**, clique em qualquer dia do calendário para salvar um lembrete, como “Orçamento para cliente X”, com observações opcionais. O calendário funciona mesmo sem validades cadastradas. Quando faltarem **menos de 30 dias**, aparecem uma notificação no site, um contador ao lado de Validades e um alerta junto do lembrete. Lembretes atrasados continuam avisando até clicar em **Concluir**. Na conta real, os lembretes ficam salvos no Supabase; na demonstração, são descartados ao recarregar.

## Clientes, orçamentos, ordens e contas

- **Clientes:** cada nome usado em uma venda vira um cadastro. A ficha reúne documento, endereço, extintores, compras, ordens e o que falta receber.
- **Orçamento antes da venda:** **Novo orçamento** não mexe no estoque nem no dinheiro. Quando o cliente responder, abra o orçamento e use **Registrar venda**. Aprovar, recusar, editar e abrir ordem de serviço ficam em **Mais opções**. O número é o mesmo do começo ao fim.
- **Pagamento:** à vista, a prazo ou em até 24 parcelas, com datas e valores editáveis. Receber só uma parte deixa o restante em aberto.
- **Ordem de serviço:** registra os extintores que chegaram e os serviços. Em **Registrar entrega**, informe o nível da manutenção, o selo novo e o teste hidrostático de cada um. A venda é lançada nesse momento, e a ficha do extintor é atualizada.
- **Cancelar ou devolver:** cancelar é para lançamento feito por engano, e tudo volta como se não tivesse acontecido. Devolver é para o cliente que trouxe itens de volta: conta na data da devolução e abate primeiro as parcelas em aberto.
- **Ajustar estoque:** corrige a contagem, perdas, avarias e uso próprio. O que falta entra como perda no resultado.

A próxima manutenção é sugerida para 12 meses depois, e o próximo teste hidrostático, para 5 anos. As duas datas podem ser alteradas: confira com as normas e com o responsável técnico.

Na primeira execução do `upgrade.sql` com esta versão, cada nome já usado em vendas vira um cliente, e as vendas, compras e despesas antigas entram no financeiro como pagas na própria data.

## Navegação e busca

- **Página de entrada:** **/** apresenta o sistema para quem não tem conta. Quem já entrou vai direto para **/app**. As imagens são da demonstração (`public/tela-celular.jpg` e `public/tela-computador.jpg`).
- **Endereço de cada tela:** `/app?tela=estoque`, `/app?tela=clientes&cliente=…`. O botão Voltar do celular fecha a janela aberta ou volta para a tela anterior, e recarregar mantém a tela.
- **Fechar sem querer:** uma janela com algo digitado pergunta antes de descartar.
- **Busca:** ignora acento, maiúscula, número pequeno (CO₂ = co2) e a ordem das palavras. A regra existe em `src/lib/text.ts` e em `itape_private.fold`/`matches`. Orçamentos, ordens e extintores são buscados no banco e dependem do `upgrade.sql` atual.
- **Privacidade e termos:** **/privacidade** e **/termos** descrevem o que o sistema faz hoje. Revise os textos, de preferência com um advogado, e atualize-os se algo mudar.
- **Google:** as páginas públicas (entrada, planos, cadastro, login, privacidade e termos) podem aparecer nas buscas; o sistema, o painel e a demonstração, não. `/sitemap.xml` e `/robots.txt` usam `APP_ORIGIN`. O código da “Tag HTML” do Google Search Console já está em `src/app/layout.tsx`; para usar outro (por exemplo, em um domínio novo), coloque-o em `GOOGLE_SITE_VERIFICATION` na hospedagem e publique de novo.
- **Atendimento e pagamento:** os dias e o horário (segunda a sábado, 13h às 19h), quem faz o sistema e o aviso de que o pagamento é só por Pix ficam em `src/lib/site.ts`.

## Acompanhamento do negócio

- **Tutorial:** na primeira vez em uma conta sem registros, três partes curtas mostram o essencial, com **Pular** à vista. Cada tela mostra uma dica na primeira visita, até a loja chegar a 20 vendas. O guia completo, em 12 partes, abre pelo botão **Tutorial**, no fim do menu, já no assunto da tela aberta. A leitura fica salva na conta; os textos estão em `src/lib/tutorial.ts`.
- **Primeiros passos:** uma conta nova vê na Visão geral cinco passos (primeiro produto, entrada de estoque, primeira venda, dados da empresa e meta do mês), cada um com o botão que leva à tela certa. O quadro some quando tudo estiver feito; **Ocultar** vale só para aquele navegador.
- **Comparação com o período anterior:** os indicadores mostram a variação com seta e sinal. O mês em andamento é comparado com os mesmos dias do mês anterior (1 a 24/09 contra 1 a 24/08); um mês fechado, com o mês anterior inteiro; a semana, com os 7 dias anteriores. Verde é mudança boa (receita subindo, custo caindo) e vermelho, ruim.
- **Meta de vendas:** defina em **Visão geral → Definir meta**. A barra mostra quanto já entrou, a marca vermelha indica onde as vendas deveriam estar hoje, e o painel calcula quanto falta por dia e onde o mês fecha no ritmo atual. A meta vale do mês escolhido em diante; trocar a meta não altera os meses anteriores.
- **Previsão de recargas:** em **Validades**, os extintores com validade pendente aparecem por mês de vencimento nos próximos 6 meses, com os já vencidos e não renovados em separado. Informe o **valor médio da recarga** para ver o potencial em reais, e clique em um mês para ver extintores, clientes e potencial.

## Cadastro, teste e assinatura

1. **Cadastro:** em **/cadastro**, a pessoa informa nome da empresa, CNPJ, WhatsApp, e-mail e uma senha. O erro aparece embaixo do campo. O CNPJ é conferido pelos dígitos verificadores, inclusive no formato com letras. Endereço, cidade e responsável ficam para depois, em **Configurações → Sua empresa**: sem eles, os PDFs saem só com nome, CNPJ, e-mail e telefone.
2. **Confirmação:** com a confirmação de e-mail ligada no Supabase, chega um link que precisa ser aberto no mesmo navegador do cadastro. Em outro navegador, o e-mail é confirmado e a pessoa entra com a senha.
3. **Teste de 14 dias:** começa no primeiro acesso, com tudo liberado. Um dia antes do fim, um aviso no topo mostra o prazo, com o botão **Assinar**, que abre a página de planos; antes disso, a data fica em **Configurações**. Cada CNPJ tem um teste: uma segunda conta com o mesmo CNPJ vai direto para a tela de assinatura.
4. **Fim do teste:** o acesso pausa sozinho. O banco recusa leitura e gravação, mesmo fora do site, e o cliente vê a tela de assinatura com os planos, a contagem do que já cadastrou e o botão **Escolher meu plano**. **Nenhum dado é apagado.**
5. **Assinatura:** ao receber, use **Administração → Contas → Liberar** (ou **Registrar pagamento**). O acesso volta na hora, com tudo o que foi cadastrado.
6. **Atraso:** quem se cadastrou pelo site tem bloqueio automático. Passados o vencimento e a tolerância (5 dias), o acesso pausa até você registrar o pagamento. Contas anteriores a esta versão continuam com suspensão só manual; em **Editar assinatura**, a opção **Bloquear sozinha se atrasar** muda isso conta a conta.

**Planos:** a página **/assinatura** é pública e mostra os três, com as mesmas funções: **Mensal** (R$ 79,90), **Semestral** (R$ 399,00 a cada 6 meses) e **Anual** (R$ 699,00 a cada 12 meses). Visitante segue para o cadastro; quem já tem conta vê o próprio plano e o vencimento, e escolhe um plano pelo WhatsApp, mesmo com o acesso pausado.

Os preços, os dias de teste e a tolerância ficam em **Administração → Preços e teste**. Um preço zero tira aquele plano da página. O pagamento é combinado pelo WhatsApp e registrado por você: ainda não há cobrança automática por Pix, boleto ou cartão.

**Esqueci minha senha:** o link em **/login** envia um e-mail para criar uma senha nova, que também precisa ser aberto no mesmo navegador do pedido.

### Configurar antes de abrir o cadastro

1. Execute o `database/upgrade.sql` atual no SQL Editor, **antes** de publicar esta versão do site.
2. Em **Authentication → URL Configuration**, defina o **Site URL** com o endereço do site e adicione em **Redirect URLs** o mesmo endereço com `/auth/callback**` no fim (e `http://127.0.0.1:3000/auth/callback**` para uso local). Os dois asteriscos fazem o link de senha nova, que leva um parâmetro, também ser aceito.
3. Em **Authentication → Sign In / Providers**, mantenha os novos cadastros (sign-ups) permitidos.
4. Configure um **SMTP próprio** em Authentication → Emails. O envio de e-mail padrão do Supabase só atende membros da equipe do projeto, com limite muito baixo: sem SMTP, o cliente não recebe o link. A alternativa é desligar **Confirm email**; aí a conta entra direto, sem provar que o e-mail existe, e a recuperação de senha continua dependendo do SMTP.
5. Se quiser os e-mails em português, traduza os modelos **Confirm signup** e **Reset password** mantendo o link `{{ .ConfirmationURL }}`.
6. Defina `SUPPORT_WHATSAPP` na hospedagem. Sem ele, somem o botão de assinar e todos os botões de ajuda (página de entrada, login, cadastro e menu).
7. Em **Administração → Preços e teste**, confira os preços dos três planos.

## Administração das contas (assinaturas)

A página **/admin** é o painel do dono do sistema. Ela lista todas as contas cadastradas em Authentication, com mensalidade, vencimento, situação e uso, e permite suspender ou reativar o acesso de cada uma.

**Configurar uma vez:**

1. Execute `database/upgrade.sql` no SQL Editor do Supabase. Pode repetir. Na primeira vez, as contas que já existem ficam ativas. Depois, quem se cadastra pelo site entra em teste, e quem é criado pelo painel do Supabase aguarda a sua ativação.
2. No mesmo SQL Editor, torne a sua conta administradora, trocando pelo seu e-mail:

   ```sql
   insert into itape_private.admins(user_id)
   select id from auth.users where email = 'seu-email@exemplo.com'
   on conflict do nothing;
   ```

3. Entre no site com essa conta. O menu lateral passa a mostrar **Administração**.

**No dia a dia:**

- **Novo cliente:** quem se cadastra pelo site aparece em **Administração → Contas** como **Em teste** e, depois, **Teste encerrado**, com um botão para chamar no WhatsApp. Para dar mais prazo, altere a data do teste em **Editar assinatura**. Um usuário criado em Authentication → Users aparece como **Aguardando ativação** e só entra depois que você clicar em **Ativar**.
- **Registro de ações:** a Visão geral da administração lista as últimas ativações, suspensões, edições de assinatura e pagamentos, com quem fez e quando.
- **Pagamento recebido:** use **Registrar pagamento** e marque o plano que o cliente pagou. O vencimento avança 1, 6 ou 12 meses a partir do vencimento atual, e o plano e o valor ficam valendo para as próximas cobranças. Se a conta estiver suspensa, a mesma janela reativa o acesso.
- **Aviso ao cliente:** 3 dias antes do vencimento, e enquanto estiver vencida, a conta vê no topo do sistema um aviso com a data e o valor. A data (“Vence em 22/12/2026”) fica sempre no menu e em **Configurações → Assinatura**. Com `SUPPORT_WHATSAPP` no `.env.local` (seu número com DDD, por exemplo `11987654321`), o aviso e a tela de acesso suspenso ganham um botão que abre uma conversa com você.
- **Cliente parou de pagar:** clique em **Suspender**. O bloqueio é imediato: ao abrir o sistema, o cliente vê a tela "Acesso suspenso", e o banco recusa leitura e gravação dessa conta, mesmo fora do site. Os dados ficam guardados, e **Reativar** devolve tudo como estava.
- Contas em atraso aparecem em destaque (visão geral, contador no menu e filtro **Em atraso**). Só são bloqueadas sozinhas as que têm **Bloquear sozinha se atrasar** marcado, o padrão de quem se cadastrou pelo site.
- A **Visão geral** mostra a receita mensal das contas ativas, as contas ativas, em atraso e suspensas, as operações por dia nos últimos 30 dias e as contas mais ativas. O painel mostra contagens de uso de cada cliente, nunca os valores financeiros das empresas.
- Só quem está em `itape_private.admins` abre o painel; para as demais contas, a página volta ao sistema. Contas de administrador não podem ser suspensas.

## O que foi implementado

- Painel com receita, custos/despesas, resultado e estoque atual; gráfico diário.
- Cadastro e edição de produtos, busca, filtros e paginação.
- Alertas por estoque mínimo e arquivamento de produtos sem saldo.
- Compras com custo médio ponderado, vendas com baixa de estoque e histórico de movimentações.
- Compras e vendas com vários produtos na mesma remessa, registradas em uma única transação.
- Aba Orçamentos com os PDFs das vendas, busca por cliente ou número, numeração por ano, condições de pagamento e observações. Fontes Noto Sans incorporadas preservam acentos e símbolos; licença em `public/fonts/OFL.txt`.
- Calendário de validades: cada venda agenda o vencimento de 12 meses para o cliente; aviso 30 dias antes na Visão geral, no menu e na barra superior; mensagem pronta no WhatsApp; renovação que reinicia o ciclo.
- Valores de custo, preço e alíquota preservados em cada venda.
- Despesas operacionais, composição do resultado e dinheiro que entrou e saiu no período.
- Despesas fixas: cadastradas uma vez, viram uma conta em aberto por mês. São lançadas quando alguém abre o sistema (`itape_private.post_fixed`, sem tarefa agendada): as do mês atual inteiro e as dos próximos 7 dias. Quem ficou meses sem entrar recebe só a partir do mês anterior. Cada conta entra no resultado no dia do vencimento. Alterar ou encerrar vale para as próximas; o valor de uma conta em aberto pode mudar em **A pagar**. Sem o `upgrade.sql` atual, a aba não aparece.
- Relatórios semanais (sete dias terminando na data escolhida) e mensais (mês calendário, até hoje no mês atual).
- Relatórios para imprimir ou salvar em PDF, e exportação de todos os dados em JSON.
- Layout responsivo, navegação sem recarga, feedback imediato, animações discretas e respeito à preferência de movimento reduzido.
- Formulários com validação, foco contido em diálogo nativo, suporte a Escape e mensagens de erro.

## Regras dos valores financeiros

Os valores monetários são armazenados em centavos inteiros. O custo médio de estoque é arredondado ao centavo a cada compra, e os impostos são arredondados por venda.

**Resultado estimado = receita de vendas − custo dos itens vendidos − impostos informados − despesas operacionais.**

**Saldo do período = valores recebidos − valores pagos**, pela data de cada baixa em A receber e A pagar.

Uma compra aumenta o estoque; seu custo entra no resultado à medida que os produtos são vendidos, e no saldo quando é paga. Assim, o mesmo gasto não é descontado duas vezes do resultado. Devoluções reduzem a receita na data em que os itens voltaram; perdas e avarias entram como custo.

O saldo do período não é o saldo bancário. Os impostos dependem das alíquotas inseridas pelo usuário. O estoque mostrado é o saldo atual, mesmo quando o relatório financeiro exibe um período antigo.

## Segurança e consistência

- Supabase Auth, sessão em cookies HttpOnly/SameSite e verificação de usuário nas rotas protegidas.
- Validação da origem nas requisições de escrita; respostas autenticadas sem cache compartilhado.
- RLS com propriedade por usuário em todas as tabelas de negócio.
- Clientes só têm leitura direta; alterações passam por funções transacionais controladas.
- A função privilegiada fica em esquema privado, exige identidade válida e restringe todos os objetos ao proprietário. O adaptador público usa `SECURITY INVOKER`.
- Bloqueio transacional e versão do conjunto de dados impedem sobrescritas concorrentes.
- Identificadores de operação tornam a repetição após perda de resposta idempotente.
- Estoque negativo e edição manual do custo com saldo existente são bloqueados.
- Data de movimentação não pode anteceder a última movimentação daquele produto.
- O histórico não é apagado: cancelar uma venda ou compra desfaz o efeito e mantém o registro, marcado e com o motivo.
- Cabeçalhos de proteção e ausência de HTML não escapado.
- Suspensão de conta aplicada no banco: `itape_state`, `apply_command` e as políticas de leitura recusam a conta suspensa. Assinaturas e administradores ficam em esquema privado, alterados só por funções que conferem o administrador.
- Conta criada fora do site sem acesso até o administrador ativar. O teste grátis só é concedido pelo banco, uma vez por CNPJ, e seu fim é conferido pelo relógio do banco a cada leitura e gravação. Toda ação do administrador fica registrada em `itape_private.admin_events`.
- Limite de cadastros: 10 por IP e 4 por e-mail a cada hora. A recuperação de senha, e o cadastro quando a confirmação de e-mail está ligada, dão a mesma resposta para e-mail com ou sem conta, para não revelar quem é cliente.
- Limite de tentativas de login: 8 senhas erradas por e-mail e 40 por IP a cada 15 minutos, barradas antes de chegar ao Supabase. O limite por IP usa o `X-Forwarded-For` da hospedagem; sem proxy na frente, vale só o limite por e-mail. Os contadores ficam na memória do servidor (um processo).
- Corpo das requisições lido com limite de tamanho, mesmo sem `Content-Length`.
- Janela de dados: ao abrir e a cada registro salvo, a tela recebe só o mês atual e o anterior (movimentações e despesas), as validades e lembretes pendentes e os totais da conta (`itape_snapshot`). Meses anteriores (`itape_history`), a lista de orçamentos (`itape_quotations`, 10 por página) e a exportação (mês a mês) vêm só quando a tela pede. Assim as respostas não crescem com o histórico e ficam abaixo do limite de 4,5 MB da Vercel. As validades pendentes (até um ano de vendas) são a maior parte: cerca de 1,8 MB para uma loja com 15 vendas por dia.
- Content-Security-Policy com nonce por requisição: só roda script com o nonce da página, sem `unsafe-inline` nem `eval` em produção. Por isso todas as páginas são geradas por requisição. Estilos inline seguem permitidos.
- `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy` e, com `APP_ORIGIN` em HTTPS, `Strict-Transport-Security`.

### O que só pode ser feito no painel do Supabase

- **Cadastros:** precisam ficar permitidos para o teste grátis funcionar. Uma conta criada direto na API do Supabase, sem passar pelo site, não ganha nada além do mesmo teste. Se o cadastro for alvo de abuso, ligue o CAPTCHA do Auth; o formulário ainda precisaria ser adaptado a ele.
- **Senhas:** também em Authentication, exija senha mínima de 8 caracteres ou mais (o cadastro pede pelo menos 8; um mínimo maior no Supabase também vale e é avisado na tela) e ligue a proteção contra senhas vazadas, se o seu plano oferecer.
- **Limites de acesso (rate limits) do Auth:** o login passa pelo servidor do site, então o Supabase vê todos os visitantes com o mesmo IP. Confira se o limite de entradas comporta o seu número de clientes.
- **Backups:** confirme os backups do seu plano; dados de clientes pagantes pedem backup diário.
- **Security Advisor:** rode depois de cada `upgrade.sql`.
- Ative verificação em duas etapas na sua conta do Supabase, do GitHub e do e-mail de administrador: são as chaves de tudo.
- Dependências fixadas com arquivo de lock. Nenhuma chave administrativa é usada no app.

O salvamento depende da conexão com o Supabase. A interface responde imediatamente e confirma somente após o retorno do banco. Se houver falha, mantém os campos e permite repetir a mesma solicitação sem duplicar o lançamento. Não há modo offline com sincronização posterior.

## Banco e testes

`database/schema.sql` documenta a instalação em um banco novo. **Não execute novamente no projeto já configurado**: os objetos já existem. `database/hardening-existing-trigger.sql` registra a restrição aplicada à função preexistente de RLS automático.

`database/upgrade.sql` é a atualização cumulativa do banco: remessas com vários produtos, o calendário de validades, o controle de assinaturas com o painel do administrador, a meta de vendas, o valor médio da recarga, o cadastro pelo site com teste grátis, a busca sem acento, o preço do plano, o bloqueio automático por atraso, e os clientes, orçamentos, contas e ordens de serviço. **Execute no SQL Editor** do projeto já configurado (em um banco novo, depois do `schema.sql`). Pode ser executado mais de uma vez: cria só o que falta (a tabela `itape_validities`, com RLS de leitura pelo dono) e substitui `itape_state` e `itape_private.apply_command` pela versão atual, sem remover tabelas, políticas ou dados. Enquanto não for aplicado, o sistema segue funcionando como antes: a página **Validades** mostra o aviso de atualização, a venda não oferece o lembrete e remessas com vários produtos são recusadas com uma mensagem que indica este arquivo. `database/multi-item-batch.sql` foi incorporado a ele e hoje não faz nada.

`database/verify.sql` roda os testes de integração com uma conta sintética e desfaz tudo ao final; depois do `upgrade.sql`, deve responder com `PASS`.

```sh
npm test
npm run check
npm run build
```

`database/verify.sql` verifica as funções reais em uma transação com conta fictícia temporária e encerra com ROLLBACK. Não consulta nem modifica contas existentes. Execute somente com uma conexão administrativa de teste e preserve o ROLLBACK.

As verificações executadas estão em `VALIDACAO.md`.

## Estrutura

```text
src/app/                 Rotas Next.js, login e API
src/app/admin/           Painel do administrador (contas e assinaturas)
src/app/assinatura/      Planos mensal, semestral e anual
src/app/cadastro/        Criação de conta, em cinco campos
src/app/privacidade/     Política de privacidade
src/app/termos/          Termos de uso
src/app/auth/callback/   Retorno dos links enviados por e-mail
src/components/          Interface, formulários e gráfico
src/lib/domain.ts        Regras compartilhadas e dados de demonstração
src/lib/apply.ts         Efeito de cada operação (demonstração e resposta imediata)
src/lib/search.ts        Listas e fichas na demonstração
src/lib/insights.ts      Comparação de períodos, meta e previsão de recargas
src/lib/signup.ts        Regras do cadastro, CNPJ e plano
src/lib/pages.ts         Endereço de cada tela
src/lib/text.ts          Busca sem acento
src/lib/tutorial.ts      Textos do tutorial e das dicas
src/lib/plans.ts         Planos, preços e economia de cada um
src/lib/subscription.ts  Teste grátis e situação da assinatura
src/lib/supabase.ts      Cliente Supabase no servidor
src/proxy.ts             Renovação da sessão
database/                Estrutura SQL e verificação transacional
tests/                   Testes das regras de estoque/financeiro
```

A cópia JSON é exportação de dados, não restauração automática; backups do Supabase dependem da configuração/plano do projeto.

## Referências técnicas

- [Autenticação SSR no Supabase](https://supabase.com/docs/guides/auth/server-side/creating-a-client)
- [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Funções transacionais no banco](https://supabase.com/docs/guides/database/functions)
- [Segurança de dados no Next.js](https://nextjs.org/docs/app/guides/data-security)
