-- Declaratie-app: basisschema, Row Level Security en workflowfuncties.
-- Statussen kunnen alleen via de functies onderaan dit bestand veranderen,
-- zodat niemand de goedkeuringsvolgorde kan omzeilen.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('medewerker', 'accountmanager', 'financial_controller');

create type public.expense_status as enum (
  'concept',        -- nog niet ingediend
  'ingediend',      -- wacht op financial controller
  'afgekeurd_fc',   -- afgekeurd door FC, medewerker kan aanpassen en opnieuw indienen
  'goedgekeurd_fc', -- goedgekeurd door FC, geen project: klaar
  'wacht_op_am',    -- goedgekeurd door FC, projectkosten: wacht op accountmanager
  'am_goedgekeurd', -- accountmanager akkoord (met keuze doorbelasten ja/nee)
  'am_afgekeurd',   -- accountmanager afgekeurd: niet doorbelasten (uitbetaling blijft)
  'gefactureerd'    -- doorbelast aan de klant
);

-- ---------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null,
  employee_number text,
  roles public.app_role[] not null default '{medewerker}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  project_number text not null unique,
  name text not null default '',
  client text not null default '',
  account_manager_id uuid references public.profiles (id),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.expense_types (
  code text primary key,
  name text not null,
  receipt_required boolean not null default true,
  payroll_component text not null default '',
  max_amount numeric(10, 2),
  sort_order int not null default 0,
  active boolean not null default true
);

insert into public.expense_types (code, name, receipt_required, sort_order) values
  ('kilometers', 'Kilometervergoeding', false, 1),
  ('maaltijd', 'Maaltijdvergoeding', true, 2),
  ('intermediair', 'Intermediaire kosten', true, 3),
  ('parkeren_prive', 'Parkeerkosten privéauto', true, 4),
  ('parkeren_zaak', 'Parkeerkosten auto van de zaak', true, 5);

create table public.settings (
  id int primary key default 1 check (id = 1),
  km_rate numeric(6, 4) not null default 0.23
);
insert into public.settings (id) values (1);

create table public.payroll_periods (
  period text primary key check (period ~ '^\d{4}-\d{2}$'),
  closed_at timestamptz not null default now(),
  closed_by uuid references public.profiles (id)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null default auth.uid() references public.profiles (id),
  expense_type text not null references public.expense_types (code),
  expense_date date not null default current_date,
  amount numeric(10, 2) not null default 0 check (amount >= 0),
  description text not null default '',
  project_id uuid references public.projects (id),
  account_manager_id uuid references public.profiles (id),
  status public.expense_status not null default 'concept',

  -- kilometers
  from_address text,
  to_address text,
  round_trip boolean not null default false,
  km_calculated numeric(8, 1),          -- kortste route enkele reis volgens routedienst
  km_declared numeric(8, 1),            -- totaal gedeclareerde kilometers
  km_deviation_reason text,
  km_rate numeric(6, 4),

  -- overige soorten
  location text,
  supplier text,
  license_plate text,

  -- workflow
  submitted_at timestamptz,
  fc_reviewed_by uuid references public.profiles (id),
  fc_reviewed_at timestamptz,
  fc_reason text,
  am_reviewed_by uuid references public.profiles (id),
  am_reviewed_at timestamptz,
  am_reason text,
  recharge boolean,
  payroll_period text,
  invoiced_at timestamptz,
  invoice_reference text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index expenses_employee_idx on public.expenses (employee_id);
create index expenses_status_idx on public.expenses (status);
create index expenses_am_idx on public.expenses (account_manager_id);
create index expenses_project_idx on public.expenses (project_id);
create index expenses_period_idx on public.expenses (payroll_period);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses (id) on delete cascade,
  storage_path text not null unique,
  content_type text not null default 'image/jpeg',
  uploaded_by uuid not null default auth.uid() references public.profiles (id),
  uploaded_at timestamptz not null default now()
);
create index receipts_expense_idx on public.receipts (expense_id);

create table public.audit_log (
  id bigint generated always as identity primary key,
  expense_id uuid not null references public.expenses (id) on delete cascade,
  action text not null,
  actor_id uuid references public.profiles (id),
  at timestamptz not null default now(),
  comment text
);
create index audit_log_expense_idx on public.audit_log (expense_id);

