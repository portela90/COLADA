-- =====================================================================
-- COMUNICADOS CON RESPUESTA — limpieza-cie (21/12/2026)
-- Avisos del encargado a los operarios con confirmación: «Enterado», pregunta sí/no o respuesta corta.
--  · comunicados: lo que se comunica (título, texto, tipo, urgencia, caducidad, a quién, quién lo creó y cuándo).
--    Se crea como BORRADOR y solo llega a los operarios cuando el jefe (admin) pulsa «Enviar» en la app.
--  · comunicado_dest: una fila por persona al enviarlo: si tenía notificaciones, cuándo lo leyó, confirmó y respondió.
--  · Recordatorio: otro comunicado (borrador) que apunta al original; al enviarlo solo avisa a los que no han contestado.
--  · Muse (asistente externo) solo puede PREPARAR borradores y LEER estados con una clave propia (funciones muse_*),
--    en p_clave o en la cabecera «x-muse-key».
--    No puede enviar nada a los operarios ni tocar horas, trabajadores ni ninguna otra tabla.
--  · Historial: nada se borra; los borradores se descartan y los enviados se archivan o caducan.
-- No se toca ni se borra nada de lo que hay. Las notificaciones usan push_subs y _avisar (la función «avisos» no cambia).
-- =====================================================================

create table if not exists comunicados (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(titulo) between 1 and 80),
  texto text not null default '' check (length(texto) <= 1000),
  tipo text not null check (tipo in ('aviso', 'confirmacion', 'sino', 'respuesta')),
  urgente boolean not null default false,
  caduca date,                                   -- después de ese día ya no se puede contestar
  destino jsonb not null,                        -- {"todos":true} | {"equipo":"Semana","turno":"…"} | {"personas":[uuid…]}
  destino_txt text not null,                     -- «Todo el equipo», «Equipo Finde», «Ana, Luis»…
  estado text not null default 'borrador' check (estado in ('borrador', 'enviado', 'descartado', 'archivado')),
  recuerda uuid references comunicados(id),      -- recordatorio de otro comunicado
  origen text not null default 'app' check (origen in ('app', 'muse')),
  creado timestamptz not null default now(),
  creado_por uuid references trabajadores(id),   -- null: lo preparó Muse
  enviado timestamptz,
  enviado_por uuid references trabajadores(id),
  cerrado timestamptz,                           -- cuándo se descartó o archivó
  cerrado_por uuid references trabajadores(id)
);
create index if not exists comunicados_estado on comunicados(estado, creado desc);

create table if not exists comunicado_dest (
  comunicado uuid not null references comunicados(id),
  trabajador uuid not null references trabajadores(id),
  push boolean not null,                         -- tenía las notificaciones activadas al enviarlo
  enviado timestamptz not null default now(),
  leido timestamptz,
  confirmado timestamptz,                        -- «Enterado»
  respuesta text check (length(respuesta) <= 300),
  respondido timestamptz,
  recordatorios int not null default 0,
  recordado timestamptz,
  primary key (comunicado, trabajador)
);
create index if not exists comunicado_dest_trab on comunicado_dest(trabajador);

alter table comunicados enable row level security;
alter table comunicado_dest enable row level security;
revoke all on comunicados, comunicado_dest from anon, authenticated;

-- personas que no reciben comunicados a «todos» o a un equipo (p. ej. una ficha de pruebas). Ids separados por comas.
insert into prl_config(k, v)
  select 'comunicados_excluir', coalesce(string_agg(id::text, ',' order by id), '')
  from trabajadores where nombre = 'Prueba Encargado'
on conflict (k) do nothing;

-- ---------- ayudas ----------
create or replace function public._com_excluidos() returns uuid[]
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select array_agg(x::uuid) from unnest(string_to_array((select v from prl_config where k = 'comunicados_excluir'), ',')) x
                   where x ~ '^[0-9a-f-]{36}$'), '{}'::uuid[]) $$;

