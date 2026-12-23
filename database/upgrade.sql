-- ExtinPro · atualização cumulativa do banco.
--
-- Execute no SQL Editor do projeto Supabase já configurado (em um banco novo,
-- rode antes o database/schema.sql). Pode ser executado mais de uma vez: cria
-- só o que falta e substitui as funções pela versão atual. Nenhuma tabela,
-- política ou dado existente é removido.
--
-- Inclui:
--   1. Compras e vendas com vários produtos na mesma remessa (comando 'batch').
--   2. Calendário de validades: cada venda agenda o vencimento de 12 meses dos
--      extintores do cliente, com registro manual, renovação e dispensa.
--   3. Lembretes livres por data, com observações e conclusão.
--   4. Orçamentos numerados e preservados junto de cada venda.
--   5. Cadastro da empresa por conta, preservado nos novos orçamentos.
--   6. Contas por assinatura: suspensão de acesso e painel do administrador.
--      Conta nova aguarda ativação pelo administrador. Na primeira aplicação,
--      as contas que já existem ficam ativas: ninguém é bloqueado. O
--      administrador é definido à mão, com o comando no fim deste arquivo.
--      As ações do administrador ficam registradas (quem, o quê, quando).
--   7. Preferências da conta: meta de vendas por mês e valor médio da recarga
--      (previsão de recargas). O cliente vê o próprio vencimento da assinatura.
--   8. Janela de dados: a tela carrega o mês atual e o anterior, e busca o
--      restante só quando precisa. O tamanho das respostas deixa de crescer
--      com o histórico da loja.
--   9. Cadastro pelo site com teste grátis (14 dias por padrão). Terminado o
--      teste, a conta perde o acesso até assinar; nada do que ela registrou é
--      apagado. Contas criadas pelo site também são bloqueadas sozinhas quando
--      a mensalidade passa da tolerância. Contas que já existiam continuam com
--      a suspensão manual, como antes.
--  10. Loja completa: clientes, serviços sem estoque, orçamento antes da venda,
--      cancelamento e devolução, ajuste de estoque, contas a pagar e a receber,
--      extintores dos clientes e ordens de serviço. Na primeira aplicação, cada
--      nome já usado vira um cliente, e vendas, compras e despesas antigas
--      entram no financeiro como pagas na própria data.
--  11. Despesas fixas (aluguel, salário): cadastradas uma vez, entram sozinhas
--      em contas a pagar todo mês. O valor de uma despesa em aberto pode mudar.

alter table public.itape_accounts add column if not exists company jsonb
  check (company is null or jsonb_typeof(company) = 'object');
alter table public.itape_accounts add column if not exists settings jsonb not null default '{}'::jsonb
  check (jsonb_typeof(settings) = 'object');

create table if not exists public.itape_quotations (
  id uuid primary key,
  owner_id uuid not null references auth.users(id),
  number integer not null check (number > 0),
  year integer not null,
  date date not null check (extract(year from date) = year),
  client text not null check (length(trim(client)) between 1 and 120),
  phone text not null default '' check (length(phone) <= 30 and phone ~ '^[0-9+(). -]*$'),
  payment_terms text not null check (length(trim(payment_terms)) between 1 and 240),
  notes text not null default '' check (length(notes) <= 1000),
  company jsonb not null check (jsonb_typeof(company) = 'object'),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 20),
  created_at timestamptz not null default now(),
  unique(owner_id, year, number)
);
alter table public.itape_quotations enable row level security;
do $$
begin
  if not exists (select 1 from pg_catalog.pg_policies where schemaname = 'public' and tablename = 'itape_quotations' and policyname = 'owner_read') then
    create policy owner_read on public.itape_quotations for select to authenticated using (owner_id = (select auth.uid()));
  end if;
end;
$$;
revoke all on public.itape_quotations from anon, authenticated;
grant select on public.itape_quotations to authenticated;
alter table public.itape_movements add column if not exists quotation_id uuid references public.itape_quotations(id);
create index if not exists itape_movements_quotation on public.itape_movements(quotation_id);

create table if not exists public.itape_reminders (
  id uuid primary key,
  owner_id uuid not null references auth.users(id),
  title text not null check (length(trim(title)) between 1 and 120),
  date date not null check (date between '2000-01-01'::date and '2100-12-31'::date),
  notes text not null default '' check (length(notes) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'done')),
  created_at timestamptz not null default now()
);
create index if not exists itape_reminders_owner_date on public.itape_reminders(owner_id, date);
alter table public.itape_reminders enable row level security;
do $$
begin
  if not exists (select 1 from pg_catalog.pg_policies where schemaname = 'public' and tablename = 'itape_reminders' and policyname = 'owner_read') then
    create policy owner_read on public.itape_reminders for select to authenticated using (owner_id = (select auth.uid()));
  end if;
end;
$$;
revoke all on public.itape_reminders from anon, authenticated;
grant select on public.itape_reminders to authenticated;

create table if not exists public.itape_validities (
  id uuid primary key,
  owner_id uuid not null references auth.users(id),
  client text not null check (length(trim(client)) between 1 and 120),
  phone text not null default '' check (length(phone) <= 30 and phone ~ '^[0-9+(). -]*$'),
  item text not null check (length(trim(item)) between 1 and 120),
  quantity integer not null check (quantity between 1 and 100000),
  start_date date not null,
  due_date date not null check (due_date >= start_date),
  status text not null default 'pending' check (status in ('pending', 'renewed', 'dismissed')),
  movement_id uuid references public.itape_movements(id),
  resolved_at date,
  created_at timestamptz not null default now()
);
create index if not exists itape_validities_owner_due on public.itape_validities(owner_id, due_date);
alter table public.itape_validities enable row level security;
do $$
begin
  if not exists (select 1 from pg_catalog.pg_policies where schemaname = 'public' and tablename = 'itape_validities' and policyname = 'owner_read') then
    create policy owner_read on public.itape_validities for select to authenticated using (owner_id = (select auth.uid()));
  end if;
end;
$$;
revoke all on public.itape_validities from anon, authenticated;
grant select on public.itape_validities to authenticated;

-- Assinaturas e administradores ficam no esquema privado: nenhuma conta lê ou
-- altera essas tabelas diretamente, só pelas funções abaixo.
create table if not exists itape_private.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists itape_private.subscriptions (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('active', 'suspended', 'pending', 'trial')),
  monthly_fee bigint not null default 0 check (monthly_fee between 0 and 100000000),
  paid_until date check (paid_until between '2000-01-01'::date and '2100-12-31'::date),
  last_payment_on date,
  notes text not null default '' check (length(notes) <= 1000),
  status_changed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table itape_private.admins enable row level security;
alter table itape_private.subscriptions enable row level security;
do $$
begin
  if not exists (select 1 from pg_catalog.pg_policies where schemaname = 'itape_private' and tablename = 'admins' and policyname = 'deny_direct_access') then
    create policy deny_direct_access on itape_private.admins for all to authenticated using (false) with check (false);
  end if;
  if not exists (select 1 from pg_catalog.pg_policies where schemaname = 'itape_private' and tablename = 'subscriptions' and policyname = 'deny_direct_access') then
    create policy deny_direct_access on itape_private.subscriptions for all to authenticated using (false) with check (false);
  end if;
end;
$$;
revoke all on itape_private.admins, itape_private.subscriptions from public, anon, authenticated;
-- Atividade diária do painel do administrador.
create index if not exists itape_requests_created on itape_private.requests(created_at);

-- Conta nova começa aguardando ativação: só entra depois que o administrador
-- libera, mesmo que alguém consiga criar um usuário no Supabase. Na primeira
-- vez que a regra é aplicada, quem já existia fica ativo, então ninguém que usa
-- o sistema hoje é bloqueado. O registro em migrations impede que rodar o
-- arquivo de novo ative as contas criadas depois.
alter table itape_private.subscriptions alter column status set default 'pending';
alter table itape_private.subscriptions drop constraint if exists subscriptions_status_check;
alter table itape_private.subscriptions add constraint subscriptions_status_check check (status in ('active', 'suspended', 'pending', 'trial'));
create table if not exists itape_private.migrations (
  name text primary key,
  applied_at timestamptz not null default now()
);
alter table itape_private.migrations enable row level security;
revoke all on itape_private.migrations from public, anon, authenticated;
do $$
begin
  if not exists (select 1 from itape_private.migrations where name = 'accounts-require-activation') then
    insert into itape_private.subscriptions(owner_id, status)
    select id, 'active' from auth.users where not coalesce(is_anonymous, false)
    on conflict (owner_id) do nothing;
    insert into itape_private.migrations(name) values ('accounts-require-activation');
  end if;
end;
$$;

-- Registro das ações do administrador: quem fez o quê, em qual conta e quando.
create table if not exists itape_private.admin_events (
  id bigint generated always as identity primary key,
  admin_id uuid references auth.users(id) on delete set null,
  account_id uuid references auth.users(id) on delete cascade,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists itape_admin_events_created on itape_private.admin_events(created_at desc);
alter table itape_private.admin_events enable row level security;
revoke all on itape_private.admin_events from public, anon, authenticated;

-- Teste grátis e bloqueio automático. trial_document é o CNPJ que usou o teste:
-- um por empresa, então criar outra conta não renova os dias. trial_reused marca
-- a conta que tentou repetir e por isso nasceu com o teste já encerrado.
alter table itape_private.subscriptions add column if not exists trial_ends_at timestamptz;
alter table itape_private.subscriptions add column if not exists trial_document text;
alter table itape_private.subscriptions add column if not exists trial_reused boolean not null default false;
alter table itape_private.subscriptions add column if not exists auto_block boolean not null default false;
alter table itape_private.subscriptions drop constraint if exists subscriptions_trial_check;
alter table itape_private.subscriptions add constraint subscriptions_trial_check check (status <> 'trial' or trial_ends_at is not null);
create unique index if not exists itape_subscriptions_trial_document on itape_private.subscriptions(trial_document) where trial_document is not null;

-- Condições do plano, uma linha só. São públicas (a página de cadastro mostra o
-- preço e os dias de teste) e só mudam pelo painel do administrador.
create table if not exists public.itape_plan (
  id boolean primary key default true check (id),
  monthly_fee bigint not null default 7990 check (monthly_fee between 0 and 100000000),
  trial_days integer not null default 14 check (trial_days between 0 and 60),
  grace_days integer not null default 5 check (grace_days between 0 and 30)
);
-- Preço de cada plano, pelo período inteiro: semestral a cada 6 meses e anual a
-- cada 12. Zero tira o plano da página de assinatura.
alter table public.itape_plan alter column monthly_fee set default 7990;
alter table public.itape_plan add column if not exists semiannual_fee bigint not null default 39900 check (semiannual_fee between 0 and 100000000);
alter table public.itape_plan add column if not exists annual_fee bigint not null default 69900 check (annual_fee between 0 and 100000000);
insert into public.itape_plan default values on conflict do nothing;
alter table public.itape_plan enable row level security;
-- Meses que cada pagamento da conta cobre. monthly_fee é o valor cobrado por
-- período: quem está no plano anual paga monthly_fee uma vez a cada 12 meses.
alter table itape_private.subscriptions add column if not exists period_months integer not null default 1 check (period_months in (1, 6, 12));
-- Uma vez só: o preço que ainda não tinha sido definido vira o do plano mensal.
-- Quem já definiu um preço continua com ele.
do $$
begin
  if not exists (select 1 from itape_private.migrations where name = 'plan-prices') then
    if exists (select 1 from public.itape_plan where monthly_fee = 0) then
      update public.itape_plan set monthly_fee = 7990;
      update itape_private.subscriptions set monthly_fee = 7990 where status = 'trial' and monthly_fee = 0;
    end if;
    insert into itape_private.migrations(name) values ('plan-prices');
  end if;
end;
$$;
do $$
begin
  if not exists (select 1 from pg_catalog.pg_policies where schemaname = 'public' and tablename = 'itape_plan' and policyname = 'public_read') then
    create policy public_read on public.itape_plan for select to anon, authenticated using (true);
  end if;
end;
$$;
revoke all on public.itape_plan from anon, authenticated;
grant select on public.itape_plan to anon, authenticated;

create or replace function itape_private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null
    and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean, false)
    and exists(select 1 from itape_private.admins where user_id = (select auth.uid()));
$$;
-- Situação de acesso de uma conta, em um lugar só:
--   active        administrador ou assinatura liberada
--   trial         dentro do teste grátis
--   trial_expired teste encerrado, ainda sem assinatura
--   expired       mensalidade vencida além da tolerância (só com auto_block)
--   suspended     suspensa pelo administrador
--   pending       sem registro, ou aguardando ativação
-- Só active e trial entram no sistema.
create or replace function itape_private.account_state(account uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists(select 1 from itape_private.admins where user_id = account) then 'active'
    else coalesce((
      select case
        when s.status = 'trial' then case when s.trial_ends_at > now() then 'trial' else 'trial_expired' end
        when s.status = 'active' and s.auto_block
          and s.paid_until + (select grace_days from public.itape_plan) < (now() at time zone 'America/Sao_Paulo')::date then 'expired'
        else s.status
      end
      from itape_private.subscriptions s where s.owner_id = account
    ), 'pending')
  end;
$$;
create or replace function itape_private.account_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null
    and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean, false)
    and itape_private.account_state((select auth.uid())) in ('active', 'trial');
$$;
create or replace function itape_private.access() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  allowed boolean := itape_private.account_active();
  s itape_private.subscriptions%rowtype;
  plan public.itape_plan%rowtype;
