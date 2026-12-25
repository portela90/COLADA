-- =====================================================================
-- PLANNING DE INYECTORAS — limpieza-cie (pedido por Cristian, 26/12/2026)
-- Registro de las inyectoras limpiadas cada fin de semana y de cuánto lleva cada una. Sale de los trabajos «Limpieza F…»; no guarda nada aparte.
-- Además: al cambiar el título de «Limpieza F27» a «Limpieza F29», el trabajo pasa a la ficha de la F29.
-- APLICAR ANTES de publicar la web.
-- =====================================================================
create table if not exists planning_maquinas (      -- las inyectoras que se limpian los fines de semana
  elemento_id uuid primary key references elementos(id),
  fuera timestamptz);                              -- ya no se limpia (no se borra: guarda su historia)

-- Si se cambia el título de «Limpieza F27» a «Limpieza F29», el trabajo pasa a ser de la F29 (antes se quedaba enlazado a la F27)
create or replace function public._ot_enlaza_inyectora() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare n text; eid uuid;
begin
  if new.elemento_id is not null and (tg_op = 'INSERT' or new.titulo is not distinct from old.titulo or new.elemento_id is distinct from old.elemento_id
     or not exists (select 1 from elementos where id = new.elemento_id and tipo = 'inyectora')) then return new; end if;
  if lower(coalesce(new.titulo,'')) ~ '^\s*limpi' and lower(new.titulo) !~ '(horno|mantenedor|tolva|cono|derrame|fuga|lubrific)' then
    n := (regexp_match(lower(new.titulo),'(?:^|[^a-z0-9])f-?0*(\d+)(?=[^0-9]|$)'))[1];
    if n is not null then
      select id into eid from elementos where tipo='inyectora' and not borrado and upper(codigo)='F'||n limit 1;
      new.elemento_id := eid;
    end if;
  end if;
  return new;
end $$;

create or replace function public.planning_ver(p_tok uuid, p_anio int) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin perform _gestor(p_tok);
  if p_anio is null or p_anio not between 2020 and 2100 then raise exception 'FECHA_MAL'; end if;
  return (with l as (   -- una limpieza por máquina y fin de semana (si hay dos trabajos, la hecha)
      select distinct on (o.elemento_id, x.sab) x.sab, e.codigo, e.lugar, o as ot
        from ots o join elementos e on e.id = o.elemento_id and e.tipo = 'inyectora'
        cross join lateral (select o.fecha - (extract(isodow from o.fecha)::int - 6) as sab) x
       where not o.borrado and o.equipo = 'Finde' and o.titulo ~* '^\s*limpi' and extract(isodow from o.fecha) >= 6
       order by o.elemento_id, x.sab, (o.estado = 'hecha') desc, o.creado)
    select jsonb_build_object(
      'maquinas', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'codigo', e.codigo, 'nave', e.lugar, 'fuera', m.fuera is not null or e.borrado or not e.activo,
                      'ultima', u.ultima, 'veces', u.veces) order by e.codigo)
                    from planning_maquinas m join elementos e on e.id = m.elemento_id
                    cross join lateral (select max(l.sab) ultima, count(*) veces from l where (l.ot).elemento_id = e.id and (l.ot).estado = 'hecha') u), '[]'),
      'libres', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'codigo', e.codigo, 'nave', e.lugar) order by e.codigo)
                    from elementos e where e.tipo = 'inyectora' and e.activo and not e.borrado and not exists (select 1 from planning_maquinas m where m.elemento_id = e.id)), '[]'),
      'entradas', coalesce((select jsonb_agg(jsonb_build_object('sabado', l.sab, 'codigo', l.codigo, 'nave', l.lugar,
                      'ot', jsonb_build_object('id', (l.ot).id, 'fecha', (l.ot).fecha, 'estado', (l.ot).estado, 'titulo', (l.ot).titulo, 'nota', (l.ot).nota,
                         'quien', coalesce((select w.nombre from trabajadores w where w.id = (l.ot).hecho_por), (select string_agg(w.nombre, ', ' order by w.nombre) from trabajadores w where w.id = any((l.ot).asignados))),
                         'revision', _otjson(l.ot)->'revision')) order by l.sab, l.codigo)
                    from l where extract(year from l.sab) = p_anio), '[]')));
end $$;

-- meter una máquina en la lista o sacarla (lo que se hizo se queda)
create or replace function public.planning_maquina(p_tok uuid, p_el uuid, p_fuera boolean default false) returns void
language plpgsql security definer set search_path to 'public' as $$
begin perform _admin(p_tok);
  if not exists (select 1 from elementos where id = p_el and tipo = 'inyectora' and not borrado) then raise exception 'NO_EXISTE_EL'; end if;
  insert into planning_maquinas(elemento_id, fuera) values (p_el, case when p_fuera then now() end)
  on conflict (elemento_id) do update set fuera = case when p_fuera then coalesce(planning_maquinas.fuera, now()) end;
end $$;

alter table planning_maquinas enable row level security; revoke all on planning_maquinas from anon, authenticated;
revoke all on function planning_ver(uuid, int), planning_maquina(uuid, uuid, boolean) from public;
grant execute on function planning_ver(uuid, int), planning_maquina(uuid, uuid, boolean) to anon, authenticated;
