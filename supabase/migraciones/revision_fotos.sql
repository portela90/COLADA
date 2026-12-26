-- =====================================================================
-- REVISIÓN CON FOTOS AL LLEGAR Y AL TERMINAR — limpieza-cie (pedido por Cristian, 25/12/2026; publicar a primeros de enero de 2027)
-- Grupos de puntos con donde='revision' (se cambian en Encargado › Ajustes). En las limpiezas de inyectora del fin de semana, cada punto
-- lleva foto AL LLEGAR y AL TERMINAR. Cada punto se guarda al momento; cerrada la revisión, ya no se cambia. Lo que está mal crea una
-- incidencia y avisa al jefe y a los encargados. Sin la revisión final no se puede marcar «Hecha» (el jefe sí).
-- Fotos: las de la revisión que están bien se guardan 6 meses; si algo salió mal, no se borran. El resto, 12 meses como hasta ahora.
-- Solo añade; de lo que había cambia _otjson (un dato más), enc_puntos_guardar (acepta 'revision') y fotos_caducadas.
-- Va después de planning_inyectoras.sql. ORDEN: 1º esto, 2º publicar la web, 3º los puntos (sin puntos no se pide ninguna foto).
-- =====================================================================
alter table enc_check_punto drop constraint if exists enc_check_punto_donde_chk;
alter table enc_check_punto add constraint enc_check_punto_donde_chk check (donde in ('encargado', 'trabajos', 'revision'));

create table if not exists ot_revision (
  ot_id uuid not null references ots(id) on delete cascade, momento text not null check (momento in ('llegada', 'salida')),
  cerrada timestamptz not null default now(), por uuid references trabajadores(id), olvidada boolean not null default false,
  primary key (ot_id, momento));
create table if not exists ot_revision_punto (
  ot_id uuid not null references ots(id) on delete cascade, momento text not null check (momento in ('llegada', 'salida')),
  texto text not null, valor text not null check (valor in ('OK', 'NO-OK', 'N/A')), nota text check (length(nota) <= 500),
  foto_id uuid references fotos(id), en timestamptz not null default now(), por uuid references trabajadores(id), orden int not null default 0,
  primary key (ot_id, momento, texto), check (valor = 'N/A' or foto_id is not null));
create index if not exists ot_revision_punto_foto on ot_revision_punto(foto_id);

-- ¿este trabajo lleva revisión con fotos? Limpiezas del fin de semana que cumplen «aplica»
create or replace function public._rev_pide(o ots) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select o.equipo = 'Finde' and coalesce(o.accion_horno, 'limpieza') = 'limpieza' and coalesce(o.titulo, '') ~* '^\s*limpi'
     and exists (select 1 from enc_check_punto c where c.activo and c.donde = 'revision' and _check_casa(c.aplica, o)) $$;
create or replace function public._rev_json(o ots) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select case when o.equipo = 'Finde' and (_rev_pide(o) or exists (select 1 from ot_revision r where r.ot_id = o.id)) then jsonb_build_object(
    'llegada', (select cerrada from ot_revision where ot_id = o.id and momento = 'llegada'),
    'olvidada', coalesce((select olvidada from ot_revision where ot_id = o.id and momento = 'llegada'), false),
    'salida', (select cerrada from ot_revision where ot_id = o.id and momento = 'salida'),
    'mal', (select count(distinct texto) from ot_revision_punto where ot_id = o.id and valor = 'NO-OK')) end $$;

create or replace function public._rev_puntos(o ots) returns table(texto text, ayuda text, orden int)
language sql stable security definer set search_path to 'public' as $$
  select c.texto, min(c.ayuda), min(c.orden) from enc_check_punto c where c.activo and c.donde = 'revision' and _check_casa(c.aplica, o) group by c.texto $$;

