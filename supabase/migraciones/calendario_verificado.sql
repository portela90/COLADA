-- =====================================================================
-- CALENDARIO LABORAL VERIFICADO — limpieza-cie (17/12/2026)
-- Para que un calendario firmado sirva de prueba si un día hay una reclamación:
--   1) Huella (SHA-256) de lo que se envía y código de comprobación (va en el PDF).
--   2) Firmado = intocable: la base de datos no deja cambiar ni borrar un calendario firmado,
--      ni cambiar lo que se envió. Si hay que cambiarlo, se manda uno nuevo y el anterior se queda.
--   3) Registro de pruebas encadenado: enviado, abierto, firmado, copia descargada… con la hora del
--      servidor, el dispositivo y la conexión (IP). Cada anotación lleva la huella de la anterior:
--      si alguien cambia o quita una del medio, se nota.
--   4) Comprobación pública con el código del PDF (sin entrar en la app).
--   5) Pasos legales del año: consulta al delegado, su informe y la exposición en el tablón.
--   6) Cambio de un calendario ya firmado (p. ej. viene a trabajar un día de vacaciones por una urgencia):
--      se le manda una versión nueva que dice QUÉ cambia respecto al firmado (día a día) y POR QUÉ (motivo obligatorio).
--      El firmado se queda como estaba; la nueva versión se firma igual y lleva el código del anterior.
-- No se borra nada. Tablas y columnas nuevas; se rehacen cal_ver y cal_firmas_datos con más datos.
-- =====================================================================

-- quién llama (IP y dispositivo), de las cabeceras que pasa Supabase
create or replace function _cal_cliente() returns jsonb
language plpgsql stable set search_path = public as $$
declare h json;
begin
  begin h := nullif(current_setting('request.headers', true), '')::json; exception when others then h := null; end;
  return jsonb_build_object(
    'ip', nullif(trim(split_part(coalesce(h->>'cf-connecting-ip', h->>'x-real-ip', h->>'x-forwarded-for', ''), ',', 1)), ''),
    'ua', left(h->>'user-agent', 300));
end $$;

-- fecha y hora en texto fijo (UTC) para las huellas
create or replace function _cal_ts(t timestamptz) returns text
language sql immutable as $$ select to_char(t at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') $$;
create or replace function _cal_sha(t text) returns text
language sql immutable as $$ select encode(sha256(convert_to(coalesce(t, ''), 'UTF8')), 'hex') $$;

-- ---------- 1) huella y código de cada calendario enviado ----------
alter table cal_firma add column if not exists huella text;          -- SHA-256 de datos::text
alter table cal_firma add column if not exists codigo text;          -- código de comprobación (16 letras/números)
alter table cal_firma add column if not exists huella_firma text;    -- SHA-256 de huella|firmado_en|conforme|comentario|SHA-256(firma)
alter table cal_firma add column if not exists firmado_ip text;
alter table cal_firma add column if not exists firmado_ua text;
create unique index if not exists cal_firma_codigo on cal_firma(codigo);

-- ---------- 3) registro de pruebas (solo se añade) ----------
create table if not exists cal_evento (
  id bigserial primary key,
  firma uuid references cal_firma(id),
  anio int,
  que text not null,          -- enviado | sustituido | abierto | firmado | copia | comprobado | consulta | informe | tablon | quitado
  cuando timestamptz not null default clock_timestamp(),
  por uuid references trabajadores(id),
  ip text, ua text,
  detalle jsonb,
  previa text,                -- huella de la anotación anterior
  huella text                 -- SHA-256 de esta anotación (incluye la previa)
);
create index if not exists cal_evento_firma on cal_evento(firma);
create index if not exists cal_evento_anio on cal_evento(anio);
alter table cal_evento enable row level security; revoke all on cal_evento from anon, authenticated;