begin
  select * into s from itape_private.subscriptions where owner_id = uid;
  select * into plan from public.itape_plan;
  -- Só a própria assinatura: o aviso de vencimento dentro do sistema.
  return jsonb_build_object(
    'active', allowed,
    'admin', itape_private.is_admin(),
    'status', itape_private.account_state(uid),
    'paidUntil', s.paid_until,
    -- Quem ainda não assina vê o preço do plano; quem já assina, o seu valor
    -- (inclusive zero, para contas cortesia).
    'monthlyFee', case when s.status = 'active' then s.monthly_fee else coalesce(nullif(s.monthly_fee, 0), plan.monthly_fee, 0) end,
    'periodMonths', case when s.status = 'active' or s.monthly_fee > 0 then s.period_months else 1 end,
    'trialEndsAt', case when s.status = 'trial' then s.trial_ends_at end,
    'trialReused', coalesce(s.trial_reused, false),
    -- Primeiro dia sem acesso se a mensalidade não for paga; nulo quando a
    -- suspensão é manual.
    'blocksOn', case when s.status = 'active' and s.auto_block and not itape_private.is_admin() then s.paid_until + plan.grace_days + 1 end
  ) || case when allowed then '{}'::jsonb else jsonb_build_object(
    -- O que continua guardado, para a tela de assinatura. Só contagens.
    'company', (select company->>'name' from public.itape_accounts where owner_id = uid),
    'stored', jsonb_build_object(
      'products', (select count(*) from public.itape_products where owner_id = uid and active),
      'sales', (select count(*) from public.itape_movements where owner_id = uid and kind = 'sale'),
      'quotations', (select count(*) from public.itape_quotations where owner_id = uid),
      'validities', (select count(*) from public.itape_validities where owner_id = uid and status = 'pending')
    )
  ) end;
end;
$$;

-- Dados da empresa conferidos e sem espaços sobrando. Usada pelo cadastro no
-- site e por Configurações: a regra é a mesma nos dois.
create or replace function itape_private.clean_company(company jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  rule record;
begin
  if jsonb_typeof(company) is distinct from 'object' then raise exception 'Dados da empresa inválidos.'; end if;
  for rule in select * from (values ('name',120),('suffix',40),('cnpj',30),('address',240),('city',120),('email',254),('contact',120),('phone',30)) as fields(field, max_length)
  loop
    if jsonb_typeof(company->rule.field) is distinct from 'string' or length(company->>rule.field) > rule.max_length
    then raise exception 'Dados da empresa inválidos.'; end if;
  end loop;
  if length(trim(company->>'name')) = 0
    or (company->>'email' <> '' and company->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
    or company->>'phone' !~ '^[0-9+() .-]*$'
  then raise exception 'Confira o nome, o e-mail e o telefone da empresa.'; end if;
  return (
    select jsonb_object_agg(field, trim(company->>field))
    from unnest(array['name','suffix','cnpj','address','city','email','contact','phone']) as fields(field)
  );
end;
$$;
create or replace function itape_private.document(raw text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(raw, ''), '[^0-9A-Za-z]', '', 'g'));
$$;

-- Primeiro acesso de quem se cadastrou pelo site: grava a empresa informada no
-- cadastro e começa o teste. Contas sem esses dados (criadas direto no
-- Supabase) seguem aguardando o administrador. Repetir não muda nada: o teste
-- começa uma vez só.
create or replace function itape_private.start_trial() returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  profile jsonb;
  doc text;
  reused boolean;
  ends_at timestamptz;
  plan public.itape_plan%rowtype;
begin
  if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then raise exception 'Autenticação necessária.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 0));
  if exists(select 1 from itape_private.subscriptions where owner_id = uid)
    or exists(select 1 from itape_private.admins where user_id = uid) then return; end if;
  select raw_user_meta_data->'company' into profile from auth.users where id = uid;
  begin
    profile := itape_private.clean_company(profile);
  exception when raise_exception then
    return;
  end;
  doc := itape_private.document(profile->>'cnpj');
  if length(doc) <> 14 then return; end if;
  -- Duas contas com o mesmo CNPJ ao mesmo tempo: uma espera a outra.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('itape-trial:' || doc, 0));
  reused := exists(select 1 from itape_private.subscriptions where trial_document = doc)
    or exists(select 1 from public.itape_accounts where owner_id <> uid and itape_private.document(company->>'cnpj') = doc);
  select * into plan from public.itape_plan;
  ends_at := case when reused then now() else now() + make_interval(days => coalesce(plan.trial_days, 14)) end;
  insert into itape_private.subscriptions(owner_id, status, monthly_fee, auto_block, trial_ends_at, trial_document, trial_reused)
  values(uid, 'trial', coalesce(plan.monthly_fee, 0), true, ends_at, case when reused then null else doc end, reused);
  insert into public.itape_accounts as a (owner_id, company) values(uid, profile)
  on conflict (owner_id) do update set company = coalesce(a.company, excluded.company);
  insert into itape_private.admin_events(admin_id, account_id, action, details)
  values(null, uid, 'signup', jsonb_build_object('trialEndsAt', ends_at, 'reused', reused));
end;
$$;

-- Data a partir da qual o próximo pagamento conta. Normalmente, o vencimento
-- atual. Quem estava bloqueado por atraso volta a contar de hoje, e quem assina
-- durante o teste não perde os dias que faltam.
create or replace function itape_private.paid_from(s itape_private.subscriptions) returns date
language sql stable security definer set search_path = '' as $$
  select case
    when s.status = 'trial' then greatest(today.day, (s.trial_ends_at at time zone 'America/Sao_Paulo')::date)
    when itape_private.account_state(s.owner_id) = 'expired' then today.day
    else coalesce(s.paid_until, today.day)
  end
  from (select (now() at time zone 'America/Sao_Paulo')::date as day) today;
$$;
-- Vencimento depois do próximo pagamento, pelo período do plano da conta.
create or replace function itape_private.next_paid_until(s itape_private.subscriptions) returns date
language sql stable security definer set search_path = '' as $$
  select (itape_private.paid_from(s) + make_interval(months => s.period_months))::date;
$$;

-- Defesa em profundidade: mesmo consultando as tabelas diretamente, uma conta
-- suspensa não lê registros. Os dados continuam guardados para a reativação.
alter policy owner_read on public.itape_accounts using (owner_id = (select auth.uid()) and (select itape_private.account_active()));
alter policy owner_read on public.itape_products using (owner_id = (select auth.uid()) and (select itape_private.account_active()));
alter policy owner_read on public.itape_movements using (owner_id = (select auth.uid()) and (select itape_private.account_active()));
alter policy owner_read on public.itape_expenses using (owner_id = (select auth.uid()) and (select itape_private.account_active()));
alter policy owner_read on public.itape_quotations using (owner_id = (select auth.uid()) and (select itape_private.account_active()));
alter policy owner_read on public.itape_reminders using (owner_id = (select auth.uid()) and (select itape_private.account_active()));
alter policy owner_read on public.itape_validities using (owner_id = (select auth.uid()) and (select itape_private.account_active()));

-- ============================================================ loja completa
-- Clientes, contas a pagar e a receber, extintores dos clientes e ordens de
-- serviço. Como nas demais tabelas, a conta só lê o que é seu, e toda gravação
-- passa por apply_command.
create table if not exists public.itape_customers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  name text not null check (length(trim(name)) between 1 and 120),
  -- CPF ou CNPJ sem pontuação.
  document text not null default '' check (document ~ '^([0-9]{11}|[0-9A-Z]{14})?$'),
  state_registration text not null default '' check (length(state_registration) <= 20),
  phone text not null default '' check (length(phone) <= 30 and phone ~ '^[0-9+(). -]*$'),
  email text not null default '' check (length(email) <= 254),
  zip text not null default '' check (zip ~ '^([0-9]{8})?$'),
  street text not null default '' check (length(street) <= 120),
  number text not null default '' check (length(number) <= 20),
  complement text not null default '' check (length(complement) <= 60),
  district text not null default '' check (length(district) <= 60),
  city text not null default '' check (length(city) <= 60),
  state text not null default '' check (state ~ '^([A-Z]{2})?$'),
  notes text not null default '' check (length(notes) <= 1000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(owner_id, id)
);
create index if not exists itape_customers_owner_name on public.itape_customers(owner_id, lower(trim(name)));
create unique index if not exists itape_customers_owner_document on public.itape_customers(owner_id, document) where document <> '' and active;

-- Contas a receber (in) e a pagar (out). operation_id é a venda, a compra ou a
-- despesa que deu origem: cancelar a operação cancela as parcelas.
create table if not exists public.itape_bills (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  direction text not null check (direction in ('in', 'out')),
  operation_id uuid not null,
  customer_id uuid,
  party text not null check (length(trim(party)) between 1 and 120),
  description text not null check (length(trim(description)) between 1 and 240),
  amount bigint not null check (amount > 0),
  installment integer not null default 1 check (installment between 1 and 24),
  installments integer not null default 1 check (installments between 1 and 24),
  due_date date not null check (due_date between '2000-01-01'::date and '2100-12-31'::date),
  method text not null default '' check (method in ('', 'pix', 'cash', 'debit', 'credit', 'boleto', 'transfer', 'other')),
  status text not null default 'open' check (status in ('open', 'paid', 'cancelled')),
  paid_on date,
  created_at timestamptz not null default now(),
  check (status <> 'paid' or paid_on is not null),
  foreign key(owner_id, customer_id) references public.itape_customers(owner_id, id)
);
create index if not exists itape_bills_operation on public.itape_bills(owner_id, operation_id);
create index if not exists itape_bills_open on public.itape_bills(owner_id, due_date) where status = 'open';
create index if not exists itape_bills_paid on public.itape_bills(owner_id, paid_on) where status = 'paid';

-- Cada extintor de um cliente, com o selo e as datas de manutenção.
create table if not exists public.itape_units (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id),
  customer_id uuid not null,
  type text not null check (length(trim(type)) between 1 and 60),
  capacity text not null check (length(trim(capacity)) between 1 and 60),
  serial text not null default '' check (length(serial) <= 60),
  brand text not null default '' check (length(brand) <= 60),
  made_year integer check (made_year between 1950 and 2100),
  seal text not null default '' check (length(seal) <= 60),
  location text not null default '' check (length(location) <= 120),
  last_service date,
  next_service date,
  last_hydro date,
  next_hydro date,
  notes text not null default '' check (length(notes) <= 1000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(owner_id, id),
  foreign key(owner_id, customer_id) references public.itape_customers(owner_id, id)
);
create index if not exists itape_units_customer on public.itape_units(owner_id, customer_id);

create table if not exists public.itape_orders (
  id uuid primary key,
  owner_id uuid not null references auth.users(id),
  number integer not null check (number > 0),
  year integer not null,
  customer_id uuid not null,
  client text not null check (length(trim(client)) between 1 and 120),
  phone text not null default '' check (length(phone) <= 30 and phone ~ '^[0-9+(). -]*$'),
  status text not null default 'open' check (status in ('open', 'doing', 'ready', 'done', 'cancelled')),
  opened_on date not null check (extract(year from opened_on) = year),
  promised_on date check (promised_on between '2000-01-01'::date and '2100-12-31'::date),
  finished_on date,
  technician text not null default '' check (length(technician) <= 120),
  notes text not null default '' check (length(notes) <= 1000),
  quotation_id uuid references public.itape_quotations(id),
  company jsonb not null check (jsonb_typeof(company) = 'object'),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 20),
  -- Extintores da ordem, com a descrição da época e o resultado do serviço.
  units jsonb not null default '[]'::jsonb check (jsonb_typeof(units) = 'array' and jsonb_array_length(units) <= 100),
  created_at timestamptz not null default now(),
  unique(owner_id, year, number),
  foreign key(owner_id, customer_id) references public.itape_customers(owner_id, id)
);
create index if not exists itape_orders_owner_date on public.itape_orders(owner_id, opened_on desc, number desc);
create index if not exists itape_orders_customer on public.itape_orders(owner_id, customer_id);
create index if not exists itape_orders_quotation on public.itape_orders(quotation_id);

do $$
declare
  t text;
begin
  foreach t in array array['itape_customers', 'itape_bills', 'itape_units', 'itape_orders'] loop
    execute format('alter table public.%I enable row level security', t);
    if not exists (select 1 from pg_catalog.pg_policies where schemaname = 'public' and tablename = t and policyname = 'owner_read') then
      execute format('create policy owner_read on public.%I for select to authenticated using (owner_id = (select auth.uid()) and (select itape_private.account_active()))', t);
    end if;
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end;
$$;

-- Serviços (recarga, manutenção, instalação) ficam no mesmo cadastro dos
-- produtos, sem estoque. validity_months: depois de quantos meses o cliente
-- volta a ser avisado; zero não agenda nada.
alter table public.itape_products add column if not exists service boolean not null default false;
alter table public.itape_products add column if not exists validity_months integer not null default 12 check (validity_months between 0 and 120);
alter table public.itape_products drop constraint if exists itape_products_capacity_check;
alter table public.itape_products add constraint itape_products_capacity_check check (length(capacity) <= 120 and (service or length(trim(capacity)) >= 1));
alter table public.itape_products drop constraint if exists itape_products_service_check;
alter table public.itape_products add constraint itape_products_service_check check (not service or stock = 0);

-- Movimentações ganham devolução (return), perda (loss) e sobra (gain).
-- operation_id junta as linhas de uma mesma venda ou compra.
alter table public.itape_movements drop constraint if exists itape_movements_kind_check;
alter table public.itape_movements add constraint itape_movements_kind_check check (kind in ('sale', 'purchase', 'return', 'loss', 'gain'));
alter table public.itape_movements add column if not exists operation_id uuid;
alter table public.itape_movements add column if not exists customer_id uuid;
alter table public.itape_movements add column if not exists origin_id uuid references public.itape_movements(id);
alter table public.itape_movements add column if not exists service boolean not null default false;
alter table public.itape_movements add column if not exists note text not null default '' check (length(note) <= 240);
alter table public.itape_movements add column if not exists cancelled_at timestamptz;
create index if not exists itape_movements_operation on public.itape_movements(owner_id, operation_id);
create index if not exists itape_movements_customer on public.itape_movements(owner_id, customer_id);
create index if not exists itape_movements_origin on public.itape_movements(origin_id);
alter table public.itape_expenses add column if not exists cancelled_at timestamptz;
alter table public.itape_validities add column if not exists customer_id uuid;

-- Orçamento antes da venda. Os que já existem nasceram de uma venda: 'sold'.
alter table public.itape_quotations add column if not exists status text not null default 'sold' check (status in ('open', 'approved', 'rejected', 'sold', 'cancelled'));
alter table public.itape_quotations add column if not exists customer_id uuid;
alter table public.itape_quotations add column if not exists valid_until date;
alter table public.itape_quotations add column if not exists sold_on date;
do $$
begin
  if not exists (select 1 from pg_catalog.pg_constraint where conname = 'itape_movements_customer_fk') then
    alter table public.itape_movements add constraint itape_movements_customer_fk foreign key(owner_id, customer_id) references public.itape_customers(owner_id, id);
    alter table public.itape_validities add constraint itape_validities_customer_fk foreign key(owner_id, customer_id) references public.itape_customers(owner_id, id);
    alter table public.itape_quotations add constraint itape_quotations_customer_fk foreign key(owner_id, customer_id) references public.itape_customers(owner_id, id);
  end if;
