-- Limpieza CIE (limpieza-cie): bolsa de horas en el calendario por persona.
-- Horas de convenio al año (jornada completa) - horas del calendario - horas recuperadas = bolsa de horas.
-- A cada trabajador le toca la parte de su jornada (16 h de 35 → 16/35 del convenio), salvo que se ponga a mano.
-- No se borra nada: tablas y funciones nuevas, y se rehacen cal_p_lista y cal_p_enviar añadiendo la bolsa.

create table if not exists cal_convenio (
  anio int primary key,
  horas numeric(7,2) not null check (horas > 0 and horas <= 3000),
  cambiado timestamptz not null default now()
);
create table if not exists cal_pconv (          -- horas de convenio puestas a mano para un trabajador
  trabajador uuid not null references trabajadores(id),
  anio int not null,
  horas numeric(7,2) not null check (horas >= 0 and horas <= 3000),
  primary key (trabajador, anio)
);
create table if not exists cal_brec (           -- horas recuperadas (bajan la bolsa)
  id uuid primary key default gen_random_uuid(),
  trabajador uuid not null references trabajadores(id),
  anio int not null,
  fecha date not null,
  horas numeric(5,2) not null check (horas > 0 and horas <= 24),
  nota text,
  por uuid references trabajadores(id),
  creado timestamptz not null default now(),
  borrado boolean not null default false
);
alter table cal_convenio enable row level security; revoke all on cal_convenio from anon, authenticated;
alter table cal_pconv enable row level security;    revoke all on cal_pconv from anon, authenticated;
alter table cal_brec enable row level security;     revoke all on cal_brec from anon, authenticated;

-- horas que le tocan a un trabajador en el año (null si no hay convenio puesto)
create or replace function _cal_debe(p_trab uuid, p_anio int) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select horas from cal_pconv where trabajador = p_trab and anio = p_anio),
    (select round(c.horas * least(coalesce(case when w.horas_contrato::text ~ '^\s*\d+([.,]\d+)?\s*$' then replace(trim(w.horas_contrato::text), ',', '.')::numeric end, 35), 35) / 35, 2)
       from cal_convenio c, trabajadores w where c.anio = p_anio and w.id = p_trab));
$$;
-- horas del calendario de un trabajador en el año (sin los días de vacaciones)
create or replace function _cal_horas(p_trab uuid, p_anio int) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(p.horas), 0) from cal_pdia p
   where p.trabajador = p_trab and p.tipo = 'trabaja' and p.fecha between make_date(p_anio,1,1) and make_date(p_anio,12,31)
     and not exists (select 1 from cal_vac v where v.trabajador = p_trab and not v.borrado and p.fecha between v.desde and v.hasta);
$$;
create or replace function _cal_recup(p_trab uuid, p_anio int) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(horas), 0) from cal_brec where trabajador = p_trab and anio = p_anio and not borrado;
$$;

-- lista del año, ahora con el convenio y la bolsa de cada uno
create or replace function cal_p_lista(p_tok uuid, p_anio int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d0 date := make_date(p_anio,1,1); d1 date := make_date(p_anio,12,31);
begin perform _admin(p_tok);
  return jsonb_build_object(
    'convenio', (select horas from cal_convenio where anio = p_anio),
    'trabajadores', coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'nombre',w.nombre,'equipos',w.equipos,'horario',w.horario,'horas_contrato',w.horas_contrato,
        'debe',_cal_debe(w.id,p_anio),'debe_propio',(select horas from cal_pconv where trabajador=w.id and anio=p_anio),'recup',_cal_recup(w.id,p_anio)) order by w.nombre)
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

