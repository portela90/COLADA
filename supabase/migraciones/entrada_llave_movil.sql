-- APLICADO el 29/12/2026 · limpieza-cie. Añade la entrada con «llave del móvil + PIN». No cambia la entrada antigua.
begin;

create table public.moviles_acceso (
  id uuid primary key default gen_random_uuid(),
  trabajador uuid not null references public.trabajadores(id) on delete cascade,
  llave_hash text not null,          -- huella de la llave; la llave solo la tiene el móvil
  fallos integer not null default 0,
  bloqueado timestamptz,
  baja timestamptz,
  creado timestamptz not null default now(),
  ultimo timestamptz
);
create index on public.moviles_acceso(trabajador);

create table public.movil_codigos (  -- códigos de un solo uso para dar de alta un móvil
  codigo_hash text primary key,
  trabajador uuid not null references public.trabajadores(id) on delete cascade,
  hasta timestamptz not null,
  fallos integer not null default 0
);
create index on public.movil_codigos(trabajador);

alter table public.moviles_acceso enable row level security;
alter table public.movil_codigos enable row level security;
revoke all on public.moviles_acceso, public.movil_codigos from anon, authenticated;

create function public._huella(p text) returns text
language sql immutable set search_path to ''
as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;

create function public._codigo_limpio(p text) returns text
language sql immutable set search_path to ''
as $$ select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')) $$;

-- Crea la llave de un móvil. Es la única vez que la llave sale de la base de datos.
create function public._movil_nuevo(p_trab uuid) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions'
as $$
declare k text := encode(gen_random_bytes(32), 'hex'); m uuid;
begin
  insert into moviles_acceso(trabajador, llave_hash) values (p_trab, _huella(k)) returning id into m;
  return jsonb_build_object('movil', m, 'llave', k);
end $$;

create function public._sesion_nueva(t trabajadores) returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare tok uuid;
begin
  insert into sesiones(trabajador) values (t.id) returning token into tok;
  return jsonb_build_object('token', tok, 'yo', jsonb_build_object('id', t.id, 'nombre', t.nombre, 'rol', t.rol, 'equipos', t.equipos, 'encargado', _es_enc(t)));
end $$;

-- Quien ya tiene la sesión abierta apunta su móvil sin hacer nada.
create function public.movil_apuntar(p_tok uuid) returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare t trabajadores;
begin
  t := _yo(p_tok);
  return _movil_nuevo(t.id) || jsonb_build_object('nombre', t.nombre);
end $$;

-- Entrada diaria: llave del móvil + PIN. 5 fallos bloquean SOLO ese móvil.
create function public.movil_entrar(p_movil uuid, p_llave text, p_pin text) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions'
as $$
declare m moviles_acceso; t trabajadores;
begin
  select * into m from moviles_acceso where id = p_movil and baja is null for update;
  if not found or p_llave is null or m.llave_hash is distinct from _huella(p_llave) then return jsonb_build_object('error', 'MOVIL'); end if;
  if m.bloqueado is not null then return jsonb_build_object('error', 'MOVIL_BLOQUEADO'); end if;
  select * into t from trabajadores where id = m.trabajador and activo;
  if not found then return jsonb_build_object('error', 'NO_EXISTE'); end if;
  if t.pin is null then return jsonb_build_object('error', 'FALTA_ALTA'); end if;
  if p_pin is null or p_pin !~ '^[0-9]{4,8}$' then return jsonb_build_object('error', 'PIN_FORMATO'); end if;
  if t.pin is distinct from crypt(p_pin, t.pin) then
    update moviles_acceso set fallos = fallos + 1, bloqueado = case when fallos + 1 >= 5 then now() end where id = m.id;
    return jsonb_build_object('error', case when m.fallos + 1 >= 5 then 'MOVIL_BLOQUEADO' else 'PIN_MAL' end);
  end if;
  update moviles_acceso set fallos = 0, ultimo = now() where id = m.id;
  return _sesion_nueva(t);
end $$;

