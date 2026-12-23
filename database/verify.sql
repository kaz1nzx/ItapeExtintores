-- Integration checks with a synthetic account, entirely rolled back.
-- Does not read or change any existing authentication account or business row.
-- Requires database/upgrade.sql (multi-item batches and the validity calendar).
begin;
select set_config('itape.test_uid', gen_random_uuid()::text, true);
select set_config('itape.test_product', gen_random_uuid()::text, true);
select set_config('itape.test_purchase', gen_random_uuid()::text, true);
insert into auth.users(id, aud, role, email)
values(current_setting('itape.test_uid')::uuid, 'authenticated', 'authenticated', 'itape-transaction-test-' || current_setting('itape.test_uid') || '@example.invalid');
-- New accounts wait for activation; this fixture starts active.
insert into itape_private.subscriptions(owner_id, status) values(current_setting('itape.test_uid')::uuid, 'active');
select set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('itape.test_uid'), 'role', 'authenticated', 'email', 'fixture@example.invalid')::text, true);
set local role authenticated;
do $$
declare
  s jsonb;
  cmd jsonb;
  p uuid := current_setting('itape.test_product')::uuid;
  purchase_id uuid := current_setting('itape.test_purchase')::uuid;
  sale_id uuid := gen_random_uuid();
  manual_id uuid := gen_random_uuid();
  d text := (now() at time zone 'America/Sao_Paulo')::date::text;
  blocked boolean;
begin
  s := public.itape_state();
  if (s->>'version')::int <> 0 or jsonb_array_length(s->'products') <> 0 then raise exception 'Test failed: isolated empty state'; end if;
  s := public.itape_command(jsonb_build_object('kind','product','name','Fixture extinguisher','sku','FIXTURE-001','type','Pó ABC','capacity','4 kg','cost',6200,'price',11000,'tax',12,'minimum',5), p, 0);
  if (s->>'version')::int <> 1 then raise exception 'Test failed: create product'; end if;
  cmd := jsonb_build_object('kind','purchase','productId',p,'quantity',10,'unitPrice',6200,'date',d,'party','Fixture supplier');
  s := public.itape_command(cmd, purchase_id, 1);
  if (s->'products'->0->>'stock')::int <> 10 then raise exception 'Test failed: purchase'; end if;
  s := public.itape_command(cmd, purchase_id, 1);
  if (s->>'version')::int <> 2 or jsonb_array_length(s->'movements') <> 1 then raise exception 'Test failed: idempotency'; end if;
  blocked := false;
  begin perform public.itape_command(cmd, gen_random_uuid(), 1); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: stale version accepted'; end if;
  blocked := false;
  begin perform public.itape_command(jsonb_build_object('kind','sale','productId',p,'quantity',11,'unitPrice',11000,'date',d,'party','Fixture client'), gen_random_uuid(), 2); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: oversell accepted'; end if;
  s := public.itape_state();
  if (s->'products'->0->>'stock')::int <> 10 then raise exception 'Test failed: rollback'; end if;
  s := public.itape_command(jsonb_build_object('kind','sale','productId',p,'quantity',3,'unitPrice',11000,'date',d,'party','Fixture client'), sale_id, 2);
  if (s->'products'->0->>'stock')::int <> 7 then raise exception 'Test failed: sale'; end if;
  s := public.itape_command(jsonb_build_object('kind','purchase','productId',p,'quantity',7,'unitPrice',8200,'date',d,'party','Fixture supplier'), gen_random_uuid(), 3);
  if (s->'products'->0->>'cost')::int <> 7200 then raise exception 'Test failed: weighted cost'; end if;
  if not exists(select 1 from public.itape_movements where id = sale_id and unit_cost = 6200 and tax = 12) then raise exception 'Test failed: historical cost changed'; end if;
  blocked := false;
  begin update public.itape_products set stock = 999 where id = p; exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'Test failed: direct stock update accepted'; end if;
  -- Validity calendar: the sale above already scheduled its 12-month expiry.
  s := public.itape_state();
  if coalesce(jsonb_array_length(s->'validities'), -1) <> 1 or s->'validities'->0->>'movementId' <> sale_id::text or s->'validities'->0->>'dueDate' <> ((d::date + interval '12 months')::date)::text then raise exception 'Test failed: sale schedules validity'; end if;
  s := public.itape_command(jsonb_build_object('kind','batch','operation','sale','date',d,'party','Fixture batch client','phone','(11) 3000-0000','items',jsonb_build_array(jsonb_build_object('productId',p,'quantity',1,'unitPrice',11000),jsonb_build_object('productId',p,'quantity',2,'unitPrice',10500))), gen_random_uuid(), 4);
  if (s->'products'->0->>'stock')::int <> 11 or jsonb_array_length(s->'movements') <> 5 or coalesce(jsonb_array_length(s->'validities'), -1) <> 3 then raise exception 'Test failed: batch sale'; end if;
  s := public.itape_command(jsonb_build_object('kind','sale','productId',p,'quantity',1,'unitPrice',11000,'date',d,'party','Untracked client','track',false), gen_random_uuid(), 5);
  if coalesce(jsonb_array_length(s->'validities'), -1) <> 3 then raise exception 'Test failed: untracked sale scheduled a validity'; end if;
  s := public.itape_command(jsonb_build_object('kind','validity','client','Fixture recharge','item','Extintor CO2 · 6 kg','quantity',4,'startDate',d), manual_id, 6);
  s := public.itape_command(jsonb_build_object('kind','validity_renew','validityId',manual_id,'date',d), gen_random_uuid(), 7);
  if (select status from public.itape_validities where id = manual_id) <> 'renewed' or (select count(*) from public.itape_validities where client = 'Fixture recharge' and status = 'pending') <> 1 then raise exception 'Test failed: renewal'; end if;
  blocked := false;
  begin perform public.itape_command(jsonb_build_object('kind','validity_renew','validityId',manual_id,'date',d), gen_random_uuid(), 8); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: validity renewed twice'; end if;
  s := public.itape_command(jsonb_build_object('kind','validity_dismiss','validityId',(select id from public.itape_validities where client = 'Fixture batch client' and status = 'pending' limit 1)), gen_random_uuid(), 8);
  if (select count(*) from public.itape_validities where status = 'dismissed') <> 1 then raise exception 'Test failed: dismissal'; end if;
  blocked := false;
  begin update public.itape_validities set due_date = d::date where true; exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'Test failed: direct validity update accepted'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',gen_random_uuid(),'role','authenticated')::text,true);
  blocked := false;
  begin perform public.itape_state(); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: account without activation read state'; end if;
  if exists(select 1 from public.itape_products) or exists(select 1 from public.itape_movements) or exists(select 1 from public.itape_validities) then raise exception 'Test failed: RLS isolation'; end if;
