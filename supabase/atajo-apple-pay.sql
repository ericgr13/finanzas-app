-- Pagos con Apple Pay → bandeja de pendientes.
-- Ejecutar una vez en Supabase → SQL Editor (después de esquema.sql). Se puede volver a ejecutar sin problema.
--
-- El atajo del iPhone llama a la función registrar_pago con la clave secreta.
-- La función trabaja con un rol propio (atajo_rol) que solo puede tocar la bandeja:
-- no tiene ningún permiso sobre la tabla "finanzas" (tus datos).
-- La clave nunca se guarda: solo su huella (SHA-256). Se crea y se cambia desde Ajustes.

create schema if not exists atajo_privado;
revoke all on schema atajo_privado from public, anon, authenticated;

do $$ begin
  create role atajo_rol nologin noinherit;
exception when duplicate_object then null; end $$;
grant atajo_rol to postgres;

/* ---------- Tablas ---------- */

-- Una fila por usuario: huella de la clave, reglas de comercios y presupuesto (lo publica la app).
create table if not exists public.atajo_ajustes (
  usuario      uuid primary key default auth.uid() references auth.users on delete cascade,
  clave_hash   text unique,
  clave_creada timestamptz,
  reglas       jsonb not null default '[]',
  presupuesto  jsonb not null default '{}',
  actualizado  timestamptz not null default now()
);

-- Bandeja: pagos recibidos que la app aún no ha convertido en gastos.
create table if not exists public.atajo_pendientes (
  id           bigint generated always as identity primary key,
  usuario      uuid not null references auth.users on delete cascade,
  importe      integer not null check (importe > 0),
  comercio     text not null default '',
  tarjeta      text not null default '',
  categoria_id text,
  fecha        date not null,
  creado       timestamptz not null default now()
);
create index if not exists atajo_pendientes_usuario on public.atajo_pendientes (usuario, id);

-- Registro de llamadas (límite de peticiones y pagos repetidos). Se borra solo tras un día.
create table if not exists atajo_privado.registro (
  id      bigint generated always as identity primary key,
  momento timestamptz not null default now(),
  usuario uuid,
  huella  text
);
create index if not exists registro_momento on atajo_privado.registro (momento);
create index if not exists registro_usuario on atajo_privado.registro (usuario, momento);

/* ---------- Permisos ---------- */

alter table public.atajo_ajustes enable row level security;
alter table public.atajo_pendientes enable row level security;

drop policy if exists "ver lo propio" on public.atajo_ajustes;
drop policy if exists "crear lo propio" on public.atajo_ajustes;
drop policy if exists "editar lo propio" on public.atajo_ajustes;
drop policy if exists "borrar lo propio" on public.atajo_ajustes;
drop policy if exists "atajo lee" on public.atajo_ajustes;
create policy "ver lo propio" on public.atajo_ajustes for select to authenticated
  using ((select auth.uid()) = usuario);
create policy "crear lo propio" on public.atajo_ajustes for insert to authenticated
  with check ((select auth.uid()) = usuario);
create policy "editar lo propio" on public.atajo_ajustes for update to authenticated
  using ((select auth.uid()) = usuario) with check ((select auth.uid()) = usuario);
create policy "borrar lo propio" on public.atajo_ajustes for delete to authenticated
  using ((select auth.uid()) = usuario);
create policy "atajo lee" on public.atajo_ajustes for select to atajo_rol using (true);

drop policy if exists "ver lo propio" on public.atajo_pendientes;
drop policy if exists "borrar lo propio" on public.atajo_pendientes;
drop policy if exists "atajo lee" on public.atajo_pendientes;
drop policy if exists "atajo apunta" on public.atajo_pendientes;
create policy "ver lo propio" on public.atajo_pendientes for select to authenticated
  using ((select auth.uid()) = usuario);
create policy "borrar lo propio" on public.atajo_pendientes for delete to authenticated
  using ((select auth.uid()) = usuario);
create policy "atajo lee" on public.atajo_pendientes for select to atajo_rol using (true);
create policy "atajo apunta" on public.atajo_pendientes for insert to atajo_rol with check (true);