-- El administrador da un código para un móvil. p_quitar = true: móvil perdido o PIN olvidado
-- (apaga todos sus móviles, cierra sus sesiones y borra su PIN).
create function public.movil_codigo(p_tok uuid, p_trab uuid, p_quitar boolean default false) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions'
as $$
declare a trabajadores; x trabajadores; b bytea := gen_random_bytes(10); cod text := '';
  letras constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- 32, sin I, O, 0 ni 1
begin
  a := _admin(p_tok);
  select * into x from trabajadores where id = p_trab and activo;
  if not found then raise exception 'NO_EXISTE'; end if;
  if p_quitar and x.id = a.id then raise exception 'NO_A_TI_MISMO'; end if;
  for i in 0..9 loop cod := cod || substr(letras, get_byte(b, i) % 32 + 1, 1); end loop;
  delete from movil_codigos where trabajador = x.id;
  insert into movil_codigos(codigo_hash, trabajador, hasta) values (_huella(cod), x.id, now() + interval '7 days');
  if p_quitar then
    update moviles_acceso set baja = now() where trabajador = x.id and baja is null;
    update sesiones set expira = now() where trabajador = x.id and expira > now();
    update trabajadores set pin = null, fallos = 0, bloqueo_hasta = null, alta_cod = null, alta_hasta = null where id = x.id;
  end if;
  return jsonb_build_object('codigo', substr(cod, 1, 5) || '-' || substr(cod, 6), 'nombre', x.nombre, 'hasta', now() + interval '7 days');
end $$;

-- Para que la app sepa si pedir el PIN de siempre o uno nuevo (repetido dos veces).
create function public.movil_codigo_ver(p_codigo text) returns jsonb
language sql stable security definer set search_path to 'public'
as $$
  select coalesce((select jsonb_build_object('nombre', t.nombre, 'tiene_pin', t.pin is not null)
    from movil_codigos c join trabajadores t on t.id = c.trabajador and t.activo
    where c.codigo_hash = _huella(_codigo_limpio(p_codigo)) and c.hasta > now()), jsonb_build_object('error', 'CODIGO_MAL'))
$$;

create function public.movil_alta(p_codigo text, p_pin text) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions'
as $$
declare c movil_codigos; t trabajadores;
begin
  select * into c from movil_codigos where codigo_hash = _huella(_codigo_limpio(p_codigo)) and hasta > now() for update;
  if not found then return jsonb_build_object('error', 'CODIGO_MAL'); end if;
  select * into t from trabajadores where id = c.trabajador and activo for update;
  if not found then return jsonb_build_object('error', 'NO_EXISTE'); end if;
  if p_pin is null or p_pin !~ '^[0-9]{4,8}$' then return jsonb_build_object('error', 'PIN_FORMATO'); end if;
  if t.pin is null then
    update trabajadores set pin = crypt(p_pin, gen_salt('bf')), fallos = 0, bloqueo_hasta = null, alta_cod = null, alta_hasta = null where id = t.id;
  elsif t.pin is distinct from crypt(p_pin, t.pin) then
    if c.fallos + 1 >= 5 then delete from movil_codigos where codigo_hash = c.codigo_hash;
    else update movil_codigos set fallos = fallos + 1 where codigo_hash = c.codigo_hash; end if;
    return jsonb_build_object('error', 'PIN_MAL');
  end if;
  delete from movil_codigos where codigo_hash = c.codigo_hash;
  return _sesion_nueva(t) || _movil_nuevo(t.id);
end $$;

-- Las internas no se pueden llamar desde fuera
revoke execute on function public._huella(text), public._codigo_limpio(text), public._movil_nuevo(uuid), public._sesion_nueva(trabajadores) from public, anon, authenticated;
revoke execute on function public.movil_apuntar(uuid), public.movil_entrar(uuid, text, text), public.movil_codigo(uuid, uuid, boolean), public.movil_codigo_ver(text), public.movil_alta(text, text) from public;
grant execute on function public.movil_apuntar(uuid), public.movil_entrar(uuid, text, text), public.movil_codigo(uuid, uuid, boolean), public.movil_codigo_ver(text), public.movil_alta(text, text) to anon, authenticated;

commit;