end;
$$;
reset role;
set local role anon;
do $$
declare blocked boolean := false;
begin
  begin perform public.itape_state(); exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'Test failed: anonymous access accepted'; end if;
end;
$$;
reset role;
-- Subscriptions: a suspended account neither reads nor writes; only the admin manages them.
select set_config('itape.test_admin', gen_random_uuid()::text, true);
insert into auth.users(id, aud, role, email)
values(current_setting('itape.test_admin')::uuid, 'authenticated', 'authenticated', 'itape-admin-test-' || current_setting('itape.test_admin') || '@example.invalid');
insert into itape_private.admins(user_id) values(current_setting('itape.test_admin')::uuid);
do $$
declare
  customer uuid := current_setting('itape.test_uid')::uuid;
  admin uuid := current_setting('itape.test_admin')::uuid;
  o jsonb;
  s jsonb;
  account jsonb;
  blocked boolean;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', customer, 'role', 'authenticated')::text, true);
  if not public.itape_access() @> '{"active": true, "admin": false, "status": "active", "paidUntil": null}'::jsonb then raise exception 'Test failed: customer access'; end if;
  blocked := false;
  begin perform public.itape_admin_overview(); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: customer opened admin overview'; end if;
  blocked := false;
  begin perform public.itape_admin_command(jsonb_build_object('kind','status','accountId',customer,'status','suspended')); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: customer ran admin command'; end if;
  blocked := false;
  begin perform 1 from itape_private.subscriptions; exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'Test failed: direct subscription read'; end if;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin, 'role', 'authenticated')::text, true);
  if not public.itape_access() @> '{"active": true, "admin": true}'::jsonb then raise exception 'Test failed: admin access'; end if;
  o := public.itape_admin_command(jsonb_build_object('kind','status','accountId',customer,'status','suspended'));
  select a into account from jsonb_array_elements(o->'accounts') a where a->>'id' = customer::text;
  if account->>'status' <> 'suspended' or (account->>'products')::int <> 1 or (account->>'operations30')::int < 1 then raise exception 'Test failed: suspension in overview'; end if;
  if jsonb_array_length(o->'activity') <> 30 then raise exception 'Test failed: activity window'; end if;
  blocked := false;
  begin perform public.itape_admin_command(jsonb_build_object('kind','status','accountId',admin,'status','suspended')); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: admin account suspended'; end if;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', customer, 'role', 'authenticated')::text, true);
  if (public.itape_access()->>'active')::boolean then raise exception 'Test failed: suspended access reported active'; end if;
  blocked := false;
  begin perform public.itape_state(); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: suspended account read state'; end if;
  blocked := false;
  begin perform public.itape_command(jsonb_build_object('kind','expense','description','Fixture','amount',100,'date',(now() at time zone 'America/Sao_Paulo')::date), gen_random_uuid(), 9); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: suspended account wrote'; end if;
  if exists(select 1 from public.itape_products) then raise exception 'Test failed: suspended account read a table'; end if;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin, 'role', 'authenticated')::text, true);
  perform public.itape_admin_command(jsonb_build_object('kind','plan','accountId',customer,'monthlyFee',14990,'paidUntil','2026-01-31','notes','  Plano mensal  '));
  o := public.itape_admin_command(jsonb_build_object('kind','payment','accountId',customer,'paidUntil','2026-01-31','reactivate',true));
  select a into account from jsonb_array_elements(o->'accounts') a where a->>'id' = customer::text;
  if account->>'paidUntil' <> '2026-02-28' or account->>'status' <> 'active' or (account->>'monthlyFee')::int <> 14990 or account->>'notes' <> 'Plano mensal' then raise exception 'Test failed: plan and payment'; end if;
  blocked := false;
  begin perform public.itape_admin_command(jsonb_build_object('kind','payment','accountId',customer,'paidUntil','2026-01-31','reactivate',true)); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: repeated payment advanced twice'; end if;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', customer, 'role', 'authenticated')::text, true);
  s := public.itape_state();
  if jsonb_array_length(s->'products') <> 1 then raise exception 'Test failed: data back after reactivation'; end if;
  if not public.itape_access() @> '{"paidUntil": "2026-02-28", "monthlyFee": 14990}'::jsonb then raise exception 'Test failed: own subscription in access'; end if;
  -- Preferences: monthly goals kept per month and the average recharge price.
  if s->'settings' <> '{}'::jsonb then raise exception 'Test failed: empty settings'; end if;
  s := public.itape_command(jsonb_build_object('kind','goal','month','2026-09','amount',1800000), gen_random_uuid(), (s->>'version')::int);
  s := public.itape_command(jsonb_build_object('kind','goal','month','2026-11','amount',2500000), gen_random_uuid(), (s->>'version')::int);
  s := public.itape_command(jsonb_build_object('kind','recharge_price','amount',4500), gen_random_uuid(), (s->>'version')::int);
  if s->'settings' <> '{"goals": {"2026-09": 1800000, "2026-11": 2500000}, "rechargePrice": 4500}'::jsonb then raise exception 'Test failed: settings'; end if;
  blocked := false;
  begin perform public.itape_command(jsonb_build_object('kind','goal','month','2026-13','amount',100), gen_random_uuid(), (s->>'version')::int); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: invalid goal month accepted'; end if;
  blocked := false;
  begin perform public.itape_command(jsonb_build_object('kind','recharge_price','amount',-1), gen_random_uuid(), (s->>'version')::int); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: negative recharge price accepted'; end if;
  execute 'reset role';
