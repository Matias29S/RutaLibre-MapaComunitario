-- Ruta Libre — Base de datos compartida (Supabase / PostgreSQL)
--
-- Cómo usarlo:
--   1. Crear un proyecto en https://supabase.com
--   2. Abrir "SQL Editor" y pegar todo este archivo.
--   3. Ejecutarlo. Se puede ejecutar de nuevo sin borrar nada: actualiza
--      la estructura y las reglas de seguridad, y no duplica los ejemplos.
--
-- Después copiar la URL del proyecto y la clave pública en js/config.js.
-- NUNCA pongas la clave "secret" ni "service_role" en el navegador.

-- ---------- Tablas ----------

create table if not exists public.reports (
  id text primary key check (char_length(id) between 1 and 100),
  category_id text not null check (
    category_id in (
      'vereda-rota',
      'sin-rampa',
      'rampa-bloqueada',
      'rampa-deteriorada',
      'ascensor',
      'escaleras',
      'obstaculos',
      'cruce',
      'superficie',
      'otro'
    )
  ),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  status text not null default 'pendiente' check (
    status in ('pendiente', 'confirmado', 'actualizado', 'solucionado', 'desactualizado')
  ),
  confirms integer not null default 0 check (confirms >= 0),
  comment text not null default '' check (char_length(comment) <= 280),
  photo text check (
    photo is null
    or (photo like 'data:image/%' and char_length(photo) <= 700000)
  ),
  created_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  source text not null default 'user' check (source in ('user', 'demo'))
);

create index if not exists reports_created_at_idx on public.reports (created_at desc);

-- Identificador anónimo de quien creó el reporte. No se muestra en la
-- interfaz: sirve para que la persona que reporta un problema no pueda
-- confirmarlo o darlo por solucionado. Los reportes de ejemplo quedan con ''.
alter table public.reports
  add column if not exists created_by text not null default '';

alter table public.reports
  drop constraint if exists reports_created_by_format;

alter table public.reports
  add constraint reports_created_by_format
  check (created_by = '' or created_by ~ '^[A-Za-z0-9_-]{4,80}$');

create table if not exists public.votes (
  report_id text not null references public.reports (id) on delete cascade,
  user_id text not null check (char_length(user_id) between 4 and 80),
  type text not null check (type in ('confirmar', 'solucionado', 'actualizado')),
  created_at timestamptz not null default now(),
  primary key (report_id, user_id)
);

create index if not exists votes_user_id_idx on public.votes (user_id);

-- Comentarios abiertos de la comunidad sobre cada reporte.
create table if not exists public.comments (
  id text primary key check (char_length(id) between 1 and 100),
  report_id text not null references public.reports (id) on delete cascade,
  author_id text not null check (author_id ~ '^[A-Za-z0-9_-]{4,80}$'),
  body text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default now()
);

create index if not exists comments_report_idx on public.comments (report_id, created_at);

alter table public.comments
  add column if not exists hidden boolean not null default false;

alter table public.reports
  add column if not exists hidden boolean not null default false;

create index if not exists reports_visible_idx on public.reports (hidden, created_at desc);
create index if not exists comments_visible_idx on public.comments (report_id, hidden, created_at);

