-- Limpieza CIE (limpieza-cie): adjuntar documentos (PDF, fotos, Excel, Word) a las instrucciones para el encargado.
-- Los archivos van a un almacén privado nuevo («docs»). Solo se puede subir a una ruta que antes ha reservado el jefe,
-- y solo se puede abrir un archivo después de pedir permiso con la sesión (jefe o encargado). Nada se borra de verdad:
-- «Quitar» solo lo marca como quitado.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('docs', 'docs', false, 10485760, array[
  'application/pdf','image/jpeg','image/png',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

create table if not exists enc_adjunto (
  id uuid primary key default gen_random_uuid(),
  traspaso uuid not null references enc_traspaso(id),
  nombre text not null,
  tipo text not null,
  tamano int,
  ruta text not null unique,
  subida boolean not null default false,
  por uuid references trabajadores(id),
  creado timestamptz not null default now(),
  borrado boolean not null default false
);
alter table enc_adjunto enable row level security;   -- sin políticas: solo se entra por las funciones de abajo
revoke all on enc_adjunto from anon, authenticated;

-- ¿esta ruta está reservada y sin subir todavía? (para dejar subir el archivo)
create or replace function _doc_reservado(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from enc_adjunto where ruta = p_name and not subida and creado > now() - interval '30 minutes');
$$;

drop policy if exists "docs: subir solo rutas reservadas" on storage.objects;
create policy "docs: subir solo rutas reservadas" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'docs' and _doc_reservado(name));
drop policy if exists "docs: leer con permiso" on storage.objects;
create policy "docs: leer con permiso" on storage.objects for select to anon, authenticated
  using (bucket_id = 'docs' and _foto_visible(name));

-- 1) el jefe reserva sitio para un archivo de unas instrucciones
create or replace function enc_adjunto_reservar(p_tok uuid, p_traspaso uuid, p_nombre text, p_tipo text, p_tamano int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t trabajadores; nid uuid; r text; ext text;
begin t := _admin(p_tok);
  if not exists (select 1 from enc_traspaso where id = p_traspaso and not borrado) then raise exception 'NO_EXISTE'; end if;
  ext := case p_tipo when 'application/pdf' then 'pdf' when 'image/jpeg' then 'jpg' when 'image/png' then 'png'
    when 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' then 'xlsx'
    when 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' then 'docx' end;
  if ext is null then raise exception 'TIPO_ARCHIVO'; end if;
  if coalesce(p_tamano, 0) <= 0 or p_tamano > 10485760 then raise exception 'ARCHIVO_GRANDE'; end if;
  r := 'enc/' || gen_random_uuid()::text || '.' || ext;
  insert into enc_adjunto (traspaso, nombre, tipo, tamano, ruta, por)
    values (p_traspaso, left(coalesce(nullif(trim(p_nombre), ''), 'documento.' || ext), 120), p_tipo, p_tamano, r, t.id)
    returning id into nid;
  return jsonb_build_object('id', nid, 'ruta', r);
end $$;

-- 2) después de subirlo, se confirma (comprueba que el archivo está de verdad en el almacén)
create or replace function enc_adjunto_confirmar(p_tok uuid, p_id uuid) returns void
language plpgsql security definer set search_path = public, storage as $$
declare a enc_adjunto;
begin perform _admin(p_tok);
  select * into a from enc_adjunto where id = p_id and not subida;
  if not found then raise exception 'NO_EXISTE'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'docs' and name = a.ruta) then raise exception 'ARCHIVO_NO_SUBIDO'; end if;
  update enc_adjunto set subida = true where id = p_id;
end $$;

-- 3) abrir un archivo: jefe o encargado; da permiso unos minutos para sacar el enlace
create or replace function enc_adjunto_abrir(p_tok uuid, p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare a enc_adjunto;
begin perform _gestor(p_tok);
  select * into a from enc_adjunto where id = p_id and subida and not borrado;
  if not found then raise exception 'NO_EXISTE'; end if;
  perform _fotos_permitir(array[a.ruta]);
  return a.ruta;
end $$;

-- 4) quitar un archivo (solo se marca; el archivo se queda guardado)
create or replace function enc_adjunto_borrar(p_tok uuid, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin perform _admin(p_tok); update enc_adjunto set borrado = true where id = p_id; end $$;

-- 5) la lista de instrucciones lleva sus archivos
create or replace function enc_traspasos(p_tok uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin perform _gestor(p_tok);
  return coalesce((select jsonb_agg(to_jsonb(x) || jsonb_build_object(
      'leido_por_n', (select nombre from trabajadores where id = x.leido_por),
      'adjuntos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'nombre', a.nombre, 'tipo', a.tipo, 'tamano', a.tamano) order by a.creado)
                   from enc_adjunto a where a.traspaso = x.id and a.subida and not a.borrado), '[]'))
    order by x.desde desc, x.creado desc)
    from enc_traspaso x where not x.borrado and x.hasta >= _hoy() - 60), '[]');
end $$;

revoke all on function _doc_reservado(text), enc_adjunto_reservar(uuid,uuid,text,text,int), enc_adjunto_confirmar(uuid,uuid),
  enc_adjunto_abrir(uuid,uuid), enc_adjunto_borrar(uuid,uuid) from public;
grant execute on function _doc_reservado(text) to anon, authenticated;
grant execute on function enc_adjunto_reservar(uuid,uuid,text,text,int), enc_adjunto_confirmar(uuid,uuid),
  enc_adjunto_abrir(uuid,uuid), enc_adjunto_borrar(uuid,uuid) to anon, authenticated;
