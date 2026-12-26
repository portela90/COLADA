/* ---------------- JEFE · CALENDARIO DE CADA TRABAJADOR (como en gestión de fábrica) ----------------
   El jefe pone a cada uno qué días trabaja y cuántas horas cada día; las horas del año salen solas.
   Se parte de su horario y de los festivos y puentes de la fábrica (pestaña «Festivos y puentes»). */
const eqTxt=e=>e==="Finde"?"fin de semana":"semana";
const numH=x=>{const t=String(x==null?"":x).trim().replace(",",".");return t===""?NaN:Number(t);};
function periodos(fechas){const out=[];[...fechas].sort().forEach(f=>{const u=out[out.length-1];if(u&&sumaD(u.hasta,1)===f)u.hasta=f;else out.push({desde:f,hasta:f});});return out;}
/* bolsa de horas: lo que le toca por convenio - horas del calendario - horas recuperadas */
const bolsaDe=(debe,horas,recup)=>debe==null?null:Math.round((+debe-(+horas||0)-(+recup||0))*100)/100;
const bolsaTxt=b=>b==null?"":b>0.004?"faltan "+hTxt(b)+" h":b<-0.004?hTxt(-b)+" h de más":"al día";
async function pdfFirmas(ids,nombre){try{const D=await rpc("cal_firmas_datos",{p_tok:S.tok,p_ids:ids});D.sort((a,b)=>(a.datos.nombre||"").localeCompare(b.datos.nombre||""));guardaPDF(await pdfDe(D),nombre+".pdf");}catch(e){toast(e.message);}}

