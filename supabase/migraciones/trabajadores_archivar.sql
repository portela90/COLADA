-- =====================================================================
-- TRABAJADORES QUE YA NO ESTÁN: BORRAR O ARCHIVAR — limpieza-cie (26/12/2026)
-- Un trabajador inactivo se puede quitar de las listas de la app:
--  · Si no tiene NADA guardado (ni trabajos, ni horas, ni firmas, ni fotos…), se borra del todo.
--  · Si tiene historial, NO se borra (se perderían horas, nóminas y firmas de prevención): se ARCHIVA.
--    Desaparece de «Compañeros» pero sus datos siguen en los informes con su nombre. Se puede recuperar.
--  · Si tiene tareas fijas o habituales a su nombre, se le pueden pasar a otra persona (también sus trabajos pendientes).
-- Parte de las funciones en vivo trabajadores_admin y trabajador_guardar (solo se añade lo de archivado).
-- No se borra nada que tenga historial.
-- =====================================================================

alter table trabajadores add column if not exists archivado timestamptz;   -- null: no está archivado

-- igual que en vivo + 'archivado' y cuántas tareas fijas tiene a su nombre
create or replace function public.trabajadores_admin(p_tok uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
begin perform _admin(p_tok);
  return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'nombre',nombre,'equipos',equipos,'naves',naves,'turno_semana',turno_semana,'turno_finde',turno_finde,'rol',rol,'activo',activo,'tiene_pin',pin is not null,'telefono',telefono,'horario',horario,
    'categoria',categoria,'jornada',jornada,'horas_contrato',horas_contrato,'email',email,'notas',notas,
    'avisos',exists(select 1 from push_subs s where s.trabajador=w.id and s.activo),'encargado',_es_enc(w),
    'archivado',archivado,'tareas_fijas',(select count(*) from tareas_fijas f where w.id=any(f.asignados) and not f.borrado)) order by activo desc,nombre),'[]'::jsonb) from trabajadores w); end $function$;

-- igual que en vivo; si se vuelve a poner «En activo», deja de estar archivado
create or replace function public.trabajador_guardar(p_tok uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare a trabajadores; x trabajadores; eq text[]; nv text[]; rp boolean:=coalesce((p->>'reset_pin')::boolean,false); tel text:=nullif(regexp_replace(coalesce(p->>'telefono',''),'[^0-9+]','','g'),'');
  hor jsonb := p->'horario';
begin a:=_admin(p_tok);
  eq := coalesce((select array_agg(v) from jsonb_array_elements_text(coalesce(p->'equipos','["Semana"]'::jsonb)) v),'{Semana}');
  nv := coalesce((select array_agg(v) from jsonb_array_elements_text(coalesce(p->'naves','[]'::jsonb)) v),'{}');
  if coalesce(trim(p->>'nombre'),'')='' then raise exception 'FALTA_NOMBRE'; end if;
  if hor is not null and jsonb_typeof(hor)<>'null' and not _horario_ok(hor) then raise exception 'HORARIO_MAL'; end if;
  if nullif(p->>'jornada','') is not null and p->>'jornada' not in ('completa','parcial') then raise exception 'JORNADA_MAL'; end if;
  if p ? 'id' and p->>'id' is not null then
    if (p->>'id')::uuid=a.id and (coalesce(p->>'rol','admin')<>'admin' or not coalesce((p->>'activo')::boolean,true)) then raise exception 'NO_TE_QUITES_ADMIN'; end if;
    update trabajadores set nombre=trim(p->>'nombre'),equipos=eq,naves=nv,turno_semana=nullif(p->>'turno_semana',''),turno_finde=nullif(p->>'turno_finde',''),rol=coalesce(p->>'rol','operario'),activo=coalesce((p->>'activo')::boolean,true),telefono=tel,
      horario=case when hor is null or jsonb_typeof(hor)='null' then horario else hor end,
      categoria=case when p ? 'categoria' then nullif(trim(p->>'categoria'),'') else categoria end,
      jornada=case when p ? 'jornada' then nullif(p->>'jornada','') else jornada end,
      horas_contrato=case when p ? 'horas_contrato' then nullif(p->>'horas_contrato','')::numeric else horas_contrato end,
      email=case when p ? 'email' then nullif(trim(p->>'email'),'') else email end,
      notas=case when p ? 'notas' then nullif(trim(p->>'notas'),'') else notas end,
      pin=case when rp then null else pin end, fallos=case when rp then 0 else fallos end, bloqueo_hasta=case when rp then null else bloqueo_hasta end,
      archivado=case when coalesce((p->>'activo')::boolean,true) then null else archivado end
    where id=(p->>'id')::uuid returning * into x;
    if rp then update sesiones set expira=now() where trabajador=x.id; end if;
  else
    insert into trabajadores(nombre,equipos,naves,turno_semana,turno_finde,rol,activo,telefono,horario,categoria,jornada,horas_contrato,email,notas) values (trim(p->>'nombre'),eq,nv,nullif(p->>'turno_semana',''),nullif(p->>'turno_finde',''),coalesce(p->>'rol','operario'),coalesce((p->>'activo')::boolean,true),tel,
      case when hor is null or jsonb_typeof(hor)='null' then '{}'::jsonb else hor end, nullif(trim(p->>'categoria'),''), nullif(p->>'jornada',''), nullif(p->>'horas_contrato','')::numeric, nullif(trim(p->>'email'),''), nullif(trim(p->>'notas'),'')) returning * into x;
  end if;
  return jsonb_build_object('id',x.id,'nombre',x.nombre); end $function$;

-- qué tiene guardado una persona (para saber si se puede borrar o solo archivar)
create or replace function public._trab_historial(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare r record; n bigint; out jsonb := '{}';
begin
  -- todo lo que apunta a la persona (menos sus sesiones y avisos del móvil, que no son historial)
  for r in select c.conrelid::regclass tabla, a.attname col from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
           where c.confrelid = 'public.trabajadores'::regclass and c.contype = 'f' and c.conrelid::regclass::text not in ('sesiones', 'push_subs') loop
    execute format('select count(*) from %s where %I = $1', r.tabla, r.col) into n using p_id;
    if n > 0 then out := out || jsonb_build_object(r.tabla::text, coalesce((out->>r.tabla::text)::bigint, 0) + n); end if;
  end loop;
  -- y las listas de personas que no son claves (trabajos asignados, tareas, previstos de prevención…)
  n := (select count(*) from ots where p_id = any(asignados) or p_id = any(coalesce(asignados_orig, '{}')));
  if n > 0 then out := out || jsonb_build_object('ots', coalesce((out->>'ots')::bigint, 0) + n); end if;
  n := (select count(*) from prl_sesion where p_id = any(coalesce(previstos, '{}')));
  if n > 0 then out := out || jsonb_build_object('prl_sesion', n); end if;
  return out;
end $$;

-- ficha de baja: historial, tareas a su nombre y si se puede borrar
create or replace function public.trabajador_baja_info(p_tok uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare w trabajadores; h jsonb;
begin perform _admin(p_tok);
  select * into w from trabajadores where id = p_id;
  if not found then raise exception 'NO_EXISTE'; end if;
  h := _trab_historial(p_id);
  return jsonb_build_object('activo', w.activo, 'admin', w.rol = 'admin', 'archivado', w.archivado, 'historial', h,
    'trabajos', coalesce((h->>'ots')::int, 0), 'horas', coalesce((h->>'horas_dia')::int, 0),
    'tareas_fijas', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'titulo', f.titulo) order by f.titulo) from tareas_fijas f where p_id = any(f.asignados) and not f.borrado), '[]'),
    'tareas_habituales', (select count(*) from tareas_habituales hb where p_id = any(coalesce(hb.solo_para, '{}'))),
    'pendientes', (select count(*) from ots o where p_id = any(o.asignados) and o.fecha >= _hoy() and o.estado = 'pendiente'),
    'borrable', not w.activo and w.rol <> 'admin' and h = '{}'::jsonb
                and not exists(select 1 from tareas_fijas f where p_id = any(f.asignados) and not f.borrado)
                and not exists(select 1 from tareas_habituales hb where p_id = any(coalesce(hb.solo_para, '{}'))));