create or replace function _cal_evento_huella(e cal_evento) returns text
language sql immutable as $$
  select _cal_sha(concat_ws('|', coalesce(e.previa, ''), e.id::text, coalesce(e.firma::text, ''), coalesce(e.anio::text, ''), e.que,
    _cal_ts(e.cuando), coalesce(e.por::text, ''), coalesce(e.ip, ''), coalesce(e.ua, ''), coalesce(e.detalle::text, '')));
$$;
create or replace function _cal_evento_antes() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op <> 'INSERT' then raise exception 'NO_SE_TOCA'; end if;
  perform pg_advisory_xact_lock(hashtext('cal_evento'));
  new.cuando := clock_timestamp();
  select huella into new.previa from cal_evento order by cuando desc, id desc limit 1;
  new.huella := _cal_evento_huella(new);
  return new;
end $$;
drop trigger if exists cal_evento_antes on cal_evento;
create trigger cal_evento_antes before insert or update or delete on cal_evento for each row execute function _cal_evento_antes();

create or replace function _cal_ev(p_firma uuid, p_anio int, p_que text, p_por uuid, p_detalle jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare c jsonb := _cal_cliente();
begin
  insert into cal_evento(firma, anio, que, por, ip, ua, detalle)
  values (p_firma, coalesce(p_anio, (select anio from cal_firma where id = p_firma)), p_que, p_por, c->>'ip', c->>'ua', p_detalle);
end $$;

-- ---------- 2) firmado = intocable ----------
create or replace function _cal_firma_antes() returns trigger
language plpgsql set search_path = public as $$
declare c jsonb;
begin
  if tg_op = 'DELETE' then raise exception 'NO_SE_TOCA'; end if;
  if tg_op = 'INSERT' then
    new.enviado := now();
    new.huella := _cal_sha(new.datos::text);
    new.codigo := upper(substr(md5(gen_random_uuid()::text || clock_timestamp()::text), 1, 16));
    new.firmado_en := null; new.firma := null; new.conforme := null; new.comentario := null;
    new.huella_firma := null; new.firmado_ip := null; new.firmado_ua := null; new.borrado := false;
    return new;
  end if;
  -- UPDATE: lo enviado no cambia nunca
  if new.datos is distinct from old.datos or new.huella is distinct from old.huella or new.codigo is distinct from old.codigo
     or new.anio is distinct from old.anio or new.equipo is distinct from old.equipo or new.trabajador is distinct from old.trabajador
     or new.enviado is distinct from old.enviado or new.enviado_por is distinct from old.enviado_por then
    raise exception 'NO_SE_TOCA';
  end if;
  -- firmado o anulado: ya no se toca nada
  if old.firmado_en is not null then raise exception 'FIRMADO_NO_SE_TOCA'; end if;
  if old.borrado then raise exception 'NO_SE_TOCA'; end if;
  if new.firmado_en is not null then
    if new.borrado then raise exception 'NO_SE_TOCA'; end if;
    c := _cal_cliente();
    new.firmado_en := now();
    new.firmado_ip := c->>'ip'; new.firmado_ua := c->>'ua';
    new.huella_firma := _cal_sha(concat_ws('|', new.huella, _cal_ts(new.firmado_en), new.conforme::text, coalesce(new.comentario, ''), _cal_sha(new.firma)));
  else
    new.firma := null; new.conforme := null; new.comentario := null; new.huella_firma := null; new.firmado_ip := null; new.firmado_ua := null;
  end if;
  return new;
end $$;
drop trigger if exists cal_firma_antes on cal_firma;
create trigger cal_firma_antes before insert or update or delete on cal_firma for each row execute function _cal_firma_antes();

create or replace function _cal_firma_despues() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform _cal_ev(new.id, new.anio, 'enviado', new.enviado_por, jsonb_build_object('trabajador', new.trabajador, 'nombre', new.datos->>'nombre', 'huella', new.huella, 'codigo', new.codigo));
  elsif new.firmado_en is not null and old.firmado_en is null then
    perform _cal_ev(new.id, new.anio, 'firmado', new.trabajador, jsonb_build_object('conforme', new.conforme, 'comentario', new.comentario, 'huella_firma', new.huella_firma));
  elsif new.borrado and not old.borrado then
    perform _cal_ev(new.id, new.anio, 'sustituido', nullif(current_setting('app.quien', true), '')::uuid, jsonb_build_object('motivo', 'Se anula sin firmar (se mandó uno nuevo o se quitó)'));
  end if;
  return null;
