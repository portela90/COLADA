-- 5/12/2026 · Mes cerrado también en la base de datos (Coladas y Almacén).
-- Lo que pidió Cristian: que un mes cerrado no se pueda tocar de ninguna manera, no solo desde la app.
--
-- Hasta ahora el candado solo lo miraba la app antes de guardar. Una pestaña abierta desde antes del cierre,
-- o una función del servidor (las correcciones que manda Limpieza), podían cambiar un mes cerrado.
-- Ahora la tabla docs tiene un vigilante (trigger) que, ANTES de guardar, compara cada línea de antes y de después:
--   · Coladas:  colección «mov»  (líneas con clave «i»),  meses cerrados en cfg/app → candado.
--   · Almacén:  colecciones «alm_mov» y «alm_pist» (clave «id»), meses cerrados en alm_cat/app → candado.
-- Si una línea con fecha (f) de un mes cerrado se apunta, se borra o cambia en algo que no sea una nota,
-- una marca de aprobado o de SAP, un motivo o un responsable, no se guarda y sale el aviso
-- «Noviembre de 2026 está cerrado…».
-- Para un arreglo a mano (solo con el «sí» de Cristian): set local app.sin_candado = '1'; dentro de la transacción.

create or replace function public.docs_candado()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_col text := coalesce(new.col, old.col);
  v_cerr jsonb;
  v_mes text;
  -- lo que se puede completar en un mes cerrado: no cambia cantidades
  v_libres text[] := array['nota','apr','sap','sapF','revisado','rev','just','motivo','resp','por','alb'];
  v_meses text[] := array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
begin
  if v_col not in ('mov','alm_mov','alm_pist') then return coalesce(new, old); end if;
  if coalesce(current_setting('app.sin_candado', true), '') = '1' then return coalesce(new, old); end if;

  select d.data->'candado' into v_cerr from public.docs d
   where d.col = case when v_col = 'mov' then 'cfg' else 'alm_cat' end and d.id = 'app';
  if v_cerr is null or jsonb_typeof(v_cerr) <> 'object' or v_cerr = '{}'::jsonb then return coalesce(new, old); end if;

  with o as (select coalesce(e->>'id', e->>'i') k, e from jsonb_array_elements(
               case when tg_op = 'INSERT' then '[]'::jsonb else coalesce(old.data->'items','[]'::jsonb) end) e),
       n as (select coalesce(e->>'id', e->>'i') k, e from jsonb_array_elements(
               case when tg_op = 'DELETE' then '[]'::jsonb else coalesce(new.data->'items','[]'::jsonb) end) e),
       j as (select o.e oe, n.e ne from o full join n on o.k = n.k)
  select m into v_mes from (
    select left(j.oe->>'f', 7) m, j.oe, j.ne from j
    union all
    select left(j.ne->>'f', 7) m, j.oe, j.ne from j) x
   where x.m is not null and v_cerr ? x.m
     and jsonb_strip_nulls(coalesce(x.oe, '{}'::jsonb) - v_libres) is distinct from jsonb_strip_nulls(coalesce(x.ne, '{}'::jsonb) - v_libres)
   order by 1 limit 1;

  if v_mes is not null then
    raise exception '%', initcap(v_meses[substr(v_mes, 6, 2)::int]) || ' de ' || left(v_mes, 4)
      || ' está cerrado: no se puede apuntar, cambiar ni borrar nada con fecha de ese mes. Apunta la corrección con fecha de hoy.'
      using errcode = 'P0001', hint = 'mes cerrado';
  end if;
  return coalesce(new, old);
end $$;

revoke all on function public.docs_candado() from public, anon;

drop trigger if exists docs_candado on public.docs;
create trigger docs_candado before insert or update or delete on public.docs
  for each row execute function public.docs_candado();
