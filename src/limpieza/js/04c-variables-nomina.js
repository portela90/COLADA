/* ---------- VARIABLES PARA NÓMINA (ISS) · 21/12/2026 ----------
   Lo que pide quien mete las variables en ISS: por cada persona, horas, nocturnidad, festivo de día y de noche,
   extra, fuera de presupuesto, sustitución con motivo, ausencias y los pluses y otros conceptos del mes.
   · 21/12/2026 (corrección): conceptos que no se mezclan. Para cada sábado o domingo trabajado se mira el horario de su ficha:
     - Si ese día está en su horario, es su jornada normal.
     - Si no está en su horario, TODAS las horas de ese día son extra de fin de semana (apuntadas como trabajadas o como extra).
     1. Plus festivo domingo: 1 día por cada domingo trabajado que está en su horario (en ISS, formato tabla, en días).
     2. Extra sábado / extra domingo: horas de un sábado o domingo fuera de su horario (en ISS, por operario, «Otros»).
        Quien viene un domingo fuera de su horario no suma plus festivo domingo.
     3. Festivo diurno / nocturno: horas trabajadas en un festivo del calendario de la app (en ISS, por operario, en horas).
        Un domingo normal no es festivo del calendario.
     · «Extra» = extra a mano de los demás días (las de un fin de semana fuera de horario ya van en extra sábado / domingo).
     · Festivo del calendario que cae en domingo de su horario o en fin de semana fuera de su horario: SOLO festivo diurno /
       nocturno por horas (ni plus festivo domingo ni extra sábado / domingo). Sigue contando como día trabajado.
     · Bolsa de horas: la negativa se compensa con días (no se informa). La positiva se cobra o se compensa, nunca las dos:
       elección del mes por persona (cobrar / compensar / repartir / pendiente, por defecto pendiente). Lo que se cobra se
       resta de la bolsa, para que no se pueda compensar después.
     · Personas que no salen en las variables (prl_config «nomina_excluir», p. ej. una ficha de pruebas).
   · Nocturnidad = horas de su horario de ese día entre las 22:00 y las 6:00 (la app no guarda la hora real de entrada).
   · Pluses, km, dietas y retén se apuntan a mano cada mes (tabla var_nomina).
   Sale en el informe semanal (PDF y Excel) y como Excel del mes en «Resumen». */
const NOM_CONC=[["resp","Plus responsabilidad"],["turn","Plus turnicidad"],["cal","Plus calidad"],["abs","Plus absentismo"],["fes","Plus festivo"],["otro","Otro plus"],["km","Kilómetros"],["dietas","Dietas"],["reten","Retén"]];
const NOM_MUSE_FALTA={baja:"baja",vacaciones:"vacaciones",permiso:"permiso",formacion:"formacion",compensa:"compensa_bolsa",otro:"absentismo"};
const NOM_FALTA={baja:"Baja",vacaciones:"Vacaciones",permiso:"Permiso",formacion:"Formación",compensa:"Compensa bolsa",otro:"Otra falta"};
/* horas de un tramo [inicio, fin] que caen entre las 22:00 y las 6:00 (si el fin es antes que el inicio, pasa de medianoche) */
function horasNoche(tr){return(tr||[]).reduce((t,r)=>{let a=HM(r[0]),b=HM(r[1]);if(!(a>=0)||!(b>=0))return t;if(b<=a)b+=1440;
  const sol=(x,y)=>Math.max(0,Math.min(b,y)-Math.max(a,x));return t+(sol(0,360)+sol(1320,1800)+sol(2760,2880))/60;},0);}
