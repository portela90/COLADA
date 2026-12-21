-- =====================================================================
-- VARIABLES PARA NÓMINA (ISS) — limpieza-cie (21/12/2026)
-- Lo que pide quien mete las variables en ISS cada mes: además de las horas (que ya calcula la app),
-- los pluses y otros conceptos de cada persona en cada mes (responsabilidad, turnicidad, calidad,
-- absentismo, festivo, otro, kilómetros, dietas y retén), y el DS y el centro en la cabecera de los informes.
-- Tabla nueva var_nomina (una fila por mes y persona). No se toca ni se borra nada de lo que hay.
-- =====================================================================

create table if not exists var_nomina (
  mes text not null check (mes ~ '^\d{4}-\d{2}$'),
  trabajador uuid not null references trabajadores(id),
  datos jsonb not null default '{}',     -- {resp, turn, cal, abs, fes, otro, otro_txt, km, dietas, reten, nota}: textos cortos
  por uuid references trabajadores(id),
  actualizado timestamptz not null default now(),
  primary key (mes, trabajador)
);
alter table var_nomina enable row level security;
revoke all on var_nomina from anon, authenticated;

-- DS y centro para la cabecera de los informes de nómina (el «centro» de prl_config es el del toolbox y no se toca)
insert into prl_config(k, v) values ('nomina_ds', '0184786110'), ('nomina_centro', 'INYECTAMETAL, S.A.')
  on conflict (k) do update set v = excluded.v;

create or replace function public.var_nomina_mes(p_tok uuid, p_mes text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  perform _admin(p_tok);
  if coalesce(p_mes, '') !~ '^\d{4}-\d{2}$' then raise exception 'FALTAN_DATOS'; end if;
  return jsonb_build_object(
    'ds', (select v from prl_config where k = 'nomina_ds'),
    'centro', (select v from prl_config where k = 'nomina_centro'),
    'filas', coalesce((select jsonb_agg(jsonb_build_object('trabajador', trabajador, 'datos', datos, 'actualizado', actualizado))
                       from var_nomina where mes = p_mes), '[]'::jsonb));
end $$;

-- guarda los conceptos de una persona en un mes (solo las claves conocidas, textos de hasta 60 letras; la nota hasta 300).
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
  if d = '{}'::jsonb then delete from var_nomina where mes = p_mes and trabajador = p_trab; return; end if;
  insert into var_nomina(mes, trabajador, datos, por, actualizado) values (p_mes, p_trab, d, t.id, now())
  on conflict (mes, trabajador) do update set datos = excluded.datos, por = excluded.por, actualizado = now();
end $$;

revoke all on function public.var_nomina_mes(uuid, text), public.var_nomina_guardar(uuid, text, uuid, jsonb) from public;
grant execute on function public.var_nomina_mes(uuid, text), public.var_nomina_guardar(uuid, text, uuid, jsonb) to anon, authenticated;