end;
$$;

-- Uma vez só: o que foi registrado antes ganha cliente e financeiro. Cada nome
-- vira um cliente, com o telefone mais recente, e vendas, compras e despesas
-- antigas entram como pagas na própria data, como o sistema já considerava.
do $$
begin
  if not exists (select 1 from itape_private.migrations where name = 'customers-and-bills') then
    insert into public.itape_customers(owner_id, name, phone)
    select distinct on (owner_id, lower(trim(client))) owner_id, trim(client), phone
    from (
      select owner_id, client, phone, created_at from public.itape_quotations
      union all select owner_id, client, phone, created_at from public.itape_validities
      union all select owner_id, party, '', created_at from public.itape_movements where kind = 'sale'
    ) known
    order by owner_id, lower(trim(client)), (phone <> '') desc, created_at desc;
    update public.itape_movements m set customer_id = c.id from public.itape_customers c
      where m.kind = 'sale' and c.owner_id = m.owner_id and lower(trim(c.name)) = lower(trim(m.party));
    update public.itape_validities v set customer_id = c.id from public.itape_customers c
      where c.owner_id = v.owner_id and lower(trim(c.name)) = lower(trim(v.client));
    update public.itape_quotations q set sold_on = q.date, customer_id = c.id from public.itape_customers c
      where c.owner_id = q.owner_id and lower(trim(c.name)) = lower(trim(q.client));
    update public.itape_movements set operation_id = coalesce(quotation_id, id) where operation_id is null;
    insert into public.itape_bills(owner_id, direction, operation_id, customer_id, party, description, amount, due_date, status, paid_on, created_at)
    select owner_id, case kind when 'sale' then 'in' else 'out' end, operation_id, min(customer_id::text)::uuid, min(party),
      case kind when 'sale' then 'Venda' else 'Compra de estoque' end, sum(quantity * unit_price), min(date), 'paid', min(date), min(created_at)
    from public.itape_movements group by owner_id, kind, operation_id having sum(quantity * unit_price) > 0;
    insert into public.itape_bills(owner_id, direction, operation_id, party, description, amount, due_date, status, paid_on, created_at)
    select owner_id, 'out', id, description, 'Despesa', amount, date, 'paid', date, created_at from public.itape_expenses;
    insert into itape_private.migrations(name) values ('customers-and-bills');
  end if;
end;
$$;

-- Formatos devolvidos à tela, em um lugar só.
create or replace function itape_private.item_label(p public.itape_products) returns text
language sql immutable set search_path = '' as $$
  select left(p.name || case when trim(p.capacity) = '' then '' else ' · ' || p.capacity end, 120);
$$;
create or replace function itape_private.product_json(p public.itape_products) returns jsonb
language sql immutable set search_path = '' as $$
  select to_jsonb(p) - 'owner_id' - 'validity_months' || jsonb_build_object('validityMonths', p.validity_months);
$$;
create or replace function itape_private.movement_json(m public.itape_movements) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'quotationId', m.quotation_id, 'productId', m.product_id, 'productName', m.product_name, 'kind', m.kind, 'quantity', m.quantity, 'unitPrice', m.unit_price, 'unitCost', m.unit_cost, 'tax', m.tax, 'date', m.date, 'party', m.party, 'actor', m.actor, 'createdAt', m.created_at, 'operationId', coalesce(m.operation_id, m.id))
    || jsonb_strip_nulls(jsonb_build_object('customerId', m.customer_id, 'originId', m.origin_id, 'service', nullif(m.service, false), 'note', nullif(m.note, ''), 'cancelledAt', m.cancelled_at));
$$;
create or replace function itape_private.expense_json(e public.itape_expenses) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'description', e.description, 'amount', e.amount, 'date', e.date, 'actor', e.actor, 'createdAt', e.created_at)
    || jsonb_strip_nulls(jsonb_build_object('cancelledAt', e.cancelled_at));
$$;
create or replace function itape_private.quotation_json(q public.itape_quotations) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', q.id, 'number', q.number, 'date', q.date, 'client', q.client, 'phone', q.phone, 'paymentTerms', q.payment_terms, 'notes', q.notes, 'company', q.company, 'items', q.items, 'createdAt', q.created_at, 'status', q.status, 'customerId', q.customer_id, 'validUntil', q.valid_until, 'soldOn', q.sold_on);
$$;
create or replace function itape_private.bill_json(b public.itape_bills) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'direction', b.direction, 'operationId', b.operation_id, 'party', b.party, 'description', b.description, 'amount', b.amount, 'installment', b.installment, 'installments', b.installments, 'dueDate', b.due_date, 'method', b.method, 'status', b.status)
    || jsonb_strip_nulls(jsonb_build_object('customerId', b.customer_id, 'paidOn', b.paid_on));
$$;
create or replace function itape_private.customer_json(c public.itape_customers) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'document', c.document, 'stateRegistration', c.state_registration, 'phone', c.phone, 'email', c.email, 'zip', c.zip, 'street', c.street, 'number', c.number, 'complement', c.complement, 'district', c.district, 'city', c.city, 'state', c.state, 'notes', c.notes, 'active', c.active);
$$;
create or replace function itape_private.unit_json(u public.itape_units) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'customerId', u.customer_id, 'type', u.type, 'capacity', u.capacity, 'serial', u.serial, 'brand', u.brand, 'madeYear', u.made_year, 'seal', u.seal, 'location', u.location, 'lastService', u.last_service, 'nextService', u.next_service, 'lastHydro', u.last_hydro, 'nextHydro', u.next_hydro, 'notes', u.notes, 'active', u.active);
$$;
create or replace function itape_private.order_json(o public.itape_orders) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'number', o.number, 'customerId', o.customer_id, 'client', o.client, 'phone', o.phone, 'status', o.status, 'openedOn', o.opened_on, 'promisedOn', o.promised_on, 'finishedOn', o.finished_on, 'technician', o.technician, 'notes', o.notes, 'quotationId', o.quotation_id, 'company', o.company, 'items', o.items, 'units', o.units);
$$;

create or replace function public.itape_state() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not itape_private.account_active() then raise exception 'Acesso suspenso. Entre em contato para reativar sua assinatura.'; end if;
  return jsonb_build_object(
    'version', coalesce((select version from public.itape_accounts where owner_id = (select auth.uid())), 0),
    'company', (select company from public.itape_accounts where owner_id = (select auth.uid())),
    'settings', coalesce((select settings from public.itape_accounts where owner_id = (select auth.uid())), '{}'::jsonb),
    'products', coalesce((select jsonb_agg(itape_private.product_json(p) order by p.sku) from public.itape_products p where owner_id = (select auth.uid())), '[]'::jsonb),
    'movements', coalesce((select jsonb_agg(itape_private.movement_json(m) order by m.date, m.created_at) from public.itape_movements m where owner_id = (select auth.uid())), '[]'::jsonb),
    'quotations', coalesce((select jsonb_agg(itape_private.quotation_json(q) order by q.date, q.number) from public.itape_quotations q where owner_id = (select auth.uid())), '[]'::jsonb),
    'expenses', coalesce((select jsonb_agg(itape_private.expense_json(e) order by e.date, e.created_at) from public.itape_expenses e where owner_id = (select auth.uid())), '[]'::jsonb),
    'validities', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'client', v.client, 'phone', v.phone, 'item', v.item, 'quantity', v.quantity, 'startDate', v.start_date, 'dueDate', v.due_date, 'status', v.status, 'movementId', v.movement_id, 'resolvedAt', v.resolved_at, 'createdAt', v.created_at) order by v.due_date, v.created_at) from public.itape_validities v where owner_id = (select auth.uid())), '[]'::jsonb),
    'reminders', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'date', r.date, 'notes', r.notes, 'status', r.status, 'createdAt', r.created_at) order by r.date, r.created_at) from public.itape_reminders r where owner_id = (select auth.uid())), '[]'::jsonb)
  );
end;
$$;

-- Cliente de uma venda, orçamento, ordem ou conta: o escolhido, o que já existe
-- com o mesmo nome ou um novo. Assim o histórico se junta sem passo extra.
create or replace function itape_private.customer_for(uid uuid, chosen uuid, party text, contact text) returns public.itape_customers
language plpgsql set search_path = '' as $$
declare
  c public.itape_customers%rowtype;
begin
  if chosen is not null then
    select * into c from public.itape_customers where id = chosen and owner_id = uid and active;
    if not found then raise exception 'Cliente não encontrado.'; end if;
  else
    select * into c from public.itape_customers where owner_id = uid and active and lower(trim(name)) = lower(trim(party)) order by created_at limit 1;
    if not found then
      insert into public.itape_customers(owner_id, name, phone) values(uid, trim(party), trim(coalesce(contact, ''))) returning * into c;
    end if;
  end if;
  if c.phone = '' and trim(coalesce(contact, '')) <> '' then
    update public.itape_customers set phone = trim(contact) where id = c.id returning * into c;
  end if;
  return c;
end;
$$;

-- Parcelas de uma operação. Sem forma de pagamento informada, uma parcela paga
-- na data: é como o sistema tratava tudo antes.
create or replace function itape_private.add_bills(uid uuid, operation uuid, way text, who text, customer uuid, what text, total numeric, payment jsonb, day date) returns void
language plpgsql set search_path = '' as $$
declare
  part jsonb;
  n integer;
  i integer := 0;
  added numeric := 0;
begin
  if total <= 0 then return; end if;
  if payment is null or jsonb_typeof(payment) = 'null' then
    insert into public.itape_bills(owner_id, direction, operation_id, customer_id, party, description, amount, due_date, status, paid_on)
    values(uid, way, operation, customer, who, what, total, day, 'paid', day);
    return;
  end if;
  n := case when jsonb_typeof(payment->'installments') = 'array' then jsonb_array_length(payment->'installments') else 0 end;
  if n < 1 or n > 24 then raise exception 'Informe de 1 a 24 parcelas.'; end if;
  for part in select value from jsonb_array_elements(payment->'installments') loop
    i := i + 1;
    if coalesce((part->>'amount')::bigint, 0) <= 0 then raise exception 'Cada parcela precisa ter um valor.'; end if;
    added := added + (part->>'amount')::bigint;
    insert into public.itape_bills(owner_id, direction, operation_id, customer_id, party, description, amount, installment, installments, due_date, method, status, paid_on)
    values(uid, way, operation, customer, who, what, (part->>'amount')::bigint, i, n, case when (part->>'paid')::boolean then day else (part->>'dueDate')::date end,
      coalesce(payment->>'method', ''), case when (part->>'paid')::boolean then 'paid' else 'open' end, case when (part->>'paid')::boolean then day end);
  end loop;
  if added <> total then raise exception 'As parcelas precisam somar o total.'; end if;
end;
$$;

-- Itens com nome e valores da época. Usada por orçamento, venda e ordem.
create or replace function itape_private.priced_items(uid uuid, list jsonb, least_items integer) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  item jsonb;
  p public.itape_products%rowtype;
  q integer;
  cents bigint;
  result jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(list) is distinct from 'array' then raise exception 'Itens inválidos.'; end if;
  if jsonb_array_length(list) < least_items or jsonb_array_length(list) > 20 then raise exception 'Informe de % a 20 itens.', least_items; end if;
  for item in select value from jsonb_array_elements(list) loop
    q := (item->>'quantity')::integer;
    cents := (item->>'unitPrice')::bigint;
    if q is null or q < 1 or q > 100000 or cents is null or cents < 0 or cents > 100000000 then raise exception 'Quantidade ou valor inválido.'; end if;
    select * into p from public.itape_products where id = (item->>'productId')::uuid and owner_id = uid and active;
    if not found then raise exception 'Produto não encontrado.'; end if;
    result := result || jsonb_build_array(jsonb_build_object('productId', p.id, 'name', itape_private.item_label(p), 'quantity', q, 'unitPrice', cents));
  end loop;
  return result;
end;
$$;
create or replace function itape_private.items_total(items jsonb) returns numeric
language sql immutable set search_path = '' as $$
  select coalesce(sum((value->>'quantity')::numeric * (value->>'unitPrice')::numeric), 0) from jsonb_array_elements(items);
