-- Test van RLS en workflow. Draai met: npm run test:db
\set ON_ERROR_STOP on
set client_min_messages = warning;

-- Testgebruikers (eerste wordt automatisch FC)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000fc', 'fc@test.nl', '{"full_name":"Fien Controller"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'am@test.nl', '{"full_name":"Arie Accountmanager"}'),
  ('00000000-0000-0000-0000-0000000000e1', 'emma@test.nl', '{"full_name":"Emma Medewerker"}'),
  ('00000000-0000-0000-0000-0000000000e2', 'bas@test.nl', '{"full_name":"Bas Medewerker"}');

update public.profiles set roles = '{medewerker,accountmanager}'
where id = '00000000-0000-0000-0000-0000000000a1';

insert into public.projects (id, project_number, name, client, account_manager_id) values
  ('11111111-1111-1111-1111-111111111111', 'P-2026-001', 'Implementatie', 'Klant BV',
   '00000000-0000-0000-0000-0000000000a1');

create function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'TEST MISLUKT: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;

create function pg_temp.fails(sql text, msg text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    raise notice 'ok: % (%)', msg, sqlerrm;
    return;
  end;
  raise exception 'TEST MISLUKT: verwacht fout bij %', msg;
end $$;

set client_min_messages = notice;
select pg_temp.check(
  (select roles from public.profiles where email = 'fc@test.nl') @> '{financial_controller}',
  'eerste gebruiker is financial controller');
select pg_temp.check(
  (select roles from public.profiles where email = 'emma@test.nl') = '{medewerker}',
  'volgende gebruikers zijn medewerker');

-- ===== Emma maakt declaraties =====
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false);

insert into public.expenses (id, expense_type, expense_date, description, from_address, to_address,
                             round_trip, km_calculated, km_declared)
values ('22222222-0000-0000-0000-000000000001', 'kilometers', current_date - 1, 'Klantbezoek',
        'Utrecht', 'Amsterdam', true, 45.3, 90.6);

select pg_temp.check(
  (select amount from public.expenses where id = '22222222-0000-0000-0000-000000000001') = 20.84,
  'kilometerbedrag wordt op de server berekend (90,6 km × € 0,23)');

-- Projectkosten met bon
insert into public.expenses (id, expense_type, expense_date, amount, description, project_id, account_manager_id)
values ('22222222-0000-0000-0000-000000000002', 'maaltijd', current_date - 1, 18.50, 'Lunch bij klant',
        '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-0000000000a1');

select pg_temp.fails($$select public.submit_expense('22222222-0000-0000-0000-000000000002')$$,
  'indienen zonder verplichte bon wordt geweigerd');

insert into public.receipts (expense_id, storage_path)
values ('22222222-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000e1/22222222/bon.jpg');

select pg_temp.fails($$insert into public.receipts (expense_id, storage_path)
  values ('22222222-0000-0000-0000-000000000002', 'iemand-anders/x.jpg')$$,
  'bon in map van een ander wordt geweigerd');

select public.submit_expense('22222222-0000-0000-0000-000000000001');
select public.submit_expense('22222222-0000-0000-0000-000000000002');

select pg_temp.fails($$update public.expenses set fc_reviewed_by = auth.uid()
  where id = '22222222-0000-0000-0000-000000000001'$$,
  'medewerker kan beoordelingsvelden niet wijzigen');

update public.expenses set amount = 999 where id = '22222222-0000-0000-0000-000000000002';
select pg_temp.check(
  (select amount from public.expenses where id = '22222222-0000-0000-0000-000000000002') = 18.50,
  'ingediende declaratie kan niet meer worden aangepast');

select pg_temp.fails($$select public.fc_review(array['22222222-0000-0000-0000-000000000001'::uuid], true)$$,
  'medewerker kan niet zelf goedkeuren');

-- ===== Bas ziet niets van Emma =====
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e2', false);
select pg_temp.check((select count(*) from public.expenses) = 0, 'Bas ziet declaraties van Emma niet');
select pg_temp.check((select count(*) from public.receipts) = 0, 'Bas ziet bonnen van Emma niet');
select pg_temp.check((select count(*) from public.profiles) = 1, 'Bas ziet alleen zijn eigen profiel');
select pg_temp.check((select count(*) from public.list_account_managers()) = 1, 'Bas kan accountmanagers kiezen');
select pg_temp.check((select office_address from public.settings) = 'De Tienden 22, 5674 TB Nuenen', 'medewerker leest het kantooradres');
update public.settings set office_address = 'Elders 1';
select pg_temp.check((select office_address from public.settings) = 'De Tienden 22, 5674 TB Nuenen', 'medewerker kan het kantooradres niet wijzigen');

