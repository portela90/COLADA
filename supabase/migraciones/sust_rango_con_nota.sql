-- Limpieza (limpieza-cie, uddejncrjcyyaxjocbpj) · 30/11/2026
-- Informe mensual para el jefe: en «Ausencias y quién cubrió» sale la nota de cada falta (p. ej. «curso de carretilla»).
-- sust_rango (solo el jefe) devuelve también la nota. Lo demás queda igual.
create or replace function public.sust_rango(p_tok uuid, p_desde date, p_hasta date)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin perform _admin(p_tok);
  return (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'ausente',s.ausente,'ausente_n',a.nombre,'sustituto',s.sustituto,'sustituto_n',b.nombre,
             'desde',s.desde,'hasta',s.hasta,'motivo',s.motivo,'nota',s.nota) order by s.desde),'[]'::jsonb)
    from sustituciones s join trabajadores a on a.id=s.ausente left join trabajadores b on b.id=s.sustituto
    where not s.borrado and s.hasta>=p_desde and s.desde<=p_hasta);
end $function$;