$$;
create or replace function itape_private.company_copy(uid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce((select company from public.itape_accounts where owner_id = uid), jsonb_build_object('name', '', 'suffix', '', 'cnpj', '', 'address', '', 'city', '', 'email', '', 'contact', '', 'phone', ''));
$$;

-- Entrada ou saída de cada item, na mesma transação: ou a remessa inteira é
-- registrada, ou nada é. single_id mantém a movimentação com o id do pedido
-- quando há um item só.
create or replace function itape_private.move_items(uid uuid, actor_name text, op text, operation uuid, single_id uuid, list jsonb, day date, who text, customer uuid, contact text, track boolean) returns void
language plpgsql set search_path = '' as $$
declare
  item jsonb;
  p public.itape_products%rowtype;
  q integer;
  cents bigint;
  last_date date;
  mid uuid;
begin
  for item in select value from jsonb_array_elements(list) loop
    q := (item->>'quantity')::integer;
    cents := (item->>'unitPrice')::bigint;
    -- Reler o produto a cada item mantém estoque e custo médio corretos quando
    -- o mesmo produto aparece em mais de uma linha da remessa.
    select * into p from public.itape_products where id = (item->>'productId')::uuid and owner_id = uid and active for update;
    if not found then raise exception 'Produto não encontrado.'; end if;
    if p.service and op = 'purchase' then raise exception 'Serviços não têm entrada de estoque.'; end if;
    if not p.service then
      select max(date) into last_date from public.itape_movements where owner_id = uid and product_id = p.id and cancelled_at is null;
      if day < last_date then raise exception 'A data deve ser igual ou posterior à última movimentação do produto.'; end if;
      if op = 'sale' and p.stock < q then raise exception 'Estoque insuficiente de %. Disponível: % unidades.', p.name, p.stock; end if;
    end if;
    mid := coalesce(single_id, pg_catalog.gen_random_uuid());
    insert into public.itape_movements(id, owner_id, product_id, product_name, kind, quantity, unit_price, unit_cost, tax, date, party, actor, quotation_id, operation_id, customer_id, service)
    values(mid, uid, p.id, p.name, op, q, cents, case when op = 'sale' then p.cost else cents end, case when op = 'sale' then p.tax else 0 end, day, who, actor_name,
      case when op = 'sale' then operation end, operation, customer, p.service);
    if op = 'purchase' then
      update public.itape_products set cost = round((p.stock::numeric * p.cost + q::numeric * cents) / (p.stock + q)), stock = stock + q where id = p.id;
    elsif not p.service then
      update public.itape_products set stock = stock - q where id = p.id;
    end if;
    if op = 'sale' and track and p.validity_months > 0 then
      insert into public.itape_validities(id, owner_id, client, phone, item, quantity, start_date, due_date, movement_id, customer_id)
      values(pg_catalog.gen_random_uuid(), uid, who, contact, itape_private.item_label(p), q, day, (day + make_interval(months => p.validity_months))::date, mid, customer);
    end if;
  end loop;
end;
$$;

-- Unidades que voltam ao estoque, pelo custo com que saíram.
create or replace function itape_private.restock(uid uuid, product uuid, q integer, unit_cost bigint) returns void
language sql set search_path = '' as $$
  update public.itape_products p set
    cost = round((p.stock::numeric * p.cost + q::numeric * restock.unit_cost) / (p.stock + q)), stock = p.stock + q, active = true
  where p.id = product and p.owner_id = uid and not p.service;
$$;

-- Vencimento de uma despesa fixa no mês da data; dia 31 cai no último dia dos
-- meses curtos.
create or replace function itape_private.fixed_due(month_of date, due_day integer) returns date
language sql immutable set search_path = '' as $$
  select make_date(extract(year from month_of)::integer, extract(month from month_of)::integer,
    least(due_day, extract(day from (make_date(extract(year from month_of)::integer, extract(month from month_of)::integer, 1) + interval '1 month' - interval '1 day'))::integer));
$$;

-- Lança as contas das despesas fixas: as do mês atual inteiro e as dos próximos
-- 7 dias. Quem ficou meses sem entrar recebe só a partir do mês anterior.
-- 'next' avança junto, com a conta travada: abrir em duas telas não repete.
create or replace function itape_private.post_fixed() returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  local_today date := (now() at time zone 'America/Sao_Paulo')::date;
  month_start date := local_today - (extract(day from local_today)::integer - 1);
  until date := greatest((month_start + interval '1 month' - interval '1 day')::date, local_today + 7);
  oldest date := (month_start - interval '1 month')::date;
  list jsonb;
  item jsonb;
  posted jsonb := '[]'::jsonb;
  due date;
  expense uuid;
begin
  if uid is null or not itape_private.account_active() then return; end if;
  if not exists(select 1 from public.itape_accounts a, jsonb_array_elements(coalesce(a.settings->'fixed', '[]'::jsonb)) f where a.owner_id = uid and (f->>'next')::date <= until) then return; end if;
  select settings->'fixed' into list from public.itape_accounts where owner_id = uid for update;
  for item in select value from jsonb_array_elements(coalesce(list, '[]'::jsonb)) loop
    due := (item->>'next')::date;
    while due <= until loop
      if due >= oldest then
        expense := gen_random_uuid();
        insert into public.itape_expenses(id, owner_id, description, amount, date, actor) values(expense, uid, item->>'description', (item->>'amount')::bigint, due, 'Despesa fixa');
        insert into public.itape_bills(owner_id, direction, operation_id, party, description, amount, due_date)
        values(uid, 'out', expense, item->>'description', 'Despesa fixa', (item->>'amount')::bigint, due);
      end if;
      due := itape_private.fixed_due((due - (extract(day from due)::integer - 1) + interval '1 month')::date, (item->>'day')::integer);
    end loop;
    posted := posted || jsonb_build_array(item || jsonb_build_object('next', due));
  end loop;
  update public.itape_accounts set settings = settings || jsonb_build_object('fixed', posted) where owner_id = uid;
end;
$$;
revoke all on function itape_private.fixed_due(date, integer), itape_private.post_fixed() from public, anon, authenticated;
grant execute on function itape_private.post_fixed() to authenticated;

create or replace function itape_private.apply_command(command jsonb, request_id uuid, expected_version integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  k text := command->>'kind';
  p public.itape_products%rowtype;
  v public.itape_validities%rowtype;
  m public.itape_movements%rowtype;
  quote public.itape_quotations%rowtype;
  ord public.itape_orders%rowtype;
  bill public.itape_bills%rowtype;
  c public.itape_customers%rowtype;
  op text;
  operation uuid;
  pid uuid;
  q integer;
  price_cents bigint;
  rest numeric;
  movement_date date;
  other_date date;
  current_version integer;
  old_command jsonb;
  actor_name text;
  contact text;
  item jsonb;
  list jsonb;
  unit_list jsonb;
  touched boolean := false;
  next_number integer;
  local_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then raise exception 'Autenticação necessária.'; end if;
  if not itape_private.account_active() then raise exception 'Acesso suspenso. Entre em contato para reativar sua assinatura.'; end if;
  if request_id is null or expected_version is null or command is null then raise exception 'Solicitação inválida.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 0));
  select r.command into old_command from itape_private.requests r where r.owner_id = uid and r.request_id = apply_command.request_id;
  if found then
    if old_command <> command then raise exception 'Identificador já utilizado por outra operação.'; end if;
    return;
  end if;
  insert into public.itape_accounts(owner_id) values(uid) on conflict do nothing;
  select version into current_version from public.itape_accounts where owner_id = uid for update;
  if current_version <> expected_version then raise exception 'Os dados mudaram. Atualize e tente novamente.'; end if;
  actor_name := coalesce(nullif(auth.jwt()->>'email', ''), uid::text);
  contact := trim(coalesce(command->>'phone', ''));
  -- Operações com data do que já aconteceu: nunca no futuro.
  if k in ('sale', 'purchase', 'batch', 'expense', 'validity_renew', 'quote', 'quote_sell', 'order', 'order_finish', 'sale_return', 'bill_pay') then
    movement_date := (command->>'date')::date;
    if movement_date is null or movement_date > local_today or movement_date < '2000-01-01'::date then raise exception 'Data inválida.'; end if;
  end if;

  if k = 'company' then
    update public.itape_accounts set company = itape_private.clean_company(command->'company') where owner_id = uid;
  -- Meta de vendas: vale do mês informado em diante, até outra ser definida.
  elsif k = 'goal' then
    if coalesce(command->>'month', '') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or command->>'month' < '2000-01' or command->>'month' > '2100-12' then raise exception 'Mês inválido.'; end if;
    price_cents := (command->>'amount')::bigint;
    if price_cents is null or price_cents < 0 or price_cents > 100000000 then raise exception 'Valor da meta inválido.'; end if;
    update public.itape_accounts set settings = jsonb_set(settings, '{goals}', coalesce(settings->'goals', '{}'::jsonb) || jsonb_build_object(command->>'month', price_cents)) where owner_id = uid;
  elsif k = 'recharge_price' then
    price_cents := (command->>'amount')::bigint;
    if price_cents is null or price_cents < 0 or price_cents > 100000000 then raise exception 'Valor da recarga inválido.'; end if;
    update public.itape_accounts set settings = settings || jsonb_build_object('rechargePrice', price_cents) where owner_id = uid;

  elsif k = 'product' then
    if command->>'id' is not null then
      pid := (command->>'id')::uuid;
      select * into p from public.itape_products where id = pid and owner_id = uid and active for update;
      if not found then raise exception 'Produto não encontrado.'; end if;
      if p.stock > 0 and (command->>'cost')::bigint <> p.cost then raise exception 'O custo com estoque disponível é atualizado pelas compras.'; end if;
      update public.itape_products set name = trim(command->>'name'), sku = trim(command->>'sku'), type = trim(command->>'type'), capacity = trim(command->>'capacity'), cost = (command->>'cost')::bigint, price = (command->>'price')::bigint, tax = (command->>'tax')::numeric, minimum = (command->>'minimum')::integer,
        validity_months = coalesce((command->>'validityMonths')::integer, validity_months) where id = pid and owner_id = uid;
    else
      insert into public.itape_products(id, owner_id, name, sku, type, capacity, cost, price, tax, minimum, service, validity_months)
      values(request_id, uid, trim(command->>'name'), trim(command->>'sku'), trim(command->>'type'), trim(command->>'capacity'), (command->>'cost')::bigint, (command->>'price')::bigint, (command->>'tax')::numeric, (command->>'minimum')::integer,
        coalesce((command->>'service')::boolean, false), coalesce((command->>'validityMonths')::integer, 12));
    end if;
  elsif k = 'archive' then
    select * into p from public.itape_products where id = (command->>'productId')::uuid and owner_id = uid and active for update;
    if not found then raise exception 'Produto não encontrado.'; end if;
    if p.stock <> 0 then raise exception 'Só é possível arquivar produtos sem estoque.'; end if;
    update public.itape_products set active = false where id = p.id and owner_id = uid;

  -- Correção do saldo: contagem, perda, avaria ou uso próprio.
  elsif k = 'adjustment' then
    q := (command->>'delta')::integer;
    if q is null or q = 0 or abs(q) > 100000 then raise exception 'Informe uma quantidade diferente do estoque atual.'; end if;
    select * into p from public.itape_products where id = (command->>'productId')::uuid and owner_id = uid and active for update;
    if not found then raise exception 'Produto não encontrado.'; end if;
    if p.service then raise exception 'Serviços não têm estoque.'; end if;
    if p.stock + q < 0 then raise exception 'Estoque insuficiente de %. Disponível: % unidades.', p.name, p.stock; end if;
    insert into public.itape_movements(id, owner_id, product_id, product_name, kind, quantity, unit_price, unit_cost, tax, date, party, actor, operation_id, note)
    values(request_id, uid, p.id, p.name, case when q < 0 then 'loss' else 'gain' end, abs(q), 0, p.cost, 0, local_today, trim(command->>'reason'), actor_name, request_id, trim(coalesce(command->>'notes', '')));
    update public.itape_products set stock = stock + q where id = p.id;

  elsif k in ('sale', 'purchase', 'batch') then
    op := case when k = 'batch' then command->>'operation' else k end;
    if op is null or op not in ('sale', 'purchase') then raise exception 'Operação desconhecida.'; end if;
    list := itape_private.priced_items(uid, case when k = 'batch' then command->'items' else jsonb_build_array(command) end, 1);
    if op = 'sale' then
      c := itape_private.customer_for(uid, (command->>'customerId')::uuid, command->>'party', contact);
      -- Numeração e venda compartilham o bloqueio da conta e a mesma transação.
      select coalesce(max(number), 0) + 1 into next_number from public.itape_quotations where owner_id = uid and year = extract(year from movement_date)::integer;
      insert into public.itape_quotations(id, owner_id, number, year, date, client, phone, payment_terms, notes, company, items, status, customer_id, sold_on)
      values(request_id, uid, next_number, extract(year from movement_date)::integer, movement_date, c.name, coalesce(nullif(contact, ''), c.phone),
        trim(coalesce(command->'quotation'->>'paymentTerms', 'PIX, Transferência Bancária, Boleto 28 dias')), trim(coalesce(command->'quotation'->>'notes', '')),
        itape_private.company_copy(uid), list, 'sold', c.id, movement_date);
      -- Recarga vendida a partir do calendário: o aviso antigo se encerra.
      if command->>'validityId' is not null then
        update public.itape_validities set status = 'renewed', resolved_at = movement_date where id = (command->>'validityId')::uuid and owner_id = uid and status = 'pending' and start_date <= movement_date;
        if not found then raise exception 'Validade não encontrada ou já resolvida.'; end if;
      end if;
      perform itape_private.move_items(uid, actor_name, op, request_id, case when k = 'batch' then null else request_id end, list, movement_date, c.name, c.id, coalesce(nullif(contact, ''), c.phone), coalesce((command->>'track')::boolean, true));
      perform itape_private.add_bills(uid, request_id, 'in', c.name, c.id, 'Venda ' || lpad(next_number::text, greatest(4, length(next_number::text)), '0') || '/' || extract(year from movement_date)::text, itape_private.items_total(list), command->'payment', movement_date);
    else
      perform itape_private.move_items(uid, actor_name, op, request_id, case when k = 'batch' then null else request_id end, list, movement_date, trim(command->>'party'), null, '', false);
      perform itape_private.add_bills(uid, request_id, 'out', trim(command->>'party'), null, 'Compra de estoque', itape_private.items_total(list), command->'payment', movement_date);
    end if;

  -- Orçamento antes da venda: não mexe no estoque nem no financeiro.
  elsif k = 'quote' then
    other_date := (command->>'validUntil')::date;
    if other_date is null or other_date < movement_date or other_date > '2100-12-31'::date then raise exception 'A validade do orçamento deve ser igual ou posterior à data dele.'; end if;
    list := itape_private.priced_items(uid, command->'items', 1);
    c := itape_private.customer_for(uid, (command->>'customerId')::uuid, command->>'party', contact);
    if command->>'id' is not null then
      -- A data muda o ano, e o ano faz parte do número: editar não troca a data.
      update public.itape_quotations set client = c.name, customer_id = c.id, phone = coalesce(nullif(contact, ''), c.phone), valid_until = other_date, payment_terms = trim(command->>'paymentTerms'),
        notes = trim(coalesce(command->>'notes', '')), items = list, company = itape_private.company_copy(uid), status = 'open'
      where id = (command->>'id')::uuid and owner_id = uid and status in ('open', 'approved', 'rejected');
      if not found then raise exception 'Este orçamento não pode mais ser alterado.'; end if;
    else
      select coalesce(max(number), 0) + 1 into next_number from public.itape_quotations where owner_id = uid and year = extract(year from movement_date)::integer;
      insert into public.itape_quotations(id, owner_id, number, year, date, client, phone, payment_terms, notes, company, items, status, customer_id, valid_until)
      values(request_id, uid, next_number, extract(year from movement_date)::integer, movement_date, c.name, coalesce(nullif(contact, ''), c.phone), trim(command->>'paymentTerms'), trim(coalesce(command->>'notes', '')),
        itape_private.company_copy(uid), list, 'open', c.id, other_date);
    end if;
  elsif k = 'quote_status' then
    if coalesce(command->>'status', '') not in ('open', 'approved', 'rejected') then raise exception 'Situação inválida.'; end if;
    update public.itape_quotations set status = command->>'status' where id = (command->>'quotationId')::uuid and owner_id = uid and status in ('open', 'approved', 'rejected');
    if not found then raise exception 'Este orçamento não pode mais ser alterado.'; end if;
  elsif k = 'quote_sell' then
    select * into quote from public.itape_quotations where id = (command->>'quotationId')::uuid and owner_id = uid for update;
    if not found or quote.status not in ('open', 'approved') then raise exception 'Só um orçamento em aberto ou aprovado vira venda.'; end if;
    if movement_date < quote.date then raise exception 'A venda não pode ser anterior ao orçamento.'; end if;
    if exists(select 1 from public.itape_orders where quotation_id = quote.id and status in ('open', 'doing', 'ready')) then raise exception 'Este orçamento está em uma ordem de serviço. Conclua a ordem para registrar a venda.'; end if;
    update public.itape_quotations set status = 'sold', sold_on = movement_date where id = quote.id;
    perform itape_private.move_items(uid, actor_name, 'sale', quote.id, null, quote.items, movement_date, quote.client, quote.customer_id, quote.phone, coalesce((command->>'track')::boolean, true));
    perform itape_private.add_bills(uid, quote.id, 'in', quote.client, quote.customer_id, 'Venda ' || lpad(quote.number::text, greatest(4, length(quote.number::text)), '0') || '/' || quote.year, itape_private.items_total(quote.items), command->'payment', movement_date);

  -- Desfaz uma venda, compra ou despesa lançada por engano, como se não tivesse
  -- acontecido. O registro continua no histórico, marcado como cancelado.
  elsif k = 'operation_cancel' then
    operation := (command->>'operationId')::uuid;
    if length(trim(coalesce(command->>'reason', ''))) not between 1 and 240 then raise exception 'Informe o motivo do cancelamento.'; end if;
    if exists(select 1 from public.itape_movements where owner_id = uid and operation_id = operation and kind = 'return') then raise exception 'Esta venda já tem devolução. Devolva os itens restantes em vez de cancelar.'; end if;
    for m in select * from public.itape_movements where owner_id = uid and operation_id = operation and kind in ('sale', 'purchase') and cancelled_at is null order by created_at desc, id for update loop
      touched := true;
      if m.kind = 'sale' then
        perform itape_private.restock(uid, m.product_id, m.quantity, m.unit_cost);
      else
        select * into p from public.itape_products where id = m.product_id and owner_id = uid for update;
        if p.stock < m.quantity then raise exception 'Parte das unidades de % desta compra já saiu do estoque. Cancele as vendas antes ou use o ajuste de estoque.', p.name; end if;
        update public.itape_products set stock = stock - m.quantity,
          cost = case when stock > m.quantity then least(100000000, greatest(0, round((stock::numeric * cost - m.quantity::numeric * m.unit_cost) / (stock - m.quantity)))) else cost end
        where id = p.id;
      end if;
      update public.itape_movements set cancelled_at = now(), note = trim(command->>'reason') where id = m.id;
      update public.itape_validities set status = 'dismissed', resolved_at = local_today where owner_id = uid and movement_id = m.id and status = 'pending';
    end loop;
    update public.itape_quotations set status = 'cancelled' where id = operation and owner_id = uid and status = 'sold';
    update public.itape_orders set status = 'ready', finished_on = null where owner_id = uid and quotation_id = operation and status = 'done';
    update public.itape_expenses set cancelled_at = now() where id = operation and owner_id = uid and cancelled_at is null;
    touched := touched or found;
    update public.itape_bills set status = 'cancelled' where owner_id = uid and operation_id = operation and status <> 'cancelled';
    if not (touched or found) then raise exception 'Registro não encontrado ou já cancelado.'; end if;

  -- Devolução do cliente, inteira ou de parte dos itens, na data em que voltou.
  elsif k = 'sale_return' then
    operation := (command->>'operationId')::uuid;
    if jsonb_typeof(command->'items') is distinct from 'array' or jsonb_array_length(command->'items') not between 1 and 20 then raise exception 'Itens inválidos.'; end if;
    rest := 0;
    for item in select value from jsonb_array_elements(command->'items') loop
      q := (item->>'quantity')::integer;
      select * into m from public.itape_movements where id = (item->>'movementId')::uuid and owner_id = uid and operation_id = operation and kind = 'sale' and cancelled_at is null for update;
      if not found then raise exception 'Venda não encontrada ou já cancelada.'; end if;
      if movement_date < m.date then raise exception 'A devolução não pode ser anterior à venda.'; end if;
      if q is null or q < 1 or q > m.quantity - coalesce((select sum(quantity) from public.itape_movements where origin_id = m.id and kind = 'return'), 0) then raise exception 'A quantidade devolvida passa do que foi vendido.'; end if;
      -- Item que não volta ao estoque continua como custo: foi uma perda.
      touched := coalesce((command->>'restock')::boolean, true) and not m.service;
      insert into public.itape_movements(id, owner_id, product_id, product_name, kind, quantity, unit_price, unit_cost, tax, date, party, actor, quotation_id, operation_id, customer_id, origin_id, service, note)
      values(pg_catalog.gen_random_uuid(), uid, m.product_id, m.product_name, 'return', q, m.unit_price, case when touched then m.unit_cost else 0 end, m.tax, movement_date, m.party, actor_name, m.quotation_id, operation, m.customer_id, m.id, m.service, trim(coalesce(command->>'reason', '')));
      if touched then perform itape_private.restock(uid, m.product_id, q, m.unit_cost); end if;
      rest := rest + q::numeric * m.unit_price;
      update public.itape_validities set quantity = quantity - q where owner_id = uid and movement_id = m.id and status = 'pending' and quantity > q;
      if not found then
        update public.itape_validities set status = 'dismissed', resolved_at = local_today where owner_id = uid and movement_id = m.id and status = 'pending';
      end if;
    end loop;
    -- Primeiro abate o que o cliente ainda deve, da última parcela para a
    -- primeira. O que sobrar foi dinheiro recebido: sai como devolução paga.
    for bill in select * from public.itape_bills where owner_id = uid and operation_id = operation and direction = 'in' and status = 'open' order by due_date desc, installment desc for update loop
      exit when rest <= 0;
      if bill.amount <= rest then update public.itape_bills set status = 'cancelled' where id = bill.id;
      else update public.itape_bills set amount = amount - rest where id = bill.id; end if;
      rest := rest - least(rest, bill.amount);
    end loop;
    if rest > 0 then
      insert into public.itape_bills(owner_id, direction, operation_id, customer_id, party, description, amount, due_date, status, paid_on)
      values(uid, 'out', operation, m.customer_id, m.party, 'Devolução ao cliente', rest, movement_date, 'paid', movement_date);
    end if;

  elsif k = 'customer' then
    if command->>'id' is not null then
      update public.itape_customers set name = trim(command->>'name'), document = command->>'document', state_registration = trim(command->>'stateRegistration'), phone = contact, email = trim(command->>'email'), zip = command->>'zip', street = trim(command->>'street'), number = trim(command->>'number'),
        complement = trim(command->>'complement'), district = trim(command->>'district'), city = trim(command->>'city'), state = command->>'state', notes = trim(command->>'notes')
      where id = (command->>'id')::uuid and owner_id = uid and active;
      if not found then raise exception 'Cliente não encontrado.'; end if;
    else
      insert into public.itape_customers(id, owner_id, name, document, state_registration, phone, email, zip, street, number, complement, district, city, state, notes)
      values(request_id, uid, trim(command->>'name'), command->>'document', trim(command->>'stateRegistration'), contact, trim(command->>'email'), command->>'zip', trim(command->>'street'), trim(command->>'number'), trim(command->>'complement'), trim(command->>'district'), trim(command->>'city'), command->>'state', trim(command->>'notes'));
    end if;
  elsif k = 'customer_archive' then
    if exists(select 1 from public.itape_bills where owner_id = uid and customer_id = (command->>'customerId')::uuid and status = 'open') then raise exception 'Este cliente tem valores em aberto. Receba ou cancele antes de arquivar.'; end if;
    update public.itape_customers set active = false where id = (command->>'customerId')::uuid and owner_id = uid and active;
    if not found then raise exception 'Cliente não encontrado.'; end if;

  elsif k = 'unit' then
    if not exists(select 1 from public.itape_customers where id = (command->>'customerId')::uuid and owner_id = uid and active) then raise exception 'Cliente não encontrado.'; end if;
    if command->>'id' is not null then
      update public.itape_units set type = trim(command->>'type'), capacity = trim(command->>'capacity'), serial = trim(command->>'serial'), brand = trim(command->>'brand'), made_year = (command->>'madeYear')::integer, seal = trim(command->>'seal'), location = trim(command->>'location'),
        last_service = (command->>'lastService')::date, next_service = (command->>'nextService')::date, last_hydro = (command->>'lastHydro')::date, next_hydro = (command->>'nextHydro')::date, notes = trim(command->>'notes')
      where id = (command->>'id')::uuid and owner_id = uid and customer_id = (command->>'customerId')::uuid and active;
      if not found then raise exception 'Extintor não encontrado.'; end if;
    else
      insert into public.itape_units(id, owner_id, customer_id, type, capacity, serial, brand, made_year, seal, location, last_service, next_service, last_hydro, next_hydro, notes)
      values(request_id, uid, (command->>'customerId')::uuid, trim(command->>'type'), trim(command->>'capacity'), trim(command->>'serial'), trim(command->>'brand'), (command->>'madeYear')::integer, trim(command->>'seal'), trim(command->>'location'),
        (command->>'lastService')::date, (command->>'nextService')::date, (command->>'lastHydro')::date, (command->>'nextHydro')::date, trim(command->>'notes'));
    end if;
  elsif k = 'unit_archive' then
    update public.itape_units set active = false where id = (command->>'unitId')::uuid and owner_id = uid and active;
    if not found then raise exception 'Extintor não encontrado.'; end if;

  elsif k = 'order' then
    other_date := (command->>'promisedOn')::date;
    list := itape_private.priced_items(uid, command->'items', 0);
    c := itape_private.customer_for(uid, (command->>'customerId')::uuid, command->>'party', contact);
    if jsonb_typeof(command->'unitIds') is distinct from 'array' or jsonb_array_length(command->'unitIds') > 100 then raise exception 'Uma ordem aceita até 100 extintores.'; end if;
    select coalesce(jsonb_agg(jsonb_build_object('unitId', u.id, 'type', u.type, 'capacity', u.capacity, 'serial', u.serial, 'location', u.location) order by u.location, u.serial, u.id), '[]'::jsonb) into unit_list
    from public.itape_units u where u.owner_id = uid and u.customer_id = c.id and u.active and u.id in (select value::uuid from jsonb_array_elements_text(command->'unitIds'));
    if jsonb_array_length(unit_list) <> (select count(distinct value) from jsonb_array_elements_text(command->'unitIds')) then raise exception 'Escolha extintores deste cliente.'; end if;
    if command->>'id' is not null then
      update public.itape_orders set customer_id = c.id, client = c.name, phone = coalesce(nullif(contact, ''), c.phone), promised_on = other_date, technician = trim(command->>'technician'), notes = trim(command->>'notes'), items = list, units = unit_list
      where id = (command->>'id')::uuid and owner_id = uid and status in ('open', 'doing', 'ready');
      if not found then raise exception 'Esta ordem não pode mais ser alterada.'; end if;
    else
      if command->>'quotationId' is not null then
        select * into quote from public.itape_quotations where id = (command->>'quotationId')::uuid and owner_id = uid for update;
        if not found or quote.status not in ('open', 'approved') or quote.customer_id is distinct from c.id then raise exception 'Só um orçamento em aberto ou aprovado deste cliente vira ordem de serviço.'; end if;
        if exists(select 1 from public.itape_orders where quotation_id = quote.id and status <> 'cancelled') then raise exception 'Este orçamento já tem uma ordem de serviço.'; end if;
        update public.itape_quotations set status = 'approved' where id = quote.id;
      end if;
      select coalesce(max(number), 0) + 1 into next_number from public.itape_orders where owner_id = uid and year = extract(year from movement_date)::integer;
      insert into public.itape_orders(id, owner_id, number, year, customer_id, client, phone, opened_on, promised_on, technician, notes, quotation_id, company, items, units)
      values(request_id, uid, next_number, extract(year from movement_date)::integer, c.id, c.name, coalesce(nullif(contact, ''), c.phone), movement_date, other_date, trim(command->>'technician'), trim(command->>'notes'), (command->>'quotationId')::uuid, itape_private.company_copy(uid), list, unit_list);
    end if;
  elsif k = 'order_status' then
    if coalesce(command->>'status', '') not in ('open', 'doing', 'ready', 'cancelled') then raise exception 'Situação inválida.'; end if;
    update public.itape_orders set status = command->>'status' where id = (command->>'orderId')::uuid and owner_id = uid and status in ('open', 'doing', 'ready');
    if not found then raise exception 'Esta ordem não pode mais ser alterada.'; end if;
  -- Entrega: registra a venda dos itens e atualiza cada extintor.
  elsif k = 'order_finish' then
    select * into ord from public.itape_orders where id = (command->>'orderId')::uuid and owner_id = uid and status in ('open', 'doing', 'ready') for update;
    if not found then raise exception 'Esta ordem não pode mais ser alterada.'; end if;
    if movement_date < ord.opened_on then raise exception 'A entrega não pode ser anterior à abertura da ordem.'; end if;
    if jsonb_typeof(command->'units') is distinct from 'array' then raise exception 'Extintores inválidos.'; end if;
    unit_list := '[]'::jsonb;
    for item in select value from jsonb_array_elements(ord.units) loop
      select value into list from jsonb_array_elements(command->'units') where value->>'unitId' = item->>'unitId' limit 1;
      if not found or coalesce((list->>'level')::integer, 0) not between 1 and 3 or coalesce(list->>'result', '') not in ('approved', 'condemned') then raise exception 'Informe o serviço feito em cada extintor da ordem.'; end if;
      other_date := case when (list->>'hydro')::boolean then coalesce((list->>'nextHydro')::date, (movement_date + interval '60 months')::date) end;
      if other_date <= movement_date then raise exception 'O próximo teste hidrostático deve ser depois da entrega.'; end if;
      unit_list := unit_list || jsonb_build_array(item || jsonb_build_object('level', (list->>'level')::integer, 'seal', left(trim(coalesce(list->>'seal', '')), 60), 'hydro', coalesce((list->>'hydro')::boolean, false), 'nextHydro', other_date, 'result', list->>'result'));
      -- Condenado sai de uso; aprovado recebe o selo e as novas datas.
      update public.itape_units set active = active and list->>'result' = 'approved',
        seal = case when list->>'result' = 'approved' then coalesce(nullif(left(trim(coalesce(list->>'seal', '')), 60), ''), seal) else seal end,
        last_service = movement_date,
        next_service = case when list->>'result' = 'approved' then (movement_date + interval '12 months')::date end,
        last_hydro = case when (list->>'hydro')::boolean then movement_date else last_hydro end,
        next_hydro = case when (list->>'hydro')::boolean then other_date else next_hydro end
      where id = (item->>'unitId')::uuid and owner_id = uid;
    end loop;
    operation := null;
    if jsonb_array_length(ord.items) > 0 then
      select * into quote from public.itape_quotations where id = ord.quotation_id and owner_id = uid and status in ('open', 'approved', 'rejected') for update;
      if found then
        operation := quote.id;
        next_number := quote.number;
        update public.itape_quotations set status = 'sold', sold_on = movement_date, items = ord.items, client = ord.client, customer_id = ord.customer_id where id = quote.id;
        q := quote.year;
      else
        operation := request_id;
        q := extract(year from movement_date)::integer;
        select coalesce(max(number), 0) + 1 into next_number from public.itape_quotations where owner_id = uid and year = q;
        insert into public.itape_quotations(id, owner_id, number, year, date, client, phone, payment_terms, notes, company, items, status, customer_id, sold_on)
        values(request_id, uid, next_number, q, movement_date, ord.client, ord.phone, trim(coalesce(nullif(trim(command->>'paymentTerms'), ''), 'PIX, Transferência Bancária, Boleto 28 dias')),
          'Ordem de serviço ' || lpad(ord.number::text, greatest(4, length(ord.number::text)), '0') || '/' || ord.year, itape_private.company_copy(uid), ord.items, 'sold', ord.customer_id, movement_date);
      end if;
      perform itape_private.move_items(uid, actor_name, 'sale', operation, null, ord.items, movement_date, ord.client, ord.customer_id, ord.phone, coalesce((command->>'track')::boolean, true));
      perform itape_private.add_bills(uid, operation, 'in', ord.client, ord.customer_id, 'Venda ' || lpad(next_number::text, greatest(4, length(next_number::text)), '0') || '/' || q, itape_private.items_total(ord.items), command->'payment', movement_date);
    end if;
    update public.itape_orders set status = 'done', finished_on = movement_date, units = unit_list, quotation_id = coalesce(operation, quotation_id) where id = ord.id;

  elsif k = 'receivable' then
    c := itape_private.customer_for(uid, (command->>'customerId')::uuid, command->>'party', contact);
    insert into public.itape_bills(id, owner_id, direction, operation_id, customer_id, party, description, amount, due_date)
    values(request_id, uid, 'in', request_id, c.id, c.name, trim(command->>'description'), (command->>'amount')::bigint, (command->>'dueDate')::date);
  -- Recebimento ou pagamento. Um valor menor que o da parcela deixa o restante
  -- em aberto, com o mesmo vencimento.
  elsif k = 'bill_pay' then
    select * into bill from public.itape_bills where id = (command->>'billId')::uuid and owner_id = uid and status = 'open' for update;
    if not found then raise exception 'Conta não encontrada ou já resolvida.'; end if;
    price_cents := (command->>'amount')::bigint;
    if price_cents is null or price_cents < 1 or price_cents > bill.amount then raise exception 'Informe um valor até o total da parcela.'; end if;
    if price_cents < bill.amount then
      insert into public.itape_bills(id, owner_id, direction, operation_id, customer_id, party, description, amount, installment, installments, due_date, method)
      values(request_id, uid, bill.direction, bill.operation_id, bill.customer_id, bill.party, bill.description, bill.amount - price_cents, bill.installment, bill.installments, bill.due_date, bill.method);
    end if;
    update public.itape_bills set status = 'paid', paid_on = movement_date, amount = price_cents, method = coalesce(nullif(command->>'method', ''), method) where id = bill.id;
  elsif k = 'bill_reopen' then
    update public.itape_bills set status = 'open', paid_on = null where id = (command->>'billId')::uuid and owner_id = uid and status = 'paid' and description <> 'Devolução ao cliente';
    if not found then raise exception 'Conta não encontrada ou já em aberto.'; end if;
  elsif k = 'bill_update' then
    select * into bill from public.itape_bills where id = (command->>'billId')::uuid and owner_id = uid and status = 'open' for update;
    if not found then raise exception 'Conta não encontrada ou já resolvida.'; end if;
    -- O valor só muda em uma despesa inteira em aberto, junto com a despesa.
    price_cents := coalesce((command->>'amount')::bigint, bill.amount);
    if price_cents <> bill.amount then
      if price_cents < 1 or price_cents > 100000000 then raise exception 'Informe um valor maior que zero.'; end if;
      update public.itape_expenses set amount = price_cents where id = bill.operation_id and owner_id = uid and cancelled_at is null and amount = bill.amount and bill.installments = 1;
      if not found then raise exception 'Só é possível mudar o valor de uma despesa inteira em aberto.'; end if;
    end if;
    update public.itape_bills set due_date = (command->>'dueDate')::date, amount = price_cents where id = bill.id;

  -- Despesa de todo mês. A alteração vale para as próximas contas; as já
  -- lançadas ficam como estão. Quem lança é post_fixed.
  elsif k = 'fixed' then
    price_cents := (command->>'amount')::bigint;
    q := (command->>'day')::integer;
    if length(trim(coalesce(command->>'description', ''))) not between 1 and 120 or price_cents is null or price_cents not between 1 and 100000000 or q is null or q not between 1 and 31 then
      raise exception 'Confira a descrição, o valor e o dia da despesa fixa.';
    end if;
    select coalesce(settings->'fixed', '[]'::jsonb) into list from public.itape_accounts where owner_id = uid;
    if command->>'id' is not null then
      select value into item from jsonb_array_elements(list) where value->>'id' = command->>'id';
      if not found then raise exception 'Despesa fixa não encontrada.'; end if;
      item := item || jsonb_build_object('description', trim(command->>'description'), 'amount', price_cents, 'day', q, 'next', itape_private.fixed_due((item->>'next')::date, q));
      select jsonb_agg(case when f.value->>'id' = command->>'id' then item else f.value end order by f.ordinality) into list from jsonb_array_elements(list) with ordinality f;
    else
      if jsonb_array_length(list) >= 60 then raise exception 'Limite de 60 despesas fixas atingido.'; end if;
      -- Dia que já passou começa no mês seguinte, a menos que a pessoa peça.
      other_date := itape_private.fixed_due(local_today, q);
      if other_date < local_today and not coalesce((command->>'thisMonth')::boolean, false) then
        other_date := itape_private.fixed_due((local_today - (extract(day from local_today)::integer - 1) + interval '1 month')::date, q);
      end if;
      list := list || jsonb_build_array(jsonb_build_object('id', request_id, 'description', trim(command->>'description'), 'amount', price_cents, 'day', q, 'next', other_date));
    end if;
    update public.itape_accounts set settings = settings || jsonb_build_object('fixed', list) where owner_id = uid;
    perform itape_private.post_fixed();
  elsif k = 'fixed_remove' then
    select coalesce(settings->'fixed', '[]'::jsonb) into list from public.itape_accounts where owner_id = uid;
    if not exists(select 1 from jsonb_array_elements(list) where value->>'id' = command->>'fixedId') then raise exception 'Despesa fixa não encontrada.'; end if;
    select coalesce(jsonb_agg(f.value order by f.ordinality), '[]'::jsonb) into list from jsonb_array_elements(list) with ordinality f where f.value->>'id' <> command->>'fixedId';
    update public.itape_accounts set settings = settings || jsonb_build_object('fixed', list) where owner_id = uid;

  elsif k = 'reminder' then
    movement_date := (command->>'date')::date;
    if movement_date is null or movement_date < '2000-01-01'::date or movement_date > '2100-12-31'::date then raise exception 'Data inválida.'; end if;
    insert into public.itape_reminders(id, owner_id, title, date, notes)
    values(request_id, uid, trim(command->>'title'), movement_date, trim(coalesce(command->>'notes', '')));
  elsif k = 'reminder_complete' then
    update public.itape_reminders set status = 'done' where id = (command->>'reminderId')::uuid and owner_id = uid and status = 'pending';
    if not found then raise exception 'Lembrete não encontrado ou já concluído.'; end if;

  -- Validade registrada à mão (recarga ou extintor vendido fora do sistema).
  elsif k = 'validity' then
    movement_date := (command->>'startDate')::date;
    if movement_date is null or movement_date > local_today or movement_date < '2000-01-01'::date then raise exception 'Data inválida.'; end if;
    q := (command->>'quantity')::integer;
    if q is null or q < 1 or q > 100000 then raise exception 'Quantidade inválida.'; end if;
    c := itape_private.customer_for(uid, (command->>'customerId')::uuid, command->>'client', contact);
    insert into public.itape_validities(id, owner_id, client, phone, item, quantity, start_date, due_date, customer_id)
    values(request_id, uid, c.name, coalesce(nullif(contact, ''), c.phone), trim(command->>'item'), q, movement_date, (movement_date + interval '12 months')::date, c.id);
  -- A recarga fecha o ciclo atual e abre o próximo, para o mesmo cliente.
  elsif k = 'validity_renew' then
    select * into v from public.itape_validities where id = (command->>'validityId')::uuid and owner_id = uid and status = 'pending' for update;
    if not found then raise exception 'Validade não encontrada ou já resolvida.'; end if;
    if movement_date < v.start_date then raise exception 'A renovação deve ser igual ou posterior ao início da validade.'; end if;
    update public.itape_validities set status = 'renewed', resolved_at = movement_date where id = v.id and owner_id = uid;
    insert into public.itape_validities(id, owner_id, client, phone, item, quantity, start_date, due_date, customer_id)
    values(request_id, uid, v.client, v.phone, v.item, v.quantity, movement_date, (movement_date + interval '12 months')::date, v.customer_id);
  elsif k = 'validity_dismiss' then
    select * into v from public.itape_validities where id = (command->>'validityId')::uuid and owner_id = uid and status = 'pending' for update;
    if not found then raise exception 'Validade não encontrada ou já resolvida.'; end if;
    update public.itape_validities set status = 'dismissed', resolved_at = local_today where id = v.id and owner_id = uid;

  elsif k = 'expense' then
    insert into public.itape_expenses(id, owner_id, description, amount, date, actor) values(request_id, uid, trim(command->>'description'), (command->>'amount')::bigint, movement_date, actor_name);
    perform itape_private.add_bills(uid, request_id, 'out', trim(command->>'description'), null, 'Despesa', (command->>'amount')::bigint, command->'payment', movement_date);
  else raise exception 'Operação desconhecida.';
  end if;
  insert into itape_private.requests(owner_id, request_id, command) values(uid, request_id, command);
  update public.itape_accounts set version = version + 1 where owner_id = uid;
end;
$$;
revoke all on function public.itape_state() from public, anon;
revoke all on function itape_private.apply_command(jsonb, uuid, integer) from public, anon;
grant execute on function public.itape_state(), itape_private.apply_command(jsonb, uuid, integer) to authenticated;
-- Partes internas de apply_command: recebem a conta por parâmetro.
revoke all on function itape_private.customer_for(uuid, uuid, text, text), itape_private.add_bills(uuid, uuid, text, text, uuid, text, numeric, jsonb, date), itape_private.priced_items(uuid, jsonb, integer), itape_private.items_total(jsonb), itape_private.company_copy(uuid),
  itape_private.move_items(uuid, text, text, uuid, uuid, jsonb, date, text, uuid, text, boolean), itape_private.restock(uuid, uuid, integer, bigint), itape_private.item_label(public.itape_products) from public, anon, authenticated;
revoke all on function itape_private.product_json(public.itape_products), itape_private.movement_json(public.itape_movements), itape_private.expense_json(public.itape_expenses), itape_private.quotation_json(public.itape_quotations), itape_private.bill_json(public.itape_bills),
  itape_private.customer_json(public.itape_customers), itape_private.unit_json(public.itape_units), itape_private.order_json(public.itape_orders) from public, anon;
grant execute on function itape_private.product_json(public.itape_products), itape_private.movement_json(public.itape_movements), itape_private.expense_json(public.itape_expenses), itape_private.quotation_json(public.itape_quotations), itape_private.bill_json(public.itape_bills),
  itape_private.customer_json(public.itape_customers), itape_private.unit_json(public.itape_units), itape_private.order_json(public.itape_orders) to authenticated;

-- Janela de dados. itape_state devolve o histórico inteiro, e a resposta
-- cresce a cada venda até passar do limite da hospedagem. A tela passa a
-- receber só o mês atual e o anterior (movimentações e despesas), as validades
-- e lembretes pendentes e as contagens da conta. Períodos anteriores,
-- orçamentos e a exportação vêm sob demanda. itape_state e itape_command
-- continuam aqui para a versão anterior do site.
create index if not exists itape_quotations_owner_date on public.itape_quotations(owner_id, date desc, number desc);
create index if not exists itape_validities_owner_start on public.itape_validities(owner_id, start_date);
create index if not exists itape_validities_owner_pending on public.itape_validities(owner_id, due_date) where status = 'pending';

create or replace function public.itape_snapshot() returns jsonb
language plpgsql volatile security invoker set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  local_today date := (now() at time zone 'America/Sao_Paulo')::date;
  window_start date := (date_trunc('month', (now() at time zone 'America/Sao_Paulo')::date) - interval '1 month')::date;
begin
  if not itape_private.account_active() then raise exception 'Acesso suspenso. Entre em contato para reativar sua assinatura.'; end if;
  -- As despesas fixas do mês entram aqui: não há tarefa agendada no banco.
  perform itape_private.post_fixed();
  return jsonb_build_object(
    'since', window_start,
    'version', coalesce((select version from public.itape_accounts where owner_id = uid), 0),
    'company', (select company from public.itape_accounts where owner_id = uid),
    -- 'fixed' sempre presente: é como a tela sabe que o banco tem despesas fixas.
    'settings', '{"fixed": []}'::jsonb || coalesce((select settings from public.itape_accounts where owner_id = uid), '{}'::jsonb),
    'products', coalesce((select jsonb_agg(itape_private.product_json(p) order by p.sku) from public.itape_products p where owner_id = uid), '[]'::jsonb),
    'movements', coalesce((select jsonb_agg(itape_private.movement_json(m) order by m.date, m.created_at) from public.itape_movements m where owner_id = uid and m.date >= window_start), '[]'::jsonb),
    'expenses', coalesce((select jsonb_agg(itape_private.expense_json(e) order by e.date, e.created_at) from public.itape_expenses e where owner_id = uid and e.date >= window_start), '[]'::jsonb),
    -- Pendentes, só com os campos que a tela usa: são a maior parte da
    -- resposta de uma loja movimentada (um ano de vendas a renovar).
    'validities', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'client', v.client, 'phone', v.phone, 'item', v.item, 'quantity', v.quantity, 'startDate', v.start_date, 'dueDate', v.due_date, 'status', v.status) order by v.due_date, v.created_at) from public.itape_validities v where owner_id = uid and v.status = 'pending'), '[]'::jsonb),
    'reminders', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'date', r.date, 'notes', r.notes, 'status', r.status, 'createdAt', r.created_at) order by r.date, r.created_at) from public.itape_reminders r where owner_id = uid and (r.status = 'pending' or r.date >= window_start)), '[]'::jsonb),
    -- Todos os clientes ativos, só o necessário para escolher e buscar; o
    -- cadastro completo e o histórico vêm de itape_customer.
    'customers', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'document', c.document, 'phone', c.phone, 'city', c.city, 'active', true) order by lower(c.name)) from public.itape_customers c where owner_id = uid and c.active), '[]'::jsonb),
    -- Tudo o que está em aberto, de qualquer data, e o que foi pago na janela.
    'bills', coalesce((select jsonb_agg(itape_private.bill_json(b) order by b.due_date, b.created_at) from public.itape_bills b where owner_id = uid and (b.status = 'open' or (b.status = 'paid' and b.paid_on >= window_start))), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(itape_private.order_json(o) order by o.opened_on, o.number) from public.itape_orders o where owner_id = uid and o.status in ('open', 'doing', 'ready')), '[]'::jsonb),
    'counts', jsonb_build_object(
      'sales', (select count(*) from public.itape_movements where owner_id = uid and kind = 'sale'),
      'purchases', (select count(*) from public.itape_movements where owner_id = uid and kind = 'purchase'),
      'quotations', (select count(*) from public.itape_quotations where owner_id = uid),
      'openQuotations', (select count(*) from public.itape_quotations where owner_id = uid and status in ('open', 'approved')),
      -- Primeiro registro da conta: a exportação busca mês a mês a partir daqui.
      'firstDate', least(
        (select min(date) from public.itape_movements where owner_id = uid),
        (select min(date) from public.itape_expenses where owner_id = uid),
        (select min(date) from public.itape_quotations where owner_id = uid),
        (select min(start_date) from public.itape_validities where owner_id = uid),
        (select min(date) from public.itape_reminders where owner_id = uid and date <= local_today),
        (select min(due_date) from public.itape_bills where owner_id = uid and due_date <= local_today)
      )
    )
  );