/* ---------- bolsa: cobrar o compensar (21/12/2026) ----------
   dec = lo elegido para un mes ({bolsa:'cobrar'|'compensar'|'repartir', bolsa_cobrar}); saldo = bolsa al final de ese mes.
   Solo cuenta la bolsa positiva. Cobrar o compensar sin cantidad = toda la bolsa positiva; repartir = esas horas a cobrar y
   el resto a compensar. En el JSON para Muse, con reparto la elección es «cobrar» (se informan solo las horas a cobrar).
   La elección es MENSUAL: en cada semana del mismo mes salen las mismas cantidades (el total del mes, no se suman).
   Fechas de las horas a cobrar (para ISS por fecha): se toman de las horas de más más antiguas primero (cada día, lo
   trabajado por encima de su horario y que no se pagó como extra a mano); un día «compensa horas (bolsa)» gasta también
   las más antiguas. Si no llegan, el resto sale con fecha null (la app no sabe de qué día es). */
function bolsaReparto(dec,saldo){const disp=Math.max(0,num2(saldo)),e=dec&&dec.bolsa;
  if(e==="cobrar")return{eleccion:"cobrar",modo:"cobrar",disp,cobrar:disp,compensar:0};
  if(e==="compensar")return{eleccion:"compensar",modo:"compensar",disp,cobrar:0,compensar:disp};
  if(e==="repartir"){const c=num2(Math.min(disp,Math.max(0,+String(dec.bolsa_cobrar==null?0:dec.bolsa_cobrar).replace(",",".")||0)));
    return{eleccion:c>0?"cobrar":"compensar",modo:"repartir",disp,cobrar:c,compensar:num2(disp-c)};}
  return{eleccion:"pendiente",modo:"pendiente",disp,cobrar:0,compensar:0};}
function bolsaTxt(r){if(!r)return"";const h=n=>dec(n)+" h";
  return r.modo==="cobrar"?"Cobrar "+h(r.cobrar):r.modo==="compensar"?"Compensar "+h(r.compensar):r.modo==="repartir"?"Cobrar "+h(r.cobrar)+" · compensar "+h(r.compensar):"Pendiente";}
function bolsaDecisiones(BD){const D={};(BD||[]).forEach(x=>{if(x&&x.bolsa)D[x.trabajador+"|"+x.mes]=x;});return D;}
/* gasta «horas» de la cola Q (horas de más por fecha, la más antigua primero) hasta el mes «mes»; devuelve [{fecha, horas}] */
function bolsaToma(Q,horas,mes){const out=[];let h=num2(horas);
  while(h>0&&Q.length&&Q[0].fecha.slice(0,7)<=mes){const q=Q[0],t=num2(Math.min(h,q.horas));out.push({fecha:q.fecha,horas:t});q.horas=num2(q.horas-t);h=num2(h-t);if(q.horas<=0)Q.shift();}
  if(h>0)out.push({fecha:null,horas:h});return out;}
/* aplica lo elegido en un mes: fechas de las horas a cobrar */
function bolsaAplica(r,Q,mes){r.fechas=r.cobrar>0&&Q?bolsaToma(Q,r.cobrar,mes):[];return r;}
/* al ir cerrando las semanas: cuando se pasa a otro mes (y al final) se quita de la bolsa lo que se cobra del mes que acaba */
function bolsaCobros(DEC,wid,Q){let mes=null;const K={rep:{},
  antes(f,saldo){const mm=f.slice(0,7);if(mes&&mes!==mm)saldo=K.fin(saldo);mes=mm;return saldo;},
  fin(saldo){if(!mes)return saldo;const r=bolsaAplica(bolsaReparto(DEC[wid+"|"+mes],saldo),Q,mes);K.rep[mes]=r;mes=null;return saldo-r.cobrar;}};return K;}