end $$;
drop trigger if exists cal_firma_despues on cal_firma;
create trigger cal_firma_despues after insert or update on cal_firma for each row execute function _cal_firma_despues();

-- calendarios que ya estuvieran enviados antes de esto (hoy no hay ninguno): se les pone huella y código
do $$ begin
  alter table cal_firma disable trigger cal_firma_antes;
  update cal_firma set huella = _cal_sha(datos::text) where huella is null;
  update cal_firma set codigo = upper(substr(md5(gen_random_uuid()::text || id::text), 1, 16)) where codigo is null;
  alter table cal_firma enable trigger cal_firma_antes;
end $$;

-- ---------- lo que ve el trabajador (y el jefe): ahora con las pruebas ----------
create or replace function _cal_eventos(p_firma uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('cuando', e.cuando, 'que', e.que, 'quien', w.nombre, 'ip', e.ip, 'ua', e.ua) order by e.cuando, e.id), '[]')
  from cal_evento e left join trabajadores w on w.id = e.por where e.firma = p_firma;
$$;
create or replace function _cal_firma_json(f cal_firma) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', f.id, 'anio', f.anio, 'equipo', f.equipo, 'datos', f.datos, 'enviado', f.enviado, 'firmado_en', f.firmado_en,
    'firma', f.firma, 'conforme', f.conforme, 'comentario', f.comentario, 'codigo', f.codigo, 'huella', f.huella, 'huella_firma', f.huella_firma,
    'firmado_ip', f.firmado_ip, 'firmado_ua', f.firmado_ua, 'enviado_por', (select nombre from trabajadores where id = f.enviado_por),
    'eventos', _cal_eventos(f.id));
$$;