-- ---------------------------------------------------------------------------
-- Hulpfuncties
-- ---------------------------------------------------------------------------
create function public.has_role(r public.app_role)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and active and r = any (roles)
  );
$$;

-- Accountmanagers mogen de namen zien van medewerkers die kosten bij hen indienen.
create function public.submits_to_me(p_employee uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.expenses
    where employee_id = p_employee
      and account_manager_id = auth.uid()
      and status in ('wacht_op_am', 'am_goedgekeurd', 'am_afgekeurd', 'gefactureerd')
  );
$$;

-- Lijst met accountmanagers voor de keuzelijst (zonder personeelsnummers).
create function public.list_account_managers()
returns table (id uuid, full_name text, email text)
language sql stable security definer set search_path = public
as $$
  select id, full_name, email from public.profiles
  where active and 'accountmanager' = any (roles) and auth.uid() is not null
  order by full_name;
$$;

-- Nieuwe gebruiker → profiel. De allereerste gebruiker wordt financial controller.
create function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, roles)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case when exists (select 1 from public.profiles)
      then '{medewerker}'::public.app_role[]
      else '{medewerker,financial_controller}'::public.app_role[]
    end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Kilometerbedrag altijd op de server berekenen; tarief vastleggen bij indienen.
create function public.expenses_before_write()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  new.updated_at := now();
  if new.expense_type = 'kilometers'
     and (tg_op = 'INSERT' or old.status in ('concept', 'afgekeurd_fc')) then
    select km_rate into new.km_rate from public.settings where id = 1;
    new.amount := round(coalesce(new.km_declared, 0) * new.km_rate, 2);
  end if;
  return new;
end;
$$;

create trigger expenses_before_write
before insert or update on public.expenses
for each row execute function public.expenses_before_write();

create function public.log_action(p_expense uuid, p_action text, p_comment text default null)
returns void
language sql security definer set search_path = public
as $$
  insert into public.audit_log (expense_id, action, actor_id, comment)
  values (p_expense, p_action, auth.uid(), p_comment);
$$;

create function public.log_insert()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform public.log_action(new.id, 'aangemaakt');
  return new;
end;
$$;

create trigger expenses_after_insert
after insert on public.expenses
for each row execute function public.log_insert();

-- ---------------------------------------------------------------------------
-- Workflowfuncties
-- ---------------------------------------------------------------------------
create function public.submit_expense(p_id uuid)
returns public.expenses
language plpgsql security definer set search_path = public
as $$
declare
  e public.expenses;
  t public.expense_types;
  expected numeric;
begin
  select * into e from public.expenses where id = p_id for update;
  if e.id is null or e.employee_id <> auth.uid() then
    raise exception 'Declaratie niet gevonden';
  end if;
  if e.status not in ('concept', 'afgekeurd_fc') then
    raise exception 'Deze declaratie is al ingediend';
  end if;

  select * into t from public.expense_types where code = e.expense_type;
  if t.receipt_required and not exists (select 1 from public.receipts where expense_id = p_id) then
    raise exception 'Voeg een foto van het bonnetje toe';
  end if;

  if e.expense_type = 'kilometers' then
    if coalesce(e.km_declared, 0) <= 0 or e.from_address is null or e.to_address is null then
      raise exception 'Vul start- en eindadres en het aantal kilometers in';
    end if;
    if e.km_calculated is not null then
      expected := e.km_calculated * case when e.round_trip then 2 else 1 end;
      if abs(e.km_declared - expected) > 0.5 and coalesce(trim(e.km_deviation_reason), '') = '' then
        raise exception 'Geef een reden op waarom je afwijkt van de berekende route';
      end if;
    end if;
  elsif e.amount <= 0 then
    raise exception 'Vul een bedrag in';
  end if;

  if t.max_amount is not null and e.amount > t.max_amount then
    raise exception 'Het bedrag is hoger dan het maximum van € %', t.max_amount;
  end if;

  if e.expense_date > current_date then
    raise exception 'De datum ligt in de toekomst';
  end if;

  if trim(e.description) = '' then
    raise exception 'Vul een omschrijving in';
  end if;

  if e.project_id is not null and e.account_manager_id is null then
    raise exception 'Kies de accountmanager van het project';
  end if;

  update public.expenses
  set status = 'ingediend', submitted_at = now(),
      fc_reviewed_by = null, fc_reviewed_at = null
  where id = p_id
  returning * into e;

  perform public.log_action(p_id, 'ingediend');
  return e;