async function vPers(y0){const cont=el("div",null,el("div",{class:"empty",text:"Cargando…"}));v.appendChild(cont);
  let R,TR;try{[R,TR]=await Promise.all([rpc("cal_p_lista",{p_tok:S.tok,p_anio:A.anio}),rpc("cal_tramites",{p_tok:S.tok,p_anio:A.anio}).catch(e=>({error:e.message}))]);R=R||{};}catch(e){cont.firstChild.textContent=e.message;return;}
  const T=R.trabajadores||[],H={},ult={};(R.horas||[]).forEach(h=>H[h.trabajador]=h);(R.firmas||[]).forEach(f=>{if(!ult[f.trabajador])ult[f.trabajador]=f;});
  A.P={T,H,ult,conv:R.convenio==null?null:+R.convenio,tram:TR&&!Array.isArray(TR)?TR:{pasos:[]}};const sel=A.sel||(A.sel=new Set());
  cont.textContent="";
  /* horas de convenio del año (jornada completa): de ahí sale la bolsa de horas de cada uno */
  cont.appendChild(el("div",{class:"card"},el("div",{class:"linea",style:"flex-wrap:wrap"},[
    el("span",{style:"flex:1;min-width:200px"},A.P.conv!=null?["Convenio "+A.anio+": ",el("b",{text:hTxt(A.P.conv)+" h"})," al año (jornada completa). A cada uno le toca la parte de su jornada."]:["Pon las horas de convenio de "+A.anio+" para calcular la bolsa de horas de cada uno."]),
    el("button",{class:"btn sec peq",text:A.P.conv!=null?"Cambiar":"Poner horas de convenio",onclick:()=>formConv()})])));
  cont.appendChild(cardPasos());
  if(!T.length){cont.appendChild(el("div",{class:"card"},el("div",{class:"empty",text:"No hay trabajadores dados de alta."})));return;}
  cont.appendChild(el("p",{class:"hint",style:"margin:0 0 8px",text:"Toca un trabajador para hacer su calendario, o marca varios para hacerles el mismo. Las horas del año salen solas, sumando las de cada día."}));
  const hecho=id=>!!(H[id]&&H[id].marcados>0);
  const estado=w=>{const f=ult[w.id],h=H[w.id];
    if(f&&!f.firmado_en)return hecho(w.id)&&h.cambiado&&h.cambiado>f.enviado?["Cambiado después de enviar","warn"]:["Enviado, sin firmar","warn"];
    if(f)return hecho(w.id)&&h.cambiado&&h.cambiado>f.firmado_en?["Cambiado después de firmar","warn"]:[f.conforme?"Firmado":"Firmado con observaciones",f.conforme?"ok":"bad"];
    return hecho(w.id)?["Sin enviar",""]:["Sin hacer",""];};
  const card=el("div",{class:"card"});
  T.forEach(w=>{const h=H[w.id],f=ult[w.id],[et,ec]=estado(w);
    card.appendChild(el("div",{class:"linea pfila"},[
      el("input",{type:"checkbox",class:"marca","aria-label":"Elegir a "+w.nombre,checked:sel.has(w.id),onchange:e=>{if(e.target.checked)sel.add(w.id);else sel.delete(w.id);barra();}}),
      el("button",{type:"button",class:"ptxt",onclick:()=>editor([w.id])},[el("b",{text:w.nombre}),
        el("small",{text:(hecho(w.id)?hTxt(h.horas)+" h en "+h.dias+" días"+(w.debe!=null?" · Bolsa de horas: "+bolsaTxt(bolsaDe(w.debe,h.horas,w.recup)):""):"Sin calendario de "+A.anio)+((w.equipos||[]).length?" · Equipo "+w.equipos.map(eqTxt).join(" y "):"")})]),
      el("span",{class:"pill "+ec,text:et}),
      f&&f.firmado_en?el("button",{type:"button",class:"btn sec peq",text:"PDF",onclick:()=>pdfFirmas([f.id],"Calendario-"+A.anio+"-"+limpio(w.nombre))}):null,
      f&&f.firmado_en&&!f.conforme&&f.comentario?el("div",{class:"pobs",text:f.comentario}):null]));});
  cont.appendChild(card);
  const firmados=Object.values(ult).filter(f=>f.firmado_en);
  cont.appendChild(el("div",{class:"row",style:"margin:0 0 12px"},[
    el("button",{class:"btn sec",text:"Enviar a firmar…",onclick:()=>enviarP(sel.size?[...sel]:T.filter(w=>{const f=ult[w.id],h=H[w.id];return hecho(w.id)&&(!f||!f.firmado_en||(h.cambiado&&h.cambiado>f.firmado_en));}).map(w=>w.id))}),
    el("button",{class:"btn sec",text:"PDF de todos los firmados ("+firmados.length+")",disabled:!firmados.length,onclick:()=>pdfFirmas(firmados.map(f=>f.id),"Calendarios-"+A.anio)})]));
  const bar=el("div",{class:"barra-ab",hidden:true});cont.appendChild(bar);
  function barra(){bar.textContent="";bar.hidden=!sel.size;if(!sel.size)return;
    bar.append(el("span",{text:sel.size+(sel.size===1?" trabajador":" trabajadores")}),
      el("button",{class:"btn sec peq",text:"Quitar",onclick:()=>{sel.clear();vJefe();}}),
      el("button",{class:"btn sec peq",text:"Enviar a firmar",onclick:()=>enviarP([...sel])}),
      el("button",{class:"btn peq",text:"Hacer su calendario",onclick:()=>editor([...sel])}));}
  barra();window.scrollTo(0,y0||0);}

function formConv(){let h=A.P.conv!=null?hTxt(A.P.conv):"";
  dlg("Horas de convenio · "+A.anio,el("div",null,[el("p",{class:"hint",style:"margin-top:0",text:"Las horas al año de una jornada completa según el convenio. A quien tenga jornada parcial le toca su parte (por ejemplo, 16 h de 35). Lo que no llegue a hacer con su calendario queda en su bolsa de horas."}),
    el("label",{class:"f"},[el("span",{text:"Horas al año (jornada completa)"}),el("input",{inputmode:"decimal",value:h,oninput:e=>h=e.target.value})])]),
    [{t:"Cancelar",cls:"sec"},{t:"Guardar",cls:"ok",fn:async()=>{const n=numH(h);if(!(n>0&&n<=3000)){toast("Escribe las horas del año (por ejemplo 1592)");return false;}
      await rpc("cal_conv_guardar",{p_tok:S.tok,p_anio:A.anio,p_horas:n});toast("Horas de convenio guardadas");vJefe();}}]);}