create or replace function public.revision_ver(p_tok uuid, p_ot uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare t trabajadores; o ots;
begin t := _yo(p_tok); select * into o from ots where id = p_ot; if not found or not _ve(t, o) then raise exception 'NO_PERMISO'; end if;
  perform _fotos_permitir(array(select f.ruta from ot_revision_punto r join fotos f on f.id = r.foto_id where r.ot_id = p_ot and f.subida and f.ruta is not null));
  return jsonb_build_object(
    'puntos', coalesce((select jsonb_agg(jsonb_build_object('texto', x.texto, 'ayuda', x.ayuda) order by x.orden, x.texto) from _rev_puntos(o) x), '[]'),
    'hechos', coalesce((select jsonb_agg(jsonb_build_object('momento', r.momento, 'texto', r.texto, 'valor', r.valor, 'nota', r.nota, 'en', r.en, 'por', w.nombre,
        'foto', case when f.id is not null then jsonb_build_object('id', f.id, 'data', f.data, 'ruta', case when f.data is null then f.ruta end, 'creado', f.creado, 'liberada', f.liberada, 'por', w.nombre) end) order by r.orden, r.texto)
        from ot_revision_punto r left join trabajadores w on w.id = r.por left join fotos f on f.id = r.foto_id where r.ot_id = p_ot), '[]'),
    'estado', _rev_json(o));
end $$;

-- un punto con su foto (se guarda al momento; hasta cerrar la revisión se puede repetir)
create or replace function public.revision_punto(p_tok uuid, p_ot uuid, p_momento text, p_texto text, p_valor text, p_foto uuid default null, p_nota text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare t trabajadores; o ots; ord int;
begin t := _yo(p_tok); select * into o from ots where id = p_ot and not borrado for update; if not found or not _ve(t, o) then raise exception 'NO_PERMISO'; end if;
  if o.estado not in ('pendiente', 'en_curso') then raise exception 'YA_HECHO'; end if;
  if coalesce(p_momento, '') not in ('llegada', 'salida') or coalesce(p_valor, '') not in ('OK', 'NO-OK', 'N/A') then raise exception 'DATOS_MAL'; end if;
  if exists (select 1 from ot_revision where ot_id = p_ot and momento = p_momento) then raise exception 'REV_CERRADA'; end if;
  if p_momento = 'salida' and not exists (select 1 from ot_revision where ot_id = p_ot and momento = 'llegada') then raise exception 'FALTA_LLEGADA'; end if;
  if not _rev_pide(o) then raise exception 'DATOS_MAL'; end if;
  select x.orden into ord from _rev_puntos(o) x where x.texto = p_texto; if not found then raise exception 'REV_CAMBIADA'; end if;
  if p_valor <> 'N/A' and p_foto is null then raise exception 'FALTA_FOTO_PUNTO'; end if;
  -- la foto es de este trabajo, está subida, la ha hecho quien la apunta y no es la de otro punto
  if p_foto is not null and (not exists (select 1 from fotos f where f.id = p_foto and f.ot_id = p_ot and f.por = t.id and (f.subida or f.data is not null))
     or exists (select 1 from ot_revision_punto r where r.foto_id = p_foto and (r.momento, r.texto) is distinct from (p_momento, p_texto))) then raise exception 'FOTO_MAL'; end if;
  insert into ot_revision_punto(ot_id, momento, texto, valor, nota, foto_id, por, orden) values (p_ot, p_momento, p_texto, p_valor, nullif(left(trim(coalesce(p_nota, '')), 500), ''), p_foto, t.id, coalesce(ord, 0))
  on conflict (ot_id, momento, texto) do update set valor = excluded.valor, nota = excluded.nota, foto_id = excluded.foto_id, por = excluded.por, en = now();
end $$;

-- cerrar la revisión: tienen que estar todos los puntos. p_olvidada: no se hicieron las fotos al llegar (queda apuntado así)
create or replace function public.revision_cerrar(p_tok uuid, p_ot uuid, p_momento text, p_olvidada boolean default false) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare t trabajadores; o ots; falta text; r ot_revision_punto; x enc_incidencia; dest uuid[]; cod text;
begin t := _yo(p_tok); select * into o from ots where id = p_ot and not borrado for update; if not found or not _ve(t, o) then raise exception 'NO_PERMISO'; end if;
  if coalesce(p_momento, '') not in ('llegada', 'salida') then raise exception 'DATOS_MAL'; end if;
  if exists (select 1 from ot_revision where ot_id = p_ot and momento = p_momento) then return _otjson(o); end if;
  if o.estado not in ('pendiente', 'en_curso') then raise exception 'YA_HECHO'; end if;
  if not _rev_pide(o) then raise exception 'DATOS_MAL'; end if;
  if p_momento = 'salida' and not exists (select 1 from ot_revision where ot_id = p_ot and momento = 'llegada') then raise exception 'FALTA_LLEGADA'; end if;
  if not (p_momento = 'llegada' and coalesce(p_olvidada, false)) then
    select y.texto into falta from _rev_puntos(o) y where not exists (select 1 from ot_revision_punto z where z.ot_id = p_ot and z.momento = p_momento and z.texto = y.texto) order by y.orden limit 1;
    if falta is not null then raise exception 'REV_FALTA'; end if;
  end if;
  insert into ot_revision(ot_id, momento, por, olvidada) values (p_ot, p_momento, t.id, p_momento = 'llegada' and coalesce(p_olvidada, false));
  insert into ot_log(ot, quien, accion, detalle) values (p_ot, t.id, 'revision', case when p_momento = 'salida' then 'fotos al terminar' when p_olvidada then 'no se hicieron las fotos al llegar' else 'fotos al llegar' end);
  cod := coalesce((select e.codigo from elementos e where e.id = o.elemento_id), o.lugar);
  dest := array(select distinct u from unnest(_admins() || _encargados()) u where u <> t.id);
  for r in select * from ot_revision_punto z where z.ot_id = p_ot and z.momento = p_momento and z.valor = 'NO-OK'
           and not (p_momento = 'salida' and exists (select 1 from ot_revision_punto l where l.ot_id = p_ot and l.momento = 'llegada' and l.texto = z.texto and l.valor = 'NO-OK')) order by z.orden loop
    insert into enc_incidencia(tipo, lugar, texto, urgente, creado_por)
    values (left(r.texto, 80), cod, case when p_momento = 'llegada' then 'Ya estaba así al llegar, antes de limpiar.' else 'Visto al terminar la limpieza.' end || coalesce(' ' || r.nota, '')
            || ' La foto está en el trabajo «' || o.titulo || '» del ' || to_char(o.fecha, 'DD/MM/YYYY') || '.', false, t.id) returning * into x;
    if cardinality(dest) > 0 then
      perform _avisar(jsonb_build_object('mensajes', jsonb_build_array(jsonb_build_object('trabajadores', dest, 'tag', 'inc-' || x.id, 'urgente', false,
        'titulo', coalesce(cod || ': ', '') || 'algo está mal ' || case when p_momento = 'llegada' then 'al llegar' else 'al terminar' end, 'texto', r.texto || ' (' || split_part(t.nombre, ' ', 1) || ')', 'url', 'encargado.html?i=' || x.id))));
    end if;
  end loop;
  return _otjson(o);
end $$;

-- sin la revisión final no se puede dar por hecha (el jefe sí puede)
create or replace function public._rev_exige() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.estado = 'hecha' and old.estado is distinct from 'hecha' and _rev_pide(new)
     and not exists (select 1 from ot_revision r where r.ot_id = new.id and r.momento = 'salida')
     and not exists (select 1 from trabajadores w where w.id = nullif(current_setting('app.quien', true), '')::uuid and w.rol = 'admin') then raise exception 'FALTA_REVISION'; end if;
  return new;
end $$;
drop trigger if exists a_rev_exige on ots;
create trigger a_rev_exige before update of estado on ots for each row execute function _rev_exige();

-- las fotos de una revisión son la prueba: no se borran a mano
create or replace function public._rev_foto_no_borrar() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if exists (select 1 from ot_revision_punto r join ots o on o.id = r.ot_id where r.foto_id = old.id) then raise exception 'FOTO_REVISION'; end if;
  return old;
end $$;
drop trigger if exists rev_foto_no_borrar on fotos;
create trigger rev_foto_no_borrar before delete on fotos for each row execute function _rev_foto_no_borrar();

-- el trabajo lleva cómo va su revisión (igual que antes, con «revision»)
create or replace function public._otjson(o ots) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  select to_jsonb(o) || jsonb_build_object(
    'nombres',(select coalesce(jsonb_agg(w.nombre order by w.nombre),'[]'::jsonb) from trabajadores w where w.id=any(o.asignados)),
    'orig_n',(select jsonb_agg(w.nombre order by w.nombre) from trabajadores w where w.id=any(o.asignados_orig)),
    'hecho_por_n',(select nombre from trabajadores where id=o.hecho_por),
    'creado_por_n',(select nombre from trabajadores where id=o.creado_por),
    'nfotos',(select count(*) from fotos f where f.ot_id=o.id),
    'minutos',case when o.inicio is not null and o.fin is not null then round(extract(epoch from (o.fin-o.inicio))/60 - coalesce(o.pausado_min,0)) end,
    'pide_alm',(exists(select 1 from tareas_fijas f where f.id=o.tarea_id and f.alm_art is not null)
                or exists(select 1 from tareas_habituales h where h.id=o.habitual_id and h.alm_art is not null and h.alm_cant is null)),
    'cubre',(select coalesce(jsonb_agg(jsonb_build_object('ausente',a.nombre,'sustituto',b.nombre)),'[]'::jsonb)
             from sustituciones s join trabajadores a on a.id=s.ausente left join trabajadores b on b.id=s.sustituto
             where s.ausente=any(o.asignados) and o.fecha between s.desde and s.hasta and not s.borrado),
    'no_se_hace',_no_se_hace(o),
    'revision',_rev_json(o))
$function$;

-- Ajustes del encargado: igual que antes, y acepta los grupos «revision»
create or replace function public.enc_puntos_guardar(p_tok uuid, p_items jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare i jsonb; n int := 0; ids uuid[] := '{}'; nid uuid; tp text; dn text; ap jsonb;
begin perform _admin(p_tok);
  for i in select * from jsonb_array_elements(coalesce(p_items,'[]')) loop
    n := n+1;
    if coalesce(trim(i->>'texto'),'')='' then continue; end if;
    tp := coalesce(nullif(i->>'tipo',''),'ok'); if tp not in ('ok','num','txt') then tp:='ok'; end if;
    dn := coalesce(nullif(i->>'donde',''),'encargado'); if dn not in ('encargado','trabajos','revision') then dn:='encargado'; end if;
    if dn='revision' then tp:='ok'; end if;
    ap := case when jsonb_typeof(i->'aplica')='object' then i->'aplica' else '{}'::jsonb end;
    if nullif(i->>'id','') is not null and exists(select 1 from enc_check_punto where id=(i->>'id')::uuid) then
      update enc_check_punto set grupo=coalesce(nullif(trim(i->>'grupo'),''),'General'), texto=trim(i->>'texto'), orden=n, activo=true,
        tipo=tp, ayuda=nullif(trim(i->>'ayuda'),''), minimo=case when tp='num' then nullif(i->>'minimo','')::numeric end, foto_si_mal=coalesce((i->>'foto_si_mal')::boolean,false),
        donde=dn, aplica=ap
      where id=(i->>'id')::uuid returning id into nid;
    else
      insert into enc_check_punto(grupo,texto,orden,tipo,ayuda,minimo,foto_si_mal,donde,aplica)
      values (coalesce(nullif(trim(i->>'grupo'),''),'General'), trim(i->>'texto'), n, tp, nullif(trim(i->>'ayuda'),''),
        case when tp='num' then nullif(i->>'minimo','')::numeric end, coalesce((i->>'foto_si_mal')::boolean,false), dn, ap) returning id into nid;
    end if;
    ids := ids || nid;
  end loop;
  update enc_check_punto set activo=false where not (id = any(ids));
  return enc_puntos(p_tok);
end $function$;

-- ---------- FOTOS QUE CADUCAN ----------
create or replace function public.fotos_caducadas(p_meses integer default 12, p_lim integer default 300) returns table(id uuid, ruta text)
language sql security definer set search_path to 'public' as $function$
  select f.id, f.ruta from fotos f join ots o on o.id = f.ot_id
   where f.ruta is not null and f.subida
     and f.creado < now() - make_interval(months => case when exists (select 1 from ot_revision_punto r where r.foto_id = f.id) then least(p_meses, 6) else p_meses end)
     and not (coalesce(o.checklist::text, '') ilike '%NO-OK%' or coalesce(o.checklist_final::text, '') ilike '%NO-OK%')
     and not exists (select 1 from ot_revision_punto r where r.ot_id = o.id and r.valor = 'NO-OK')
   order by f.creado limit p_lim $function$;

-- ---------- permisos: tablas cerradas, solo por funciones ----------
do $$ declare x text; begin
  foreach x in array array['ot_revision','ot_revision_punto'] loop
    execute format('alter table public.%I enable row level security', x); execute format('revoke all on public.%I from anon, authenticated', x);
  end loop; end $$;
revoke all on function _rev_pide(ots), _rev_json(ots), _rev_puntos(ots), _rev_exige(), _rev_foto_no_borrar(), _otjson(ots), fotos_caducadas(integer, integer) from public, anon, authenticated;
revoke all on function revision_ver(uuid, uuid),
  revision_punto(uuid, uuid, text, text, text, uuid, text), revision_cerrar(uuid, uuid, text, boolean) from public;
grant execute on function revision_ver(uuid, uuid),
  revision_punto(uuid, uuid, text, text, text, uuid, text), revision_cerrar(uuid, uuid, text, boolean), enc_puntos_guardar(uuid, jsonb) to anon, authenticated;