-- horas recuperadas de unas personas en el año (para el editor)
create or replace function cal_rec_ver(p_tok uuid, p_anio int, p_trab uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
begin perform _admin(p_tok);
  return coalesce((select jsonb_agg(jsonb_build_object('id',id,'trabajador',trabajador,'fecha',fecha,'horas',horas,'nota',nota) order by fecha, creado)
    from cal_brec where trabajador = any(p_trab) and anio = p_anio and not borrado),'[]');
end $$;

create or replace function cal_conv_guardar(p_tok uuid, p_anio int, p_horas numeric) returns void
language plpgsql security definer set search_path = public as $$
begin perform _admin(p_tok);
  if p_horas is null then delete from cal_convenio where anio = p_anio; return; end if;
  if p_horas <= 0 or p_horas > 3000 then raise exception 'HORAS_MAL'; end if;
  insert into cal_convenio(anio, horas) values (p_anio, p_horas)
    on conflict (anio) do update set horas = excluded.horas, cambiado = now();
end $$;

create or replace function cal_pconv_guardar(p_tok uuid, p_trab uuid, p_anio int, p_horas numeric) returns void
language plpgsql security definer set search_path = public as $$
begin perform _admin(p_tok);
  if p_horas is null then delete from cal_pconv where trabajador = p_trab and anio = p_anio; return; end if;
  if p_horas < 0 or p_horas > 3000 then raise exception 'HORAS_MAL'; end if;
  insert into cal_pconv(trabajador, anio, horas) values (p_trab, p_anio, p_horas)
    on conflict (trabajador, anio) do update set horas = excluded.horas;
end $$;

create or replace function cal_rec_guardar(p_tok uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t trabajadores; r cal_brec;
begin t := _admin(p_tok);
  if coalesce((p->>'horas')::numeric, 0) <= 0 or (p->>'horas')::numeric > 24 then raise exception 'HORAS_MAL'; end if;
  if nullif(p->>'id','') is not null then
    update cal_brec set fecha=(p->>'fecha')::date, horas=(p->>'horas')::numeric, nota=nullif(trim(p->>'nota'),'')
      where id=(p->>'id')::uuid and not borrado returning * into r;
  else
    insert into cal_brec(trabajador, anio, fecha, horas, nota, por)
      values ((p->>'trabajador')::uuid, (p->>'anio')::int, (p->>'fecha')::date, (p->>'horas')::numeric, nullif(trim(p->>'nota'),''), t.id) returning * into r;
  end if;
  return to_jsonb(r);
end $$;

create or replace function cal_rec_borrar(p_tok uuid, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin perform _admin(p_tok); update cal_brec set borrado = true where id = p_id; end $$;

-- enviar a firmar: lo que firma el trabajador lleva también su convenio y su bolsa de horas
create or replace function cal_p_enviar(p_tok uuid, p_anio int, p_trab uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare t trabajadores; w trabajadores; n int := 0; d0 date := make_date(p_anio,1,1); d1 date := make_date(p_anio,12,31); nid uuid; vac jsonb; tot numeric; deb numeric; rec numeric;
begin t:=_admin(p_tok);
  for w in select * from trabajadores where id=any(p_trab) and activo loop
    if not exists (select 1 from cal_pdia where trabajador=w.id and fecha between d0 and d1) then continue; end if;
    vac := coalesce((select jsonb_agg(jsonb_build_object('desde',greatest(desde,d0),'hasta',least(hasta,d1),'nota',nota) order by desde)
             from cal_vac where trabajador=w.id and not borrado and hasta>=d0 and desde<=d1),'[]');
    tot := _cal_horas(w.id, p_anio); deb := _cal_debe(w.id, p_anio); rec := _cal_recup(w.id, p_anio);
    update cal_firma set borrado=true where trabajador=w.id and anio=p_anio and firmado_en is null and not borrado;
    insert into cal_firma(anio,equipo,trabajador,enviado_por,datos) values (p_anio,'Persona',w.id,t.id,jsonb_build_object(
      'modo','persona','anio',p_anio,'equipo','Persona','nombre',w.nombre,'horario',w.horario,'horas',tot,
      'debe',deb,'recup',rec,'bolsa',case when deb is null then null else deb - tot - rec end,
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

revoke all on function _cal_debe(uuid,int), _cal_horas(uuid,int), _cal_recup(uuid,int), cal_rec_ver(uuid,int,uuid[]), cal_conv_guardar(uuid,int,numeric),
  cal_pconv_guardar(uuid,uuid,int,numeric), cal_rec_guardar(uuid,jsonb), cal_rec_borrar(uuid,uuid) from public;
grant execute on function cal_rec_ver(uuid,int,uuid[]), cal_conv_guardar(uuid,int,numeric), cal_pconv_guardar(uuid,uuid,int,numeric),
  cal_rec_guardar(uuid,jsonb), cal_rec_borrar(uuid,uuid) to anon, authenticated;

-- convenio de limpieza de 2027 (jornada completa), del calendario de limpieza diaria de la empresa
insert into cal_convenio(anio, horas) values (2027, 1592) on conflict (anio) do nothing;
