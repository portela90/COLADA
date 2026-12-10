-- Limpieza CIE (limpieza-cie): calendario laboral POR PERSONA, como en la app de gestión de fábrica.
-- El jefe pone a cada trabajador qué días trabaja y cuántas horas cada día; la app suma las horas del año.
-- Los festivos y puentes de la fábrica se siguen poniendo una vez (cal_dia) y salen en el calendario de cada uno.
-- No se borra nada de lo que ya hay: se añade el tipo «puente», una tabla nueva y funciones nuevas.

-- 1) «Puente» como tipo propio (hasta ahora se apuntaba como «cierre» con el nombre «Puente»)
alter table cal_dia drop constraint cal_dia_tipo_check;
alter table cal_dia add constraint cal_dia_tipo_check check (tipo = any (array['festivo','puente','cierre','intensiva','especial']));
update cal_dia set tipo='puente' where tipo='cierre' and lower(trim(nombre))='puente';

-- 2) Los días de cada trabajador: trabaja (con sus horas), festivo, puente, cierre o descanso
create table if not exists cal_pdia (
  trabajador uuid not null references trabajadores(id),
  fecha date not null,
  tipo text not null check (tipo in ('trabaja','festivo','puente','cierre','descanso')),
  horas numeric(5,2) check (horas is null or (horas > 0 and horas <= 24)),
  nombre text,
  cambiado timestamptz not null default now(),
  primary key (trabajador, fecha),
  check (tipo <> 'trabaja' or horas is not null)
);
alter table cal_pdia enable row level security;   -- sin políticas: solo se entra por las funciones de abajo
revoke all on cal_pdia from anon, authenticated;

-- 3) Lista de trabajadores del año: horas que suman, días, vacaciones y su última firma
create or replace function cal_p_lista(p_tok uuid, p_anio int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d0 date := make_date(p_anio,1,1); d1 date := make_date(p_anio,12,31);
begin perform _admin(p_tok);
  return jsonb_build_object(
    'trabajadores', coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'nombre',w.nombre,'equipos',w.equipos,'horario',w.horario) order by w.nombre)
        from trabajadores w where w.activo and w.rol<>'admin'),'[]'),
    'horas', coalesce((select jsonb_agg(jsonb_build_object('trabajador',x.trabajador,'horas',x.horas,'dias',x.dias,'marcados',x.marcados,'cambiado',x.cambiado)) from (
        select p.trabajador,
          coalesce(sum(p.horas) filter (where p.tipo='trabaja' and not exists (select 1 from cal_vac v where v.trabajador=p.trabajador and not v.borrado and p.fecha between v.desde and v.hasta)),0) horas,
          count(*) filter (where p.tipo='trabaja' and not exists (select 1 from cal_vac v where v.trabajador=p.trabajador and not v.borrado and p.fecha between v.desde and v.hasta)) dias,
          count(*) marcados, max(p.cambiado) cambiado
        from cal_pdia p where p.fecha between d0 and d1 group by p.trabajador) x),'[]'),
    'vac', coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'trabajador',v.trabajador,'desde',v.desde,'hasta',v.hasta,'nota',v.nota) order by v.desde)
        from cal_vac v where not v.borrado and v.hasta>=d0 and v.desde<=d1),'[]'),
    'firmas', coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'trabajador',f.trabajador,'equipo',f.equipo,'enviado',f.enviado,'firmado_en',f.firmado_en,'conforme',f.conforme,'comentario',f.comentario) order by f.enviado desc)
        from cal_firma f where not f.borrado and f.anio=p_anio),'[]'));
end $$;