end;
$$;

-- Eerste open loonperiode vanaf de huidige maand.
create function public.current_open_period()
returns text
language plpgsql stable security definer set search_path = public
as $$
declare
  d date := date_trunc('month', (now() at time zone 'Europe/Amsterdam')::date);
begin
  while exists (select 1 from public.payroll_periods where period = to_char(d, 'YYYY-MM')) loop
    d := d + interval '1 month';
  end loop;
  return to_char(d, 'YYYY-MM');
end;
$$;

create function public.fc_review(p_ids uuid[], p_approve boolean, p_reason text default null)
returns setof public.expenses
language plpgsql security definer set search_path = public
as $$
declare
  e public.expenses;
  period text := public.current_open_period();
begin
  if not public.has_role('financial_controller') then
    raise exception 'Alleen de financial controller mag dit beoordelen';
  end if;
  if not p_approve and coalesce(trim(p_reason), '') = '' then
    raise exception 'Geef een reden voor de afkeuring';
  end if;

  for e in select * from public.expenses where id = any (p_ids) for update loop
    if e.status <> 'ingediend' then
      raise exception 'Declaratie % is niet (meer) ter beoordeling', e.id;
    end if;

    update public.expenses set
      status = case
        when not p_approve then 'afgekeurd_fc'
        when e.account_manager_id is not null then 'wacht_op_am'
        else 'goedgekeurd_fc'
      end::public.expense_status,
      fc_reviewed_by = auth.uid(),
      fc_reviewed_at = now(),
      fc_reason = p_reason,
      payroll_period = case when p_approve then period else null end
    where id = e.id
    returning * into e;

    perform public.log_action(e.id, case when p_approve then 'goedgekeurd_fc' else 'afgekeurd_fc' end, p_reason);
    return next e;
  end loop;
end;
$$;

create function public.am_review(p_ids uuid[], p_approve boolean, p_recharge boolean, p_reason text default null)
returns setof public.expenses
language plpgsql security definer set search_path = public
as $$
declare
  e public.expenses;
begin
  if not p_approve and coalesce(trim(p_reason), '') = '' then
    raise exception 'Geef een reden voor de afkeuring';
  end if;

  for e in select * from public.expenses where id = any (p_ids) for update loop
    if e.account_manager_id is distinct from auth.uid() then
      raise exception 'Je bent niet de accountmanager van declaratie %', e.id;
    end if;
    if e.status not in ('wacht_op_am', 'am_goedgekeurd', 'am_afgekeurd') then
      raise exception 'Declaratie % kan niet (meer) worden beoordeeld', e.id;
    end if;

    update public.expenses set
      status = case when p_approve then 'am_goedgekeurd' else 'am_afgekeurd' end::public.expense_status,
      recharge = p_approve and p_recharge,
      am_reviewed_by = auth.uid(),
      am_reviewed_at = now(),
      am_reason = p_reason
    where id = e.id
    returning * into e;

    perform public.log_action(
      e.id,
      case when not p_approve then 'afgekeurd_am'
           when p_recharge then 'goedgekeurd_am_doorbelasten'
           else 'goedgekeurd_am_niet_doorbelasten' end,
      p_reason);
    return next e;
  end loop;
end;
$$;

create function public.mark_invoiced(p_ids uuid[], p_reference text default null)
returns setof public.expenses
language plpgsql security definer set search_path = public
as $$
declare
  e public.expenses;
begin
  for e in select * from public.expenses where id = any (p_ids) for update loop
    if e.account_manager_id is distinct from auth.uid() and not public.has_role('financial_controller') then
      raise exception 'Geen toegang tot declaratie %', e.id;
    end if;
    if e.status <> 'am_goedgekeurd' or not e.recharge then
      raise exception 'Declaratie % is niet goedgekeurd voor doorbelasten', e.id;
    end if;

    update public.expenses
    set status = 'gefactureerd', invoiced_at = now(), invoice_reference = p_reference
    where id = e.id
    returning * into e;

    perform public.log_action(e.id, 'gefactureerd', p_reference);
    return next e;
  end loop;