function enviarP(ids){const P=A.P,ok=ids.filter(id=>P.H[id]&&P.H[id].marcados>0),sin=ids.filter(id=>!ok.includes(id));
  const nom=id=>(P.T.find(w=>w.id===id)||{}).nombre||"";
  if(!ok.length){toast(ids.length?"Primero haz su calendario":"No hay calendarios hechos sin firmar");return;}
  const sel=new Set(ok);
  const box=el("div");ok.forEach(id=>{const f=P.ult[id];box.appendChild(el("label",{class:"pcheck"},[
    el("input",{type:"checkbox",checked:true,onchange:e=>{if(e.target.checked)sel.add(id);else sel.delete(id);}}),
    el("span",{style:"flex:1",text:nom(id)}),el("small",{text:hTxt(P.H[id].horas)+" h"}),f&&f.firmado_en?el("span",{class:"pill warn",text:"cambia lo firmado"}):null]));});
  const yaFirmo=ok.some(id=>P.ult[id]&&P.ult[id].firmado_en);let motivo="";
  const mot=yaFirmo?el("div",{class:"cambio-mot"},[el("p",{class:"aviso-legal",text:"Alguno ya firmó su calendario de "+A.anio+". Le llegará como «Cambio en tu calendario»: verá día a día qué cambia y por qué, y tendrá que firmarlo. Lo que firmó se queda guardado."}),
    fld("¿Por qué cambia? (lo verá al firmar)",inp("",x=>motivo=x,{maxlength:500,"aria-label":"Por qué cambia",placeholder:"Ej.: vino a trabajar el 15/07 por una urgencia; ese día de vacaciones lo disfruta el 20/07"}))]):null;
  const sinInforme=!pasosDe("informe").length;
  dlg("Enviar a firmar · "+A.anio,el("div",null,[
    sinInforme?el("p",{class:"aviso-legal",text:"Todavía no has apuntado el informe del delegado de "+A.anio+". La ley pide consultarle antes de cerrar el calendario. Si puedes, espera a tenerlo."}):null,
    el("p",{class:"hint",style:"margin-top:0",text:"Cada uno recibe un aviso en el móvil, ve su calendario con las horas de cada día y lo firma. Lo firmado ya no se puede cambiar. Si alguien ya firmó y se lo vuelves a mandar, tendrá que firmar el nuevo (el anterior se queda guardado)."}),box,mot,
    sin.length?el("p",{class:"hint",text:"Sin calendario hecho (no se envía): "+sin.map(nom).join(", ")}):null]),
    [{t:"Cancelar",cls:"sec"},{t:sinInforme?"Enviar igualmente":"Enviar",cls:"ok",fn:async()=>{if(!sel.size){toast("Elige al menos a uno");return false;}
      if([...sel].some(id=>P.ult[id]&&P.ult[id].firmado_en)&&!motivo.trim()){toast(ERR.FALTA_MOTIVO_CAMBIO);return false;}
      const n=await rpc("cal_p_enviar",{p_tok:S.tok,p_anio:A.anio,p_trab:[...sel],p_motivo:motivo.trim()||null});toast("Enviado a "+n+(n===1?" trabajador":" trabajadores"));A.sel=null;vJefe();}}]);}

/* días de partida de una persona: su horario de cada día de la semana + los festivos, puentes y cierres de su equipo */
function partida(w,fab){const hs=horasSemana(w.horario),m={},eq=(w.equipos||[])[0]||"Semana",F={};
  fab.filter(x=>x.equipo===eq).forEach(x=>F[x.fecha]=x);
  rango(iso(A.anio,0,1),iso(A.anio,11,31)).forEach(f=>{const x=F[f];
    if(x&&(x.tipo==="festivo"||x.tipo==="puente"||x.tipo==="cierre"))m[f]={tipo:x.tipo,horas:null,nombre:x.nombre||null};
    else{const ht=x&&x.horario?horasTexto(x.horario):null,n=ht!=null?ht:hs[dowI(f)];if(n>0)m[f]={tipo:"trabaja",horas:n,nombre:null};}});
  return m;}

