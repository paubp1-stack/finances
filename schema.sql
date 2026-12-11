-- Control Financer · esquema de la base de dades (Supabase / PostgreSQL)
-- Com fer-lo servir: Supabase > SQL Editor > New query > enganxa tot aquest fitxer > Run.
-- Cada usuari només pot veure i modificar les seves pròpies dades (Row Level Security).

create table if not exists public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  cat_des text[] not null,
  cat_ing text[] not null,
  llindar_verd numeric not null default 0.2,
  llindar_taronja numeric not null default 0.1,
  avis_pres numeric not null default 0.85,
  updated_at timestamptz not null default now()
);

create table if not exists public.years (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  year int not null,
  est_inicial numeric not null default 0,
  objectiu numeric not null default 0,
  saldo_inicial numeric not null default 0,
  mes_inici int not null default 1 check (mes_inici between 1 and 12),
  primary key (user_id, year)
);

create table if not exists public.movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  year int not null,
  month int not null check (month between 1 and 12),
  concept text not null,
  category text not null,
  amount numeric not null check (amount >= 0),
  created_at timestamptz not null default now(),
  occurred_at timestamptz
);
create index if not exists movements_user_year on public.movements (user_id, year);

create table if not exists public.budgets (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  year int not null,
  category text not null,
  amount numeric not null default 0 check (amount >= 0),
  primary key (user_id, year, category)
);

create table if not exists public.savings (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  year int not null,
  month int not null check (month between 1 and 12),
  aportacio numeric not null default 0 check (aportacio >= 0),
  retirada numeric not null default 0 check (retirada >= 0),
  primary key (user_id, year, month)
);

create table if not exists public.investments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  year int not null,
  producte text not null,
  invertit numeric check (invertit >= 0),
  aportacions numeric check (aportacions >= 0),
  valor_actual numeric check (valor_actual >= 0)
);

-- Pressupost propi d'un mes (si un mes en té, substitueix el general de l'any)
create table if not exists public.budget_months (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  year int not null,
  month int not null check (month between 1 and 12),
  category text not null,
  amount numeric not null default 0 check (amount >= 0),
  primary key (user_id, year, month, category)
);

-- Dia del mes en què arriba el cobrament principal (per a l'Informe)
alter table public.profiles add column if not exists dia_cobrament smallint check (dia_cobrament between 1 and 31);

do $$
declare t text;
begin
  foreach t in array array['profiles','years','movements','budgets','budget_months','savings','investments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Permisos perquè els usuaris amb sessió iniciada puguin fer servir les taules (l'RLS continua limitant-los a les seves files)
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles, public.years, public.movements, public.budgets, public.budget_months, public.savings, public.investments to authenticated;
