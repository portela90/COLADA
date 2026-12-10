/* ---------------- JEFE ---------------- */
async function vJefe(){ls.set("cal.anio",String(A.anio));ls.set("cal.eq",A.eq);
  const y0=window.scrollY;v.textContent="";
  v.appendChild(cabeceraPg({ruta:["Limpieza CIE"],titulo:"Calendario laboral",sub:"El calendario de cada trabajador, con sus horas, y los festivos y puentes de la fábrica · "+A.anio,color:"indigo",icono:svgPg('<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),vista:v}));
  const otroEq=A.eq==="Semana"?"Finde":"Semana",nEq=e=>e==="Finde"?"fin de semana":"semana";
  v.appendChild(el("div",{class:"barra"},[
    el("div",{class:"seg"},[el("button",{"aria-label":"Año anterior",text:"◀",onclick:()=>{A.anio--;A.sel=null;vJefe();}}),el("button",{"aria-pressed":"true",text:String(A.anio)}),el("button",{"aria-label":"Año siguiente",text:"▶",onclick:()=>{A.anio++;A.sel=null;vJefe();}})]),
    el("div",{class:"seg pest"},[["pers","Trabajadores"],["fab","Festivos y puentes"]].map(([k,t])=>el("button",{"aria-pressed":String(A.tab===k),text:t,onclick:()=>{A.tab=k;A.modo=false;A.ini=null;vJefe();}})))]));
  if(A.tab==="pers")return vPers(y0);
  v.appendChild(el("div",{class:"barra"},[el("div",{class:"seg"},["Semana","Finde"].map(e=>el("button",{"aria-pressed":String(A.eq===e),text:e==="Finde"?"Equipo fin de semana":"Equipo semana",onclick:()=>{A.eq=e;A.modo=false;A.ini=null;vJefe();}})))]));
  const cont=el("div",null,el("div",{class:"empty",text:"Cargando…"}));v.appendChild(cont);
  try{A.R=await rpc("cal_admin_ver",{p_tok:S.tok,p_anio:A.anio,p_equipo:A.eq});}catch(e){cont.firstChild.textContent=e.message;return;}
  cont.textContent="";const R=A.R;A.mapa={};R.dias.forEach(d=>A.mapa[d.fecha]=d);
  const Rs=resumen(A.anio,A.eq,A.mapa,[]);
  const nPu=R.dias.filter(d=>d.tipo==="puente").length;
  cont.appendChild(el("div",{class:"res"},[["Festivos",Rs.fes],["Puentes",nPu],["Cierre fábrica",Rs.cie],["Con jornada intensiva",Rs.int]].map(([a,b])=>el("div",null,[el("b",{text:String(b)}),el("small",{text:a})]))));
  /* herramientas */
  cont.appendChild(el("div",{class:"row",style:"margin:0 0 10px"},[
    el("button",{class:"btn "+(A.modo?"on":"sec"),text:A.modo?"✋ Marcando varios días…":"✋ Marcar varios días",onclick:()=>{A.modo=!A.modo;A.ini=null;vJefe();}}),
    el("button",{class:"btn sec",text:"Festivos nacionales",onclick:()=>festivosNac()}),
    el("button",{class:"btn sec",text:"Copiar del equipo de "+nEq(otroEq),onclick:async()=>{if(!R.otro){toast("El equipo de "+nEq(otroEq)+" no tiene días marcados en "+A.anio);return;}
      if(!confirm("Se borran los días marcados de este equipo en "+A.anio+" y se copian los "+R.otro+" del equipo de "+nEq(otroEq)+". ¿Seguir?"))return;
      try{const n=await rpc("cal_copiar",{p_tok:S.tok,p_anio:A.anio,p_de:otroEq,p_a:A.eq});toast(n+" días copiados");vJefe();}catch(e){toast(e.message);}}})]));
  if(A.modo)cont.appendChild(el("div",{class:"modo"},[el("span",{text:A.ini?"Ahora toca el último día (empezaste el "+fTxt(A.ini)+")":"Toca el primer día y luego el último (por ejemplo, todo agosto)"}),el("button",{class:"btn sec peq",text:"Cancelar",onclick:()=>{A.modo=false;A.ini=null;vJefe();}})]));
  else cont.appendChild(el("p",{class:"hint",style:"margin:0 0 8px",text:"Toca un día para marcarlo como festivo, puente, cierre, jornada intensiva u horario especial. Lo que pongas aquí sale en el calendario de cada trabajador al hacerlo (o con el botón «Poner los festivos y puentes de la fábrica»)."}));
  cont.appendChild(el("div",{class:"hoja"},[hoja(A.anio,A.eq,A.mapa,[],{tap:f=>{
      if(!A.modo)return editarDias([f]);
      if(!A.ini){A.ini=f;vJefe();return;}const a=A.ini;A.ini=null;A.modo=false;editarDias(rango(a,f));},sel:f=>f===A.ini}),leyenda(false)]));
  /* lista de días */
  const it=listaDias(R.dias);
  cont.appendChild(el("div",{class:"card",style:"margin-top:12px"},[el("div",{class:"hd"},[el("h2",{text:"Días marcados"}),el("span",{class:"meta",text:R.dias.length+" días"})]),
    it.length?it.map(x=>el("button",{class:"linea",onclick:()=>editarDias(rango(x.desde,x.hasta).filter(f=>A.mapa[f]))},[el("i",{style:"width:14px;height:14px;border-radius:4px;background:"+TIPOS[x.tipo][1]}),
      el("span",{style:"flex:1",text:tramoTxt(x)+" · "+TIPOS[x.tipo][0]+(x.nombre?": "+x.nombre:"")+(x.horario?" ("+x.horario+")":"")}),el("span",{class:"meta",text:"Corregir"})])):el("div",{class:"empty",text:"Todavía no hay días marcados. Empieza por «Festivos nacionales» y luego añade los de la fábrica."})]));
  window.scrollTo(0,y0);}

function editarDias(fechas){if(!fechas.length)return;const una=fechas.length===1,x0=A.mapa[fechas[0]]||{};
  const otroEq=A.eq==="Semana"?"fin de semana":"semana";
  const s={tipo:x0.tipo||"festivo",nombre:x0.nombre||"",horario:x0.horario||"",ambos:true,soloLab:false};
  const nomI=inp(s.nombre,x=>s.nombre=x),horF=fld("Horario de esos días",inp(s.horario,x=>s.horario=x,{placeholder:"p. ej. 07:00-14:00"}));
  const solo=el("label",{style:"display:flex;gap:10px;align-items:center;margin:0 0 10px;font-size:15px"},[el("input",{type:"checkbox",style:"width:22px;height:22px",onchange:e=>s.soloLab=e.target.checked}),"Solo los días que trabaja este equipo"]);
  const PH={festivo:"p. ej. Fiesta local",puente:"p. ej. Puente de la Constitución",cierre:"p. ej. Vacaciones de verano",intensiva:"p. ej. Jornada de verano",especial:"p. ej. Inventario"};
  const tipos=el("div",{class:"chips"});const pt=()=>{tipos.textContent="";Object.entries(TIPOS).forEach(([k,[t,bg]])=>tipos.appendChild(el("button",{type:"button",class:"chip","aria-pressed":String(s.tipo===k),style:s.tipo===k?"":"border-left:6px solid "+bg,text:t,onclick:()=>{s.tipo=k;pt();}})));
    horF.hidden=!(s.tipo==="intensiva"||s.tipo==="especial");nomI.placeholder=PH[s.tipo];};pt();
  const marcados=fechas.filter(f=>A.mapa[f]).length;
  const titulo=una?fLarga(fechas[0]):"Del "+fTxt(fechas[0])+" al "+fTxt(fechas[fechas.length-1])+" ("+fechas.length+" días)";
  const bot=[{t:"Cancelar",cls:"sec"}];
  if(marcados)bot.push({t:"Quitar marca",cls:"bad",fn:async()=>{await rpc("cal_dia_guardar",{p_tok:S.tok,p_equipo:A.eq,p_fechas:fechas,p_tipo:"",p_nombre:null,p_horario:null,p_ambos:s.ambos});toast("Quitado");vJefe();}});
  bot.push({t:"Guardar",cls:"ok",fn:async()=>{const F=s.soloLab?fechas.filter(f=>trabajaEq(A.eq,f)):fechas;if(!F.length){toast("Ninguno de esos días lo trabaja este equipo");return false;}
    await rpc("cal_dia_guardar",{p_tok:S.tok,p_equipo:A.eq,p_fechas:F,p_tipo:s.tipo,p_nombre:s.nombre,p_horario:s.horario,p_ambos:s.ambos});toast("Guardado");vJefe();}});
  dlg(titulo,el("div",null,[el("div",{class:"f"},[el("span",{text:"¿Qué es?"}),tipos]),fld("Nombre (sale en la lista y en el PDF)",nomI),horF,
    una?null:solo,
    el("label",{style:"display:flex;gap:10px;align-items:center;margin:0 0 4px;font-size:15px"},[el("input",{type:"checkbox",checked:true,style:"width:22px;height:22px",onchange:e=>s.ambos=e.target.checked}),"Aplicar también al equipo de "+otroEq])]),bot);}

function festivosNac(){const L=nacionales(A.anio);const sel=new Set(L.map(x=>x[0]).filter(f=>!A.mapa[f]));let ambos=true;
  const box=el("div");L.forEach(([f,n])=>box.appendChild(el("label",{style:"display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)"},[
    el("input",{type:"checkbox",checked:sel.has(f),style:"width:22px;height:22px",onchange:e=>{if(e.target.checked)sel.add(f);else sel.delete(f);}}),el("span",{style:"flex:1"},[el("b",{text:fLarga(f)}),el("br"),el("small",{text:n+(A.mapa[f]?" · ya marcado":"")})])])));
  dlg("Festivos nacionales "+A.anio,el("div",null,[el("p",{class:"hint",style:"margin-top:0",text:"Son los nacionales que caen en toda España. Los autonómicos y locales (y si la Comunidad cambia alguno, como Jueves Santo o Lunes de Pascua) añádelos después, o pásame el calendario de la fábrica y los cargo yo."}),box,
    el("label",{style:"display:flex;gap:10px;align-items:center;margin:10px 0 0;font-size:15px"},[el("input",{type:"checkbox",checked:true,style:"width:22px;height:22px",onchange:e=>ambos=e.target.checked}),"Para los dos equipos"])]),
    [{t:"Cancelar",cls:"sec"},{t:"Marcar",cls:"ok",fn:async()=>{const F=L.filter(x=>sel.has(x[0]));if(!F.length)return;
      for(const [f,n] of F)await rpc("cal_dia_guardar",{p_tok:S.tok,p_equipo:A.eq,p_fechas:[f],p_tipo:"festivo",p_nombre:n,p_horario:null,p_ambos:ambos});toast(F.length+" festivos marcados");vJefe();}}]);}

function formVac(x0,nombre,despues){const x=Object.assign({desde:iso(A.anio,7,1),hasta:iso(A.anio,7,15),nota:""},x0);despues=despues||(()=>vJefe());
  const bot=[{t:"Cancelar",cls:"sec"}];
  if(x.id)bot.push({t:"Quitar",cls:"bad",fn:async()=>{await rpc("cal_vac_borrar",{p_tok:S.tok,p_id:x.id});toast("Quitadas");despues(null,x.id);}});
  bot.push({t:"Guardar",cls:"ok",fn:async()=>{if(x.hasta<x.desde){toast("Las fechas están al revés");return false;}const r=await rpc("cal_vac_guardar",{p_tok:S.tok,p:{id:x.id||null,trabajador:x.trabajador,desde:x.desde,hasta:x.hasta,nota:x.nota}});toast("Guardado");despues(r,x.id);}});
  dlg("Vacaciones · "+nombre,el("div",null,[el("div",{class:"row"},[fld("Desde",inp(x.desde,v=>x.desde=v,{type:"date"})),fld("Hasta",inp(x.hasta,v=>x.hasta=v,{type:"date"}))]),fld("Nota (opcional)",inp(x.nota,v=>x.nota=v,{placeholder:"p. ej. 1ª quincena"}))]),bot);}


