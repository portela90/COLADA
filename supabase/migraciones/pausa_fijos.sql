-- =====================================================================
-- PAUSAR LOS TRABAJOS FIJOS — limpieza-cie (21/12/2026)
-- Para un parón de la fábrica (o cualquier temporada de limpiezas especiales): entre dos fechas no se crean los
-- trabajos de las tareas fijas, y los ya creados y sin empezar se quitan de la lista de cada uno.
--  · No se borran: quedan con borrado = true y ots.pausa = la pausa (se ven como «pausados» y se pueden recuperar).
--  · Al acabar la fecha «hasta» todo vuelve solo. «Reanudar ya» devuelve los pausados de hoy en adelante.
--  · Horas, calendario, festivos y nómina no cambian (no es un festivo: la gente trabaja su horario).
-- No se toca nada más de lo que hay; _generar solo añade la comprobación de la pausa.
-- =====================================================================

create table if not exists pausas_fijas (
  id uuid primary key default gen_random_uuid(),
  desde date not null,
  hasta date not null check (hasta >= desde and hasta - desde <= 120),
  equipo text check (equipo in ('Semana', 'Finde')),        -- null: los dos equipos
  motivo text not null check (length(motivo) between 1 and 80),
  creado timestamptz not null default now(),
  creado_por uuid references trabajadores(id),
  cancelada timestamptz,                                    -- «Reanudar ya»
  cancelada_por uuid references trabajadores(id)
);
alter table pausas_fijas enable row level security;
revoke all on pausas_fijas from anon, authenticated;

alter table ots add column if not exists pausa uuid references pausas_fijas(id);   -- trabajo fijo quitado por una pausa

-- ¿esa tarea fija está en pausa ese día?
create or replace function public._en_pausa(p_fecha date, p_equipo text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists(select 1 from pausas_fijas z where z.cancelada is null and p_fecha between z.desde and z.hasta
                and (z.equipo is null or z.equipo = p_equipo)) $$;

-- igual que antes, pero sin crear los trabajos de las tareas fijas en pausa
create or replace function public._generar(p_fecha date) returns void
language plpgsql set search_path to 'public', 'extensions', 'pg_temp' as $function$
declare dw int:=extract(isodow from p_fecha); dn text:=_dia(p_fecha);
begin
  if p_fecha < _hoy() then return; end if;
  if exists(select 1 from festivos f where f.fecha = p_fecha and f.activo) then return; end if;
  insert into ots(fecha,titulo,descripcion,tipo,equipo,turno,asignados,todo_equipo,origen,tarea_id,minutos_est)
  select p_fecha,t.titulo,t.descripcion,t.tipo,t.equipo,t.turno,t.asignados,t.todo_equipo,'fija',t.id,t.minutos_est
  from tareas_fijas t where t.activo and not t.borrado and (t.equipo<>'Finde' or exists(select 1 from dias_finde df where df.fecha=p_fecha)) and (dn = any(t.dias) or ('todos' = any(t.dias) and ((t.equipo='Finde' and dw>=6) or (t.equipo<>'Finde' and dw<=5))))
    and not _en_pausa(p_fecha, t.equipo)
  on conflict (tarea_id,fecha) do nothing;
end $function$;

-- crear una pausa (jefe): p = {desde, hasta, equipo (null = los dos), motivo}
create or replace function public.pausa_crear(p_tok uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare t trabajadores; d date; h date; eq text := nullif(p->>'equipo', ''); m text := trim(coalesce(p->>'motivo', '')); nid uuid; n int;
begin
  t := _admin(p_tok);
  if coalesce(p->>'desde', '') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(p->>'hasta', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'FECHA_MAL'; end if;
  d := (p->>'desde')::date; h := (p->>'hasta')::date;
  if h < d or h < _hoy() then raise exception 'FECHA_MAL'; end if;
  if h - d > 120 then raise exception 'PAUSA_LARGA'; end if;
  if eq is not null and eq not in ('Semana', 'Finde') then raise exception 'EQUIPO_MAL'; end if;
  if m = '' then m := 'Pausa de los trabajos fijos'; end if;
  insert into pausas_fijas(desde, hasta, equipo, motivo, creado_por) values (d, h, eq, left(m, 80), t.id) returning id into nid;
  -- los ya creados, de hoy en adelante y sin empezar, se quitan de las listas (sin borrarlos)
  update ots o set borrado = true, pausa = nid
    where o.origen = 'fija' and o.estado = 'pendiente' and not o.borrado and o.fecha between greatest(d, _hoy()) and h
      and (eq is null or o.equipo = eq);
  get diagnostics n = row_count;
  return jsonb_build_object('id', nid, 'quitados', n);
end $$;

-- «Reanudar ya»: la pausa deja de valer y vuelven los trabajos pausados de hoy en adelante
create or replace function public.pausa_cancelar(p_tok uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare t trabajadores; n int;
begin
  t := _admin(p_tok);
  update pausas_fijas set cancelada = now(), cancelada_por = t.id where id = p_id and cancelada is null;
  if not found then raise exception 'NO_EXISTE'; end if;
  update ots o set borrado = false, pausa = null
    where o.pausa = p_id and o.borrado and o.fecha >= _hoy() and not _en_pausa(o.fecha, o.equipo);
  get diagnostics n = row_count;
  return jsonb_build_object('vuelven', n);
end $$;

-- pausas que siguen en pie (todos: para el aviso de arriba; el jefe también ve cuántos trabajos quitó cada una)
create or replace function public.pausas_listar(p_tok uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare t trabajadores;
begin
  t := _yo(p_tok);
  return coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'desde', z.desde, 'hasta', z.hasta, 'equipo', z.equipo, 'motivo', z.motivo,
      'quitados', case when t.rol = 'admin' then (select count(*) from ots o where o.pausa = z.id) end) order by z.desde)
    from pausas_fijas z where z.cancelada is null and z.hasta >= _hoy()), '[]'::jsonb);
end $$;

revoke all on function public.pausa_crear(uuid, jsonb), public.pausa_cancelar(uuid, uuid), public.pausas_listar(uuid) from public;
grant execute on function public.pausa_crear(uuid, jsonb), public.pausa_cancelar(uuid, uuid), public.pausas_listar(uuid) to anon, authenticated;