end;
$$;

-- Um período anterior à janela: relatórios de meses passados e, com
-- full_export, a exportação completa, feita mês a mês.
create or replace function public.itape_history(from_date date, to_date date, full_export boolean) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if not itape_private.account_active() then raise exception 'Acesso suspenso. Entre em contato para reativar sua assinatura.'; end if;
  if from_date is null or to_date is null or full_export is null or to_date < from_date or to_date - from_date > 400 then raise exception 'Período inválido.'; end if;
  return jsonb_build_object(
    'from', from_date,
    'to', to_date,
    'movements', coalesce((select jsonb_agg(itape_private.movement_json(m) order by m.date, m.created_at) from public.itape_movements m where owner_id = uid and m.date between from_date and to_date), '[]'::jsonb),
    'expenses', coalesce((select jsonb_agg(itape_private.expense_json(e) order by e.date, e.created_at) from public.itape_expenses e where owner_id = uid and e.date between from_date and to_date), '[]'::jsonb),
    'bills', coalesce((select jsonb_agg(itape_private.bill_json(b) order by b.paid_on, b.created_at) from public.itape_bills b where owner_id = uid and (
      (b.status = 'paid' and b.paid_on between from_date and to_date) or (full_export and b.status <> 'paid' and b.due_date between from_date and to_date))), '[]'::jsonb)
  ) || case when full_export then jsonb_build_object(
    'quotations', coalesce((select jsonb_agg(itape_private.quotation_json(q) order by q.date, q.number) from public.itape_quotations q where owner_id = uid and q.date between from_date and to_date), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(itape_private.order_json(o) order by o.opened_on, o.number) from public.itape_orders o where owner_id = uid and o.opened_on between from_date and to_date), '[]'::jsonb),
    'validities', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'client', v.client, 'phone', v.phone, 'item', v.item, 'quantity', v.quantity, 'startDate', v.start_date, 'dueDate', v.due_date, 'status', v.status, 'movementId', v.movement_id, 'resolvedAt', v.resolved_at, 'createdAt', v.created_at) order by v.start_date, v.created_at) from public.itape_validities v where owner_id = uid and v.start_date between from_date and to_date), '[]'::jsonb),
    'reminders', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'date', r.date, 'notes', r.notes, 'status', r.status, 'createdAt', r.created_at) order by r.date, r.created_at) from public.itape_reminders r where owner_id = uid and r.date between from_date and to_date), '[]'::jsonb)
  ) else '{}'::jsonb end;