-- a quién llega un destino: operarios activos (todos / un equipo y, si se dice, un turno) o las personas elegidas
create or replace function public._com_para(p_destino jsonb) returns uuid[]
language sql stable security definer set search_path to 'public' as $$
  select coalesce(array_agg(t.id order by t.nombre), '{}'::uuid[]) from trabajadores t
  where t.activo and (
    (p_destino ? 'personas' and t.id::text in (select jsonb_array_elements_text(p_destino->'personas')))
    or (not p_destino ? 'personas' and t.rol <> 'admin' and not t.id = any(_com_excluidos()) and (
         coalesce((p_destino->>'todos')::boolean, false)
         or (p_destino ? 'equipo' and (p_destino->>'equipo') = any(coalesce(t.equipos, '{}'))
             and (nullif(p_destino->>'turno', '') is null
                  or lower(p_destino->>'turno') in (lower(coalesce(t.turno_semana, '')), lower(coalesce(t.turno_finde, ''))))))))
$$;

-- ¿esa persona ya ha contestado lo que pide el comunicado?
create or replace function public._com_contestado(p_tipo text, d comunicado_dest) returns boolean
language sql immutable as $$
  select case p_tipo when 'aviso' then d.leido is not null or d.confirmado is not null
                     when 'confirmacion' then d.confirmado is not null
                     else d.respondido is not null end $$;

-- comprueba y crea un borrador. p: {titulo, texto, tipo, urgente, caduca, destino}
create or replace function public._com_crear(p jsonb, p_origen text, p_por uuid) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare d jsonb := p->'destino'; tit text := trim(coalesce(p->>'titulo', '')); txt text := trim(coalesce(p->>'texto', ''));
        tipo text := coalesce(nullif(p->>'tipo', ''), 'aviso'); cad date; dtxt text; per uuid[]; nid uuid;
begin
  if tit = '' or length(tit) > 80 or length(txt) > 1000 then raise exception 'TEXTO_MAL'; end if;
  if tipo not in ('aviso', 'confirmacion', 'sino', 'respuesta') then raise exception 'TIPO_MAL'; end if;
  if nullif(p->>'caduca', '') is not null then
    if p->>'caduca' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'FECHA_MAL'; end if;
    cad := (p->>'caduca')::date; if cad < current_date then raise exception 'YA_CADUCADO'; end if;
  end if;
  if d is null or jsonb_typeof(d) <> 'object' then raise exception 'DESTINO_MAL'; end if;
  if d ? 'personas' then
    if jsonb_typeof(d->'personas') <> 'array' or jsonb_array_length(d->'personas') = 0 then raise exception 'DESTINO_MAL'; end if;
    select array_agg(t.id order by t.nombre), string_agg(t.nombre, ', ' order by t.nombre) into per, dtxt
      from trabajadores t where t.activo and t.id::text in (select jsonb_array_elements_text(d->'personas'));
    if per is null or cardinality(per) <> (select count(distinct x) from jsonb_array_elements_text(d->'personas') x) then raise exception 'PERSONA_NO_EXISTE'; end if;
    d := jsonb_build_object('personas', to_jsonb(per));
  elsif coalesce((d->>'todos')::boolean, false) then d := '{"todos":true}'; dtxt := 'Todo el equipo';
  elsif d->>'equipo' in ('Semana', 'Finde') then
    d := jsonb_strip_nulls(jsonb_build_object('equipo', d->>'equipo', 'turno', nullif(trim(coalesce(d->>'turno', '')), '')));
    dtxt := 'Equipo ' || (d->>'equipo') || coalesce(' · turno ' || (d->>'turno'), '');
  else raise exception 'DESTINO_MAL'; end if;
  if cardinality(_com_para(d)) = 0 then raise exception 'SIN_DESTINATARIOS'; end if;
  insert into comunicados(titulo, texto, tipo, urgente, caduca, destino, destino_txt, origen, creado_por)
    values (tit, txt, tipo, coalesce((p->>'urgente')::boolean, false), cad, d, dtxt, p_origen, p_por) returning comunicados.id into nid;
  return nid;
end $$;