end;
$$;

create function public.close_payroll_period(p_period text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.has_role('financial_controller') then
    raise exception 'Alleen de financial controller mag een periode afsluiten';
  end if;
  insert into public.payroll_periods (period, closed_by) values (p_period, auth.uid())
  on conflict (period) do nothing;
end;
$$;

create function public.reopen_payroll_period(p_period text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.has_role('financial_controller') then
    raise exception 'Alleen de financial controller mag een periode heropenen';
  end if;
  delete from public.payroll_periods where period = p_period;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.expense_types enable row level security;
alter table public.settings enable row level security;
alter table public.payroll_periods enable row level security;
alter table public.expenses enable row level security;
alter table public.receipts enable row level security;
alter table public.audit_log enable row level security;

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.has_role('financial_controller') or public.submits_to_me(id));
create policy profiles_update on public.profiles for update to authenticated
  using (public.has_role('financial_controller'))
  with check (public.has_role('financial_controller'));

-- projects, expense_types, settings, payroll_periods: iedereen lezen, FC beheren
create policy projects_select on public.projects for select to authenticated using (true);
create policy projects_write on public.projects for all to authenticated
  using (public.has_role('financial_controller'))
  with check (public.has_role('financial_controller'));

create policy expense_types_select on public.expense_types for select to authenticated using (true);
create policy expense_types_write on public.expense_types for update to authenticated
  using (public.has_role('financial_controller'))
  with check (public.has_role('financial_controller'));

create policy settings_select on public.settings for select to authenticated using (true);
create policy settings_write on public.settings for update to authenticated
  using (public.has_role('financial_controller'))
  with check (public.has_role('financial_controller'));

create policy payroll_periods_select on public.payroll_periods for select to authenticated using (true);

-- expenses
create policy expenses_select on public.expenses for select to authenticated
  using (
    employee_id = auth.uid()
    or public.has_role('financial_controller')
    or (account_manager_id = auth.uid()
        and status in ('wacht_op_am', 'am_goedgekeurd', 'am_afgekeurd', 'gefactureerd'))
  );
create policy expenses_insert on public.expenses for insert to authenticated
  with check (employee_id = auth.uid() and status = 'concept');
create policy expenses_update on public.expenses for update to authenticated
  using (employee_id = auth.uid() and status in ('concept', 'afgekeurd_fc'))
  with check (employee_id = auth.uid() and status in ('concept', 'afgekeurd_fc'));
create policy expenses_delete on public.expenses for delete to authenticated
  using (employee_id = auth.uid() and status = 'concept');

-- Medewerkers mogen alleen de inhoudelijke velden wijzigen, niet de beoordeling.
revoke insert, update on public.expenses from authenticated;
grant insert (id, expense_type, expense_date, amount, description, project_id, account_manager_id,
              from_address, to_address, round_trip, km_calculated, km_declared, km_deviation_reason,
              location, supplier, license_plate)
  on public.expenses to authenticated;
grant update (expense_type, expense_date, amount, description, project_id, account_manager_id,
              from_address, to_address, round_trip, km_calculated, km_declared, km_deviation_reason,
              location, supplier, license_plate)
  on public.expenses to authenticated;

-- receipts: zichtbaar voor wie de declaratie mag zien; toevoegen zolang niet ingediend
create policy receipts_select on public.receipts for select to authenticated
  using (exists (select 1 from public.expenses e where e.id = expense_id));
create policy receipts_insert on public.receipts for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and split_part(storage_path, '/', 1) = auth.uid()::text
    and exists (select 1 from public.expenses e
                where e.id = expense_id and e.employee_id = auth.uid()
                  and e.status in ('concept', 'afgekeurd_fc'))
  );
create policy receipts_delete on public.receipts for delete to authenticated
  using (exists (select 1 from public.expenses e
                 where e.id = expense_id and e.employee_id = auth.uid() and e.status = 'concept'));

-- audit_log: lezen als je de declaratie mag zien; schrijven alleen via functies
create policy audit_log_select on public.audit_log for select to authenticated
  using (exists (select 1 from public.expenses e where e.id = expense_id));
revoke insert, update, delete on public.audit_log from authenticated;