-- ===== Accountmanager ziet nog niets voor FC-akkoord =====
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select pg_temp.check((select count(*) from public.expenses) = 0, 'AM ziet projectkosten niet vóór FC-akkoord');

-- ===== FC beoordeelt =====
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000fc', false);
select pg_temp.check((select count(*) from public.expenses where status = 'ingediend') = 2, 'FC ziet ingediende declaraties');
select pg_temp.fails($$select public.fc_review(array['22222222-0000-0000-0000-000000000001'::uuid], false, '')$$,
  'afkeuren zonder reden wordt geweigerd');

select count(*) from public.fc_review(array['22222222-0000-0000-0000-000000000001'::uuid,
                                            '22222222-0000-0000-0000-000000000002'::uuid], true);
select pg_temp.check(
  (select status from public.expenses where id = '22222222-0000-0000-0000-000000000001') = 'goedgekeurd_fc',
  'kosten zonder project: klaar na FC');
select pg_temp.check(
  (select status from public.expenses where id = '22222222-0000-0000-0000-000000000002') = 'wacht_op_am',
  'projectkosten gaan door naar accountmanager');
select pg_temp.check(
  (select count(*) from public.expenses where payroll_period = to_char(now() at time zone 'Europe/Amsterdam', 'YYYY-MM')) = 2,
  'goedgekeurde kosten vallen in de huidige loonperiode');

-- Periode afsluiten → volgende goedkeuring valt in de volgende maand
select public.close_payroll_period(to_char(now() at time zone 'Europe/Amsterdam', 'YYYY-MM'));
select pg_temp.check(public.current_open_period() = to_char((now() at time zone 'Europe/Amsterdam') + interval '1 month', 'YYYY-MM'),
  'na afsluiten is de volgende maand de open periode');
select public.reopen_payroll_period(to_char(now() at time zone 'Europe/Amsterdam', 'YYYY-MM'));

-- ===== Accountmanager beoordeelt =====
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select pg_temp.check((select count(*) from public.expenses) = 1, 'AM ziet alleen eigen projectkosten na FC-akkoord');
select pg_temp.check((select count(*) from public.receipts) = 1, 'AM ziet de bon');
select pg_temp.check((select count(*) from public.profiles) = 2, 'AM ziet naam van de indiener');
select pg_temp.fails($$select public.mark_invoiced(array['22222222-0000-0000-0000-000000000002'::uuid])$$,
  'factureren vóór AM-akkoord wordt geweigerd');
select count(*) from public.am_review(array['22222222-0000-0000-0000-000000000002'::uuid], true, true);
select pg_temp.check(
  (select recharge from public.expenses where id = '22222222-0000-0000-0000-000000000002'),
  'AM keurt goed met doorbelasten');
select count(*) from public.mark_invoiced(array['22222222-0000-0000-0000-000000000002'::uuid], 'F2026-0042');
select pg_temp.check(
  (select status from public.expenses where id = '22222222-0000-0000-0000-000000000002') = 'gefactureerd',
  'AM markeert als gefactureerd');

-- ===== Medewerker kan niet bij AM-functies =====
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e2', false);
select pg_temp.fails($$select public.am_review(array['22222222-0000-0000-0000-000000000002'::uuid], true, true)$$,
  'andere gebruiker kan niet als AM beoordelen');
update public.profiles set roles = '{financial_controller}' where id = auth.uid();
select pg_temp.check(not public.has_role('financial_controller'), 'medewerker kan zichzelf geen rol geven');

select pg_temp.check(
  (select count(*) from public.audit_log) = 0, 'Bas ziet geen auditregels van anderen');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000fc', false);
select pg_temp.check(
  (select count(*) from public.audit_log where expense_id = '22222222-0000-0000-0000-000000000002') = 5,
  'alle stappen staan in het auditlog');

reset role;
\echo 'Alle databasetests geslaagd'