end;
$$;

-- Orçamentos de todos os períodos, 10 por página, com a mesma busca da tela:
-- nome do cliente ou número no formato 0001/2026. Mantida para a versão
-- anterior do site; a atual usa itape_search.
create or replace function public.itape_quotations(search text, page integer) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  return public.itape_search('quotations', search, 'all', page, 10);
end;
$$;

-- Texto como a pessoa digita na busca: sem diferença de maiúscula, acento ou
-- número pequeno (CO₂ = co2). O site faz o mesmo em src/lib/text.ts.
create or replace function itape_private.fold(raw text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(normalize(coalesce(raw, ''), nfkd), '[\u0300-\u036f]', '', 'g'));
$$;
-- Todas as palavras digitadas precisam aparecer, em qualquer ordem.
create or replace function itape_private.matches(raw text, search text) returns boolean
language sql immutable set search_path = '' as $$
  select not exists(
    select 1 from regexp_split_to_table(itape_private.fold(search), '\s+') as t(word)
    where strpos(itape_private.fold(raw), t.word) = 0);
$$;
revoke all on function itape_private.fold(text), itape_private.matches(text, text) from public, anon;
grant execute on function itape_private.fold(text), itape_private.matches(text, text) to authenticated;

-- Listas longas, por página: orçamentos, ordens, clientes e extintores.
create or replace function public.itape_search(what text, search text, filter text, page integer, size integer) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  needle text := trim(coalesce(search, ''));
  pick text := coalesce(filter, 'all');
  local_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not itape_private.account_active() then raise exception 'Acesso suspenso. Entre em contato para reativar sua assinatura.'; end if;
  if length(needle) > 120 or page is null or page < 0 or page > 100000 or size is null or size < 1 or size > 500 then raise exception 'Busca inválida.'; end if;
  if what = 'quotations' then
    return (
      with found as (
        select q.* from public.itape_quotations q
        where q.owner_id = uid
          and (pick = 'all' or q.status = pick or (pick = 'pending' and q.status in ('open', 'approved')))
          and (needle = '' or itape_private.matches(q.client || ' ' || repeat('0', greatest(0, 4 - length(q.number::text))) || q.number::text || '/' || q.year::text, needle))
      )
      select jsonb_build_object('total', (select count(*) from found), 'items', coalesce((
        select jsonb_agg(itape_private.quotation_json(q) || jsonb_build_object('orderId', (select o.id from public.itape_orders o where o.quotation_id = q.id and o.status <> 'cancelled' limit 1)) order by q.date desc, q.number desc)
        from public.itape_quotations q where q.id in (select id from found order by date desc, number desc offset page * size limit size)), '[]'::jsonb))
    );
  elsif what = 'orders' then
    return (
      with found as (
        select o.* from public.itape_orders o
        where o.owner_id = uid
          and (pick = 'all' or o.status = pick or (pick = 'pending' and o.status in ('open', 'doing', 'ready')))
          and (needle = '' or itape_private.matches(o.client || ' ' || repeat('0', greatest(0, 4 - length(o.number::text))) || o.number::text || '/' || o.year::text, needle)
            or exists(select 1 from jsonb_array_elements(o.units) u where itape_private.matches(coalesce(u.value->>'serial', '') || ' ' || coalesce(u.value->>'seal', ''), needle)))
      )
      select jsonb_build_object('total', (select count(*) from found), 'items', coalesce((
        select jsonb_agg(itape_private.order_json(o) order by o.opened_on desc, o.number desc)
        from public.itape_orders o where o.id in (select id from found order by opened_on desc, number desc offset page * size limit size)), '[]'::jsonb))
    );
  elsif what = 'customers' then
    return jsonb_build_object('total', (select count(*) from public.itape_customers where owner_id = uid), 'items', coalesce((
      select jsonb_agg(itape_private.customer_json(c) order by c.created_at, c.id)
      from public.itape_customers c where c.id in (select id from public.itape_customers where owner_id = uid order by created_at, id offset page * size limit size)), '[]'::jsonb));
  elsif what = 'units' then
    return (
      with found as (
        select u.id, u.next_service, u.next_hydro, least(u.next_service, u.next_hydro) as due, u.created_at from public.itape_units u join public.itape_customers c on c.id = u.customer_id
        where u.owner_id = uid and (u.active or pick = 'every')
          and (pick in ('all', 'every') or (pick = 'service' and u.next_service <= local_today + 30) or (pick = 'hydro' and u.next_hydro <= local_today + 90))
          and (needle = '' or itape_private.matches(c.name || ' ' || u.serial || ' ' || u.seal || ' ' || u.location || ' ' || u.type || ' ' || u.capacity, needle))
      )
      select jsonb_build_object('total', (select count(*) from found), 'items', coalesce((
        select jsonb_agg(itape_private.unit_json(u) || jsonb_build_object('client', c.name) order by least(u.next_service, u.next_hydro) nulls last, u.created_at, u.id)
        from public.itape_units u join public.itape_customers c on c.id = u.customer_id
        where u.id in (select id from found order by due nulls last, created_at, id offset page * size limit size)), '[]'::jsonb))
    );
  end if;
  raise exception 'Busca inválida.';
