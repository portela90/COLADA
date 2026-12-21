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
   · Nocturnidad = horas de su horario de ese día entre las 22:00 y las 6:00 (la app no guarda la hora real de entrada).
   · Pluses, km, dietas y retén se apuntan a mano cada mes (tabla var_nomina).
   Sale en el informe semanal (PDF y Excel) y como Excel del mes en «Resumen». */
const NOM_CONC=[["resp","Plus responsabilidad"],["turn","Plus turnicidad"],["cal","Plus calidad"],["abs","Plus absentismo"],["fes","Plus festivo"],["otro","Otro plus"],["km","Kilómetros"],["dietas","Dietas"],["reten","Retén"]];
const NOM_MUSE_FALTA={baja:"baja",vacaciones:"vacaciones",permiso:"permiso",formacion:"formacion",compensa:"compensa_bolsa",otro:"absentismo"};
const NOM_FALTA={baja:"Baja",vacaciones:"Vacaciones",permiso:"Permiso",formacion:"Formación",compensa:"Compensa bolsa",otro:"Otra falta"};
/* horas de un tramo [inicio, fin] que caen entre las 22:00 y las 6:00 (si el fin es antes que el inicio, pasa de medianoche) */
function horasNoche(tr){return(tr||[]).reduce((t,r)=>{let a=HM(r[0]),b=HM(r[1]);if(!(a>=0)||!(b>=0))return t;if(b<=a)b+=1440;
  const sol=(x,y)=>Math.max(0,Math.min(b,y)-Math.max(a,x));return t+(sol(0,360)+sol(1320,1800)+sol(2760,2880))/60;},0);}
function plusesTxt(d){if(!d)return"";return NOM_CONC.filter(([k])=>d[k]).map(([k,n])=>(k==="otro"&&d.otro_txt?d.otro_txt:n)+": "+d[k]).concat(d.nota?["Nota: "+d.nota]:[]).join(" · ");}
async function variablesPeriodo(desde,hasta){
  const meses=[...new Set([desde.slice(0,7),hasta.slice(0,7)])];
  const [W,R,FE,SU,VM]=await Promise.all([trabajadores(true),rpc("horas_rango",{p_tok:S.tok,p_desde:desde,p_hasta:hasta}),rpc("festivos_listar",{p_tok:S.tok}),sustRango(desde,hasta),
    Promise.all(meses.map(m=>rpc("var_nomina_mes",{p_tok:S.tok,p_mes:m}).catch(()=>null)))]);
  const FES=new Set(FE.map(x=>x.fecha)),RH={};R.forEach(x=>RH[x.trabajador+"|"+x.fecha]=x);
  const V0=VM.find(x=>x)||{},PL={};VM.forEach((x,i)=>{if(x)(x.filas||[]).forEach(r=>{(PL[r.trabajador]=PL[r.trabajador]||[]).push([meses[i],r.datos]);});});
  const lim=hasta<hoyISO()?hasta:hoyISO(),filas=[];
  W.filter(w=>w.activo&&w.rol!=="admin"&&w.jornada!=="externo").sort((a,b)=>a.nombre.localeCompare(b.nombre,"es")).forEach(w=>{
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
        if(fdsFuera){if(dow===6){p.exS+=h;p.sabEx.push({fecha:f,horas:num2(h)});}else{p.exD+=h;p.domEx.push({fecha:f,horas:num2(h)});}}
        else if(dow===0)p.dom.push(f);/* plus festivo domingo: domingo de su horario (aunque también sea festivo del calendario) */
        if(esF){p.fd+=d;p.fn+=n;if(d>0)p.fesD.push({fecha:f,horas:num2(d)});}else p.noct+=n;}
      const em=x&&x.extra_mano!=null?Math.min(h,+x.extra_mano):0;if(!fdsFuera)p.extra+=em;p.paid+=em;
      p.fuera+=x?(+x.fuera||0):0;
      const sj=horasPorSust(own,su,esF,h);if(sj>0){p.sust+=sj;p.mot.add(sustTxt(su));p.susL.push({fecha:f,horas:num2(sj),sustituyeA:su.aus,motivo:String(su.mot||"").toLowerCase()});}}
    /* bolsa de la semana, como en el PDF: solo jornada completa y semana entera ya pasada */
    {const c=w.horas_contrato!=null&&w.horas_contrato!==""?+w.horas_contrato:35;
     p.bolsa=(w.jornada==="completa"&&p.nd===7&&lim===hasta&&desde>=BOLSA_INICIO)?num2(p.horas-p.paid-(c*p.nd/7-p.exc)):null;}
    const pl=(PL[w.id]||[]).map(([m,d])=>(meses.length>1?mesNom(m)+": ":"")+plusesTxt(d)).filter(Boolean);
    p.pluses=pl.join(" | ");p.motivo=[...p.mot].join(" · ");
    p.ausTxt=Object.keys(p.aus).map(k=>(NOM_FALTA[k]||k)+" "+p.aus[k]+" d").join(", ");
    filas.push(p);});
  return{ds:V0.ds||"",centro:V0.centro||"",desde,hasta,lim,filas};}
