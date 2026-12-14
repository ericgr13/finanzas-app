-- Ejecutar una vez en Supabase → SQL Editor.
-- Una fila por usuario con todos sus datos. Cada usuario solo puede ver y cambiar la suya.
create table if not exists public.finanzas (
  usuario     uuid primary key default auth.uid() references auth.users on delete cascade,
  datos       jsonb not null,
  version     bigint not null default 1,
  actualizado timestamptz not null default now()
);

alter table public.finanzas enable row level security;

drop policy if exists "ver lo propio" on public.finanzas;
drop policy if exists "crear lo propio" on public.finanzas;
drop policy if exists "editar lo propio" on public.finanzas;
drop policy if exists "borrar lo propio" on public.finanzas;

create policy "ver lo propio" on public.finanzas for select to authenticated
  using ((select auth.uid()) = usuario);
create policy "crear lo propio" on public.finanzas for insert to authenticated
  with check ((select auth.uid()) = usuario);
create policy "editar lo propio" on public.finanzas for update to authenticated
  using ((select auth.uid()) = usuario) with check ((select auth.uid()) = usuario);
create policy "borrar lo propio" on public.finanzas for delete to authenticated
  using ((select auth.uid()) = usuario);

revoke all on public.finanzas from anon;
grant select, insert, update, delete on public.finanzas to authenticated;
