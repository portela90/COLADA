-- =====================================================================
-- VARIABLES PARA NÓMINA (ISS) · BOLSA DE HORAS Y PERSONAS FUERA DE LAS VARIABLES — limpieza-cie (21/12/2026)
-- 1. Bolsa de horas: la bolsa positiva se cobra o se compensa con días, nunca las dos cosas.
--    En var_nomina (una fila por mes y persona) se guardan dos claves nuevas:
--      bolsa        = 'cobrar' | 'compensar' | 'repartir'   (sin clave = pendiente)
--      bolsa_cobrar = horas a cobrar, solo con 'repartir' (el resto de la bolsa positiva se compensa)
--    La app resta de la bolsa las horas que se cobran, para que no se puedan compensar después.
-- 2. Personas que no salen en las variables de nómina (p. ej. una ficha de pruebas): prl_config 'nomina_excluir',
--    ids separados por comas. La ficha sigue activa en la app; solo no sale en las variables.
-- No se borra nada de lo que hay.
-- =====================================================================

insert into prl_config(k, v)
  select 'nomina_excluir', coalesce(string_agg(id::text, ',' order by id), '')
  from trabajadores where nombre = 'Prueba Encargado'
on conflict (k) do nothing;

create or replace function public.var_nomina_mes(p_tok uuid, p_mes text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  perform _admin(p_tok);
  if coalesce(p_mes, '') !~ '^\d{4}-\d{2}$' then raise exception 'FALTAN_DATOS'; end if;
  return jsonb_build_object(
    'ds', (select v from prl_config where k = 'nomina_ds'),
    'centro', (select v from prl_config where k = 'nomina_centro'),
    'excluir', coalesce((select to_jsonb(array_remove(string_to_array(v, ','), '')) from prl_config where k = 'nomina_excluir'), '[]'::jsonb),
    'filas', coalesce((select jsonb_agg(jsonb_build_object('trabajador', trabajador, 'datos', datos, 'actualizado', actualizado))
                       from var_nomina where mes = p_mes), '[]'::jsonb));
end $$;

-- guarda los conceptos de una persona en un mes (solo las claves conocidas, textos de hasta 60 letras; la nota hasta 300).
-- bolsa: solo 'cobrar', 'compensar' o 'repartir'; bolsa_cobrar: horas (número ≥ 0), solo con 'repartir'.
-- Si todo queda vacío, se quita la fila.
create or replace function public.var_nomina_guardar(p_tok uuid, p_mes text, p_trab uuid, p_datos jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
declare t trabajadores; d jsonb := '{}'; k text; v text;
begin
  t := _admin(p_tok);
  if coalesce(p_mes, '') !~ '^\d{4}-\d{2}$' or p_trab is null then raise exception 'FALTAN_DATOS'; end if;
  if not exists (select 1 from trabajadores where id = p_trab) then raise exception 'NO_EXISTE'; end if;
  foreach k in array array['resp','turn','cal','abs','fes','otro','otro_txt','km','dietas','reten','nota'] loop
    v := nullif(trim(coalesce(p_datos->>k, '')), '');
    if v is not null then d := d || jsonb_build_object(k, left(v, case when k = 'nota' then 300 else 60 end)); end if;
  end loop;
  v := nullif(trim(coalesce(p_datos->>'bolsa', '')), '');
  if v is not null then
    if v not in ('cobrar', 'compensar', 'repartir') then raise exception 'BOLSA_NO_VALE'; end if;
    d := d || jsonb_build_object('bolsa', v);
    if v = 'repartir' then
      v := replace(trim(coalesce(p_datos->>'bolsa_cobrar', '')), ',', '.');
      if v !~ '^\d{1,4}(\.\d{1,2})?$' then raise exception 'BOLSA_HORAS_NO_VALEN'; end if;
      d := d || jsonb_build_object('bolsa_cobrar', v::numeric);
    end if;
  end if;
  if d = '{}'::jsonb then delete from var_nomina where mes = p_mes and trabajador = p_trab; return; end if;
  insert into var_nomina(mes, trabajador, datos, por, actualizado) values (p_mes, p_trab, d, t.id, now())
  on conflict (mes, trabajador) do update set datos = excluded.datos, por = excluded.por, actualizado = now();
end $$;

-- lo elegido para la bolsa en todos los meses (para restar de la bolsa lo que se cobra)
create or replace function public.var_nomina_bolsas(p_tok uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  perform _admin(p_tok);
  return coalesce((select jsonb_agg(jsonb_build_object('mes', mes, 'trabajador', trabajador, 'bolsa', datos->>'bolsa',
                                                       'bolsa_cobrar', datos->'bolsa_cobrar') order by mes)
                   from var_nomina where datos ? 'bolsa'), '[]'::jsonb);
end $$;

revoke all on function public.var_nomina_bolsas(uuid) from public;
grant execute on function public.var_nomina_bolsas(uuid) to anon, authenticated;
revoke all on function public.var_nomina_mes(uuid, text), public.var_nomina_guardar(uuid, text, uuid, jsonb) from public;
grant execute on function public.var_nomina_mes(uuid, text), public.var_nomina_guardar(uuid, text, uuid, jsonb) to anon, authenticated;