create or replace function public.cal_ver(p_tok uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare t trabajadores; f cal_firma;
begin t:=_yo(p_tok);
  select * into f from cal_firma where id=p_id and not borrado;
  if not found then raise exception 'NO_EXISTE'; end if;
  if f.trabajador<>t.id and t.rol<>'admin' then raise exception 'NO_PERMISO'; end if;
  -- el trabajador lo abre: se apunta (como mucho una vez cada 30 minutos)
  if f.trabajador = t.id and not exists (select 1 from cal_evento where firma = f.id and que = 'abierto' and cuando > now() - interval '30 minutes') then
    perform _cal_ev(f.id, f.anio, 'abierto', t.id, null);
  end if;
  return _cal_firma_json(f) || jsonb_build_object('mio', f.trabajador = t.id);
end $$;

create or replace function public.cal_firmas_datos(p_tok uuid, p_ids uuid[]) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin perform _admin(p_tok);
  return coalesce((select jsonb_agg(_cal_firma_json(f)) from cal_firma f where id=any(p_ids) and not borrado),'[]');
end $$;

-- el trabajador se descarga su copia firmada
create or replace function cal_copia(p_tok uuid, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t trabajadores; f cal_firma;
begin t := _yo(p_tok);
  select * into f from cal_firma where id = p_id and not borrado;
  if not found or f.trabajador <> t.id then return; end if;
  perform _cal_ev(f.id, f.anio, 'copia', t.id, null);
end $$;

-- ---------- 4) comprobar un calendario con el código del PDF (sin sesión) ----------
create or replace function cal_comprobar(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text := upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g')); f cal_firma; nueva cal_firma;
begin
  if length(k) <> 16 then return null; end if;
  select * into f from cal_firma where codigo = k;
  if not found then return null; end if;
  if not exists (select 1 from cal_evento where firma = f.id and que = 'comprobado' and cuando > now() - interval '10 minutes') then
    perform _cal_ev(f.id, f.anio, 'comprobado', null, null);
  end if;
  select * into nueva from cal_firma x where x.trabajador = f.trabajador and x.anio = f.anio and not x.borrado and x.enviado > f.enviado order by x.enviado desc limit 1;
  return jsonb_build_object('codigo', f.codigo, 'anio', f.anio, 'nombre', f.datos->>'nombre', 'enviado', f.enviado, 'anulado', f.borrado,
    'hay_otro_posterior', nueva.id is not null,
    'datos_txt', f.datos::text, 'huella', f.huella,
    'firmado_en', f.firmado_en, 'firmado_txt', case when f.firmado_en is not null then _cal_ts(f.firmado_en) end,
    'conforme', f.conforme, 'comentario', f.comentario, 'firma_huella', case when f.firma is not null then _cal_sha(f.firma) end, 'huella_firma', f.huella_firma,
    'eventos', coalesce((select jsonb_agg(jsonb_build_object('cuando', e.cuando, 'que', e.que) order by e.cuando, e.id) from cal_evento e where e.firma = f.id and e.que <> 'comprobado'), '[]'));
end $$;

-- ¿el registro de pruebas está entero? (nadie ha cambiado ni quitado anotaciones del medio)
create or replace function cal_registro_ok(p_tok uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int; mal bigint; huecos int; ult cal_evento;
begin perform _admin(p_tok);
  select count(*) into n from cal_evento;
  select min(id) into mal from cal_evento e where e.huella is distinct from _cal_evento_huella(e);
  -- cada anotación (menos la primera) apunta a una anterior que existe, y a ninguna apuntan dos
  select count(*) into huecos from cal_evento e where e.previa is not null and not exists (select 1 from cal_evento p where p.huella = e.previa);
  huecos := huecos + (select count(*) from (select previa from cal_evento where previa is not null group by previa having count(*) > 1) x)
                   + greatest((select count(*) from cal_evento where previa is null) - 1, 0);
  select * into ult from cal_evento order by cuando desc, id desc limit 1;
  return jsonb_build_object('anotaciones', n, 'ok', mal is null and huecos = 0, 'cambiada', mal, 'huecos', huecos, 'ultima', ult.huella, 'ultima_en', ult.cuando);
end $$;

-- ---------- 5) pasos legales del año: consulta al delegado, su informe, exposición en el tablón ----------
create table if not exists cal_tramite (
  id uuid primary key default gen_random_uuid(),
  anio int not null,
  paso text not null check (paso in ('consulta','informe','tablon')),
  fecha date not null,
  quien text,                 -- a quién se le mandó / quién informa / dónde se expone
  como text,                  -- cómo se le mandó (WhatsApp, correo, en mano…)
  resultado text check (resultado in ('conforme','observaciones','no_conforme','sin_respuesta')),
  texto text,
  adj_ruta text unique, adj_nombre text, adj_tipo text, adj_tamano int, adj_huella text, adj_subido boolean not null default false,
  por uuid references trabajadores(id),
  creado timestamptz not null default now(),
  borrado boolean not null default false,
  motivo_quitar text
);
create index if not exists cal_tramite_anio on cal_tramite(anio) where not borrado;
alter table cal_tramite enable row level security; revoke all on cal_tramite from anon, authenticated;

create or replace function _cal_tramite_antes() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then raise exception 'NO_SE_TOCA'; end if;
  if old.borrado then raise exception 'NO_SE_TOCA'; end if;
  if (to_jsonb(new) - 'adj_subido' - 'borrado' - 'motivo_quitar') is distinct from (to_jsonb(old) - 'adj_subido' - 'borrado' - 'motivo_quitar')
     or (old.adj_subido and not new.adj_subido) then raise exception 'NO_SE_TOCA'; end if;
  return new;
end $$;
drop trigger if exists cal_tramite_antes on cal_tramite;
create trigger cal_tramite_antes before update or delete on cal_tramite for each row execute function _cal_tramite_antes();

-- los archivos de los pasos también se pueden subir al almacén «docs» (solo a una ruta reservada hace menos de 30 minutos)
create or replace function _doc_reservado(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from enc_adjunto where ruta = p_name and not subida and creado > now() - interval '30 minutes')
      or exists(select 1 from cal_tramite where adj_ruta = p_name and not adj_subido and not borrado and creado > now() - interval '30 minutes');
$$;

create or replace function cal_tramites(p_tok uuid, p_anio int) returns jsonb
language plpgsql security definer set search_path = public as $$
begin perform _admin(p_tok);
  return jsonb_build_object(
    'pasos', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'paso', x.paso, 'fecha', x.fecha, 'quien', x.quien, 'como', x.como, 'resultado', x.resultado, 'texto', x.texto,
        'adjunto', case when x.adj_subido then jsonb_build_object('nombre', x.adj_nombre, 'tipo', x.adj_tipo, 'tamano', x.adj_tamano, 'huella', x.adj_huella) end,
        'creado', x.creado, 'por', w.nombre) order by x.fecha, x.creado)
      from cal_tramite x left join trabajadores w on w.id = x.por where x.anio = p_anio and not x.borrado), '[]'),
    'empresa', (select v from prl_config where k = 'empresa'), 'centro', (select v from prl_config where k = 'centro'));