function plusesTxt(d){if(!d)return"";return NOM_CONC.filter(([k])=>d[k]).map(([k,n])=>(k==="otro"&&d.otro_txt?d.otro_txt:n)+": "+d[k]).concat(d.nota?["Nota: "+d.nota]:[]).join(" · ");}
async function variablesPeriodo(desde,hasta){
  const meses=[...new Set([desde.slice(0,7),hasta.slice(0,7)])];
  const [W,R,FE,SU,VM,DM]=await Promise.all([trabajadores(true),rpc("horas_rango",{p_tok:S.tok,p_desde:desde,p_hasta:hasta}),rpc("festivos_listar",{p_tok:S.tok}),sustRango(desde,hasta),
    Promise.all(meses.map(m=>rpc("var_nomina_mes",{p_tok:S.tok,p_mes:m}).catch(()=>null))),
    datosMes(hasta).catch(()=>null)]);/* bolsa y lo elegido en el mes de «hasta» (una semana cuenta en el mes de su domingo) */
  const EXC=new Set();VM.forEach(x=>((x&&x.excluir)||[]).forEach(id=>EXC.add(id)));
  const FES=new Set(FE.map(x=>x.fecha)),RH={};R.forEach(x=>RH[x.trabajador+"|"+x.fecha]=x);
  const V0=VM.find(x=>x)||{},PL={};VM.forEach((x,i)=>{if(x)(x.filas||[]).forEach(r=>{(PL[r.trabajador]=PL[r.trabajador]||[]).push([meses[i],r.datos]);});});
  const lim=hasta<hoyISO()?hasta:hoyISO(),filas=[];
  W.filter(w=>w.activo&&w.rol!=="admin"&&w.jornada!=="externo"&&!EXC.has(w.id)).sort((a,b)=>a.nombre.localeCompare(b.nombre,"es")).forEach(w=>{
    const p={id:w.id,nombre:w.nombre,jornada:w.jornada||null,horas:0,noct:0,fd:0,fn:0,extra:0,exS:0,exD:0,fuera:0,sust:0,mot:new Set(),aus:{},pluses:"",
      conHorario:Object.keys(w.horario||{}).some(k=>((w.horario||{})[k]||[]).length),
      /* día a día (para Muse): */ dias:[],dom:[],fesD:[],sabEx:[],domEx:[],susL:[],ausL:[],exc:0,paid:0,nd:0};
    for(let f=desde;f<=lim;f=sumaD(f,1)){const x=RH[w.id+"|"+f],esF=FES.has(f),dow=new Date(f+"T12:00:00").getDay();p.nd++;
      const tr=(w.horario||{})[diaClave(f)]||[],own=horasTramos(tr),su=sustDe(SU,W,w.id,f);
      const def=esF?0:Math.max(own,su?su.h:0),fa=faltaDia(x,SU,w.id,f);
      const h=fa?0:(x&&x.trabajadas!=null?+x.trabajadas:def);
      if(fa){p.aus[fa]=(p.aus[fa]||0)+1;p.ausL.push({fecha:f,motivo:NOM_MUSE_FALTA[fa]||fa});}
      if(faltaNoResta(fa)||(esF&&h===0))p.exc+=own;
      const fdsFuera=(dow===0||dow===6)&&!horasTramos(tr);/* sábado o domingo que no está en su horario: todo es extra de fin de semana */
      if(h>0){const n=Math.min(h,horasNoche(tr)),d=h-n;p.horas+=h;p.dias.push(f);
        if(esF){}/* festivo del calendario: solo festivo diurno / nocturno, aunque sea domingo o fin de semana fuera de horario */
        else if(fdsFuera){if(dow===6){p.exS+=h;p.sabEx.push({fecha:f,horas:num2(h)});}else{p.exD+=h;p.domEx.push({fecha:f,horas:num2(h)});}}
        else if(dow===0)p.dom.push(f);/* plus festivo domingo: domingo de su horario */
        if(esF){p.fd+=d;p.fn+=n;if(d>0)p.fesD.push({fecha:f,horas:num2(d)});}else p.noct+=n;}
      const em=x&&x.extra_mano!=null?Math.min(h,+x.extra_mano):0;if(!fdsFuera||esF)p.extra+=em;p.paid+=em;
      p.fuera+=x?(+x.fuera||0):0;
      const sj=horasPorSust(own,su,esF,h);if(sj>0){p.sust+=sj;p.mot.add(sustTxt(su));p.susL.push({fecha:f,horas:num2(sj),sustituyeA:su.aus,motivo:String(su.mot||"").toLowerCase()});}}
    /* bolsa de la semana, como en el PDF: solo jornada completa y semana entera ya pasada */
    {const c=w.horas_contrato!=null&&w.horas_contrato!==""?+w.horas_contrato:35;
     p.bolsa=(w.jornada==="completa"&&p.nd===7&&lim===hasta&&desde>=BOLSA_INICIO)?num2(p.horas-p.paid-(c*p.nd/7-p.exc)):null;
     p.bolsaRep=w.jornada==="completa"&&DM&&DM.B&&DM.B[w.id]?DM.B[w.id].rep:null;}/* elección del mes (null: sin bolsa o no se pudo calcular) */
    const pl=(PL[w.id]||[]).map(([m,d])=>(meses.length>1?mesNom(m)+": ":"")+plusesTxt(d)).filter(Boolean);
    p.pluses=pl.join(" | ");p.motivo=[...p.mot].join(" · ");
    p.ausTxt=Object.keys(p.aus).map(k=>(NOM_FALTA[k]||k)+" "+p.aus[k]+" d").join(", ");
    filas.push(p);});
  return{ds:V0.ds||"",centro:V0.centro||"",desde,hasta,lim,filas};}