end $$;

-- pasar sus tareas fijas y habituales (y sus trabajos pendientes de hoy en adelante) a otra persona
create or replace function public.trabajador_pasar_tareas(p_tok uuid, p_de uuid, p_a uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare nf int; nh int; no int;
begin perform _admin(p_tok);
  if p_de is null or p_a is null or p_de = p_a then raise exception 'FALTAN_DATOS'; end if;
  if not exists (select 1 from trabajadores where id = p_a and activo) then raise exception 'NO_EXISTE'; end if;
  update tareas_fijas set asignados = array(select distinct x from unnest(array_replace(asignados, p_de, p_a)) x) where p_de = any(asignados) and not borrado;
  get diagnostics nf = row_count;
  update tareas_habituales set solo_para = array(select distinct x from unnest(array_replace(solo_para, p_de, p_a)) x) where p_de = any(coalesce(solo_para, '{}'));
  get diagnostics nh = row_count;
  -- también los pausados (borrado por la pausa), para que vuelvan con la persona buena
  update ots set asignados = array(select distinct x from unnest(array_replace(asignados, p_de, p_a)) x)
    where p_de = any(asignados) and fecha >= _hoy() and estado = 'pendiente' and (not borrado or pausa is not null);
  get diagnostics no = row_count;
  return jsonb_build_object('tareas_fijas', nf, 'tareas_habituales', nh, 'trabajos', no);
end $$;

-- archivar (o sacar de archivados) a alguien que ya no está en activo
create or replace function public.trabajador_archivar(p_tok uuid, p_id uuid, p_archivar boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
declare w trabajadores;
begin perform _admin(p_tok);
  select * into w from trabajadores where id = p_id;
  if not found then raise exception 'NO_EXISTE'; end if;
  if p_archivar and w.activo then raise exception 'SIGUE_ACTIVO'; end if;
  update trabajadores set archivado = case when p_archivar then coalesce(archivado, now()) end where id = p_id;
end $$;

-- borrar del todo: solo si está inactivo, no es administrador y no tiene NADA guardado ni tareas a su nombre
create or replace function public.trabajador_borrar(p_tok uuid, p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare i jsonb;
begin
  i := trabajador_baja_info(p_tok, p_id);
  if (i->>'activo')::boolean then raise exception 'SIGUE_ACTIVO'; end if;
  if not (i->>'borrable')::boolean then raise exception 'TIENE_HISTORIAL'; end if;
  delete from push_subs where trabajador = p_id;
  delete from sesiones where trabajador = p_id;
  delete from trabajadores where id = p_id;
exception when foreign_key_violation then raise exception 'TIENE_HISTORIAL';
end $$;

revoke all on function public._trab_historial(uuid) from public, anon, authenticated;
revoke all on function public.trabajador_baja_info(uuid, uuid), public.trabajador_pasar_tareas(uuid, uuid, uuid),
  public.trabajador_archivar(uuid, uuid, boolean), public.trabajador_borrar(uuid, uuid) from public;
grant execute on function public.trabajador_baja_info(uuid, uuid), public.trabajador_pasar_tareas(uuid, uuid, uuid),
  public.trabajador_archivar(uuid, uuid, boolean), public.trabajador_borrar(uuid, uuid) to anon, authenticated;