end $$;

create or replace function cal_tramite_guardar(p_tok uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t trabajadores; x cal_tramite; ext text; tipo text := nullif(p->>'adj_tipo', ''); tam int := nullif(p->>'adj_tamano', '')::int;
begin t := _admin(p_tok);
  if p->>'paso' not in ('consulta','informe','tablon') or nullif(p->>'fecha', '') is null then raise exception 'FALTAN_DATOS'; end if;
  if (p->>'fecha')::date > current_date + 1 then raise exception 'FECHA_FUTURA'; end if;
  if p->>'paso' = 'informe' and coalesce(p->>'resultado', '') not in ('conforme','observaciones','no_conforme','sin_respuesta') then raise exception 'FALTAN_DATOS'; end if;
  if tipo is not null then
    ext := case tipo when 'application/pdf' then 'pdf' when 'image/jpeg' then 'jpg' when 'image/png' then 'png'
      when 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' then 'xlsx'
      when 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' then 'docx' end;
    if ext is null then raise exception 'TIPO_ARCHIVO'; end if;
    if coalesce(tam, 0) <= 0 or tam > 10485760 then raise exception 'ARCHIVO_GRANDE'; end if;
  end if;
  insert into cal_tramite(anio, paso, fecha, quien, como, resultado, texto, adj_ruta, adj_nombre, adj_tipo, adj_tamano, adj_huella, por)
  values ((p->>'anio')::int, p->>'paso', (p->>'fecha')::date, left(nullif(trim(p->>'quien'), ''), 120), left(nullif(trim(p->>'como'), ''), 120),
    case when p->>'paso' = 'informe' then p->>'resultado' end, left(nullif(trim(p->>'texto'), ''), 4000),
    case when ext is not null then 'cal/' || gen_random_uuid()::text || '.' || ext end,
    case when ext is not null then left(coalesce(nullif(trim(p->>'adj_nombre'), ''), 'documento.' || ext), 120) end,
    tipo, tam, case when ext is not null and p->>'adj_huella' ~ '^[0-9a-f]{64}$' then p->>'adj_huella' end, t.id)
  returning * into x;
  perform _cal_ev(null, x.anio, x.paso, t.id, jsonb_build_object('id', x.id, 'fecha', x.fecha, 'quien', x.quien, 'como', x.como, 'resultado', x.resultado,
    'texto', x.texto, 'archivo', x.adj_nombre, 'archivo_huella', x.adj_huella));
  return jsonb_build_object('id', x.id, 'ruta', x.adj_ruta);
end $$;

create or replace function cal_tramite_confirmar(p_tok uuid, p_id uuid) returns void
language plpgsql security definer set search_path = public, storage as $$
declare x cal_tramite;
begin perform _admin(p_tok);
  select * into x from cal_tramite where id = p_id and adj_ruta is not null and not adj_subido and not borrado;
  if not found then raise exception 'NO_EXISTE'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'docs' and name = x.adj_ruta) then raise exception 'ARCHIVO_NO_SUBIDO'; end if;
  update cal_tramite set adj_subido = true where id = p_id;
