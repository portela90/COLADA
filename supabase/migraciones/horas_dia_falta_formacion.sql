-- Limpieza (limpieza-cie, uddejncrjcyyaxjocbpj) · 30/11/2026
-- Nuevo motivo de falta: «Formación» (cursos: PEMP, carretilla…). Antes se apuntaban como «Baja».
-- En «Horas del día» la falta solo admitía baja, vacaciones, permiso, compensa y otro: se añade 'formacion'.
-- En «Faltas y sustituciones» el motivo es texto libre, no hace falta tocar nada.
-- Como la baja y las vacaciones, un día de formación no resta de la bolsa de horas (lo calcula la app).
begin;

alter table public.horas_dia drop constraint if exists horas_dia_falta_check;
alter table public.horas_dia add constraint horas_dia_falta_check
  check (falta is null or falta = any (array['baja','vacaciones','permiso','formacion','compensa','otro']));

commit;