/* la tabla tal como la piden: una fila por persona */
const NOM_CAB=["Persona","Horas","Nocturnidad","Plus festivo domingo (días)","Festivo diurno (horas)","Festivo nocturno (horas)","Extra","Extra sábado (horas)","Extra domingo (horas)","Fuera de presupuesto","Sustitución","Motivo","Bolsa: elección","Bolsa a cobrar (horas)","Bolsa a compensar (horas)","Ausencias","Pluses y otros conceptos"];
const NOM_NOTA="Plus festivo domingo = domingos de su horario trabajados (días) · Extra sábado / domingo = horas de un fin de semana fuera de su horario · Festivo diurno y nocturno = horas en festivos del calendario · Nocturnidad = horas de su horario entre las 22:00 y las 6:00 · Festivo en domingo o fin de semana = solo festivo · Bolsa: elección del mes sobre la bolsa positiva (cobrar o compensar, nunca las dos)";
const nomFila=(p,fmt)=>[p.nombre,fmt(p.horas),fmt(p.noct),p.dom.length,fmt(p.fd),fmt(p.fn),fmt(p.extra),fmt(p.exS),fmt(p.exD),fmt(p.fuera),fmt(p.sust),p.motivo||"",bolsaTxt(p.bolsaRep),p.bolsaRep?fmt(p.bolsaRep.cobrar):"",p.bolsaRep?fmt(p.bolsaRep.compensar):"",p.ausTxt||"",p.pluses||""];
/* en el PDF la bolsa va en una sola columna («Cobrar 10 h · compensar 6 h») */
const nomFilaPdf=(p,fmt)=>{const r=nomFila(p,fmt);r.splice(13,2);return r;};
const nomCabTxt=V=>[V.centro?"Centro: "+V.centro:null,V.ds?"DS: "+V.ds:null].filter(Boolean).join("  ·  ");