/* la tabla tal como la piden: una fila por persona */
const NOM_CAB=["Persona","Horas","Nocturnidad","Plus festivo domingo (días)","Festivo diurno (horas)","Festivo nocturno (horas)","Extra","Extra sábado (horas)","Extra domingo (horas)","Fuera de presupuesto","Sustitución","Motivo","Ausencias","Pluses y otros conceptos"];
const NOM_NOTA="Plus festivo domingo = domingos de su horario trabajados (días) · Extra sábado / domingo = horas de un fin de semana fuera de su horario · Festivo diurno y nocturno = horas en festivos del calendario · Nocturnidad = horas de su horario entre las 22:00 y las 6:00";
const nomFila=(p,fmt)=>[p.nombre,fmt(p.horas),fmt(p.noct),p.dom.length,fmt(p.fd),fmt(p.fn),fmt(p.extra),fmt(p.exS),fmt(p.exD),fmt(p.fuera),fmt(p.sust),p.motivo||"",p.ausTxt||"",p.pluses||""];
const nomCabTxt=V=>[V.centro?"Centro: "+V.centro:null,V.ds?"DS: "+V.ds:null].filter(Boolean).join("  ·  ");

/* Excel del mes con las variables */
async function variablesMesExcel(mes){const[y,m]=mes.slice(0,7).split("-").map(Number),ym=y+"-"+String(m).padStart(2,"0"),nd=new Date(y,m,0).getDate();
  let V;try{V=await variablesPeriodo(ym+"-01",ym+"-"+String(nd).padStart(2,"0"));}catch(e){toast(e.message);return;}
  const filas=[NOM_CAB].concat(V.filas.map(p=>nomFila(p,num2)));
  const buf=await ExcelFormato.libro([{nombre:"Variables ISS",filas}],{titulo:"Variables para nómina · "+mesNom(ym),sub:[nomCabTxt(V),"Horas hasta el "+fDMA(V.lim),NOM_NOTA].filter(Boolean).join("  ·  ")});
  const a=el("a",{href:URL.createObjectURL(new Blob([buf],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"})),download:"variables_nomina_"+ym+".xlsx"});
  document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);}

/* rellenar los pluses y otros conceptos de cada persona en un mes */
async function formVariables(mes){const ym=mes.slice(0,7);let R,W;
  try{[R,W]=await Promise.all([rpc("var_nomina_mes",{p_tok:S.tok,p_mes:ym}),trabajadores(true)]);}catch(e){toast(e.message);return;}
  const D={};(R.filas||[]).forEach(r=>D[r.trabajador]=r.datos||{});
  const ws=W.filter(w=>w.activo&&w.rol!=="admin"&&w.jornada!=="externo").sort((a,b)=>a.nombre.localeCompare(b.nombre,"es"));
  let cerrar=()=>{};
  const lista=el("div",{class:"lst"},ws.map(w=>el("button",{type:"button",class:"btn sec nom-per",style:"display:block;width:100%;text-align:left;margin:0 0 8px",onclick:()=>{cerrar();editar(w);}},[
    el("b",{text:w.nombre}),el("div",{class:"hint",style:"margin:2px 0 0",text:plusesTxt(D[w.id])||"Nada este mes"})])));
  cerrar=dlg("Pluses y otros conceptos · "+mesNom(ym),el("div",null,[el("p",{class:"hint",style:"margin-top:0",text:"Lo que haya que informar este mes a cada persona. Escribe la cantidad o «sí»; lo que dejes vacío no sale en el informe."}),lista]),[{t:"Cerrar",cls:"sec"}]);
  function editar(w){const d=Object.assign({},D[w.id]||{});
    const campos=NOM_CONC.map(([k,n])=>k==="otro"?el("div",{class:"row",style:"gap:8px"},[fld("Otro plus (cuál)",inp(d.otro_txt,v=>d.otro_txt=v,{placeholder:"p. ej. plus transporte"})),fld("Cantidad",inp(d.otro,v=>d.otro=v,{placeholder:"sí o cantidad"}))])
      :fld(n,inp(d[k],v=>d[k]=v,{placeholder:k==="km"?"km del mes":"sí o cantidad","aria-label":n})));
    dlg(w.nombre+" · "+mesNom(ym),el("div",null,campos.concat([fld("Nota",inp(d.nota,v=>d.nota=v,{placeholder:"opcional"}))])),
      [{t:"Volver",cls:"sec",fn:()=>{formVariables(ym);}},{t:"Guardar",cls:"ok",fn:async()=>{await rpc("var_nomina_guardar",{p_tok:S.tok,p_mes:ym,p_trab:w.id,p_datos:d});toast("Guardado");formVariables(ym);}}]);}}

/* ---------- semana para Muse (21/12/2026) ----------
   Al generar el informe semanal en PDF se guarda la semana en la tabla variables_semana (limpieza-cie), que Muse
   lee cada lunes (solo lectura). Una fila por semana ISO («2026-W51»); si se vuelve a generar, se sobrescribe.
   Solo nombre y horas: nada de teléfonos ni otros datos personales. null = la app no lo sabe; 0 = cero. */
function isoSemana(f){const d=new Date(f+"T12:00:00");d.setDate(d.getDate()+3-((d.getDay()+6)%7));return d.getFullYear()+"-W"+String(numSemana(f)).padStart(2,"0");}
function ahoraLocal(){const d=new Date(),o=-d.getTimezoneOffset(),p=n=>String(Math.floor(Math.abs(n))).padStart(2,"0");
  return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+"T"+p(d.getHours())+":"+p(d.getMinutes())+":"+p(d.getSeconds())+(o>=0?"+":"-")+p(o/60)+":"+p(o%60);}
function datosMuse(V){return{version:4,semana:isoSemana(V.desde),fechaInicio:V.desde,fechaFin:V.hasta,
  centro:V.centro||"INYECTAMETAL, S.A.",ds:V.ds||"0184786110",generadoEl:ahoraLocal(),
  personas:V.filas.map(p=>({nombre:p.nombre,jornada:p.jornada,horasTrabajadas:num2(p.horas),diasTrabajados:p.dias.slice(),
    plusTransporteFechas:p.dias.slice(),plusFestivoDomingos:p.dom.slice(),festivoDiurno:p.fesD,sabadosExtra:p.sabEx,domingosExtra:p.domEx,
    nocturnidadHoras:p.conHorario?num2(p.noct+p.fn):null,extraHoras:num2(p.extra),fueraPresupuestoHoras:num2(p.fuera),
    sustituciones:p.susL,bolsaHoras:p.bolsa,ausencias:p.ausL,notas:null}))};}
async function guardarSemanaMuse(V){const D=datosMuse(V);await rpc("variables_semana_guardar",{p_tok:S.tok,p_semana:D.semana,p_data:D});return D.semana;}