end;
$$;
-- New accounts wait for the admin; every admin action is logged.
select set_config('itape.test_new', gen_random_uuid()::text, true);
insert into auth.users(id, aud, role, email)
values(current_setting('itape.test_new')::uuid, 'authenticated', 'authenticated', 'itape-new-test-' || current_setting('itape.test_new') || '@example.invalid');
do $$
declare
  fresh uuid := current_setting('itape.test_new')::uuid;
  admin uuid := current_setting('itape.test_admin')::uuid;
  o jsonb;
  account jsonb;
  blocked boolean;
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', fresh, 'role', 'authenticated')::text, true);
  if not public.itape_access() @> '{"active": false, "status": "pending"}'::jsonb then raise exception 'Test failed: new account starts pending'; end if;
  blocked := false;
  begin perform public.itape_command(jsonb_build_object('kind','recharge_price','amount',100), gen_random_uuid(), 0); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: pending account wrote'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin, 'role', 'authenticated')::text, true);
  o := public.itape_admin_command(jsonb_build_object('kind','plan','accountId',fresh,'monthlyFee',9900,'paidUntil',null,'notes',''));
  select a into account from jsonb_array_elements(o->'accounts') a where a->>'id' = fresh::text;
  if account->>'status' <> 'pending' then raise exception 'Test failed: editing the plan activated the account'; end if;
  o := public.itape_admin_command(jsonb_build_object('kind','status','accountId',fresh,'status','active'));
  if (select count(*) from jsonb_array_elements(o->'events') e where e->>'account' like 'itape-new-test-%') <> 2 then raise exception 'Test failed: admin events logged'; end if;
  if not exists(select 1 from jsonb_array_elements(o->'events') e where e->>'action' = 'status' and e->'details' = '{"from": "pending", "to": "active"}'::jsonb and e->>'admin' like 'itape-admin-test-%') then raise exception 'Test failed: activation event'; end if;
  blocked := false;
  begin perform 1 from itape_private.admin_events; exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'Test failed: direct event read'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', fresh, 'role', 'authenticated')::text, true);
  if not public.itape_access() @> '{"active": true, "status": "active"}'::jsonb then raise exception 'Test failed: activation'; end if;
  perform public.itape_state();
  execute 'reset role';
end;
$$;
-- Data window: recent months in the snapshot, older periods and quotations on demand.
do $$
declare
  s jsonb;
  h jsonb;
  qs jsonb;
  v integer;
  p uuid := gen_random_uuid();
  old_sale uuid := gen_random_uuid();
  new_sale uuid := gen_random_uuid();
  local_today date := (now() at time zone 'America/Sao_Paulo')::date;
  window_start date := (date_trunc('month', (now() at time zone 'America/Sao_Paulo')::date) - interval '1 month')::date;
  old date;
  sale_cmd jsonb;
  needle text;
  blocked boolean;