/* Excel del mes con las variables */
async function variablesMesExcel(mes){const[y,m]=mes.slice(0,7).split("-").map(Number),ym=y+"-"+String(m).padStart(2,"0"),nd=new Date(y,m,0).getDate();
  let V;try{V=await variablesPeriodo(ym+"-01",ym+"-"+String(nd).padStart(2,"0"));}catch(e){toast(e.message);return;}
  const filas=[NOM_CAB].concat(V.filas.map(p=>nomFila(p,num2)));
  const buf=await ExcelFormato.libro([{nombre:"Variables ISS",filas}],{titulo:"Variables para nómina · "+mesNom(ym),sub:[nomCabTxt(V),"Horas hasta el "+fDMA(V.lim),NOM_NOTA].filter(Boolean).join("  ·  ")});
  const a=el("a",{href:URL.createObjectURL(new Blob([buf],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"})),download:"variables_nomina_"+ym+".xlsx"});
  document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);}

/* rellenar los pluses y otros conceptos de cada persona en un mes */
async function formVariables(mes){const ym=mes.slice(0,7);let R,W,DM;
  try{[R,W,DM]=await Promise.all([rpc("var_nomina_mes",{p_tok:S.tok,p_mes:ym}),trabajadores(true),datosMes(ym+"-01").catch(()=>null)]);}catch(e){toast(e.message);return;}
  const D={};(R.filas||[]).forEach(r=>D[r.trabajador]=r.datos||{});const EXC=new Set(R.excluir||[]);
  const BB=w=>w.jornada==="completa"&&DM&&DM.B&&DM.B[w.id]?DM.B[w.id]:null;/* bolsa del mes (solo jornada completa) */
  const ws=W.filter(w=>w.activo&&w.rol!=="admin"&&w.jornada!=="externo"&&!EXC.has(w.id)).sort((a,b)=>a.nombre.localeCompare(b.nombre,"es"));
  let cerrar=()=>{};
  const lista=el("div",{class:"lst"},ws.map(w=>el("button",{type:"button",class:"btn sec nom-per",style:"display:block;width:100%;text-align:left;margin:0 0 8px",onclick:()=>{cerrar();editar(w);}},[
    el("b",{text:w.nombre}),el("div",{class:"hint",style:"margin:2px 0 0",text:[plusesTxt(D[w.id]),BB(w)?"Bolsa: "+bolsaTxt(BB(w).rep):""].filter(Boolean).join(" · ")||"Nada este mes"})])));
  cerrar=dlg("Pluses y otros conceptos · "+mesNom(ym),el("div",null,[el("p",{class:"hint",style:"margin-top:0",text:"Lo que haya que informar este mes a cada persona. Escribe la cantidad o «sí»; lo que dejes vacío no sale en el informe."}),lista]),[{t:"Cerrar",cls:"sec"}]);
  function editar(w){const d=Object.assign({},D[w.id]||{});
    const campos=NOM_CONC.map(([k,n])=>k==="otro"?el("div",{class:"row",style:"gap:8px"},[fld("Otro plus (cuál)",inp(d.otro_txt,v=>d.otro_txt=v,{placeholder:"p. ej. plus transporte"})),fld("Cantidad",inp(d.otro,v=>d.otro=v,{placeholder:"sí o cantidad"}))])
      :fld(n,inp(d[k],v=>d[k]=v,{placeholder:k==="km"?"km del mes":"sí o cantidad","aria-label":n})));
    /* bolsa de horas: cobrar / compensar / repartir / pendiente (solo jornada completa) */
    const b=BB(w),bolsa=[];
    if(b){const disp=b.rep.disp,cob=el("div",{style:d.bolsa==="repartir"?"":"display:none"},[fld("Horas a cobrar (el resto se compensa)",inp(d.bolsa_cobrar,v=>d.bolsa_cobrar=v,{inputmode:"decimal",placeholder:"p. ej. 8","aria-label":"Horas a cobrar"}))]);
      bolsa.push(el("h3",{style:"margin:14px 0 4px",text:"Bolsa de horas"}),
        el("p",{class:"hint",style:"margin:0 0 6px",text:disp>0?"Bolsa positiva a final de mes: "+dec(disp)+" h. Se cobra o se compensa con días, nunca las dos: lo que se cobra se quita de la bolsa.":"La bolsa no está en positivo este mes: no hay nada que cobrar (lo que falta se compensa con días)."}),
        fld("Bolsa",sel([["","Pendiente"],["cobrar","Cobrar toda"],["compensar","Compensar toda (días)"],["repartir","Repartir: unas horas a cobrar y el resto a compensar"]],d.bolsa||"",v=>{d.bolsa=v;cob.style.display=v==="repartir"?"":"none";})),cob);}
    dlg(w.nombre+" · "+mesNom(ym),el("div",null,campos.concat([fld("Nota",inp(d.nota,v=>d.nota=v,{placeholder:"opcional"}))],bolsa)),
      [{t:"Volver",cls:"sec",fn:()=>{formVariables(ym);}},{t:"Guardar",cls:"ok",fn:async()=>{
        if(d.bolsa==="repartir"&&!/^\d{1,4}([.,]\d{1,2})?$/.test(String(d.bolsa_cobrar==null?"":d.bolsa_cobrar).trim())){toast("Escribe cuántas horas se cobran (por ejemplo 8 o 7,5)");return false;}
        if(d.bolsa!=="repartir")delete d.bolsa_cobrar;if(!d.bolsa)delete d.bolsa;
        try{await rpc("var_nomina_guardar",{p_tok:S.tok,p_mes:ym,p_trab:w.id,p_datos:d});}catch(e){toast(e.message);return false;}toast("Guardado");formVariables(ym);}}]);}}

/* ---------- semana para Muse (21/12/2026) ----------
   Al generar el informe semanal en PDF se guarda la semana en la tabla variables_semana (limpieza-cie), que Muse
   lee cada lunes (solo lectura). Una fila por semana ISO («2026-W51»); si se vuelve a generar, se sobrescribe.
   Solo nombre y horas: nada de teléfonos ni otros datos personales. null = la app no lo sabe; 0 = cero. */
function isoSemana(f){const d=new Date(f+"T12:00:00");d.setDate(d.getDate()+3-((d.getDay()+6)%7));return d.getFullYear()+"-W"+String(numSemana(f)).padStart(2,"0");}
function ahoraLocal(){const d=new Date(),o=-d.getTimezoneOffset(),p=n=>String(Math.floor(Math.abs(n))).padStart(2,"0");
  return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+"T"+p(d.getHours())+":"+p(d.getMinutes())+":"+p(d.getSeconds())+(o>=0?"+":"-")+p(o/60)+":"+p(o%60);}
function datosMuse(V){return{version:5,semana:isoSemana(V.desde),fechaInicio:V.desde,fechaFin:V.hasta,
  centro:V.centro||"INYECTAMETAL, S.A.",ds:V.ds||"0184786110",generadoEl:ahoraLocal(),
  personas:V.filas.map(p=>({nombre:p.nombre,jornada:p.jornada,horasTrabajadas:num2(p.horas),diasTrabajados:p.dias.slice(),
    plusTransporteFechas:p.dias.slice(),plusFestivoDomingos:p.dom.slice(),festivoDiurno:p.fesD,sabadosExtra:p.sabEx,domingosExtra:p.domEx,
    nocturnidadHoras:p.conHorario?num2(p.noct+p.fn):null,extraHoras:num2(p.extra),fueraPresupuestoHoras:num2(p.fuera),
    sustituciones:p.susL,bolsaHoras:p.bolsa,
    bolsaEleccion:p.bolsaRep?p.bolsaRep.eleccion:null,bolsaHorasCobrar:p.bolsaRep?p.bolsaRep.cobrar:null,bolsaHorasCompensar:p.bolsaRep?p.bolsaRep.compensar:null,
    bolsaCobrarFechas:p.bolsaRep?(p.bolsaRep.fechas||[]).map(x=>({fecha:x.fecha,horas:x.horas})):null,
    ausencias:p.ausL,notas:null}))};}
async function guardarSemanaMuse(V){const D=datosMuse(V);await rpc("variables_semana_guardar",{p_tok:S.tok,p_semana:D.semana,p_data:D});return D.semana;}