end;
$$;

-- Ficha do cliente: cadastro completo, extintores e histórico.
create or replace function public.itape_customer(customer uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  c public.itape_customers%rowtype;
begin
  if not itape_private.account_active() then raise exception 'Acesso suspenso. Entre em contato para reativar sua assinatura.'; end if;
  select * into c from public.itape_customers where id = customer and owner_id = uid;
  if not found then raise exception 'Cliente não encontrado.'; end if;
  return jsonb_build_object(
    'customer', itape_private.customer_json(c),
    'units', coalesce((select jsonb_agg(itape_private.unit_json(u) order by u.location, u.serial, u.created_at) from public.itape_units u where u.owner_id = uid and u.customer_id = c.id and u.active), '[]'::jsonb),
    'quotations', coalesce((select jsonb_agg(itape_private.quotation_json(q) order by q.date desc, q.number desc) from public.itape_quotations q where q.id in (select id from public.itape_quotations where owner_id = uid and customer_id = c.id order by date desc, number desc limit 20)), '[]'::jsonb),
    -- Vendas lançadas antes de o sistema emitir orçamento.
    'sales', coalesce((select jsonb_agg(jsonb_build_object('operation', s.operation_id, 'date', s.day, 'total', s.total) order by s.day desc, s.operation_id desc) from (
      select m.operation_id, min(m.date) as day, sum(m.quantity * m.unit_price) as total from public.itape_movements m
      where m.owner_id = uid and m.customer_id = c.id and m.kind = 'sale' and m.quotation_id is null and m.cancelled_at is null
      group by m.operation_id order by min(m.date) desc, m.operation_id desc limit 20
    ) s), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(itape_private.order_json(o) order by o.opened_on desc, o.number desc) from public.itape_orders o where o.id in (select id from public.itape_orders where owner_id = uid and customer_id = c.id order by opened_on desc, number desc limit 20)), '[]'::jsonb),
    'bills', coalesce((select jsonb_agg(itape_private.bill_json(b) order by b.due_date) from public.itape_bills b where b.owner_id = uid and b.customer_id = c.id and b.status = 'open' and b.direction = 'in'), '[]'::jsonb),
    'bought', coalesce((select sum(case m.kind when 'sale' then m.quantity * m.unit_price else -m.quantity * m.unit_price end) from public.itape_movements m where m.owner_id = uid and m.customer_id = c.id and m.kind in ('sale', 'return') and m.cancelled_at is null), 0),
    'lastSale', (select max(m.date) from public.itape_movements m where m.owner_id = uid and m.customer_id = c.id and m.kind = 'sale' and m.cancelled_at is null)
  );
end;
$$;

