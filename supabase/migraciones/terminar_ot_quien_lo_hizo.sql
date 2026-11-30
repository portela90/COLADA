-- Limpieza (limpieza-cie, uddejncrjcyyaxjocbpj) · 30/11/2026
-- «¿Quién lo ha hecho?»: cuando el jefe o el encargado marca como hecho un trabajo de otra persona, puede decir quién
-- lo hizo, y el trabajo queda a nombre de esa persona (antes quedaba siempre a nombre de quien pulsaba el botón,
-- y en el informe semanal no le salían los trabajos al que los había hecho).
--  · terminar_ot recibe un dato más, p_por (opcional). Solo el jefe o un encargado pueden ponerlo; si no se pone, todo
--    sigue igual (queda a nombre de quien lo marca). La app de antes sigue funcionando: no manda p_por.
--  · trabajadores_admin y trabajadores_gestor devuelven también si cada uno es encargado (para el informe).
-- Se borra la función de 4 datos y se crea la de 5: si quedaran las dos, la app no sabría cuál usar.
begin;

drop function if exists public.terminar_ot(uuid, uuid, integer, text);

create function public.terminar_ot(p_tok uuid, p_ot uuid, p_minutos integer, p_nota text default null, p_por uuid default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare t trabajadores; o ots; ef int; por uuid;
begin t:=_yo(p_tok); select * into o from ots where id=p_ot; if not found or not _ve(t,o) then raise exception 'NO_PERMISO'; end if;
  if p_minutos is null or p_minutos<1 or p_minutos>720 then raise exception 'TIEMPO_MAL'; end if;
  por := t.id;
  if p_por is not null and p_por<>t.id then
    if t.rol<>'admin' and not _es_enc(t) then raise exception 'NO_PERMISO'; end if;
    if not exists(select 1 from trabajadores w where w.id=p_por and w.activo) then raise exception 'NO_PERMISO'; end if;
    por := p_por;
  end if;
  ef := case when o.minutos_est is not null then greatest(p_minutos,o.minutos_est) else p_minutos end;
  update ots set estado='hecha', inicio=now()-make_interval(mins=>ef), fin=now(), tiempo_auto=(o.minutos_est is not null and p_minutos<o.minutos_est), tiempo_decl=true,
    hecho_por=por, nota=coalesce(nullif(p_nota,''),nota), pausado_min=0, pausa_desde=null
  where id=p_ot returning * into o;
  return _otjson(o); end $function$;

grant execute on function public.terminar_ot(uuid, uuid, integer, text, uuid) to anon, authenticated, service_role;

create or replace function public.trabajadores_admin(p_tok uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin perform _admin(p_tok);
  return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'nombre',nombre,'equipos',equipos,'naves',naves,'turno_semana',turno_semana,'turno_finde',turno_finde,'rol',rol,'activo',activo,'tiene_pin',pin is not null,'telefono',telefono,'horario',horario,
    'categoria',categoria,'jornada',jornada,'horas_contrato',horas_contrato,'email',email,'notas',notas,
    'avisos',exists(select 1 from push_subs s where s.trabajador=w.id and s.activo),'encargado',_es_enc(w)) order by activo desc,nombre),'[]'::jsonb) from trabajadores w); end $function$;

create or replace function public.trabajadores_gestor(p_tok uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin perform _gestor(p_tok);
  return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'nombre',nombre,'equipos',equipos,'naves',naves,'turno_semana',turno_semana,'turno_finde',turno_finde,'rol',rol,'activo',activo,'horario',horario,'encargado',_es_enc(w)) order by activo desc,nombre),'[]'::jsonb)
    from trabajadores w where activo); end $function$;

commit;