-- Reportes de comentarios/reportes hechos por la comunidad (moderación).
create table if not exists public.comment_flags (
  comment_id text not null references public.comments (id) on delete cascade,
  user_id text not null check (user_id ~ '^[A-Za-z0-9_-]{4,80}$'),
  reason text not null check (reason in ('spam', 'ofensivo', 'falso', 'otro')),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create table if not exists public.report_flags (
  report_id text not null references public.reports (id) on delete cascade,
  user_id text not null check (user_id ~ '^[A-Za-z0-9_-]{4,80}$'),
  reason text not null check (reason in ('spam', 'incorrecto', 'duplicado', 'otro')),
  created_at timestamptz not null default now(),
  primary key (report_id, user_id)
);

create index if not exists comment_flags_comment_idx on public.comment_flags (comment_id);
create index if not exists report_flags_report_idx on public.report_flags (report_id);

-- ---------- Seguridad por fila (RLS) ----------

alter table public.reports enable row level security;
alter table public.votes enable row level security;
alter table public.comments enable row level security;
alter table public.comment_flags enable row level security;
alter table public.report_flags enable row level security;

drop policy if exists "reports_select_public" on public.reports;
create policy "reports_select_public"
  on public.reports
  for select
  using (hidden = false);

-- Cualquier persona puede crear un reporte nuevo, pero no puede crearlo ya
-- "confirmado" ni modificar reportes existentes desde el cliente.
drop policy if exists "reports_insert_public" on public.reports;
create policy "reports_insert_public"
  on public.reports
  for insert
  with check (status = 'pendiente' and confirms = 0 and source = 'user');

drop policy if exists "votes_select_public" on public.votes;
create policy "votes_select_public"
  on public.votes
  for select
  using (true);

-- Cualquier persona puede comentar un reporte. Los comentarios no se pueden
-- editar ni borrar desde el cliente.
drop policy if exists "comments_select_public" on public.comments;
create policy "comments_select_public"
  on public.comments
  for select
  using (hidden = false);

drop policy if exists "comments_insert_public" on public.comments;
create policy "comments_insert_public"
  on public.comments
  for insert
  with check (true);

drop policy if exists "comment_flags_select_public" on public.comment_flags;
create policy "comment_flags_select_public"
  on public.comment_flags
  for select
  using (true);

drop policy if exists "report_flags_select_public" on public.report_flags;
create policy "report_flags_select_public"
  on public.report_flags
  for select
  using (true);

grant usage on schema public to anon, authenticated;
grant select, insert on public.reports to anon, authenticated;
grant select on public.votes to anon, authenticated;
grant select, insert on public.comments to anon, authenticated;
grant select on public.comment_flags to anon, authenticated;
grant select on public.report_flags to anon, authenticated;

revoke update, delete on public.reports from anon, authenticated;
revoke insert, update, delete on public.votes from anon, authenticated;
revoke update, delete on public.comments from anon, authenticated;
revoke insert, update, delete on public.comment_flags from anon, authenticated;
revoke insert, update, delete on public.report_flags from anon, authenticated;

-- ---------- Confirmar, dar por solucionado o marcar cambios ----------
-- Una sola respuesta por persona y reporte. La persona que creó el reporte
-- no puede responder sobre su propio reporte: eso lo hace la comunidad.

create or replace function public.cast_vote(
  p_report_id text,
  p_user_id text,
  p_type text
)
returns public.reports
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.reports;
  v_inserted boolean;
begin
  if p_type not in ('confirmar', 'solucionado', 'actualizado') then
    raise exception 'Tipo de confirmación inválido.';
  end if;

  if p_user_id is null or p_user_id !~ '^[A-Za-z0-9_-]{4,80}$' then
    raise exception 'Identificador de usuario inválido.';
  end if;

  select * into v_report from public.reports where id = p_report_id;

  if v_report.id is null then
    raise exception 'El reporte ya no existe.';
  end if;

  if v_report.created_by <> '' and v_report.created_by = p_user_id then
    raise exception 'Este reporte lo creaste vos. Las confirmaciones las hacen otras personas de la comunidad.';
  end if;

  insert into public.votes (report_id, user_id, type, created_at)
  values (p_report_id, p_user_id, p_type, now())
  on conflict (report_id, user_id) do nothing;

  v_inserted := found;

  -- Si la persona ya había votado, se devuelve el estado actual sin sumar
  -- otra confirmación. Así un reintento por mala conexión no duplica el voto.
  if v_inserted then
    update public.reports
    set
      confirms = confirms + (case when p_type = 'confirmar' then 1 else 0 end),
      status = case
        when p_type = 'solucionado' then 'solucionado'
        when p_type = 'actualizado' then 'actualizado'
        when p_type = 'confirmar' then
          case
            when status in ('pendiente', 'actualizado', 'desactualizado')
              and confirms + 1 >= 2
              then 'confirmado'
            else status
          end
        else status
      end,
      last_activity_at = now()
    where id = p_report_id
    returning * into v_report;
  else
    select * into v_report from public.reports where id = p_report_id;
  end if;

  return v_report;
end;
$$;

revoke all on function public.cast_vote(text, text, text) from public;
grant execute on function public.cast_vote(text, text, text) to anon, authenticated;

-- ---------- Moderación comunitaria (reportar comentarios/reportes) ----------

create or replace function public.flag_comment(
  p_comment_id text,
  p_user_id text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_comment public.comments;
  v_flags integer;
begin
  if p_user_id is null or p_user_id !~ '^[A-Za-z0-9_-]{4,80}$' then
    raise exception 'Identificador de usuario inválido.';
  end if;

  if p_reason not in ('spam', 'ofensivo', 'falso', 'otro') then
    raise exception 'Motivo inválido.';
  end if;

  select * into v_comment from public.comments where id = p_comment_id and hidden = false;
  if v_comment.id is null then
    return jsonb_build_object('ok', true, 'hidden', true, 'flags', 0, 'alreadyGone', true);
  end if;

  if v_comment.author_id = p_user_id then
    raise exception 'No podés reportar tu propio comentario.';
  end if;

  insert into public.comment_flags (comment_id, user_id, reason, created_at)
  values (p_comment_id, p_user_id, p_reason, now())
  on conflict (comment_id, user_id) do nothing;

  select count(*) into v_flags from public.comment_flags where comment_id = p_comment_id;

  if v_flags > 3 then
    delete from public.comments where id = p_comment_id;
    return jsonb_build_object('ok', true, 'hidden', true, 'flags', v_flags, 'removed', true);
  end if;

  return jsonb_build_object('ok', true, 'hidden', false, 'flags', v_flags, 'removed', false);
end;
$$;

create or replace function public.flag_report(
  p_report_id text,
  p_user_id text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.reports;
  v_flags integer;
begin
  if p_user_id is null or p_user_id !~ '^[A-Za-z0-9_-]{4,80}$' then
    raise exception 'Identificador de usuario inválido.';
  end if;

  if p_reason not in ('spam', 'incorrecto', 'duplicado', 'otro') then
    raise exception 'Motivo inválido.';
  end if;

  select * into v_report from public.reports where id = p_report_id and hidden = false;
  if v_report.id is null then
    return jsonb_build_object('ok', true, 'hidden', true, 'flags', 0, 'alreadyGone', true);
  end if;

  if v_report.created_by <> '' and v_report.created_by = p_user_id then
    raise exception 'No podés reportar tu propio reporte.';
  end if;

  insert into public.report_flags (report_id, user_id, reason, created_at)
  values (p_report_id, p_user_id, p_reason, now())
  on conflict (report_id, user_id) do nothing;

  select count(*) into v_flags from public.report_flags where report_id = p_report_id;

  if v_flags > 3 then
    update public.reports
    set hidden = true, last_activity_at = now()
    where id = p_report_id;
    return jsonb_build_object('ok', true, 'hidden', true, 'flags', v_flags);
  end if;

  return jsonb_build_object('ok', true, 'hidden', false, 'flags', v_flags);
end;
$$;

revoke all on function public.flag_comment(text, text, text) from public;
grant execute on function public.flag_comment(text, text, text) to anon, authenticated;
revoke all on function public.flag_report(text, text, text) from public;
grant execute on function public.flag_report(text, text, text) to anon, authenticated;

-- ---------- Límites anti-spam ----------

create or replace function public.enforce_report_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recent_count integer;
  last_at timestamptz;
begin
  if new.source = 'demo' or coalesce(new.created_by, '') = '' then
    return new;
  end if;

  select count(*), max(created_at)
    into recent_count, last_at
  from public.reports
  where created_by = new.created_by
    and created_at > now() - interval '24 hours';

  if recent_count >= 8 then
    raise exception 'Alcanzaste el límite de reportes por hoy. Probá más tarde.';
  end if;

  if last_at is not null and last_at > now() - interval '90 seconds' then
    raise exception 'Esperá un momento antes de publicar otro reporte.';
  end if;

  return new;
end;
$$;

drop trigger if exists reports_rate_limit on public.reports;
create trigger reports_rate_limit
before insert on public.reports
for each row execute function public.enforce_report_rate_limit();

create or replace function public.enforce_comment_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recent_count integer;
  last_at timestamptz;
begin
  select count(*), max(created_at)
    into recent_count, last_at
  from public.comments
  where author_id = new.author_id
    and created_at > now() - interval '24 hours';

  if recent_count >= 20 then
    raise exception 'Alcanzaste el límite de comentarios por hoy. Probá más tarde.';
  end if;

  if last_at is not null and last_at > now() - interval '20 seconds' then
    raise exception 'Esperá unos segundos antes de publicar otro comentario.';
  end if;

  return new;
end;
$$;

drop trigger if exists comments_rate_limit on public.comments;
create trigger comments_rate_limit
before insert on public.comments
for each row execute function public.enforce_comment_rate_limit();

-- ---------- Reportes de ejemplo (opcional) ----------
-- Se insertan una sola vez. Las fechas son relativas al momento de ejecutar
-- este archivo, para que el mapa se vea actualizado.

insert into public.reports
  (id, category_id, lat, lng, status, confirms, comment, created_at, last_activity_at, source)
values
  ('seed-1', 'vereda-rota', -34.6089, -58.3842, 'confirmado', 6,
   'Las baldosas están levantadas frente a la parada del colectivo. La silla pasa con mucha dificultad.',
   now() - interval '5 days', now() - interval '5 days', 'demo'),
  ('seed-2', 'rampa-bloqueada', -34.6073, -58.3812, 'confirmado', 4,
   'Un auto quedó estacionado sobre la rampa de la esquina. No se puede bajar con silla de ruedas.',
   now() - interval '2 days', now() - interval '2 days', 'demo'),
  ('seed-3', 'rampa-deteriorada', -34.6106, -58.3868, 'pendiente', 1,
   'La rampa tiene un pozo en la unión con la vereda. Conviene pasar despacio.',
   now() - interval '9 days', now() - interval '9 days', 'demo'),
  ('seed-4', 'ascensor', -34.6058, -58.3790, 'confirmado', 3,
   'El ascensor de la estación está fuera de servicio desde ayer. No hay aviso en la entrada.',
   now() - interval '1 day', now() - interval '1 day', 'demo'),
  ('seed-5', 'escaleras', -34.6121, -58.3831, 'pendiente', 1,
   'Para entrar al centro cultural solo hay escaleras. No encontré una entrada alternativa.',
   now() - interval '14 days', now() - interval '14 days', 'demo'),
  ('seed-6', 'obstaculos', -34.6097, -58.3769, 'actualizado', 2,
   'Un puesto de diarios ocupa casi toda la vereda. Queda un paso muy angosto al costado.',
   now() - interval '4 days', now() - interval '4 days', 'demo'),
  ('seed-7', 'cruce', -34.6064, -58.3877, 'confirmado', 5,
   'El semáforo no tiene rampa y el tiempo de cruce es muy corto para una persona mayor.',
   now() - interval '8 days', now() - interval '8 days', 'demo'),
  ('seed-8', 'superficie', -34.6133, -58.3760, 'pendiente', 1,
   'Hay adoquines sueltos y un pozo en la calle. El carro de compras se traba.',
   now() - interval '11 days', now() - interval '11 days', 'demo'),
  ('seed-9', 'vereda-rota', -34.6045, -58.3844, 'desactualizado', 2,
   'Las raíces de un árbol levantaron varias baldosas. Hace tiempo que nadie confirma si sigue igual.',
   now() - interval '70 days', now() - interval '70 days', 'demo'),
  ('seed-10', 'rampa-bloqueada', -34.6114, -58.3898, 'solucionado', 3,
   'Un contenedor bloqueaba la rampa. Ya lo retiraron y ahora se puede pasar.',
   now() - interval '40 days', now() - interval '40 days', 'demo'),
  ('seed-11', 'sin-rampa', -34.6002, -58.3788, 'confirmado', 4,
   'El acceso a la plaza tiene un escalón alto. No hay rampa ni acceso alternativo.',
   now() - interval '6 days', now() - interval '6 days', 'demo'),
  ('seed-12', 'otro', -34.6150, -58.3820, 'pendiente', 1,
   'Hay una obra en la vereda sin vallado ni señalización. Se camina por la calle.',
   now() - interval '3 days', now() - interval '3 days', 'demo'),
  ('seed-13', 'rampa-deteriorada', -34.6027, -58.3869, 'confirmado', 3,
   'La rampa está partida en el borde. Con bastón es fácil tropezar.',
   now() - interval '21 days', now() - interval '21 days', 'demo'),
  ('seed-14', 'vereda-rota', -34.6172, -58.3880, 'solucionado', 2,
   'La vereda estaba rota en toda la cuadra. El municipio la reparó la semana pasada.',
   now() - interval '30 days', now() - interval '30 days', 'demo')
on conflict (id) do nothing;