async function editor(ids){const P=A.P,W=ids.map(id=>P.T.find(w=>w.id===id)).filter(Boolean);if(!W.length)return;
  window.scrollTo(0,0);v.textContent="";v.appendChild(el("div",{class:"empty",text:"Cargando…"}));
  let R,RC;try{[R,RC]=await Promise.all([rpc("cal_p_ver",{p_tok:S.tok,p_anio:A.anio,p_trab:W.map(w=>w.id)}),rpc("cal_rec_ver",{p_tok:S.tok,p_anio:A.anio,p_trab:W.map(w=>w.id)})]);R=R||{};}catch(e){toast(e.message);return vJefe();}
  const porT={};(R.dias||[]).forEach(d=>{(porT[d.trabajador]=porT[d.trabajador]||{})[d.fecha]={tipo:d.tipo,horas:d.horas==null?null:+d.horas,nombre:d.nombre||null};});
  const base=W.find(w=>porT[w.id]);
  const E={W,ids:W.map(w=>w.id),fab:R.fab||[],vac:R.vac||[],rec:Array.isArray(RC)?RC:[],nuevas:new Set(),modo:"horas",pincel:"8",cambiado:false,
    dias:base?Object.assign({},porT[base.id]):partida(W[0],R.fab||[]),de:base?base.nombre:null,conGuardado:W.filter(w=>porT[w.id]).length};
  /* el pincel empieza con las horas que más se repiten */
  const cuenta={};Object.values(E.dias).forEach(x=>{if(x.tipo==="trabaja")cuenta[x.horas]=(cuenta[x.horas]||0)+1;});
  const masH=Object.keys(cuenta).sort((a,b)=>cuenta[b]-cuenta[a])[0];if(masH)E.pincel=hTxt(masH);
  pintaEd(E);}