-- Linhas de uma venda com o que já foi devolvido, para a janela de devolução.
create or replace function public.itape_operation(operation uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
begin
  if not itape_private.account_active() then raise exception 'Acesso suspenso. Entre em contato para reativar sua assinatura.'; end if;
  return jsonb_build_object(
    'movements', coalesce((select jsonb_agg(itape_private.movement_json(m) order by m.date, m.created_at) from public.itape_movements m where m.owner_id = uid and m.operation_id = operation), '[]'::jsonb),
    'bills', coalesce((select jsonb_agg(itape_private.bill_json(b) order by b.installment, b.due_date) from public.itape_bills b where b.owner_id = uid and b.operation_id = operation), '[]'::jsonb)
  );
end;
$$;

-- Grava como itape_command e devolve a janela, mais o orçamento e a ordem desta
-- operação (mesmo com data anterior à janela, para baixar o PDF).
create or replace function public.itape_apply(command jsonb, request_id uuid, expected_version integer) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  ord public.itape_orders%rowtype;
begin
  perform itape_private.apply_command(command, request_id, expected_version);
  select * into ord from public.itape_orders o where o.owner_id = uid and o.id = case command->>'kind' when 'order' then coalesce((command->>'id')::uuid, request_id) when 'order_finish' then (command->>'orderId')::uuid when 'order_status' then (command->>'orderId')::uuid end;
  return public.itape_snapshot() || jsonb_build_object(
    'order', case when ord.id is not null then itape_private.order_json(ord) end,
    'quotation', (
      select itape_private.quotation_json(q) from public.itape_quotations q
      where q.owner_id = uid and q.id = case command->>'kind'
        when 'quote_sell' then (command->>'quotationId')::uuid
        when 'quote' then coalesce((command->>'id')::uuid, itape_apply.request_id)
        when 'order_finish' then ord.quotation_id
        else itape_apply.request_id end
    ));
end;
$$;
revoke all on function public.itape_snapshot(), public.itape_history(date, date, boolean), public.itape_quotations(text, integer), public.itape_search(text, text, text, integer, integer), public.itape_customer(uuid), public.itape_operation(uuid), public.itape_apply(jsonb, uuid, integer) from public, anon;
grant execute on function public.itape_snapshot(), public.itape_history(date, date, boolean), public.itape_quotations(text, integer), public.itape_search(text, text, text, integer, integer), public.itape_customer(uuid), public.itape_operation(uuid), public.itape_apply(jsonb, uuid, integer) to authenticated;

-- Painel do administrador: todas as contas de Authentication, com assinatura,
-- uso e atividade diária dos últimos 30 dias. Mostra contagens de uso, nunca
-- valores financeiros das empresas clientes.
create or replace function itape_private.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  local_today date := (now() at time zone 'America/Sao_Paulo')::date;
  since timestamptz := (local_today - 29)::timestamp at time zone 'America/Sao_Paulo';
begin
  if not itape_private.is_admin() then raise exception 'Acesso restrito ao administrador.'; end if;
  return jsonb_build_object(
    'today', local_today,
    'plan', (select jsonb_build_object('monthlyFee', monthly_fee, 'semiannualFee', semiannual_fee, 'annualFee', annual_fee, 'trialDays', trial_days, 'graceDays', grace_days) from public.itape_plan),
    'accounts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', u.id,
        'email', coalesce(u.email, ''),
        'createdAt', u.created_at,
        'lastSignInAt', u.last_sign_in_at,
        'company', coalesce(a.company->>'name', ''),
        'contact', coalesce(a.company->>'contact', ''),
        'phone', coalesce(a.company->>'phone', ''),
        'cnpj', coalesce(a.company->>'cnpj', ''),
        'admin', ad.user_id is not null,
        'status', case when ad.user_id is not null then 'active' else coalesce(s.status, 'pending') end,
        'state', itape_private.account_state(u.id),
        'trialEndsAt', s.trial_ends_at,
        'trialReused', coalesce(s.trial_reused, false),
        'autoBlock', coalesce(s.auto_block, false),
        'nextPaidUntil', case when s.owner_id is null then (local_today + interval '1 month')::date else itape_private.next_paid_until(s) end,
        'paidFrom', case when s.owner_id is null then local_today else itape_private.paid_from(s) end,
        'monthlyFee', coalesce(s.monthly_fee, 0),
        'periodMonths', coalesce(s.period_months, 1),
        'paidUntil', s.paid_until,
        'lastPaymentOn', s.last_payment_on,
        'notes', coalesce(s.notes, ''),
        'statusChangedAt', s.status_changed_at,
        'products', (select count(*) from public.itape_products p where p.owner_id = u.id and p.active),
        'sales', (select count(*) from public.itape_movements m where m.owner_id = u.id and m.kind = 'sale'),
        'operations30', (select count(*) from itape_private.requests r where r.owner_id = u.id and r.created_at >= since),
        'lastActivityAt', (select max(r.created_at) from itape_private.requests r where r.owner_id = u.id)
      ) order by u.created_at)
      from auth.users u
      left join public.itape_accounts a on a.owner_id = u.id
      left join itape_private.subscriptions s on s.owner_id = u.id
      left join itape_private.admins ad on ad.user_id = u.id
      where not coalesce(u.is_anonymous, false)
    ), '[]'::jsonb),
    'activity', (
      select jsonb_agg(jsonb_build_object('date', d.day, 'operations', coalesce(x.operations, 0), 'accounts', coalesce(x.accounts, 0)) order by d.day)
      from (select local_today - g as day from pg_catalog.generate_series(0, 29) g) d
      left join (
        select (r.created_at at time zone 'America/Sao_Paulo')::date as day, count(*) as operations, count(distinct r.owner_id) as accounts
        from itape_private.requests r
        where r.created_at >= since
        group by 1
      ) x on x.day = d.day
    ),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'action', e.action,
        'details', e.details,
        'createdAt', e.created_at,
        'admin', coalesce(au.email, ''),
        'account', coalesce(nullif(ac.company->>'name', ''), tu.email, '')
      ) order by e.created_at desc, e.id desc)
      from (select * from itape_private.admin_events order by created_at desc, id desc limit 20) e
      left join auth.users au on au.id = e.admin_id
      left join auth.users tu on tu.id = e.account_id
      left join public.itape_accounts ac on ac.owner_id = e.account_id
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function itape_private.admin_command(command jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k text := command->>'kind';
  target uuid;
  s itape_private.subscriptions%rowtype;
  fee bigint;
  semiannual bigint;
  annual bigint;
  months integer;
  due date;
  trial_end date;
  trial integer;
  grace integer;
  plan public.itape_plan%rowtype;
  reactivate boolean;
  local_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not itape_private.is_admin() then raise exception 'Acesso restrito ao administrador.'; end if;
  -- Condições do plano: valem para os próximos cadastros e para quem está em
  -- teste com o preço padrão. Assinaturas em andamento mantêm o valor.
  if k = 'pricing' then
    fee := (command->>'monthlyFee')::bigint;
    trial := (command->>'trialDays')::integer;
    grace := (command->>'graceDays')::integer;
    if fee is null or fee < 0 or fee > 100000000 then raise exception 'Mensalidade inválida.'; end if;
    if trial is null or trial < 0 or trial > 60 then raise exception 'O teste grátis vai de 0 a 60 dias.'; end if;
    if grace is null or grace < 0 or grace > 30 then raise exception 'A tolerância vai de 0 a 30 dias.'; end if;
    select * into plan from public.itape_plan for update;
    -- A versão anterior do site manda só a mensalidade: os outros ficam.
    semiannual := coalesce((command->>'semiannualFee')::bigint, plan.semiannual_fee);
    annual := coalesce((command->>'annualFee')::bigint, plan.annual_fee);
    if semiannual < 0 or semiannual > 100000000 or annual < 0 or annual > 100000000 then raise exception 'Preço do plano inválido.'; end if;
    update public.itape_plan set monthly_fee = fee, semiannual_fee = semiannual, annual_fee = annual, trial_days = trial, grace_days = grace where id;
    update itape_private.subscriptions set monthly_fee = fee, updated_at = now() where status = 'trial' and period_months = 1 and monthly_fee = plan.monthly_fee;
    insert into itape_private.admin_events(admin_id, account_id, action, details)
    values(auth.uid(), null, 'pricing', jsonb_build_object('monthlyFee', fee, 'semiannualFee', semiannual, 'annualFee', annual, 'trialDays', trial, 'graceDays', grace,
      'before', jsonb_build_object('monthlyFee', plan.monthly_fee, 'semiannualFee', plan.semiannual_fee, 'annualFee', plan.annual_fee, 'trialDays', plan.trial_days, 'graceDays', plan.grace_days)));
    return;
  end if;
  target := (command->>'accountId')::uuid;
  if target is null or not exists(select 1 from auth.users where id = target) then raise exception 'Conta não encontrada.'; end if;
  -- Sem registro, a conta nasce aguardando ativação: editar a assinatura ou
  -- registrar pagamento não libera o acesso por engano.
  insert into itape_private.subscriptions(owner_id) values(target) on conflict do nothing;
  select * into s from itape_private.subscriptions where owner_id = target for update;
  -- Plano da conta: 1, 6 ou 12 meses por pagamento. Sem informar, fica o atual.
  months := coalesce((command->>'months')::integer, s.period_months);
  if months not in (1, 6, 12) then raise exception 'Período do plano inválido.'; end if;
  if k = 'status' then
    if command->>'status' is null or command->>'status' not in ('active', 'suspended') then raise exception 'Situação inválida.'; end if;
    if command->>'status' = 'suspended' and exists(select 1 from itape_private.admins where user_id = target) then raise exception 'Uma conta de administrador não pode ser suspensa.'; end if;
    if s.status <> command->>'status' then
      update itape_private.subscriptions set status = command->>'status', status_changed_at = now(), updated_at = now() where owner_id = target;
      insert into itape_private.admin_events(admin_id, account_id, action, details)
      values(auth.uid(), target, 'status', jsonb_build_object('from', s.status, 'to', command->>'status'));
    end if;
  elsif k = 'plan' then
    fee := (command->>'monthlyFee')::bigint;
    due := (command->>'paidUntil')::date;
    if fee is null or fee < 0 or fee > 100000000 then raise exception 'Mensalidade inválida.'; end if;
    if due is not null and (due < '2000-01-01'::date or due > '2100-12-31'::date) then raise exception 'Data de vencimento inválida.'; end if;
    if length(coalesce(command->>'notes', '')) > 1000 then raise exception 'As observações passam de 1000 caracteres.'; end if;
    -- Prorrogar o teste: vale até o fim do dia escolhido. Salvar sem mudar a
    -- data mantém a hora exata em que o teste termina.
    trial_end := (command->>'trialEndsOn')::date;
    if trial_end is not null then
      if s.status <> 'trial' then raise exception 'Esta conta não está em teste.'; end if;
      if trial_end < '2000-01-01'::date or trial_end > '2100-12-31'::date then raise exception 'Data de fim do teste inválida.'; end if;
      if trial_end <> (s.trial_ends_at at time zone 'America/Sao_Paulo')::date then
        s.trial_ends_at := (trial_end + 1)::timestamp at time zone 'America/Sao_Paulo' - interval '1 second';
      end if;
    end if;
    update itape_private.subscriptions set monthly_fee = fee, period_months = months, paid_until = due, notes = trim(coalesce(command->>'notes', '')),
      auto_block = coalesce((command->>'autoBlock')::boolean, auto_block), trial_ends_at = s.trial_ends_at, updated_at = now() where owner_id = target;
    insert into itape_private.admin_events(admin_id, account_id, action, details)
    values(auth.uid(), target, 'plan', jsonb_build_object('monthlyFee', fee, 'months', months, 'paidUntil', due, 'before', jsonb_build_object('monthlyFee', s.monthly_fee, 'months', s.period_months, 'paidUntil', s.paid_until)));
  elsif k = 'payment' then
    -- O pedido traz o vencimento que o administrador viu. Repetir o mesmo
    -- pagamento (duplo clique, resposta perdida) não avança duas vezes.
    if s.paid_until is distinct from (command->>'paidUntil')::date then raise exception 'Os dados mudaram. Atualize e tente novamente.'; end if;
    -- Valor e período do plano que o cliente pagou; passam a ser os da conta.
    fee := coalesce((command->>'amount')::bigint, s.monthly_fee);
    if fee < 0 or fee > 100000000 then raise exception 'Valor do pagamento inválido.'; end if;
    reactivate := coalesce((command->>'reactivate')::boolean, false) and s.status <> 'active';
    s.period_months := months;
    due := itape_private.next_paid_until(s);
    update itape_private.subscriptions set
      monthly_fee = fee,
      period_months = months,
      paid_until = due,
      last_payment_on = local_today,
      status = case when reactivate then 'active' else status end,
      status_changed_at = case when reactivate then now() else status_changed_at end,
      updated_at = now()
    where owner_id = target;
    insert into itape_private.admin_events(admin_id, account_id, action, details)
    values(auth.uid(), target, 'payment', jsonb_build_object('from', s.paid_until, 'to', due, 'amount', fee, 'months', months, 'reactivated', reactivate, 'previousStatus', s.status));
  else raise exception 'Operação desconhecida.';
  end if;
end;
$$;

-- Adaptadores públicos no mesmo padrão de itape_command: SECURITY INVOKER,
-- com a regra de acesso na função privada.
create or replace function public.itape_access() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select itape_private.access();
$$;
create or replace function public.itape_start_trial() returns jsonb
language plpgsql security invoker set search_path = '' as $$
begin
  perform itape_private.start_trial();
  return itape_private.access();
end;
$$;
create or replace function public.itape_admin_overview() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select itape_private.admin_overview();
$$;
create or replace function public.itape_admin_command(command jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
begin
  perform itape_private.admin_command(command);
  return itape_private.admin_overview();
end;
$$;
-- Uso interno: receberiam o id de qualquer conta.
revoke all on function itape_private.account_state(uuid), itape_private.paid_from(itape_private.subscriptions), itape_private.next_paid_until(itape_private.subscriptions), itape_private.clean_company(jsonb), itape_private.document(text) from public, anon, authenticated;
revoke all on function itape_private.account_active(), itape_private.is_admin(), itape_private.access(), itape_private.start_trial(), itape_private.admin_overview(), itape_private.admin_command(jsonb) from public, anon;
revoke all on function public.itape_access(), public.itape_start_trial(), public.itape_admin_overview(), public.itape_admin_command(jsonb) from public, anon;
grant execute on function itape_private.account_active(), itape_private.is_admin(), itape_private.access(), itape_private.start_trial(), itape_private.admin_overview(), itape_private.admin_command(jsonb) to authenticated;
grant execute on function public.itape_access(), public.itape_start_trial(), public.itape_admin_overview(), public.itape_admin_command(jsonb) to authenticated;

-- Administrador do sistema. Rode uma vez, trocando pelo e-mail da sua conta:
--   insert into itape_private.admins(user_id)
--   select id from auth.users where email = 'seu-email@exemplo.com'
--   on conflict do nothing;