-- borrador de recordatorio para los que no han contestado a otro comunicado
create or replace function public._com_recordatorio(p_id uuid, p_texto text, p_origen text, p_por uuid) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare c comunicados; n int; nid uuid;
begin
  select * into c from comunicados where comunicados.id = p_id;
  if not found or c.estado <> 'enviado' or c.recuerda is not null then raise exception 'NO_SE_PUEDE'; end if;
  if c.caduca is not null and c.caduca < current_date then raise exception 'YA_CADUCADO'; end if;
  select count(*) into n from comunicado_dest d where d.comunicado = p_id and not _com_contestado(c.tipo, d);
  if n = 0 then raise exception 'NADIE_PENDIENTE'; end if;
  if length(coalesce(p_texto, '')) > 1000 then raise exception 'TEXTO_MAL'; end if;
  insert into comunicados(titulo, texto, tipo, urgente, caduca, destino, destino_txt, recuerda, origen, creado_por)
    values (left('Recordatorio: ' || c.titulo, 80), coalesce(nullif(trim(p_texto), ''), c.texto), c.tipo, c.urgente, c.caduca, c.destino,
            'Los que no han contestado', p_id, p_origen, p_por) returning comunicados.id into nid;
  return nid;
end $$;

-- estado de un comunicado con cada persona (lo usan el panel del jefe y Muse)
create or replace function public._com_detalle(c comunicados) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('id', c.id, 'titulo', c.titulo, 'texto', c.texto, 'tipo', c.tipo, 'urgente', c.urgente, 'caduca', c.caduca,
    'caducado', c.caduca is not null and c.caduca < current_date, 'destino_txt', c.destino_txt, 'estado', c.estado, 'recuerda', c.recuerda,
    'recuerda_titulo', (select o.titulo from comunicados o where o.id = c.recuerda), 'origen', c.origen, 'creado', c.creado,
    'creado_por', coalesce((select nombre from trabajadores where id = c.creado_por), case when c.origen = 'muse' then 'Muse' end),
    'enviado', c.enviado, 'cerrado', c.cerrado,
    'personas', case when c.estado = 'borrador' then
        -- borrador: a quién llegaría si se envía ahora y quién no tiene notificaciones
        coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nombre', t.nombre,
                   'push', exists(select 1 from push_subs s where s.trabajador = t.id and s.activo)) order by t.nombre)
                  from trabajadores t
                  where t.id = any(case when c.recuerda is null then _com_para(c.destino) else
                    array(select d.trabajador from comunicado_dest d join comunicados o on o.id = d.comunicado
                          where d.comunicado = c.recuerda and not _com_contestado(o.tipo, d)) end)), '[]'::jsonb)
      else coalesce((select jsonb_agg(jsonb_build_object('id', d.trabajador, 'nombre', t.nombre, 'push', d.push, 'enviado', d.enviado,
                   'leido', d.leido, 'confirmado', d.confirmado, 'respuesta', d.respuesta, 'respondido', d.respondido,
                   'recordatorios', d.recordatorios, 'contestado', _com_contestado(c.tipo, d)) order by t.nombre)
                  from comunicado_dest d join trabajadores t on t.id = d.trabajador where d.comunicado = c.id), '[]'::jsonb) end) $$;