-- 4) Lo que hace falta para el editor: los días de esas personas, sus vacaciones y los festivos/puentes de la fábrica
create or replace function cal_p_ver(p_tok uuid, p_anio int, p_trab uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d0 date := make_date(p_anio,1,1); d1 date := make_date(p_anio,12,31);
begin perform _admin(p_tok);
  return jsonb_build_object(
    'dias', coalesce((select jsonb_agg(jsonb_build_object('trabajador',trabajador,'fecha',fecha,'tipo',tipo,'horas',horas,'nombre',nombre) order by fecha)
        from cal_pdia where trabajador=any(p_trab) and fecha between d0 and d1),'[]'),
    'vac', coalesce((select jsonb_agg(jsonb_build_object('id',id,'trabajador',trabajador,'desde',desde,'hasta',hasta,'nota',nota) order by desde)
        from cal_vac where trabajador=any(p_trab) and not borrado and hasta>=d0 and desde<=d1),'[]'),
    'fab', coalesce((select jsonb_agg(jsonb_build_object('equipo',equipo,'fecha',fecha,'tipo',tipo,'nombre',nombre,'horario',horario) order by fecha)
        from cal_dia where not borrado and fecha between d0 and d1),'[]'));
end $$;

-- 5) Guardar el calendario de una o varias personas (el mismo para todas) y sus vacaciones nuevas
create or replace function cal_p_guardar(p_tok uuid, p_anio int, p_trab uuid[], p_dias jsonb, p_vac jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare d0 date := make_date(p_anio,1,1); d1 date := make_date(p_anio,12,31); w uuid; n int := 0;
begin perform _admin(p_tok);
  if coalesce(cardinality(p_trab),0)=0 then raise exception 'FALTAN_DATOS'; end if;
  if jsonb_array_length(coalesce(p_dias,'[]')) > 370 then raise exception 'DEMASIADAS'; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_dias,'[]')) e
      where (e->>'fecha')::date not between d0 and d1
         or e->>'tipo' not in ('trabaja','festivo','puente','cierre','descanso')
         or (e->>'tipo'='trabaja' and coalesce((e->>'horas')::numeric,0) not between 0.01 and 24)) then
    raise exception 'DIAS_MAL'; end if;
  foreach w in array p_trab loop
    if not exists (select 1 from trabajadores where id=w and activo) then raise exception 'NO_EXISTE'; end if;
    delete from cal_pdia where trabajador=w and fecha between d0 and d1;
    insert into cal_pdia(trabajador,fecha,tipo,horas,nombre)
      select w, (e->>'fecha')::date, e->>'tipo', case when e->>'tipo'='trabaja' then (e->>'horas')::numeric end, nullif(trim(e->>'nombre'),'')
      from jsonb_array_elements(coalesce(p_dias,'[]')) e
      on conflict (trabajador,fecha) do nothing;
    n := n+1;
  end loop;
  insert into cal_vac(trabajador,desde,hasta,nota)
    select (v->>'trabajador')::uuid, (v->>'desde')::date, (v->>'hasta')::date, nullif(trim(v->>'nota'),'')
    from jsonb_array_elements(coalesce(p_vac,'[]')) v
    where (v->>'trabajador')::uuid = any(p_trab) and (v->>'hasta')::date >= (v->>'desde')::date;
  return n;
end $$;

-- 6) Enviar a firmar el calendario de cada persona (con sus horas día a día y el total del año)
create or replace function cal_p_enviar(p_tok uuid, p_anio int, p_trab uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare t trabajadores; w trabajadores; n int := 0; d0 date := make_date(p_anio,1,1); d1 date := make_date(p_anio,12,31); nid uuid; vac jsonb; tot numeric;
begin t:=_admin(p_tok);
  for w in select * from trabajadores where id=any(p_trab) and activo loop
    if not exists (select 1 from cal_pdia where trabajador=w.id and fecha between d0 and d1) then continue; end if;
    vac := coalesce((select jsonb_agg(jsonb_build_object('desde',greatest(desde,d0),'hasta',least(hasta,d1),'nota',nota) order by desde)
             from cal_vac where trabajador=w.id and not borrado and hasta>=d0 and desde<=d1),'[]');
    tot := coalesce((select sum(p.horas) from cal_pdia p where p.trabajador=w.id and p.tipo='trabaja' and p.fecha between d0 and d1
             and not exists (select 1 from cal_vac v where v.trabajador=w.id and not v.borrado and p.fecha between v.desde and v.hasta)),0);
    update cal_firma set borrado=true where trabajador=w.id and anio=p_anio and firmado_en is null and not borrado;
    insert into cal_firma(anio,equipo,trabajador,enviado_por,datos) values (p_anio,'Persona',w.id,t.id,jsonb_build_object(
      'modo','persona','anio',p_anio,'equipo','Persona','nombre',w.nombre,'horario',w.horario,'horas',tot,
      'dias',coalesce((select jsonb_agg(jsonb_build_object('fecha',fecha,'tipo',tipo,'horas',horas,'nombre',nombre) order by fecha)
                 from cal_pdia where trabajador=w.id and fecha between d0 and d1),'[]'),
      'empresa',(select v from prl_config where k='empresa'),'centro',(select v from prl_config where k='centro'),'vac',vac))
    returning id into nid;
    perform _avisar(jsonb_build_object('mensajes',jsonb_build_array(jsonb_build_object('trabajadores',array[w.id],'tag','cal-'||p_anio,
      'titulo','Calendario laboral '||p_anio,'texto','Revísalo y fírmalo en la app.','url','calendario.html?f='||nid))));
    n := n+1;
  end loop;
  return n;
end $$;

revoke all on function cal_p_lista(uuid,int), cal_p_ver(uuid,int,uuid[]), cal_p_guardar(uuid,int,uuid[],jsonb,jsonb), cal_p_enviar(uuid,int,uuid[]) from public;
grant execute on function cal_p_lista(uuid,int), cal_p_ver(uuid,int,uuid[]), cal_p_guardar(uuid,int,uuid[],jsonb,jsonb), cal_p_enviar(uuid,int,uuid[]) to anon, authenticated;