function pintaEd(E){v.textContent="";
  const guardadaVac=(id,f)=>E.vac.some(x=>x.trabajador===id&&f>=x.desde&&f<=x.hasta);
  const vacDe=(id,f)=>guardadaVac(id,f)||E.nuevas.has(f);
  const nuevasDe=id=>periodos([...E.nuevas].filter(f=>!guardadaVac(id,f))).map(r=>({trabajador:id,desde:r.desde,hasta:r.hasta}));
  const salir=()=>{if(!E.cambiado||confirm("Hay cambios sin guardar. ¿Salir sin guardar?"))vJefe();};
  v.appendChild(el("button",{class:"btn sec peq",style:"margin:0 0 10px",text:"‹ Trabajadores",onclick:salir}));
  v.appendChild(el("h2",{class:"ped-t",text:"Calendario "+A.anio}));
  const aviso=E.W.length>1&&E.conGuardado?" · Al guardar, los "+E.W.length+" quedan con este mismo calendario"+(E.de?" (se parte del de "+nom1(E.de)+")":""):"";
  v.appendChild(el("p",{class:"hint",style:"margin:0 0 10px",text:E.W.map(w=>w.nombre).join(", ")+(E.W.length===1&&horarioTxt(E.W[0].horario)?" · Horario: "+horarioTxt(E.W[0].horario):"")+aviso}));
  /* arriba, fijo: lo que suman las horas y qué se pone al tocar un día */
  const cont=el("div",{class:"contador",role:"status","aria-live":"polite"});
  const hIn=el("input",{inputmode:"decimal","aria-label":"Horas que se ponen al tocar un día",value:E.pincel});
  const hLab=el("label",{class:"pin-h"},[hIn," h"]);
  const chips={};
  const marcaPincel=()=>{hLab.classList.toggle("sel",E.modo==="horas");Object.entries(chips).forEach(([k,b])=>b.setAttribute("aria-pressed",String(E.modo===k)));};
  hIn.oninput=()=>{E.pincel=hIn.value;E.modo="horas";marcaPincel();};hIn.onfocus=()=>{E.modo="horas";marcaPincel();};hLab.onclick=()=>{E.modo="horas";marcaPincel();};
  ["festivo","puente","descanso","vacaciones"].forEach(k=>chips[k]=el("button",{type:"button",class:"chip",text:k==="vacaciones"?"Vacaciones":TIPOS_P[k][0],onclick:()=>{E.modo=k;marcaPincel();}}));
  v.appendChild(el("div",{class:"pegado"},[cont,el("div",{class:"pincel",role:"group","aria-label":"Al tocar un día se pone"},[el("span",{text:"Al tocar un día:"}),hLab,Object.values(chips)])]));
  marcaPincel();
  v.appendChild(el("div",{class:"row",style:"margin:10px 0"},[
    el("button",{class:"btn sec peq",text:"Rellenar por días de la semana",onclick:()=>rellenar(E,refresh)}),
    el("button",{class:"btn sec peq",text:"Poner los festivos y puentes de la fábrica",onclick:()=>{const eq=(E.W[0].equipos||[])[0]||"Semana";let n=0;
      E.fab.filter(x=>x.equipo===eq&&(x.tipo==="festivo"||x.tipo==="puente"||x.tipo==="cierre")).forEach(x=>{E.dias[x.fecha]={tipo:x.tipo,horas:null,nombre:x.nombre||null};n++;});
      if(!n){toast("No hay festivos ni puentes puestos en "+A.anio+" (pestaña «Festivos y puentes»)");return;}E.cambiado=true;refresh();toast(n+" días puestos");}}),
    el("button",{class:"btn sec peq",text:"Borrar todo",onclick:()=>{if(!confirm("¿Quitar todos los días de este calendario?"))return;E.dias={};E.cambiado=true;refresh();}})]));
  v.appendChild(el("p",{class:"hint",style:"margin:0 0 8px",text:"Elige arriba qué poner (unas horas, festivo, puente, descanso o vacaciones) y toca los días: se suma al momento. Tocar otra vez lo quita."}));
  const hojaBox=el("div",{class:"hoja"});v.appendChild(hojaBox);
  const vacBox=el("div");v.appendChild(vacBox);
  const bolBox=el("div");v.appendChild(bolBox);
  v.appendChild(el("div",{class:"barra-ab"},[el("button",{class:"btn sec",text:"Salir",onclick:salir}),
    el("button",{class:"btn ok",text:"Guardar",onclick:async e=>{const lista=Object.keys(E.dias).sort().map(f=>({fecha:f,tipo:E.dias[f].tipo,horas:E.dias[f].horas,nombre:E.dias[f].nombre}));
      if(!lista.length&&!confirm("El calendario está vacío. ¿Guardarlo así?"))return;
      e.target.disabled=true;
      try{await rpc("cal_p_guardar",{p_tok:S.tok,p_anio:A.anio,p_trab:E.ids,p_dias:lista,p_vac:E.ids.flatMap(nuevasDe)});
        toast("Calendario guardado. Ya lo puedes enviar a firmar.");A.sel=null;vJefe();}catch(er){toast(er.message);e.target.disabled=false;}}})]));

  function tocar(f){
    if(E.modo==="vacaciones"){
      if(E.ids.every(id=>guardadaVac(id,f))&&!E.nuevas.has(f)){toast("Ese día ya está de vacaciones (guardado). Para cambiarlo, toca sus vacaciones en la lista de abajo.");return;}
      if(E.nuevas.has(f))E.nuevas.delete(f);else E.nuevas.add(f);E.cambiado=true;return refresh();}
    const x=E.dias[f];
    if(E.modo==="horas"){const h=numH(E.pincel);if(!(h>0&&h<=24)){toast("Escribe arriba las horas que quieres poner (entre 0 y 24)");return;}
      if(x&&x.tipo==="trabaja"&&x.horas===h)delete E.dias[f];else E.dias[f]={tipo:"trabaja",horas:Math.round(h*100)/100,nombre:null};}
    else if(x&&x.tipo===E.modo)delete E.dias[f];
    else E.dias[f]={tipo:E.modo,horas:null,nombre:E.modo==="puente"?"Puente":null};
    E.nuevas.delete(f);E.cambiado=true;refresh();}

  function refresh(){
    const cu=E.W.map(w=>{let h=0,d=0;Object.entries(E.dias).forEach(([f,x])=>{if(x.tipo==="trabaja"&&!vacDe(w.id,f)){h+=x.horas;d++;}});return {w,h:Math.round(h*100)/100,d};});
    cu.forEach(c=>{c.rec=E.rec.filter(r=>r.trabajador===c.w.id).reduce((a,r)=>a+(+r.horas||0),0);c.b=bolsaDe(c.w.debe,c.h,c.rec);});
    const igual=cu.every(c=>c.h===cu[0].h&&c.d===cu[0].d&&c.b===cu[0].b);
    cont.textContent="";
    if(igual){cont.append(el("span",null,["Horas del año: ",el("b",{text:hTxt(cu[0].h)+" h"})," en "+cu[0].d+" días de trabajo"]));
      if(cu[0].b!=null)cont.append(el("span",null,["Convenio: "+hTxt(cu[0].w.debe)+" h · Bolsa de horas: ",el("b",{text:bolsaTxt(cu[0].b)})]));}
    else cu.forEach(c=>cont.append(el("span",null,[nom1(c.w.nombre)+": ",el("b",{text:hTxt(c.h)+" h"})," ("+c.d+" días)"+(c.b!=null?" · bolsa: "+bolsaTxt(c.b):"")])));
    pintaBolsa(cu);
    hojaBox.textContent="";
    hojaBox.append(hojaP(A.anio,E.dias,f=>E.ids.every(id=>vacDe(id,f)),{tap:tocar}),leyendaP());
    /* vacaciones: las guardadas (se tocan para cambiarlas) y las nuevas */
    vacBox.textContent="";const card=el("div",{class:"card",style:"margin-top:12px"},el("div",{class:"hd"},el("h2",{text:"Vacaciones"})));
    E.W.forEach(w=>{const V=E.vac.filter(x=>x.trabajador===w.id),N=nuevasDe(w.id);
      card.appendChild(el("div",{class:"linea",style:"flex-wrap:wrap"},[el("b",{style:"flex:1;min-width:150px",text:w.nombre}),
        el("button",{class:"btn sec peq",text:"＋ Vacaciones",onclick:()=>formVac({trabajador:w.id},w.nombre,alVac)}),
        V.length||N.length?el("div",{class:"chips",style:"flex-basis:100%"},[
          V.map(x=>el("button",{type:"button",class:"chip vacchip",text:tramoTxt(x)+(x.nota?" · "+x.nota:""),onclick:()=>formVac(x,w.nombre,alVac)})),
          N.map(x=>el("span",{class:"chip vacchip nueva",text:tramoTxt(x)+" · sin guardar"}))]):el("span",{class:"hint",style:"flex-basis:100%;margin:0",text:"Sin vacaciones en "+A.anio})]));});
    card.appendChild(el("p",{class:"hint",style:"padding:0 14px",text:"Los días de vacaciones no suman horas. Las que tocas en el calendario se guardan al pulsar Guardar."}));
    vacBox.appendChild(card);}
  /* bolsa de horas: lo que le toca, lo que hace con el calendario, lo recuperado y lo que queda; y apuntar horas recuperadas */
  function pintaBolsa(cu){bolBox.textContent="";
    const card=el("div",{class:"card",style:"margin-top:12px"},el("div",{class:"hd"},el("h2",{text:"Bolsa de horas"})));
    if(A.P.conv==null){card.appendChild(el("p",{class:"hint",style:"padding:0 14px",text:"Pon las horas de convenio de "+A.anio+" en la lista de trabajadores para calcular la bolsa."}));bolBox.appendChild(card);return;}
    cu.forEach(c=>{const w=c.w,R=E.rec.filter(r=>r.trabajador===w.id);
      card.appendChild(el("div",{class:"linea",style:"flex-wrap:wrap"},[el("b",{style:"flex:1;min-width:150px",text:w.nombre}),
        el("button",{class:"btn sec peq",text:"＋ Horas recuperadas",onclick:()=>formRec({trabajador:w.id},w.nombre)}),
        el("div",{class:"bolsa",style:"flex-basis:100%"},[
          el("span",null,["Le tocan ",el("b",{text:hTxt(w.debe)+" h"}),w.debe_propio!=null?" (puesto a mano)":w.horas_contrato&&+String(w.horas_contrato).replace(",",".")<35?" ("+w.horas_contrato+" h de 35)":""," ",
            el("button",{type:"button",class:"enlace",text:"cambiar",onclick:()=>formDebe(w)})]),
          el("span",null,["Calendario ",el("b",{text:hTxt(c.h)+" h"})]),
          el("span",null,["Recuperadas ",el("b",{text:hTxt(c.rec)+" h"})]),
          el("span",{class:c.b>0.004?"falta":""},["Bolsa: ",el("b",{text:bolsaTxt(c.b)})])]),
        R.length?el("div",{class:"chips",style:"flex-basis:100%"},R.map(r=>el("button",{type:"button",class:"chip",text:fTxt(r.fecha)+" · "+hTxt(r.horas)+" h"+(r.nota?" · "+r.nota:""),onclick:()=>formRec(r,w.nombre)}))):null]));});
    card.appendChild(el("p",{class:"hint",style:"padding:0 14px",text:"La bolsa son las horas del convenio que no hace con su calendario. Cuando las recupere (por ejemplo, un sábado), apúntalas aquí y la bolsa baja."}));
    bolBox.appendChild(card);}
  function formRec(r0,nombre){const r=Object.assign({fecha:hoyISO(),horas:"",nota:""},r0);let h=r.horas?hTxt(r.horas):"";
    const bot=[{t:"Cancelar",cls:"sec"}];
    if(r.id)bot.push({t:"Quitar",cls:"sec",fn:async()=>{await rpc("cal_rec_borrar",{p_tok:S.tok,p_id:r.id});E.rec=E.rec.filter(x=>x.id!==r.id);toast("Quitadas");refresh();}});
    bot.push({t:"Guardar",cls:"ok",fn:async()=>{const n=numH(h);if(!(n>0&&n<=24)){toast("Escribe las horas (entre 0 y 24)");return false;}if(!r.fecha){toast("Pon la fecha");return false;}
      const g=await rpc("cal_rec_guardar",{p_tok:S.tok,p:{id:r.id||null,trabajador:r.trabajador,anio:A.anio,fecha:r.fecha,horas:n,nota:r.nota}});
      E.rec=E.rec.filter(x=>x.id!==g.id).concat([{id:g.id,trabajador:g.trabajador,fecha:g.fecha,horas:+g.horas,nota:g.nota}]);syncRec();toast("Horas recuperadas apuntadas");refresh();}});
    dlg("Horas recuperadas · "+nom1(nombre),el("div",null,[
      el("label",{class:"f"},[el("span",{text:"Día"}),el("input",{type:"date",value:r.fecha,oninput:e=>r.fecha=e.target.value})]),
      el("label",{class:"f"},[el("span",{text:"Horas"}),el("input",{inputmode:"decimal",value:h,placeholder:"p. ej. 4",oninput:e=>h=e.target.value})]),
      el("label",{class:"f"},[el("span",{text:"Nota (opcional)"}),el("input",{value:r.nota||"",placeholder:"p. ej. limpieza nave 2 el sábado",oninput:e=>r.nota=e.target.value})])]),bot);}
  /* lo recuperado también cuenta en la lista de trabajadores */
  function syncRec(){E.W.forEach(w=>{w.recup=E.rec.filter(r=>r.trabajador===w.id).reduce((a,r)=>a+(+r.horas||0),0);});}
  function formDebe(w){let h=w.debe_propio!=null?hTxt(w.debe_propio):"";
    dlg("Horas que le tocan · "+nom1(w.nombre),el("div",null,[el("p",{class:"hint",style:"margin-top:0",text:"Por defecto le toca la parte de su jornada del convenio ("+hTxt(A.P.conv)+" h la jornada completa). Si a esta persona le toca otra cifra, escríbela; déjalo vacío para volver a la cuenta normal."}),
      el("label",{class:"f"},[el("span",{text:"Horas al año"}),el("input",{inputmode:"decimal",value:h,oninput:e=>h=e.target.value})])]),
      [{t:"Cancelar",cls:"sec"},{t:"Guardar",cls:"ok",fn:async()=>{const n=String(h).trim()===""?null:numH(h);if(n!=null&&!(n>=0&&n<=3000)){toast("Escribe las horas del año");return false;}
        await rpc("cal_pconv_guardar",{p_tok:S.tok,p_trab:w.id,p_anio:A.anio,p_horas:n});
        const hc=numH(w.horas_contrato);w.debe_propio=n;w.debe=n!=null?n:Math.round(A.P.conv*Math.min(isNaN(hc)?35:hc,35)/35*100)/100;toast("Guardado");refresh();}}]);}
  /* después de guardar o quitar unas vacaciones desde su ventana */
  function alVac(r,id){if(id)E.vac=E.vac.filter(x=>x.id!==id);if(r&&r.id)E.vac.push({id:r.id,trabajador:r.trabajador,desde:r.desde,hasta:r.hasta,nota:r.nota});refresh();}
  refresh();}