revoke all on public.atajo_ajustes, public.atajo_pendientes from public, anon, authenticated, atajo_rol;
revoke all on atajo_privado.registro from public, anon, authenticated, atajo_rol;
grant select, insert, update, delete on public.atajo_ajustes to authenticated;
grant select, delete on public.atajo_pendientes to authenticated;

grant usage on schema public, atajo_privado to atajo_rol;
grant select (usuario, clave_hash, reglas, presupuesto) on public.atajo_ajustes to atajo_rol;
grant select, insert on public.atajo_pendientes to atajo_rol;
grant select, insert, delete on atajo_privado.registro to atajo_rol;

/* ---------- Ayudas ---------- */

-- Texto en minúsculas y sin tildes, para comparar comercios con las reglas (igual que hace la app).
create or replace function atajo_privado.normalizar(t text) returns text
language sql immutable set search_path = '' as $$
  select translate(lower(coalesce(t, '')), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc')
$$;

-- Céntimos → "4,50 €" o "120 €".
create or replace function atajo_privado.euros(c bigint) returns text
language sql immutable set search_path = '' as $$
  select case when c < 0 then '−' else '' end
    || regexp_replace((abs(c) / 100)::text, '(\d)(?=(\d{3})+$)', '\1.', 'g')
    || case when abs(c) % 100 <> 0 then ',' || lpad((abs(c) % 100)::text, 2, '0') else '' end
    || ' €'
$$;

revoke all on function atajo_privado.normalizar(text), atajo_privado.euros(bigint) from public, anon, authenticated;
grant execute on function atajo_privado.normalizar(text), atajo_privado.euros(bigint) to atajo_rol;

/* ---------- Lo que llama el atajo ---------- */

create or replace function public.registrar_pago(
  clave text,
  importe text default null,
  comercio text default null,
  tarjeta text default null
) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_usuario uuid;
  v_reglas jsonb;
  v_pres jsonb;
  v_txt text;
  v_cent bigint;
  v_com text;
  v_tar text;
  v_huella text;
  v_dup boolean;
  v_cat text;
  v_info jsonb;
  v_tope bigint;
  v_rest bigint;
  v_msg text;
  v_ahora timestamp := now() at time zone 'Europe/Madrid';
  v_mes text := to_char(now() at time zone 'Europe/Madrid', 'YYYY-MM');
begin
  delete from atajo_privado.registro where momento < now() - interval '1 day';

  -- Demasiadas claves incorrectas en poco tiempo: se rechaza todo durante un rato.
  if (select count(*) from atajo_privado.registro
      where usuario is null and momento > now() - interval '10 minutes') >= 30 then
    perform set_config('response.status', '429', true);
    return json_build_object('ok', false, 'mensaje', '⚠️ Demasiados intentos fallidos. Prueba dentro de unos minutos.');
  end if;

  select a.usuario, a.reglas, a.presupuesto into v_usuario, v_reglas, v_pres
  from public.atajo_ajustes a
  where length(coalesce(clave, '')) >= 32
    and a.clave_hash = encode(sha256(convert_to(clave, 'UTF8')), 'hex');

  if v_usuario is null then
    insert into atajo_privado.registro (usuario) values (null);
    perform set_config('response.status', '401', true);
    return json_build_object('ok', false, 'mensaje', '⚠️ Clave incorrecta: el pago no se ha apuntado');
  end if;

  -- Una llamada cada vez por usuario (evita duplicados si llegan dos a la vez).
  perform pg_advisory_xact_lock(hashtext(v_usuario::text));

  if (select count(*) from atajo_privado.registro
      where usuario = v_usuario and momento > now() - interval '1 hour') >= 60 then
    perform set_config('response.status', '429', true);
    return json_build_object('ok', false, 'mensaje', '⚠️ Demasiados pagos en una hora: apunta este a mano.');
  end if;

  -- Importe: "4,50 €", "4.50", "1.234,56 €"…
  v_txt := regexp_replace(coalesce(importe, ''), '[^0-9,.]', '', 'g');
  if position(',' in v_txt) > 0 then
    v_txt := replace(replace(v_txt, '.', ''), ',', '.');
  elsif v_txt ~ '^[0-9]{1,3}(\.[0-9]{3})+$' then
    v_txt := replace(v_txt, '.', '');
  end if;
  if coalesce(importe, '') like '%-%' or length(v_txt) > 12 or v_txt !~ '^[0-9]+(\.[0-9]+)?$' then
    perform set_config('response.status', '400', true);
    return json_build_object('ok', false, 'mensaje', '⚠️ Importe no válido: apunta el pago a mano.');
  end if;
  v_cent := round(v_txt::numeric * 100);
  if v_cent <= 0 or v_cent > 2000000 then
    perform set_config('response.status', '400', true);
    return json_build_object('ok', false, 'mensaje', '⚠️ Importe no válido: apunta el pago a mano.');
  end if;

  v_com := left(btrim(coalesce(comercio, '')), 80);
  v_tar := left(btrim(coalesce(tarjeta, '')), 60);

  -- Categoría según las reglas (gana la palabra más larga que aparezca en el comercio).
  select r->>'categoriaId' into v_cat
  from jsonb_array_elements(case when jsonb_typeof(v_reglas) = 'array' then v_reglas else '[]'::jsonb end) r
  where length(btrim(atajo_privado.normalizar(r->>'palabra'))) > 0
    and strpos(atajo_privado.normalizar(v_com), btrim(atajo_privado.normalizar(r->>'palabra'))) > 0
  order by length(r->>'palabra') desc
  limit 1;

  -- Mismo importe, comercio y tarjeta en los últimos 3 minutos: es el mismo pago enviado dos veces.
  v_huella := md5(v_cent::text || '|' || atajo_privado.normalizar(v_com) || '|' || atajo_privado.normalizar(v_tar));
  v_dup := exists (select 1 from atajo_privado.registro
                   where usuario = v_usuario and huella = v_huella and momento > now() - interval '3 minutes');
  insert into atajo_privado.registro (usuario, huella) values (v_usuario, v_huella);
  if not v_dup then
    insert into public.atajo_pendientes (usuario, importe, comercio, tarjeta, categoria_id, fecha)
    values (v_usuario, v_cent, v_com, v_tar, v_cat, v_ahora::date);
  end if;

  -- Respuesta para la notificación.
  v_msg := atajo_privado.euros(v_cent) || ' en ';
  v_info := case when v_cat is null then null else v_pres #> array['categorias', v_cat] end;
  if v_info is null then
    v_msg := v_msg || coalesce(nullif(v_com, ''), 'Apple Pay') || ' · Sin categoría: revísalo en la app';
  else
    v_msg := v_msg || (v_info->>'nombre');
    v_tope := coalesce((v_info->>'importe')::bigint, 0);
    if v_tope > 0 then
      -- Lo que quedaba al publicarlo la app (o el presupuesto entero si ya es otro mes)
      -- menos los pagos de la bandeja que la app aún no ha apuntado.
      v_rest := case when v_pres->>'mes' = v_mes then coalesce((v_info->>'restante')::bigint, v_tope) else v_tope end
        - coalesce((select sum(p.importe) from public.atajo_pendientes p
                    where p.usuario = v_usuario and p.categoria_id = v_cat
                      and to_char(p.fecha, 'YYYY-MM') = v_mes
                      and p.id > coalesce((v_pres->>'hasta')::bigint, 0)), 0);
      if v_rest < 0 then
        v_msg := '⚠️ ' || v_msg || ' · Te has pasado ' || atajo_privado.euros(-v_rest) || ' de ' || lower(v_info->>'nombre');
      else
        v_msg := v_msg || ' · Te quedan ' || atajo_privado.euros(v_rest) || ' de ' || lower(v_info->>'nombre');
      end if;
    end if;
  end if;
  if v_dup then v_msg := 'Ya estaba apuntado · ' || v_msg; end if;

  return json_build_object('ok', true, 'mensaje', v_msg);
end;
$$;

-- La función pasa a ser del rol del atajo (solo sus permisos) y solo la puede llamar el atajo (clave pública).
revoke all on function public.registrar_pago(text, text, text, text) from public, anon, authenticated;
grant create on schema public to atajo_rol;
alter function public.registrar_pago(text, text, text, text) owner to atajo_rol;
revoke create on schema public from atajo_rol;
grant execute on function public.registrar_pago(text, text, text, text) to anon;