-- enviar (solo el jefe desde la app): crea los destinatarios y manda la notificación
create or replace function public.comunicado_enviar(p_tok uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare t trabajadores; c comunicados; o comunicados; dest uuid[]; urg text;
begin
  t := _admin(p_tok);
  select * into c from comunicados where id = p_id for update;
  if not found then raise exception 'NO_EXISTE'; end if;
  if c.estado <> 'borrador' then raise exception 'YA_ENVIADO'; end if;
  if c.caduca is not null and c.caduca < current_date then raise exception 'YA_CADUCADO'; end if;
  urg := case when c.urgente then '⚠ ' else '' end;
  if c.recuerda is null then
    dest := _com_para(c.destino);
    if cardinality(dest) = 0 then raise exception 'SIN_DESTINATARIOS'; end if;
    insert into comunicado_dest(comunicado, trabajador, push)
      select c.id, x, exists(select 1 from push_subs s where s.trabajador = x and s.activo) from unnest(dest) x;
  else
    select * into o from comunicados where id = c.recuerda;
    if o.estado <> 'enviado' then raise exception 'NO_SE_PUEDE'; end if;
    update comunicado_dest d set recordatorios = d.recordatorios + 1, recordado = now(),
           push = exists(select 1 from push_subs s where s.trabajador = d.trabajador and s.activo)
      where d.comunicado = o.id and not _com_contestado(o.tipo, d);
    dest := array(select d.trabajador from comunicado_dest d where d.comunicado = o.id and not _com_contestado(o.tipo, d));
    if cardinality(dest) = 0 then raise exception 'NADIE_PENDIENTE'; end if;
  end if;
  update comunicados set estado = 'enviado', enviado = now(), enviado_por = t.id where id = c.id;
  perform _avisar(jsonb_build_object('mensajes', jsonb_build_array(jsonb_build_object('trabajadores', dest, 'urgente', c.urgente,
    'tag', 'com-' || coalesce(c.recuerda, c.id), 'url', 'limpieza.html?ir=comunicados', 'titulo', urg || c.titulo,
    'texto', left(coalesce(nullif(c.texto, ''), 'Toca para verlo y contestar en la app.'), 140)))));
  return jsonb_build_object('ok', true, 'personas', cardinality(dest),
    'sin_notificaciones', (select count(*) from unnest(dest) x where not exists(select 1 from push_subs s where s.trabajador = x and s.activo)));
end $$;

-- ---------- jefe (admin) en la app ----------
create or replace function public.comunicado_guardar(p_tok uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare t trabajadores;
begin t := _admin(p_tok); return jsonb_build_object('id', _com_crear(p, 'app', t.id)); end $$;

create or replace function public.comunicado_recordatorio(p_tok uuid, p_id uuid, p_texto text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare t trabajadores;
begin t := _admin(p_tok); return jsonb_build_object('id', _com_recordatorio(p_id, p_texto, 'app', t.id)); end $$;

-- descartar un borrador o archivar uno enviado (no se borra nada)
create or replace function public.comunicado_cerrar(p_tok uuid, p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare t trabajadores;
begin t := _admin(p_tok);
  update comunicados set estado = case estado when 'borrador' then 'descartado' else 'archivado' end, cerrado = now(), cerrado_por = t.id
    where id = p_id and estado in ('borrador', 'enviado');
  if not found then raise exception 'NO_SE_PUEDE'; end if;
end $$;

-- panel: borradores, enviados de los últimos 90 días y archivados recientes, con cada persona
create or replace function public.comunicados_panel(p_tok uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin perform _admin(p_tok);
  return jsonb_build_object('muse', (select v from app_config where k = 'muse_clave') is not null,
    'muse_desde', (select v from app_config where k = 'muse_clave_desde'),
    'lista', coalesce((select jsonb_agg(_com_detalle(c) order by c.estado = 'borrador' desc, coalesce(c.enviado, c.creado) desc)
                       from comunicados c where c.estado = 'borrador' or (c.estado in ('enviado', 'archivado') and coalesce(c.enviado, c.creado) > now() - interval '90 days')), '[]'::jsonb));
end $$;

-- clave de Muse: se crea en la app, se enseña UNA vez y solo se guarda su huella (sha256). Quitarla la anula.
create or replace function public.muse_clave_nueva(p_tok uuid) returns text
language plpgsql security definer set search_path to 'public' as $$
declare clave text := 'muse_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin perform _admin(p_tok);
  insert into app_config(k, v) values ('muse_clave', encode(sha256(convert_to(clave, 'UTF8')), 'hex')), ('muse_clave_desde', to_char(now() at time zone 'Europe/Madrid', 'DD/MM/YYYY HH24:MI'))
    on conflict (k) do update set v = excluded.v;
  return clave;
end $$;
create or replace function public.muse_clave_quitar(p_tok uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
begin perform _admin(p_tok); delete from app_config where k in ('muse_clave', 'muse_clave_desde'); end $$;

-- ---------- operario ----------
-- mis comunicados: los pendientes y los de los últimos 60 días (no los archivados)
create or replace function public.comunicados_mios(p_tok uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare t trabajadores;
begin t := _yo(p_tok);
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'titulo', c.titulo, 'texto', c.texto, 'tipo', c.tipo, 'urgente', c.urgente,
      'caduca', c.caduca, 'caducado', c.caduca is not null and c.caduca < current_date, 'enviado', d.enviado, 'leido', d.leido,
      'confirmado', d.confirmado, 'respuesta', d.respuesta, 'respondido', d.respondido, 'contestado', _com_contestado(c.tipo, d))
      order by _com_contestado(c.tipo, d), d.enviado desc)
    from comunicado_dest d join comunicados c on c.id = d.comunicado
    where d.trabajador = t.id and c.estado = 'enviado' and (not _com_contestado(c.tipo, d) or d.enviado > now() - interval '60 days')), '[]'::jsonb);
end $$;

create or replace function public.comunicado_leer(p_tok uuid, p_ids uuid[]) returns void
language plpgsql security definer set search_path to 'public' as $$
declare t trabajadores;
begin t := _yo(p_tok);
  update comunicado_dest set leido = now() where trabajador = t.id and comunicado = any(coalesce(p_ids, '{}')) and leido is null;
end $$;

-- contestar: {enterado:true} | {respuesta:'si'|'no'} (pregunta sí/no) | {respuesta:'texto'} (respuesta libre, hasta 300)
create or replace function public.comunicado_contestar(p_tok uuid, p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
declare t trabajadores; c comunicados; r text := trim(coalesce(p->>'respuesta', ''));
begin t := _yo(p_tok);
  select * into c from comunicados where id = p_id;
  if not found or not exists(select 1 from comunicado_dest where comunicado = p_id and trabajador = t.id) then raise exception 'NO_ES_TUYO'; end if;
  if c.estado <> 'enviado' then raise exception 'ARCHIVADO'; end if;
  if c.caduca is not null and c.caduca < current_date then raise exception 'YA_CADUCADO'; end if;
  if coalesce((p->>'enterado')::boolean, false) then
    update comunicado_dest set confirmado = coalesce(confirmado, now()), leido = coalesce(leido, now()) where comunicado = p_id and trabajador = t.id;
    return;
  end if;
  if c.tipo = 'sino' and r not in ('si', 'no') then raise exception 'RESPUESTA_MAL'; end if;
  if c.tipo = 'respuesta' and (r = '' or length(r) > 300) then raise exception 'RESPUESTA_MAL'; end if;
  if c.tipo not in ('sino', 'respuesta') then raise exception 'RESPUESTA_MAL'; end if;
  update comunicado_dest set respuesta = r, respondido = now(), leido = coalesce(leido, now()), confirmado = coalesce(confirmado, now())
    where comunicado = p_id and trabajador = t.id;
end $$;

-- ---------- Muse: solo con su clave, solo comunicados, nunca envía ----------
-- la clave llega en p_clave o en la cabecera «x-muse-key» de la llamada (PostgREST deja las cabeceras en request.headers)
create or replace function public._muse(p_clave text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare h text := (select v from app_config where k = 'muse_clave'); c text := nullif(trim(coalesce(p_clave, '')), '');
begin
  if c is null then begin c := nullif(trim(coalesce(current_setting('request.headers', true)::json->>'x-muse-key', '')), ''); exception when others then c := null; end; end if;
  if h is null or c is null or encode(sha256(convert_to(c, 'UTF8')), 'hex') <> h then raise exception 'CLAVE'; end if;
  perform set_config('app.quien', '', true);
end $$;

-- a quién: {"todos":true} | {"equipo":"Semana"|"Finde","turno":"…"} | {"personas":["Nombre Apellido" o id…]}
create or replace function public.muse_comunicado_preparar(p_clave text default null, p jsonb default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare d jsonb := p->'destino'; ids jsonb := '[]'; x text; w uuid; n int; nid uuid; c comunicados;
begin
  perform _muse(p_clave);
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'FALTAN_DATOS'; end if;
  if (select count(*) from comunicados where origen = 'muse' and creado > now() - interval '1 day') >= 30 then raise exception 'DEMASIADOS'; end if;
  if d ? 'personas' and jsonb_typeof(d->'personas') = 'array' then
    for x in select jsonb_array_elements_text(d->'personas') loop
      select count(*), min(t.id::text)::uuid into n, w from trabajadores t where t.activo and (t.id::text = x or lower(t.nombre) = lower(trim(x)));
      if n <> 1 then raise exception 'PERSONA_NO_EXISTE: %', x; end if;
      ids := ids || to_jsonb(w);
    end loop;
    p := jsonb_set(p, '{destino}', jsonb_build_object('personas', ids));
  end if;
  nid := _com_crear(p, 'muse', null);
  select * into c from comunicados where comunicados.id = nid;
  perform _avisar(jsonb_build_object('mensajes', jsonb_build_array(jsonb_build_object('trabajadores', _admins(), 'tag', 'com-borrador',
    'url', 'limpieza.html?ir=avisos', 'titulo', 'Muse ha preparado un aviso', 'texto', c.titulo || ' · revísalo y envíalo en la app'))));
  return _com_detalle(c);
end $$;

create or replace function public.muse_recordatorio_preparar(p_clave text default null, p_id uuid default null, p_texto text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare nid uuid; c comunicados;
begin
  perform _muse(p_clave);
  nid := _com_recordatorio(p_id, p_texto, 'muse', null);
  select * into c from comunicados where comunicados.id = nid;
  perform _avisar(jsonb_build_object('mensajes', jsonb_build_array(jsonb_build_object('trabajadores', _admins(), 'tag', 'com-borrador',
    'url', 'limpieza.html?ir=avisos', 'titulo', 'Muse ha preparado un recordatorio', 'texto', c.titulo || ' · revísalo y envíalo en la app'))));
  return _com_detalle(c);
end $$;

-- leer: borradores y comunicados de los últimos p_dias días (máx. 120), con cada persona
create or replace function public.muse_comunicados(p_clave text default null, p_dias int default 30) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  perform _muse(p_clave);
  return coalesce((select jsonb_agg(_com_detalle(c) order by coalesce(c.enviado, c.creado) desc) from comunicados c
                   where c.estado <> 'descartado' and coalesce(c.enviado, c.creado) > now() - make_interval(days => least(greatest(coalesce(p_dias, 30), 1), 120))), '[]'::jsonb);
end $$;

-- Muse puede retirar un borrador que preparó él (nunca uno enviado)
create or replace function public.muse_borrador_descartar(p_clave text default null, p_id uuid default null) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform _muse(p_clave);
  update comunicados set estado = 'descartado', cerrado = now() where id = p_id and estado = 'borrador' and origen = 'muse';
  if not found then raise exception 'NO_SE_PUEDE'; end if;
end $$;

-- ---------- permisos ----------
-- las ayudas (_com_*, _muse) no se pueden llamar desde fuera
revoke all on function public._com_excluidos(), public._com_para(jsonb), public._com_contestado(text, comunicado_dest), public._com_crear(jsonb, text, uuid),
  public._com_recordatorio(uuid, text, text, uuid), public._com_detalle(comunicados), public._muse(text) from public, anon, authenticated;
revoke all on function public.comunicado_enviar(uuid, uuid), public.comunicado_guardar(uuid, jsonb), public.comunicado_recordatorio(uuid, uuid, text),
  public.comunicado_cerrar(uuid, uuid), public.comunicados_panel(uuid), public.muse_clave_nueva(uuid), public.muse_clave_quitar(uuid),
  public.comunicados_mios(uuid), public.comunicado_leer(uuid, uuid[]), public.comunicado_contestar(uuid, uuid, jsonb),
  public.muse_comunicado_preparar(text, jsonb), public.muse_recordatorio_preparar(text, uuid, text), public.muse_comunicados(text, int),
  public.muse_borrador_descartar(text, uuid) from public;
grant execute on function public.comunicado_enviar(uuid, uuid), public.comunicado_guardar(uuid, jsonb), public.comunicado_recordatorio(uuid, uuid, text),
  public.comunicado_cerrar(uuid, uuid), public.comunicados_panel(uuid), public.muse_clave_nueva(uuid), public.muse_clave_quitar(uuid),
  public.comunicados_mios(uuid), public.comunicado_leer(uuid, uuid[]), public.comunicado_contestar(uuid, uuid, jsonb),
  public.muse_comunicado_preparar(text, jsonb), public.muse_recordatorio_preparar(text, uuid, text), public.muse_comunicados(text, int),
  public.muse_borrador_descartar(text, uuid) to anon, authenticated;