end $$;

create or replace function cal_tramite_abrir(p_tok uuid, p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare x cal_tramite;
begin perform _admin(p_tok);
  select * into x from cal_tramite where id = p_id and adj_subido and not borrado;
  if not found then raise exception 'NO_EXISTE'; end if;
  perform _fotos_permitir(array[x.adj_ruta]);
  return x.adj_ruta;
end $$;

-- quitar un paso apuntado por error: no se borra, queda marcado con el motivo y se apunta en el registro
create or replace function cal_tramite_quitar(p_tok uuid, p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare t trabajadores; x cal_tramite;
begin t := _admin(p_tok);
  if coalesce(trim(p_motivo), '') = '' then raise exception 'FALTA_MOTIVO'; end if;
  update cal_tramite set borrado = true, motivo_quitar = left(trim(p_motivo), 300) where id = p_id and not borrado returning * into x;
  if not found then raise exception 'NO_EXISTE'; end if;
  perform _cal_ev(null, x.anio, 'quitado', t.id, jsonb_build_object('id', x.id, 'paso', x.paso, 'motivo', x.motivo_quitar));
end $$;

-- ---------- 6) cambio de un calendario ya firmado ----------
-- cómo queda un día en un calendario enviado: «Vacaciones», «Trabaja 7,5 h», «Festivo», «Cierre de fábrica», «Puente» o «Libra»
create or replace function _cal_dia_txt(d jsonb, f date) returns text
language sql immutable set search_path = public as $$
  select case when exists(select 1 from jsonb_array_elements(coalesce(d->'vac', '[]')) v where f between (v->>'desde')::date and (v->>'hasta')::date) then 'Vacaciones'
    else coalesce((select case x->>'tipo'
        when 'trabaja' then 'Trabaja ' || replace(rtrim(rtrim(to_char(coalesce((x->>'horas')::numeric, 0), 'FM9990.99'), '0'), '.'), '.', ',') || ' h'
        when 'festivo' then 'Festivo' when 'cierre' then 'Cierre de fábrica' when 'puente' then 'Puente' else x->>'tipo' end
      from jsonb_array_elements(coalesce(d->'dias', '[]')) x where (x->>'fecha')::date = f limit 1), 'Libra') end $$;

-- enviar el calendario de cada persona (igual que antes) y, si ya había uno FIRMADO de ese año, decir qué cambia y por qué
drop function if exists public.cal_p_enviar(uuid, integer, uuid[]);
create or replace function public.cal_p_enviar(p_tok uuid, p_anio integer, p_trab uuid[], p_motivo text default null) returns integer
language plpgsql security definer set search_path to 'public' as $function$
declare t trabajadores; w trabajadores; n int := 0; d0 date := make_date(p_anio,1,1); d1 date := make_date(p_anio,12,31); nid uuid; vac jsonb; tot numeric; deb numeric; rec numeric;
        nd jsonb; prev cal_firma; m text := left(nullif(trim(coalesce(p_motivo, '')), ''), 500);
begin t:=_admin(p_tok);
  for w in select * from trabajadores where id=any(p_trab) and activo loop
    if not exists (select 1 from cal_pdia where trabajador=w.id and fecha between d0 and d1) then continue; end if;
    vac := coalesce((select jsonb_agg(jsonb_build_object('desde',greatest(desde,d0),'hasta',least(hasta,d1),'nota',nota) order by desde)
             from cal_vac where trabajador=w.id and not borrado and hasta>=d0 and desde<=d1),'[]');
    tot := _cal_horas(w.id, p_anio); deb := _cal_debe(w.id, p_anio); rec := _cal_recup(w.id, p_anio);
    nd := jsonb_build_object(
      'modo','persona','anio',p_anio,'equipo','Persona','nombre',w.nombre,'horario',w.horario,'horas',tot,
      'debe',deb,'recup',rec,'bolsa',case when deb is null then null else deb - tot - rec end,
      'dias',coalesce((select jsonb_agg(jsonb_build_object('fecha',fecha,'tipo',tipo,'horas',horas,'nombre',nombre) order by fecha)
                 from cal_pdia where trabajador=w.id and fecha between d0 and d1),'[]'),
      'empresa',(select v from prl_config where k='empresa'),'centro',(select v from prl_config where k='centro'),'vac',vac);
    -- ¿ya firmó un calendario de este año? Entonces esto es un cambio: motivo obligatorio y lista de días que cambian
    select * into prev from cal_firma where trabajador=w.id and anio=p_anio and firmado_en is not null and not borrado order by firmado_en desc limit 1;
    if found then
      if m is null then raise exception 'FALTA_MOTIVO_CAMBIO'; end if;
      nd := nd || jsonb_build_object('cambia', jsonb_build_object('id', prev.id, 'codigo', prev.codigo, 'firmado_en', prev.firmado_en, 'horas', prev.datos->'horas'),
        'motivo', m,
        'cambios', coalesce((select jsonb_agg(jsonb_build_object('fecha', f, 'antes', a, 'ahora', b) order by f)
                     from (select g::date f, _cal_dia_txt(prev.datos, g::date) a, _cal_dia_txt(nd, g::date) b from generate_series(d0, d1, interval '1 day') g) x
                     where a is distinct from b), '[]'));
    end if;
    update cal_firma set borrado=true where trabajador=w.id and anio=p_anio and firmado_en is null and not borrado;
    insert into cal_firma(anio,equipo,trabajador,enviado_por,datos) values (p_anio,'Persona',w.id,t.id,nd) returning id into nid;
    perform _avisar(jsonb_build_object('mensajes',jsonb_build_array(jsonb_build_object('trabajadores',array[w.id],'tag','cal-'||p_anio,
      'titulo',case when nd ? 'cambia' then 'Cambio en tu calendario '||p_anio else 'Calendario laboral '||p_anio end,
      'texto',case when nd ? 'cambia' then 'Mira qué cambia y fírmalo en la app.' else 'Revísalo y fírmalo en la app.' end,'url','calendario.html?f='||nid))));
    n := n+1;
  end loop;
  return n;
end $function$;

-- ---------- permisos ----------
revoke all on function _cal_cliente(), _cal_ev(uuid,int,text,uuid,jsonb), _cal_eventos(uuid), _cal_firma_json(cal_firma),
  _cal_evento_antes(), _cal_firma_antes(), _cal_firma_despues(), _cal_tramite_antes() from public, anon, authenticated;
revoke all on function _cal_dia_txt(jsonb,date) from public, anon, authenticated;
revoke all on function public.cal_p_enviar(uuid,integer,uuid[],text) from public;
grant execute on function public.cal_p_enviar(uuid,integer,uuid[],text) to anon, authenticated;
revoke all on function cal_copia(uuid,uuid), cal_comprobar(text), cal_registro_ok(uuid), cal_tramites(uuid,int), cal_tramite_guardar(uuid,jsonb),
  cal_tramite_confirmar(uuid,uuid), cal_tramite_abrir(uuid,uuid), cal_tramite_quitar(uuid,uuid,text) from public;
grant execute on function cal_copia(uuid,uuid), cal_comprobar(text), cal_registro_ok(uuid), cal_tramites(uuid,int), cal_tramite_guardar(uuid,jsonb),
  cal_tramite_confirmar(uuid,uuid), cal_tramite_abrir(uuid,uuid), cal_tramite_quitar(uuid,uuid,text) to anon, authenticated;