begin
  old := window_start - 40;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('itape.test_uid'), 'role', 'authenticated', 'email', 'fixture@example.invalid')::text, true);
  v := (public.itape_snapshot()->>'version')::int;
  perform public.itape_command(jsonb_build_object('kind','product','name','Window extinguisher','sku','WINDOW-001','type','CO₂','capacity','6 kg','cost',9000,'price',15000,'tax',10,'minimum',1), p, v);
  perform public.itape_command(jsonb_build_object('kind','purchase','productId',p,'quantity',10,'unitPrice',9000,'date',old,'party','Window supplier'), gen_random_uuid(), v + 1);
  perform public.itape_command(jsonb_build_object('kind','sale','productId',p,'quantity',2,'unitPrice',15000,'date',old + 1,'party','Cliente Antigo Janela'), old_sale, v + 2);
  perform public.itape_command(jsonb_build_object('kind','expense','description','Window rent','amount',50000,'date',old), gen_random_uuid(), v + 3);
  sale_cmd := jsonb_build_object('kind','sale','productId',p,'quantity',1,'unitPrice',15000,'date',local_today,'party','Cliente Novo Janela');
  s := public.itape_apply(sale_cmd, new_sale, v + 4);
  if s->>'since' <> window_start::text then raise exception 'Test failed: window start'; end if;
  if exists(select 1 from jsonb_array_elements(s->'movements') m where (m->>'date')::date < window_start) then raise exception 'Test failed: window leaked older movements'; end if;
  if exists(select 1 from jsonb_array_elements(s->'expenses') e where (e->>'date')::date < window_start) then raise exception 'Test failed: window leaked older expenses'; end if;
  if not exists(select 1 from jsonb_array_elements(s->'movements') m where m->>'id' = new_sale::text) then raise exception 'Test failed: window missing new sale'; end if;
  if s ? 'quotations' or s->'quotation'->>'id' <> new_sale::text or s->'quotation'->>'client' <> 'Cliente Novo Janela' then raise exception 'Test failed: apply returns only the new quotation'; end if;
  if exists(select 1 from jsonb_array_elements(s->'validities') x where x->>'status' <> 'pending' or x ? 'createdAt') then raise exception 'Test failed: window validities are pending and slim'; end if;
  if not exists(select 1 from jsonb_array_elements(s->'validities') x where x->>'client' = 'Cliente Antigo Janela') then raise exception 'Test failed: pending validity from an older sale'; end if;
  if (s->'counts'->>'sales')::int <> (select count(*) from public.itape_movements where kind = 'sale')
    or (s->'counts'->>'purchases')::int <> (select count(*) from public.itape_movements where kind = 'purchase')
    or (s->'counts'->>'quotations')::int <> (select count(*) from public.itape_quotations)
    or (s->'counts'->>'firstDate')::date > old then raise exception 'Test failed: account counts'; end if;
  if jsonb_array_length(public.itape_state()->'movements') <= jsonb_array_length(s->'movements') then raise exception 'Test failed: itape_state keeps the full history'; end if;
  -- Retrying the same request returns the same quotation without a new sale.
  s := public.itape_apply(sale_cmd, new_sale, v + 4);
  if s->'quotation'->>'id' <> new_sale::text or (select count(*) from public.itape_movements where quotation_id = new_sale) <> 1 then raise exception 'Test failed: apply retry'; end if;
  h := public.itape_history(old, window_start - 1, false);
  if jsonb_array_length(h->'movements') <> 2 or jsonb_array_length(h->'expenses') <> 1 or h ? 'quotations' then raise exception 'Test failed: history period'; end if;
  h := public.itape_history(old, window_start - 1, true);
  if not exists(select 1 from jsonb_array_elements(h->'quotations') q where q->>'id' = old_sale::text)
    or not exists(select 1 from jsonb_array_elements(h->'validities') x where x->>'client' = 'Cliente Antigo Janela' and x ? 'createdAt')
    then raise exception 'Test failed: full export period'; end if;
  blocked := false;
  begin perform public.itape_history(local_today, local_today - 1, false); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: inverted period accepted'; end if;
  blocked := false;
  begin perform public.itape_history(local_today - 500, local_today, false); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: oversized period accepted'; end if;
  qs := public.itape_quotations('  cliente ANTIGO ', 0);
  if (qs->>'total')::int <> 1 or qs->'items'->0->>'id' <> old_sale::text then raise exception 'Test failed: quotation search by client'; end if;
  select lpad(number::text, 4, '0') || '/' || year into needle from public.itape_quotations where id = old_sale;
  qs := public.itape_quotations(needle, 0);
  if not exists(select 1 from jsonb_array_elements(qs->'items') q where q->>'id' = old_sale::text) then raise exception 'Test failed: quotation search by number'; end if;
  -- As in src/lib/text.ts: accents, small digits and word order do not matter.
  if not itape_private.matches('Extintor CO₂ EXT-002 6 kg', '6 co2') or not itape_private.matches('José da Conceição', 'CONCEICAO jose')
    or not itape_private.matches('Pó ABC', 'po') or itape_private.matches('Extintor CO₂', 'co2 abc') then raise exception 'Test failed: text search'; end if;
  qs := public.itape_quotations('janéla ANTIGO', 0);
  if (qs->>'total')::int <> 1 or qs->'items'->0->>'id' <> old_sale::text then raise exception 'Test failed: quotation search ignores accents and word order'; end if;
  qs := public.itape_quotations('', 0);
  if (qs->>'total')::int <> (select count(*) from public.itape_quotations) or jsonb_array_length(qs->'items') <> least(10, (qs->>'total')::int)
    or (qs->'items'->0->>'date')::date <> (select max(date) from public.itape_quotations) then raise exception 'Test failed: quotation list'; end if;
  if jsonb_array_length(public.itape_quotations('', 99999)->'items') <> 0 then raise exception 'Test failed: quotation page past the end'; end if;
  blocked := false;
  begin perform public.itape_quotations(repeat('x', 121), 0); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: oversized search accepted'; end if;
  -- Accounts without access read nothing through the new functions.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  blocked := false;
  begin perform public.itape_snapshot(); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: snapshot without access'; end if;
  blocked := false;
  begin perform public.itape_history(old, local_today, false); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: history without access'; end if;
  blocked := false;
  begin perform public.itape_quotations('', 0); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: quotations without access'; end if;
  execute 'reset role';
  execute 'set local role anon';
  blocked := false;
  begin perform public.itape_snapshot(); exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'Test failed: anonymous snapshot'; end if;
  execute 'reset role';
end;
$$;
-- Website signup: the company comes from the form and a free trial starts once.
select set_config('itape.test_trial', gen_random_uuid()::text, true);
select set_config('itape.test_copycat', gen_random_uuid()::text, true);
insert into auth.users(id, aud, role, email, raw_user_meta_data)
select x.id::uuid, 'authenticated', 'authenticated', x.label || x.id || '@example.invalid',
  jsonb_build_object('company', jsonb_build_object('name',' Extintores Teste ','suffix','Ltda','cnpj',x.cnpj,'address','Rua A, 1','city','São Paulo','email','','contact','Ana','phone','(11) 98888-7777'))
from (values (current_setting('itape.test_trial'), 'itape-trial-test-', '12.ABC.345/01DE-35'), (current_setting('itape.test_copycat'), 'itape-copycat-test-', '12abc34501de35')) as x(id, label, cnpj);
do $$
declare
  trial uuid := current_setting('itape.test_trial')::uuid;
  copycat uuid := current_setting('itape.test_copycat')::uuid;
  fresh uuid := current_setting('itape.test_new')::uuid;
  admin uuid := current_setting('itape.test_admin')::uuid;
  local_today date := (now() at time zone 'America/Sao_Paulo')::date;
  a jsonb;
  o jsonb;
  account jsonb;
  plan public.itape_plan%rowtype;
  first_end timestamptz;
  blocked boolean;
  as_trial text := jsonb_build_object('sub', trial, 'role', 'authenticated', 'email', 'trial@example.invalid')::text;
  as_admin text := jsonb_build_object('sub', admin, 'role', 'authenticated')::text;