/* Rellenar todo el año según el día de la semana (los festivos, puentes y descansos no se tocan) */
function rellenar(E,listo){const hs=horasSemana(E.W[0].horario),orden=[1,2,3,4,5,6,0],L=["L","M","X","J","V","S","D"];
  const val=orden.map(d=>hs[d]?hTxt(hs[d]):"");let pisar=false;
  const box=el("div",{class:"hsem",role:"group","aria-label":"Horas por día de la semana"},orden.map((d,i)=>el("label",null,[el("small",{text:L[i]}),
    el("input",{inputmode:"decimal","aria-label":"Horas del "+["domingo","lunes","martes","miércoles","jueves","viernes","sábado"][d],value:val[i],oninput:e=>val[i]=e.target.value})])));
  dlg("Rellenar por días de la semana",el("div",null,[el("p",{class:"hint",style:"margin-top:0",text:"Pone estas horas a todos los días del año según el día de la semana (vacío = libra). Luego cambias a mano los que sean distintos. Los festivos y puentes no se tocan."}),box,
    el("label",{class:"pcheck"},[el("input",{type:"checkbox",onchange:e=>pisar=e.target.checked}),el("span",{text:"Cambiar también los días que ya tienen horas"})])]),
    [{t:"Cancelar",cls:"sec"},{t:"Rellenar",cls:"ok",fn:()=>{const h=val.map(x=>String(x).trim()===""?0:numH(x));
      if(h.some(x=>isNaN(x)||x<0||x>24)){toast("Las horas tienen que ir de 0 a 24");return false;}
      const hd={};orden.forEach((d,i)=>hd[d]=h[i]);
      rango(iso(A.anio,0,1),iso(A.anio,11,31)).forEach(f=>{const x=E.dias[f],n=hd[dowI(f)];
        if(x&&x.tipo!=="trabaja")return;if(x&&!pisar)return;
        if(n>0)E.dias[f]={tipo:"trabaja",horas:Math.round(n*100)/100,nombre:null};else if(x)delete E.dias[f];});
      E.cambiado=true;listo();}}]);}