begin
  -- Known terms for the checks below; rolled back with everything else.
  update public.itape_plan set monthly_fee = 9900, trial_days = 3, grace_days = 5;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', as_trial, true);
  if public.itape_access()->>'status' <> 'pending' then raise exception 'Test failed: trial starts only on first access'; end if;
  a := public.itape_start_trial();
  if not a @> '{"active": true, "status": "trial", "trialReused": false, "monthlyFee": 9900, "periodMonths": 1}'::jsonb then raise exception 'Test failed: trial start %', a; end if;
  first_end := (a->>'trialEndsAt')::timestamptz;
  if first_end <> now() + interval '3 days' then raise exception 'Test failed: trial length'; end if;
  if public.itape_state()->'company'->>'name' <> 'Extintores Teste' then raise exception 'Test failed: signup company saved'; end if;
  perform public.itape_command(jsonb_build_object('kind','product','name','Trial product','sku','TRIAL-1','type','Pó ABC','capacity','4 kg','cost',5000,'price',9000,'tax',0,'minimum',1), gen_random_uuid(), 0);
  a := public.itape_start_trial();
  if (a->>'trialEndsAt')::timestamptz <> first_end then raise exception 'Test failed: trial restarted'; end if;
  blocked := false;
  begin perform 1 from itape_private.subscriptions; exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'Test failed: subscriptions readable'; end if;
  blocked := false;
  begin perform itape_private.account_state(admin); exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'Test failed: other account state readable'; end if;
  blocked := false;
  begin update public.itape_plan set trial_days = 60; exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'Test failed: plan writable by a client'; end if;
  blocked := false;
  begin perform public.itape_admin_command('{"kind":"pricing","monthlyFee":0,"trialDays":60,"graceDays":30}'); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: pricing changed by a client'; end if;
  -- Same company, another login: no second trial.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', copycat, 'role', 'authenticated')::text, true);
  a := public.itape_start_trial();
  if not a @> '{"active": false, "status": "trial_expired", "trialReused": true}'::jsonb then raise exception 'Test failed: repeated trial %', a; end if;
  execute 'reset role';

  -- The trial ends: no reading, no writing, nothing deleted.
  update itape_private.subscriptions set trial_ends_at = now() - interval '1 second' where owner_id = trial;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', as_trial, true);
  a := public.itape_start_trial();
  if not a @> '{"active": false, "status": "trial_expired", "company": "Extintores Teste", "stored": {"products": 1, "sales": 0}}'::jsonb then raise exception 'Test failed: trial end %', a; end if;
  if exists(select 1 from public.itape_products) then raise exception 'Test failed: expired trial read a table'; end if;
  blocked := false;
  begin perform public.itape_snapshot(); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: expired trial read'; end if;
  blocked := false;
  begin perform public.itape_apply(jsonb_build_object('kind','recharge_price','amount',100), gen_random_uuid(), 1); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: expired trial wrote'; end if;

  -- The admin sees the lead, may extend the trial, and a payment subscribes it.
  perform set_config('request.jwt.claims', as_admin, true);
  o := public.itape_admin_overview();
  select x into account from jsonb_array_elements(o->'accounts') x where x->>'id' = trial::text;
  if not account @> '{"state": "trial_expired", "autoBlock": true, "contact": "Ana", "phone": "(11) 98888-7777", "products": 1}'::jsonb then raise exception 'Test failed: admin lead %', account; end if;
  if not exists(select 1 from jsonb_array_elements(o->'events') e where e->>'action' = 'signup' and e->>'account' = 'Extintores Teste') then raise exception 'Test failed: signup event'; end if;
  o := public.itape_admin_command(jsonb_build_object('kind','plan','accountId',trial,'monthlyFee',9900,'paidUntil',null,'notes','','trialEndsOn',local_today + 2));
  select x into account from jsonb_array_elements(o->'accounts') x where x->>'id' = trial::text;
  if account->>'state' <> 'trial' or ((account->>'trialEndsAt')::timestamptz at time zone 'America/Sao_Paulo')::date <> local_today + 2 then raise exception 'Test failed: trial extension %', account; end if;
  if (account->>'nextPaidUntil')::date <> (local_today + 2 + interval '1 month')::date then raise exception 'Test failed: paying during the trial keeps its days'; end if;
  o := public.itape_admin_command('{"kind":"pricing","monthlyFee":12900,"trialDays":7,"graceDays":2}');
  select x into account from jsonb_array_elements(o->'accounts') x where x->>'id' = trial::text;
  if (account->>'monthlyFee')::int <> 12900 or not o->'plan' @> '{"monthlyFee": 12900, "trialDays": 7, "graceDays": 2}'::jsonb then raise exception 'Test failed: pricing'; end if;
  blocked := false;
  begin perform public.itape_admin_command('{"kind":"pricing","monthlyFee":100,"trialDays":61,"graceDays":2}'); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: oversized trial accepted'; end if;
  o := public.itape_admin_command(jsonb_build_object('kind','payment','accountId',trial,'paidUntil',null,'reactivate',true));
  select x into account from jsonb_array_elements(o->'accounts') x where x->>'id' = trial::text;
  if account->>'state' <> 'active' or (account->>'paidUntil')::date <> (local_today + 2 + interval '1 month')::date then raise exception 'Test failed: subscription after trial %', account; end if;
  -- Semiannual and annual plans: the payment moves the due date by the whole
  -- period, the account keeps the plan and the price, and the others stay.
  o := public.itape_admin_command('{"kind":"pricing","monthlyFee":12900,"semiannualFee":60000,"annualFee":99000,"trialDays":7,"graceDays":2}');
  if not o->'plan' @> '{"monthlyFee": 12900, "semiannualFee": 60000, "annualFee": 99000}'::jsonb then raise exception 'Test failed: plan prices'; end if;
  o := public.itape_admin_command('{"kind":"pricing","monthlyFee":12900,"trialDays":7,"graceDays":2}');
  if not o->'plan' @> '{"semiannualFee": 60000, "annualFee": 99000}'::jsonb then raise exception 'Test failed: prices kept when not sent'; end if;
  o := public.itape_admin_command(jsonb_build_object('kind','payment','accountId',trial,'paidUntil',account->>'paidUntil','reactivate',false,'months',12,'amount',99000));
  select x into account from jsonb_array_elements(o->'accounts') x where x->>'id' = trial::text;
  if (account->>'paidUntil')::date <> ((local_today + 2 + interval '1 month')::date + interval '12 months')::date or not account @> '{"periodMonths": 12, "monthlyFee": 99000}'::jsonb then raise exception 'Test failed: annual payment %', account; end if;
  if (account->>'paidFrom') <> (account->>'paidUntil') or (account->>'nextPaidUntil')::date <> ((account->>'paidUntil')::date + interval '12 months')::date then raise exception 'Test failed: next annual payment %', account; end if;
  if not exists(select 1 from jsonb_array_elements(o->'events') e where e->>'action' = 'payment' and e->'details' @> '{"months": 12, "amount": 99000}'::jsonb) then raise exception 'Test failed: payment event'; end if;
  o := public.itape_admin_command(jsonb_build_object('kind','payment','accountId',trial,'paidUntil',account->>'paidUntil','reactivate',false,'months',6,'amount',60000));
  select x into account from jsonb_array_elements(o->'accounts') x where x->>'id' = trial::text;
  if (account->>'paidUntil')::date <> (((local_today + 2 + interval '1 month')::date + interval '12 months')::date + interval '6 months')::date or (account->>'periodMonths')::int <> 6 then raise exception 'Test failed: semiannual payment %', account; end if;
  blocked := false;
  begin perform public.itape_admin_command(jsonb_build_object('kind','payment','accountId',trial,'paidUntil',account->>'paidUntil','reactivate',false,'months',3,'amount',1)); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: unknown period accepted'; end if;
  blocked := false;
  begin perform public.itape_admin_command(jsonb_build_object('kind','payment','accountId',trial,'paidUntil',account->>'paidUntil','reactivate',false,'months',6,'amount',-1)); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: negative payment accepted'; end if;
  o := public.itape_admin_command(jsonb_build_object('kind','plan','accountId',trial,'monthlyFee',12900,'months',1,'paidUntil',local_today + 20,'notes',''));
  select x into account from jsonb_array_elements(o->'accounts') x where x->>'id' = trial::text;
  if not account @> '{"periodMonths": 1, "monthlyFee": 12900}'::jsonb or (account->>'paidUntil')::date <> local_today + 20 then raise exception 'Test failed: back to the monthly plan %', account; end if;
  perform set_config('request.jwt.claims', as_trial, true);
  if jsonb_array_length(public.itape_snapshot()->'products') <> 1 then raise exception 'Test failed: trial data back after subscribing'; end if;
  execute 'reset role';

  -- Late payment: tolerance first, then blocked alone; paying restarts today.
  update itape_private.subscriptions set paid_until = local_today - 2 where owner_id = trial;
  execute 'set local role authenticated';
  if not public.itape_access() @> jsonb_build_object('active', true, 'status', 'active', 'blocksOn', local_today + 1) then raise exception 'Test failed: tolerance %', public.itape_access(); end if;
  execute 'reset role';
  update itape_private.subscriptions set paid_until = local_today - 40 where owner_id = trial;
  execute 'set local role authenticated';
  if not public.itape_access() @> '{"active": false, "status": "expired"}'::jsonb then raise exception 'Test failed: automatic block'; end if;
  perform set_config('request.jwt.claims', as_admin, true);
  o := public.itape_admin_command(jsonb_build_object('kind','payment','accountId',trial,'paidUntil',local_today - 40,'reactivate',false));
  select x into account from jsonb_array_elements(o->'accounts') x where x->>'id' = trial::text;
  if account->>'state' <> 'active' or (account->>'paidUntil')::date <> (local_today + interval '1 month')::date then raise exception 'Test failed: payment after the block'; end if;
  -- Accounts the admin created keep the manual rule, however late.
  o := public.itape_admin_command(jsonb_build_object('kind','plan','accountId',fresh,'monthlyFee',9900,'paidUntil',local_today - 200,'notes',''));
  select x into account from jsonb_array_elements(o->'accounts') x where x->>'id' = fresh::text;
  if account->>'state' <> 'active' or (account->>'autoBlock')::boolean then raise exception 'Test failed: manual account blocked alone'; end if;
  -- A login created in the dashboard, without company data, gets no trial.
  execute 'reset role';
  delete from itape_private.subscriptions where owner_id = fresh;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', fresh, 'role', 'authenticated')::text, true);
  if public.itape_start_trial()->>'status' <> 'pending' then raise exception 'Test failed: trial without signup data'; end if;
  execute 'reset role';
  execute 'set local role anon';
  if (select (trial_days, monthly_fee, semiannual_fee, annual_fee) from public.itape_plan) <> (7, 12900::bigint, 60000::bigint, 99000::bigint) then raise exception 'Test failed: public plan'; end if;
  blocked := false;
  begin perform public.itape_start_trial(); exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'Test failed: anonymous trial'; end if;
  execute 'reset role';
end;
$$;
-- Complete store: customers, services, quotes, bills, returns, cancellation,
-- adjustments, units and service orders.
do $$
declare
  shop uuid := gen_random_uuid();
  rival uuid := gen_random_uuid();
  as_shop text;
  as_rival text;
  p uuid := gen_random_uuid();
  recharge uuid := gen_random_uuid();
  sale uuid := gen_random_uuid();
  quote uuid := gen_random_uuid();
  ord uuid := gen_random_uuid();
  unit uuid := gen_random_uuid();
  buyer uuid;
  line uuid;
  bill uuid;
  d text := (now() at time zone 'America/Sao_Paulo')::date::text;
  s jsonb;
  fixed uuid := gen_random_uuid();
  due date;
  posted integer;
  blocked boolean;
begin
  insert into auth.users(id, aud, role, email) values
    (shop, 'authenticated', 'authenticated', 'itape-shop-' || shop || '@example.invalid'),
    (rival, 'authenticated', 'authenticated', 'itape-rival-' || rival || '@example.invalid');
  insert into itape_private.subscriptions(owner_id, status) values (shop, 'active'), (rival, 'active')
    on conflict (owner_id) do update set status = 'active';
  as_shop := jsonb_build_object('sub', shop, 'role', 'authenticated')::text;
  as_rival := jsonb_build_object('sub', rival, 'role', 'authenticated')::text;
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', as_shop, true);

  -- A service is sold without stock.
  perform public.itape_apply(jsonb_build_object('kind','product','name','Extinguisher','sku','E-1','type','Pó ABC','capacity','4 kg','cost',6000,'price',11000,'tax',0,'minimum',0), p, 0);
  perform public.itape_apply(jsonb_build_object('kind','product','name','Recharge','sku','S-1','type','Recarga','capacity','','cost',0,'price',5500,'tax',0,'minimum',0,'service',true), recharge, 1);
  perform public.itape_apply(jsonb_build_object('kind','batch','operation','purchase','date',d,'party','Factory','items',jsonb_build_array(jsonb_build_object('productId',p,'quantity',10,'unitPrice',6000)),
    'payment',jsonb_build_object('method','boleto','installments',jsonb_build_array(jsonb_build_object('dueDate',(d::date+30)::text,'amount',60000,'paid',false)))), gen_random_uuid(), 2);
  if not exists(select 1 from public.itape_bills where direction = 'out' and status = 'open' and amount = 60000) then raise exception 'Test failed: payable bill'; end if;
  s := public.itape_apply(jsonb_build_object('kind','batch','operation','sale','date',d,'party','New client','quotation',jsonb_build_object('paymentTerms','x','notes',''),
    'items',jsonb_build_array(jsonb_build_object('productId',p,'quantity',2,'unitPrice',11000),jsonb_build_object('productId',recharge,'quantity',1,'unitPrice',5500)),
    'payment',jsonb_build_object('method','pix','installments',jsonb_build_array(jsonb_build_object('dueDate',d,'amount',7500,'paid',true),jsonb_build_object('dueDate',(d::date+30)::text,'amount',20000,'paid',false)))), sale, 3);
  if (select stock from public.itape_products where id = p) <> 8 or (select stock from public.itape_products where id = recharge) <> 0 then raise exception 'Test failed: service moved stock'; end if;
  select id into buyer from public.itape_customers where name = 'New client';
  if buyer is null or (select count(*) from public.itape_bills where operation_id = sale and customer_id = buyer) <> 2 then raise exception 'Test failed: customer created with the sale'; end if;
  blocked := false;
  begin
    perform public.itape_apply(jsonb_build_object('kind','batch','operation','sale','date',d,'party','New client','items',jsonb_build_array(jsonb_build_object('productId',p,'quantity',1,'unitPrice',11000)),
      'payment',jsonb_build_object('method','pix','installments',jsonb_build_array(jsonb_build_object('dueDate',d,'amount',1,'paid',true)))), gen_random_uuid(), 4);
  exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: installments that do not add up'; end if;

  -- A return restores stock and reduces what is still owed.
  select id into line from public.itape_movements where operation_id = sale and product_id = p;
  perform public.itape_apply(jsonb_build_object('kind','sale_return','operationId',sale,'date',d,'restock',true,'reason','','items',jsonb_build_array(jsonb_build_object('movementId',line,'quantity',1))), gen_random_uuid(), 4);
  if (select stock from public.itape_products where id = p) <> 9 or (select sum(amount) from public.itape_bills where operation_id = sale and direction = 'in' and status = 'open') <> 9000 then raise exception 'Test failed: return'; end if;
  blocked := false;
  begin perform public.itape_apply(jsonb_build_object('kind','sale_return','operationId',sale,'date',d,'restock',true,'reason','','items',jsonb_build_array(jsonb_build_object('movementId',line,'quantity',2))), gen_random_uuid(), 5); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: returned more than sold'; end if;

  -- A quote changes nothing until it is sold; a unit goes through an order.
  perform public.itape_apply(jsonb_build_object('kind','quote','party','New client','customerId',buyer,'date',d,'validUntil',(d::date+15)::text,'paymentTerms','PIX','notes','','items',jsonb_build_array(jsonb_build_object('productId',recharge,'quantity',1,'unitPrice',5500))), quote, 5);
  if (select status from public.itape_quotations where id = quote) <> 'open' or exists(select 1 from public.itape_bills where operation_id = quote) then raise exception 'Test failed: quote'; end if;
  perform public.itape_apply(jsonb_build_object('kind','quote_status','quotationId',quote,'status','approved'), gen_random_uuid(), 6);
  perform public.itape_apply(jsonb_build_object('kind','quote_sell','quotationId',quote,'date',d,'track',false,'payment',jsonb_build_object('method','cash','installments',jsonb_build_array(jsonb_build_object('dueDate',d,'amount',5500,'paid',true)))), gen_random_uuid(), 7);
  if (select status from public.itape_quotations where id = quote) <> 'sold' or (select count(*) from public.itape_bills where operation_id = quote and status = 'paid') <> 1 then raise exception 'Test failed: approved quote sold'; end if;

  -- Another shop sees and changes none of it.
  perform set_config('request.jwt.claims', as_rival, true);
  if exists(select 1 from public.itape_customers) or exists(select 1 from public.itape_bills) then raise exception 'Test failed: store isolation'; end if;
  blocked := false;
  begin perform public.itape_customer(buyer); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: rival read a customer'; end if;

  -- The sale can be undone, with its bills.
  perform set_config('request.jwt.claims', as_shop, true);
  perform public.itape_apply(jsonb_build_object('kind','operation_cancel','operationId',quote,'reason','Mistake'), gen_random_uuid(), 8);
  if exists(select 1 from public.itape_bills where operation_id = quote and status <> 'cancelled') or not exists(select 1 from public.itape_movements where operation_id = quote and cancelled_at is not null) then raise exception 'Test failed: cancellation'; end if;

  -- Service order: the delivery registers the sale and updates the unit.
  perform public.itape_apply(jsonb_build_object('kind','unit','customerId',buyer,'type','Pó ABC','capacity','4 kg','serial','AB-1','brand','','madeYear',null,'seal','SL-1','location','','lastService',null,'nextService',null,'lastHydro',null,'nextHydro',null,'notes',''), unit, 9);
  perform public.itape_apply(jsonb_build_object('kind','order','party','New client','customerId',buyer,'date',d,'promisedOn',null,'technician','','notes','','unitIds',jsonb_build_array(unit),'items',jsonb_build_array(jsonb_build_object('productId',recharge,'quantity',1,'unitPrice',5500))), ord, 10);
  if (select status from public.itape_orders where id = ord) <> 'open' then raise exception 'Test failed: service order'; end if;
  perform public.itape_apply(jsonb_build_object('kind','order_finish','orderId',ord,'date',d,'units',jsonb_build_array(jsonb_build_object('unitId',unit,'level',3,'seal','SL-2','result','approved','hydro',true,'nextHydro',(d::date + interval '5 years')::date::text)),
    'payment',jsonb_build_object('method','pix','installments',jsonb_build_array(jsonb_build_object('dueDate',(d::date+7)::text,'amount',5500,'paid',false)))), gen_random_uuid(), 11);
  if (select status from public.itape_orders where id = ord) <> 'done' or (select seal from public.itape_units where id = unit) <> 'SL-2' then raise exception 'Test failed: service order delivery'; end if;

  -- Receiving part of a bill leaves the rest open. Stock count adjustment.
  select id into bill from public.itape_bills where amount = 5500 and status = 'open';
  perform public.itape_apply(jsonb_build_object('kind','bill_pay','billId',bill,'amount',2000,'date',d,'method','cash'), gen_random_uuid(), 12);
  if (select sum(amount) from public.itape_bills where description = (select description from public.itape_bills where id = bill) and status = 'open') <> 3500 then raise exception 'Test failed: partial payment'; end if;
  perform public.itape_apply(jsonb_build_object('kind','adjustment','productId',p,'delta',-2,'reason','Count','notes',''), gen_random_uuid(), 13);
  if (select stock from public.itape_products where id = p) <> 7 then raise exception 'Test failed: stock adjustment'; end if;
  blocked := false;
  begin update public.itape_bills set status = 'paid' where id = bill; exception when insufficient_privilege then blocked := true; end;
  if not blocked then raise exception 'Test failed: direct bill update accepted'; end if;

  -- Fixed expenses: entered once, posted by the snapshot, never twice. An
  -- account away for months only gets the previous month onwards.
  if public.itape_snapshot()->'settings'->'fixed' is null then raise exception 'Test failed: fixed expenses flag'; end if;
  s := public.itape_apply(jsonb_build_object('kind','fixed','description','Fixture rent','amount',90000,'day',31,'thisMonth',true), fixed, 14);
  due := (date_trunc('month', d::date) + interval '1 month' - interval '1 day')::date;
  if not exists(select 1 from public.itape_bills b join public.itape_expenses e on e.id = b.operation_id where b.party = 'Fixture rent' and b.status = 'open' and b.direction = 'out' and b.amount = 90000 and b.due_date = due and e.date = due and e.amount = 90000) then raise exception 'Test failed: fixed expense posting'; end if;
  select count(*) into posted from public.itape_expenses where description = 'Fixture rent';
  perform public.itape_snapshot();
  if (select count(*) from public.itape_expenses where description = 'Fixture rent') <> posted then raise exception 'Test failed: fixed expense posted twice'; end if;
  select id into bill from public.itape_bills where party = 'Fixture rent' and due_date = due;
  perform public.itape_apply(jsonb_build_object('kind','bill_update','billId',bill,'dueDate',due,'amount',95000), gen_random_uuid(), 15);
  if (select e.amount from public.itape_expenses e join public.itape_bills b on b.operation_id = e.id where b.id = bill and b.amount = 95000) is distinct from 95000 then raise exception 'Test failed: expense amount change'; end if;
  blocked := false;
  begin perform public.itape_apply(jsonb_build_object('kind','bill_update','billId',(select id from public.itape_bills where direction = 'in' and status = 'open' limit 1),'dueDate',due,'amount',1), gen_random_uuid(), 16); exception when raise_exception then blocked := true; end;
  if not blocked then raise exception 'Test failed: sale bill amount changed'; end if;
  perform public.itape_apply(jsonb_build_object('kind','fixed','id',fixed,'description','Fixture rent','amount',99000,'day',10), gen_random_uuid(), 16);
  if (select amount from public.itape_bills where id = bill) <> 95000 then raise exception 'Test failed: posted bill changed'; end if;
  execute 'reset role';
  update public.itape_accounts set settings = jsonb_set(settings, '{fixed,0,next}', to_jsonb((due - interval '8 months')::date)) where owner_id = shop;
  delete from public.itape_bills where party = 'Fixture rent';
  delete from public.itape_expenses where description = 'Fixture rent';
  execute 'set local role authenticated';
  perform public.itape_snapshot();
  if (select min(date) from public.itape_expenses where description = 'Fixture rent') < (date_trunc('month', d::date) - interval '1 month')::date or (select count(*) from public.itape_expenses where description = 'Fixture rent') < 2 then raise exception 'Test failed: fixed expense catch-up'; end if;
  s := public.itape_apply(jsonb_build_object('kind','fixed_remove','fixedId',fixed), gen_random_uuid(), 17);
  if jsonb_array_length(s->'settings'->'fixed') <> 0 or not exists(select 1 from public.itape_bills where party = 'Fixture rent') then raise exception 'Test failed: fixed expense removal'; end if;
  execute 'reset role';
end;
$$;
select 'PASS: creation, purchase, idempotency, version conflict, oversell, rollback, sale, average cost, historical snapshot, direct write denial, multi-item batch, validity scheduling, renewal, dismissal, owner isolation, anonymous denial, subscription suspension, admin-only management, payment retry, own subscription notice, sales goals, recharge price, activation required, admin audit log, data window, history periods, quotation search without accents, website signup, single trial per company, trial expiry keeps data, trial extension, plan pricing, automatic block after tolerance, services without stock, customers, installments, returns, quotes, cancellation, service orders, units, partial payment, stock adjustment, fixed expenses' as verification;
rollback;
