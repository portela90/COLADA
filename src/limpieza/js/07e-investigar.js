/* ===== INVESTIGAR (solo el jefe) =====
   Para justificar las horas del equipo y demostrar los problemas que se repiten:
   - Saturación: horas de jornada de cada uno (como en «Horas del día») frente al tiempo registrado en sus trabajos.
   - Tiempo perdido en problemas: fugas y derrames de aceite o taladrina, agua, desbordamientos, suelo resbaladizo, roturas.
   - Sitios que se repiten: máquina o zona, cuántas veces, cada cuántos días y si sigue pasando. Ficha con todas las veces.
   - Informes en PDF y Excel. Solo tiempo, sin euros. Sale de los trabajos y las horas: no cambia nada. */
const INV_CAT=[["aceite","Fugas y derrames de aceite"],["taladrina","Fugas y derrames de taladrina"],["agua","Agua y filtraciones"],["desborde","Desbordamientos"],
  ["resbala","Suelo resbaladizo"],["rotura","Roturas y averías"],["otro","Otros problemas"]];
const invCatN=k=>(INV_CAT.find(x=>x[0]===k)||[k,k])[1];
const INV_PROB=/(derram|fuga|pierd|perdid|gotea|goteo|charco|mancha|desbord|rebos|filtrac|gotera|inund|humedad|resbal|roto|rota|rotura|averi|estropead|no funciona)/;
/* tipo de problema de un trabajo (null = trabajo normal) */
function invCat(o){const t=sinAcento((o.titulo||"")+" "+(o.descripcion||""));if(!INV_PROB.test(t))return null;
  if(/(aceite|hidraulic)/.test(t))return"aceite";if(/taladrin/.test(t))return"taladrina";if(/(desbord|rebos)/.test(t))return"desborde";
  if(/(agua|filtrac|lluvia|gotera|inund|humedad)/.test(t))return"agua";if(/resbal/.test(t))return"resbala";
  if(/(roto|rota|rotura|averi|estropead|no funciona)/.test(t))return"rotura";return"otro";}
/* dónde: la máquina si el lugar empieza por ella (F19, H-F66 → F66, M3, «F29 · Nave 1» → F29); si no, el lugar tal cual
   (sin mayúsculas de más: «MORIZ» = «Moriz»); sin lugar, la máquina o la nave que se nombre en el título, y si no, la nave */
const invCod=m=>m[1].toUpperCase()+(+m[2]);
function invSitio(o){const l=String(o.lugar||"").trim().replace(/\s+/g," ");
  /* nombre enseñado en el diccionario («punto de consumo junto a m3» → «Punto de consumo M3») */
  const DL=typeof INV_DIC!=="undefined"?INV_DIC.filter(x=>x.tipo==="lugar"&&x.valor).map(x=>({p:sinAcento(x.palabra).toLowerCase(),v:x.valor})).sort((a,b)=>b.p.length-a.p.length):[];
  const dicEn=txt=>{const k=sinAcento(txt).toLowerCase().replace(/\s+/g," ");const d=DL.find(x=>x.p===k)||DL.find(x=>new RegExp("(^|[^a-z0-9])"+x.p.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"($|[^a-z0-9])").test(k));return d?d.v:null;};
  if(l){const d=dicEn(l);if(d)return d;}
  /* ronda 3: sin lugar (o solo «Nave 1»), el sitio enseñado que nombre el título («Suelo Brother y Moriz» → Brother y Moriz) */
  if(!l||/^nave \d\s*[ab]?$/i.test(l)){const d=dicEn([o.titulo,o.descripcion].filter(Boolean).join(" "));if(d)return d;}
  let m=l.match(/^(?:H-)?([FM])\s?-?(\d{1,3})\b/i);if(m)return invCod(m);
  if(l){const t=l.toLowerCase().replace(/\bnave (\d)/g,"Nave $1");return t.charAt(0).toUpperCase()+t.slice(1);}
  const tt=[o.titulo,o.descripcion].filter(Boolean).join(" ");m=tt.match(/\b(?:H-)?([FM])\s?-?(\d{1,3})\b/);if(m)return invCod(m);
  /* ronda 4: sin lugar, la nave que diga el título («Limpieza pasillo Nave 2» → Nave 2; «las 2 naves» → Nave 1 y 2) */
  const tn=sinAcento(tt).toLowerCase();if(/\b(las (2|dos) naves|ambas naves|nave 1 y 2)\b/.test(tn))return"Nave 1 y 2";
  /* ronda 5: también «Nave II», «N2», «N-1B» (N1 y N-1B son la Nave 1); si nombra las dos, Nave 1 y 2 */
  const nv=new Set();for(const x of tn.matchAll(/\b(?:nave\s*(1|2|ii|i)|n-?(1|2)[ab]?)\b/g)){const v=x[1]||x[2];nv.add(v==="ii"?"2":v==="i"?"1":v);}
  if(nv.size>1)return"Nave 1 y 2";if(nv.size)return"Nave "+[...nv][0];return o.nave||"Sin lugar";}
/* para juntar el mismo trabajo escrito de formas distintas («Derrame taladrina» = «Derrame de taladrina») */
const invClave=o=>sinAcento(String(o.titulo||"").replace(/\s*·.*$/,"")).replace(/[^a-z0-9ñ ]/g," ").split(/\s+/).filter(w=>w&&!VACIAS.has(w)).join(" ");
/* tiempos propuestos (07g): para los trabajos hechos sin «Empezar» y sin tiempo estimado */
const INV_TPROP={};
const invMin=o=>o.estado!=="hecha"?0:(o.minutos!=null&&+o.minutos>=0?+o.minutos:(+o.minutos_est||INV_TPROP[o.tarea_id?"f:"+o.tarea_id:o.habitual_id?"h:"+o.habitual_id:"a:"+invClave(o)]||0));
const invReal=o=>o.estado==="hecha"&&o.minutos!=null&&!o.tiempo_auto;
/* hueco entre dos trabajos seguidos de la misma persona que cuenta como desplazamiento y preparación (ir a por material,
   cambiar de nave, recoger…); más largo, queda como tiempo sin justificar */
const INV_HUECO=30;
/* tiempo real que no puede ser (trabajo que se quedó abierto): se cuenta lo previsto y sale para revisar */
const invDudosa=o=>{if(!invReal(o))return null;const m=+o.minutos,e=+o.minutos_est||0;if(m>480)return"más de 8 h abierto";if(e&&m>3*e&&m>120)return"el triple de lo previsto ("+invH(e)+")";return null;};
const invDias=(a,b)=>Math.round((new Date(b+"T12:00:00")-new Date(a+"T12:00:00"))/864e5);
const invH=m=>{m=Math.round(m||0);const h=Math.floor(m/60),r=m%60;return h?(r?h+" h "+r+" min":h+" h"):r+" min";};
const invPct=(a,b)=>b?Math.round(a*100/b):null;
const DIAS_INV=["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];

/* periodos */
function invPeriodo(k){const h=hoyISO(),y=h.slice(0,4),m=+h.slice(5,7);
  if(k==="mesant"){const pm=m===1?12:m-1,py=m===1?+y-1:+y;const ini=py+"-"+String(pm).padStart(2,"0")+"-01";return{d0:ini,d1:sumaD(h.slice(0,8)+"01",-1),t:"el mes pasado"};}
  if(k==="3m")return{d0:sumaD(h,-89),d1:h,t:"los últimos 3 meses"};
  if(k==="ano")return{d0:y+"-01-01",d1:h,t:"este año"};
  if(k==="sem")return{d0:lunesDe(h),d1:h,t:"esta semana"};
  return{d0:h.slice(0,8)+"01",d1:h,t:"este mes"};}
const invAnterior=(d0,d1)=>{const n=invDias(d0,d1)+1;return{d0:sumaD(d0,-n),d1:sumaD(d0,-1)};};

/* horas de jornada de cada uno, día a día (las mismas que «Horas del día» y el Excel del mes) */
function invJornadas(W,R,FE,SU,d0,d1){const FES=new Set((FE||[]).map(x=>x.fecha)),RH={};(R||[]).forEach(x=>RH[x.trabajador+"|"+x.fecha]=x);
  const lim=d1<hoyISO()?d1:hoyISO();const out={};
  W.filter(w=>w.activo&&w.rol!=="admin"&&w.jornada!=="externo").forEach(w=>{const o=out[w.nombre]={w,min:0,dias:0,faltas:0,D:{}};
    for(let f=d0;f<=lim;f=sumaD(f,1)){const x=RH[w.id+"|"+f],esF=FES.has(f),own=horasTramos((w.horario||{})[diaClave(f)]||[]),su=sustDe(SU,W,w.id,f);
      const fa=faltaDia(x,SU,w.id,f),h=fa?0:(x&&x.trabajadas!=null?+x.trabajadas:(esF?0:Math.max(own,su?su.h:0)));o.min+=h*60;if(h>0)o.dias++;if(fa)o.faltas++;o.D[f]=h*60;}});
  return out;}

/* todos los cálculos del periodo */
function invDatos(O,J,d0,d1,Oant){
  const en=o=>o.fecha>=d0&&o.fecha<=d1&&!o.borrado;const L=O.filter(en);
  const H=L.filter(o=>o.estado==="hecha");
  /* saturación, día a día: trabajos + huecos cortos entre trabajos (desplazamiento y preparación), como mucho su jornada de ese día */
  const per={};Object.keys(J).forEach(n=>per[n]={n,jor:0,dias:J[n].dias,faltas:J[n].faltas,min:0,desp:0,cont:0,sin:0,prob:0,plan:0,otros:0,nt:0,real:0,sinJor:0});
  const PD={},raros=[];H.forEach(o=>{const n=o.hecho_por_n;if(!n||!per[n])return;(PD[n+"|"+o.fecha]=PD[n+"|"+o.fecha]||[]).push(o);});
  Object.keys(per).forEach(n=>{const p=per[n],Jd=J[n].D,dias=new Set(Object.keys(Jd).filter(f=>Jd[f]>0));
    Object.keys(PD).forEach(k=>{if(k.indexOf(n+"|")===0)dias.add(k.slice(n.length+1));});
    [...dias].sort().forEach(f=>{if(f<d0||f>d1)return;const L=PD[n+"|"+f]||[],jor=Jd[f]||0;let reg=0;
      L.forEach(o=>{const du=invDudosa(o);let m=invMin(o);if(du){m=+o.minutos_est||0;raros.push({f,n,t:o.titulo,min:+o.minutos,motivo:du+(m?": se cuenta lo previsto":": no se cuenta")});}
        reg+=m;p.nt++;if(invReal(o))p.real++;if(invCat(o))p.prob+=m;else if(o.origen==="fija")p.plan+=m;else p.otros+=m;});
      const R=L.filter(o=>invReal(o)&&!invDudosa(o)&&o.inicio&&o.fin).sort((a,b)=>String(a.inicio).localeCompare(String(b.inicio)));let desp=0,finAnt=null;
      R.forEach(o=>{const ini=Date.parse(o.inicio),fin=Date.parse(o.fin);if(finAnt!=null){const g=(ini-finAnt)/60000;if(g>0&&g<=INV_HUECO)desp+=g;}finAnt=finAnt==null?fin:Math.max(finAnt,fin);});
      if(!jor){if(reg>0){p.sinJor+=reg;raros.push({f,n,t:L.length+(L.length===1?" trabajo":" trabajos"),min:reg,motivo:"trabajo en un día sin horas de jornada: no cuenta en la saturación"});}return;}
      const tot=reg+desp;p.jor+=jor;p.min+=reg;p.desp+=desp;p.cont+=Math.min(tot,jor);(p.D=p.D||{})[f]={jor,cont:Math.min(tot,jor)};
      if(tot>jor*1.15)raros.push({f,n,t:L.length+(L.length===1?" trabajo":" trabajos"),min:tot,motivo:"más tiempo apuntado que su jornada ("+invH(jor)+")"+(L.some(o=>o.origen==="excel")?", del Excel del fin de semana (puede ser trabajo de todo el equipo)":"")+": se cuenta su jornada"});});
    p.sin=Math.max(0,p.jor-p.cont);});
  raros.sort((a,b)=>b.f.localeCompare(a.f)||a.n.localeCompare(b.n));
  const sat=Object.values(per).filter(p=>p.jor>0||p.nt>0).sort((a,b)=>(invPct(b.cont,b.jor)||0)-(invPct(a.cont,a.jor)||0));
  /* problemas */
  const P=L.filter(o=>invCat(o));const Pant=(Oant||[]).filter(o=>invCat(o));
  const tipos=INV_CAT.map(([k,t])=>{const X=P.filter(o=>invCat(o)===k);return{k,t,n:X.length,min:X.reduce((s,o)=>s+invMin(o),0),ant:Pant.filter(o=>invCat(o)===k).length,
    sitios:new Set(X.map(invSitio)).size};}).filter(x=>x.n||x.ant);
  /* sitios que se repiten: mismo sitio y mismo tipo de problema */
  const G={};P.forEach(o=>{const k=invSitio(o)+"|"+invCat(o);const g=G[k]=G[k]||{sitio:invSitio(o),cat:invCat(o),L:[],min:0};g.L.push(o);g.min+=invMin(o);});
  const hoy=hoyISO();
  const rep=Object.values(G).filter(g=>g.L.length>=2).map(g=>{g.L.sort((a,b)=>(a.fecha+(a.creado||"")).localeCompare(b.fecha+(b.creado||"")));
    const pri=g.L[0].fecha,ult=g.L[g.L.length-1].fecha;g.n=g.L.length;g.pri=pri;g.ult=ult;g.cada=g.n>1?invDias(pri,ult)/(g.n-1):null;g.sigue=invDias(ult,hoy)<=14;
    g.ant=Pant.filter(o=>invSitio(o)===g.sitio&&invCat(o)===g.cat).length;return g;})
    .sort((a,b)=>b.n-a.n||b.min-a.min);
  /* qué trabajos se llevan el tiempo */
  const T={};H.forEach(o=>{const k=invClave(o)||"(sin título)";const t=T[k]=T[k]||{nom:{},n:0,min:0,max:0,real:0,prob:!!invCat(o),plan:o.origen==="fija",L:[]};t.nom[o.titulo]=(t.nom[o.titulo]||0)+1;t.L.push(o);
    const m=invMin(o);t.n++;t.min+=m;t.max=Math.max(t.max,m);if(invReal(o))t.real++;});
  const trab=Object.values(T).map(t=>Object.assign(t,{t:Object.entries(t.nom).sort((a,b)=>b[1]-a[1])[0][0].replace(/\s*·.*$/,"")})).sort((a,b)=>b.min-a.min);
  /* cuándo pasan los problemas */
  const dia=[0,0,0,0,0,0,0];P.forEach(o=>{dia[new Date(o.fecha+"T12:00:00").getDay()]++;});
  const sum=k=>sat.reduce((s,p)=>s+p[k],0);
  const ap=sat.filter(p=>p.nt>0);/* los que apuntan sus trabajos */
  const tot={jorAp:ap.reduce((s,p)=>s+p.jor,0),contAp:ap.reduce((s,p)=>s+p.cont,0),sinNada:sat.filter(p=>!p.nt&&p.jor>0),jor:sum("jor"),min:sum("min"),desp:sum("desp"),cont:sum("cont"),sin:sum("sin"),prob:P.reduce((s,o)=>s+invMin(o),0),np:P.length,nt:H.length,real:H.filter(invReal).length};
  return{L,H,sat,tipos,rep,trab,dia,tot,P,raros};}

const invNivel=p=>p==null?"":p>=85?"bad":p>=60?"ok":"warn";
const invNivelTxt=p=>p==null?"":p>=85?"muy cargado":p>=60?"normal":"poco registrado";

async function vInvestigar(v){S.inv=S.inv||Object.assign({k:"mes"},invPeriodo("mes"));const F=S.inv;const re=()=>pinta();
  const chips=el("div",{class:"chips",style:"margin:0 0 8px"},[["sem","Esta semana"],["mes","Este mes"],["mesant","Mes pasado"],["3m","3 meses"],["ano","Este año"]].map(([k,t])=>
    el("button",{type:"button",class:"chip","aria-pressed":String(F.k===k),text:t,onclick:()=>{S.inv=Object.assign({k},invPeriodo(k));re();}})));
  const fechas=el("div",{class:"row",style:"margin:0 0 12px"},[fld("Desde",inp(F.d0,x=>{if(x){S.inv=Object.assign({},F,{k:"",d0:x,t:"del "+fDM(x)+" al "+fDM(F.d1)});re();}},{type:"date"})),
    fld("Hasta",inp(F.d1,x=>{if(x){S.inv=Object.assign({},F,{k:"",d1:x,t:"del "+fDM(F.d0)+" al "+fDM(x)});re();}},{type:"date"}))]);
  v.appendChild(el("div",{class:"card"},[el("div",{class:"bd"},[el("p",{class:"hint",style:"margin-top:0",text:"Saturación del equipo, tiempo que se va en fugas y derrames, y las máquinas o zonas donde se repiten. Solo lo ves tú."}),chips,fechas])]));
  Object.keys(INV_CACHE).forEach(k=>delete INV_CACHE[k]);v.appendChild(invPreguntaCard(F));
  const box=el("div",null,el("div",{class:"card"},el("div",{class:"empty",text:"Cargando…"})));v.appendChild(box);
  if(F.d0>F.d1){box.textContent="";box.appendChild(el("div",{class:"empty",text:"La fecha «desde» es después de «hasta»."}));return;}
  const A=invAnterior(F.d0,F.d1);let O,W,R,FE,SU,TF,HB;
  /* los tiempos se calculan con los últimos 4 meses como poco */
  const d4=sumaD(hoyISO(),-120),dIni=A.d0<d4?A.d0:d4;
  try{[O,W,R,FE,SU,,TF,HB]=await Promise.all([rpc("ots_rango",{p_tok:S.tok,p_desde:dIni,p_hasta:F.d1}),trabajadores(true),rpc("horas_rango",{p_tok:S.tok,p_desde:F.d0,p_hasta:F.d1}),rpc("festivos_listar",{p_tok:S.tok}),sustRango(F.d0,F.d1),invDicCarga(),
    rpc("tareas",{p_tok:S.tok}).catch(()=>[]),habituales(true)]);}
  catch(e){box.textContent="";box.appendChild(el("div",{class:"empty",text:e.message}));return;}
  const J=invJornadas(W,R,FE,SU,F.d0,F.d1);const Oant=O.filter(o=>o.fecha>=A.d0&&o.fecha<=A.d1&&!o.borrado);
  const TT=invTiempos(O,TF,HB);invUsaTiempos(TT);
  const X=invDatos(O,J,F.d0,F.d1,Oant);S.invX={X,F,A,J,O,W,TF:TF||[],HB:HB||[],T:TT,re};box.textContent="";
  const T=X.tot;
  box.appendChild(el("div",{class:"kpis"},[["Saturación del equipo",T.jor?invPct(T.cont,T.jor)+" %":"—"]].concat(T.sinNada.length&&T.jorAp?[["De quien apunta sus trabajos",invPct(T.contAp,T.jorAp)+" %"]]:[]).concat([["Horas de jornada",invH(T.jor)],["En trabajos",invH(T.min)],["Desplazamiento y preparación",invH(T.desp)],["Sin justificar",invH(T.sin)],["Perdidas en problemas",invH(T.prob)]]).map(([a,b])=>el("div",null,[el("b",{text:String(b)}),el("small",{text:a})]))));
  box.appendChild(el("div",{class:"row",style:"margin:0 0 12px"},[el("button",{class:"btn",text:"Informe PDF",onclick:async e=>{e.target.disabled=true;try{bajar(await invPDF(X,F,A),"investigacion-limpieza-"+F.d0+"_"+F.d1+".pdf");}catch(er){toast(er.message);}e.target.disabled=false;}}),
    el("button",{class:"btn sec",text:"Excel",onclick:async e=>{e.target.disabled=true;try{bajar(await invXLSX(X,F),"investigacion-limpieza-"+F.d0+"_"+F.d1+".xlsx");}catch(er){toast(er.message);}e.target.disabled=false;}})]));
  /* saturación */
  box.appendChild(el("div",{class:"card",id:"invSat"},[el("div",{class:"hd"},[el("h2",{text:"Saturación de cada trabajador"}),el("span",{class:"der sub",text:F.t})]),el("div",{class:"bd"},[
    el("p",{class:"hint",style:"margin-top:0",text:"Saturación = (tiempo en trabajos + desplazamiento y preparación) / horas de jornada. «Desplazamiento y preparación» son los huecos de hasta "+INV_HUECO+" min entre un trabajo y el siguiente (ir a por material, cambiar de nave, recoger). Lo que queda es tiempo sin justificar."}),
    X.tot.sinNada.length?el("div",{class:"aviso",style:"margin:0 0 10px"},[(X.tot.sinNada.length===1?"1 persona no tiene":X.tot.sinNada.length+" personas no tienen")+" ningún trabajo apuntado a su nombre: "+X.tot.sinNada.map(p=>p.n).join(", "),
      el("small",{text:"Toda su jornada ("+invH(X.tot.sinNada.reduce((s,p)=>s+p.jor,0))+") sale sin justificar y baja la saturación del equipo. Si sus trabajos los apunta otra persona (el encargado, el Excel del fin de semana…) o no pueden entrar en la app, la saturación real es más alta: la de quien sí apunta es "+(X.tot.jorAp?invPct(X.tot.contAp,X.tot.jorAp)+" %":"—")+"."})]):null,
    X.sat.length?el("table",{class:"g-tab"},[el("thead",null,el("tr",null,["Persona","Jornada","Trabajos","Despl. y prep.","Sin justificar","Saturación"].map(h=>el("th",{text:h})))),
      el("tbody",null,X.sat.map(p=>{const pc=invPct(p.cont,p.jor);return el("tr",{style:"cursor:pointer",title:"Ver su ficha",onclick:()=>invFichaPersona(p)},[el("td",null,[el("b",{style:"color:var(--acc)",text:p.n+" ›"}),el("div",{class:"bar"+(pc>=85?" llena":""),style:"margin-top:4px"},el("i",{style:"width:"+Math.min(100,pc||0)+"%"})),
          el("small",{class:"hint",style:"display:block;margin:2px 0 0",text:p.nt+(p.nt===1?" trabajo":" trabajos")+(p.nt&&p.real<p.nt?" · "+invPct(p.real,p.nt)+" % con tiempo real":"")})]),
        el("td",{text:invH(p.jor)}),el("td",{text:invH(p.min)}),el("td",{text:p.desp?invH(p.desp):"—"}),el("td",{text:invH(p.sin)}),el("td",null,pc==null?"—":el("span",{class:"pill "+invNivel(pc),text:pc+" %"}))]);}))]):el("p",{class:"hint",text:"Nadie tiene horas ni trabajos en este periodo."}),
    el("p",{class:"hint",text:"Pulsa una persona para ver su saturación día a día y todos sus trabajos. Rojo: 85 % o más (muy cargado). Los trabajos sin «Empezar» cuentan con su tiempo estimado y no dan huecos: pulsar «Empezar» y «Terminar» sube la saturación real. Un día nunca cuenta más que su jornada."})])]));
  /* 2/12/2026: buscar a una persona directamente (su ficha y su informe para el encargado) */
  const gente=X.sat.slice().sort((a,b)=>a.n.localeCompare(b.n,"es"));
  if(gente.length)box.insertBefore(el("div",{class:"card",id:"invPersona"},[el("div",{class:"hd"},el("h2",{text:"Trabajos de una persona"})),el("div",{class:"bd"},[
    el("p",{class:"hint",style:"margin-top:0",text:"Lo que ha hecho una persona en el periodo de arriba (elige «3 meses», «Este año» o tus fechas): mes a mes, por trabajo y uno a uno, con informe en PDF o Excel para el encargado."}),
    el("select",{id:"invPerSel","aria-label":"Persona",style:"max-width:100%",onchange:e=>{const q=gente.find(x=>x.n===e.target.value);e.target.value="";if(q)invFichaPersona(q);}},
      [el("option",{value:"",text:"Elige una persona…"})].concat(gente.map(q=>el("option",{value:q.n,text:q.n+" · "+q.nt+(q.nt===1?" trabajo":" trabajos")}))))])]),box.querySelector("#invSat"));
  box.appendChild(invCardPasar(S.invX));
  /* tiempos que no cuadran */
  if(X.raros.length)box.appendChild(el("details",{class:"card",id:"invRaros"},[el("summary",{class:"hd",style:"cursor:pointer"},[el("h2",{text:"Tiempos que no cuadran"}),el("span",{class:"pill warn",text:String(X.raros.length)})]),el("div",{class:"bd"},[
    el("p",{class:"hint",style:"margin-top:0",text:"No deforman la saturación (ya están ajustados), pero conviene revisarlos: trabajos que se quedaron abiertos, días con más trabajo apuntado que horas y trabajo en días sin horas."}),
    el("table",{class:"g-tab"},[el("thead",null,el("tr",null,["Día","Persona","Qué","Tiempo","Por qué"].map(h=>el("th",{text:h})))),
      el("tbody",null,X.raros.slice(0,60).map(r=>el("tr",null,[el("td",{text:fCorta(r.f)}),el("td",{text:r.n}),el("td",{text:r.t}),el("td",{text:invH(r.min)}),el("td",{text:r.motivo})])))])])]));
  /* tiempo perdido por tipo */
  box.appendChild(el("div",{class:"card",id:"invTipos"},[el("div",{class:"hd"},[el("h2",{text:"Tiempo perdido en problemas"}),el("span",{class:"der sub",text:X.P.length+" avisos"})]),el("div",{class:"bd"},[
    X.tipos.length?el("table",{class:"g-tab"},[el("thead",null,el("tr",null,["Problema","Veces","Tiempo","Media","Sitios","Antes"].map(h=>el("th",{text:h})))),
      el("tbody",null,X.tipos.map(t=>el("tr",null,[el("td",{text:t.t}),el("td",{text:String(t.n)}),el("td",{text:invH(t.min)}),el("td",{text:t.n?invH(t.min/t.n):"—"}),el("td",{text:String(t.sitios)}),
        el("td",null,el("span",{class:"pill "+(t.n>t.ant?"bad":t.n<t.ant?"ok":""),text:t.ant+(t.n>t.ant?" ↑":t.n<t.ant?" ↓":" =")}))])))]):el("p",{class:"hint",text:"Ningún problema (fugas, derrames, agua, roturas…) en este periodo."}),
    el("p",{class:"hint",text:"«Antes»: las veces del periodo anterior de la misma duración ("+fDM(A.d0)+" al "+fDM(A.d1)+")."})])]));
  /* sitios que se repiten */
  box.appendChild(el("div",{class:"card",id:"invRep"},[el("div",{class:"hd"},[el("h2",{text:"Máquinas y zonas donde se repite"}),el("span",{class:"der sub",text:X.rep.length?X.rep.length+" sitios":""})]),el("div",{class:"bd"},[
    X.rep.length?el("div",null,X.rep.map(g=>el("button",{type:"button",class:"ot",style:"display:block;width:100%;text-align:left;cursor:pointer",onclick:()=>invFicha(g,F)},[
      el("div",{class:"t",text:g.sitio+" · "+invCatN(g.cat)}),
      el("div",{class:"d",text:g.n+" veces · "+invH(g.min)+" de limpieza"+(g.cada!=null?" · una cada "+String(Math.round(g.cada*10)/10).replace(".",",")+" días":"")+" · última "+fCorta(g.ult)}),
      el("div",{class:"meta"},[g.sigue?el("span",{class:"pill bad",text:"Sigue pasando"}):el("span",{class:"pill ok",text:"Hace "+invDias(g.ult,hoyISO())+" días que no"}),
        g.ant?el("span",{class:"pill",text:"Antes: "+g.ant}):null,el("span",{class:"pill info",text:"Ver todas y sacar informe ›"})])]))):el("p",{class:"hint",text:"Ningún problema se ha repetido en el mismo sitio en este periodo."}),
    el("p",{class:"hint",text:"El sitio sale de la máquina que se nombra (F19, H-F66…) o del lugar que se apunta. Para que cuadre, que se apunte siempre en qué máquina es."})])]));
  /* qué trabajos se llevan el tiempo */
  box.appendChild(el("details",{class:"card",id:"invTrab"},[el("summary",{class:"hd",style:"cursor:pointer"},[el("h2",{text:"En qué se va el tiempo"}),el("span",{class:"der sub",text:X.trab.length+" trabajos distintos"})]),el("div",{class:"bd"},[
    X.trab.length?el("table",{class:"g-tab"},[el("thead",null,el("tr",null,["Trabajo","Veces","Tiempo","Media","Máx."].map(h=>el("th",{text:h})))),
      el("tbody",null,X.trab.slice(0,25).map(t=>el("tr",{style:"cursor:pointer",title:"Ver cada vez que se hizo",onclick:()=>invLista(t.t,t.L,F.t)},[el("td",null,[el("span",{style:"color:var(--acc);font-weight:600",text:t.t+" ›"}),t.prob?el("span",{class:"pill bad",style:"margin-left:6px",text:"problema"}):t.plan?el("span",{class:"pill",style:"margin-left:6px",text:"fija"}):null]),
        el("td",{text:String(t.n)}),el("td",{text:invH(t.min)}),el("td",{text:invH(t.min/t.n)}),el("td",{text:invH(t.max)})])))]):el("p",{class:"hint",text:"Ningún trabajo hecho en este periodo."}),
    X.trab.length?el("p",{class:"hint",text:"Pulsa un trabajo para ver cada vez que se hizo: cuándo, dónde, quién y cuánto tardó."}):null])]));
  box.appendChild(invCardTiempos(S.invX));
  /* cuándo pasan */
  if(X.P.length)box.appendChild(el("details",{class:"card",id:"invDia"},[el("summary",{class:"hd",style:"cursor:pointer"},el("h2",{text:"Qué días pasan más los problemas"})),el("div",{class:"bd"},[
    el("table",{class:"g-tab"},[el("thead",null,el("tr",null,["Día","Avisos",""].map(h=>el("th",{text:h})))),el("tbody",null,[1,2,3,4,5,6,0].filter(d=>X.dia[d]).map(d=>el("tr",null,[el("td",{text:DIAS_INV[d]}),el("td",{text:String(X.dia[d])}),
      el("td",{style:"width:45%"},el("div",{class:"bar"},el("i",{style:"width:"+Math.round(X.dia[d]*100/Math.max(...X.dia))+"%"})))])))])])]));}

/* ficha de un sitio: todas las veces, para llevársela a mantenimiento */
function invFrase(g){const s=g.sitio,n=g.n;return s+" ha tenido "+n+" "+(g.cat==="aceite"?"fugas o derrames de aceite":g.cat==="taladrina"?"fugas o derrames de taladrina":invCatN(g.cat).toLowerCase())+
  " entre el "+fDMA(g.pri)+" y el "+fDMA(g.ult)+(g.cada!=null?": una cada "+String(Math.round(g.cada*10)/10).replace(".",",")+" días de media":"")+". Se han empleado "+invH(g.min)+" en limpiarlas."+
  (g.sigue?" La última fue hace "+invDias(g.ult,hoyISO())+" días: sigue pasando.":"");}
function invFicha(g,F){const fila=o=>el("tr",null,[el("td",{text:fCorta(o.fecha)+(o.creado?" "+hora(o.creado):"")}),el("td",null,[el("b",{text:o.titulo}),o.descripcion?el("div",{class:"hint",style:"margin:2px 0 0",text:o.descripcion}):null]),
    el("td",{text:o.hecho_por_n||o.creado_por_n||"—"}),el("td",{text:o.estado==="hecha"?invH(invMin(o))+(invReal(o)?"":" (est.)"):EST[o.estado]?EST[o.estado][0]:o.estado}),el("td",{text:o.nfotos?String(o.nfotos):"—"})]);
  dlg(g.sitio+" · "+invCatN(g.cat),el("div",null,[el("p",{style:"margin-top:0;font-weight:600",text:invFrase(g)}),
    el("div",{style:"overflow:auto"},el("table",{class:"g-tab"},[el("thead",null,el("tr",null,["Cuándo","Qué","Quién","Tiempo","Fotos"].map(h=>el("th",{text:h})))),el("tbody",null,g.L.slice().reverse().map(fila))])),
    el("p",{class:"hint",text:"Periodo: "+F.t+". Las fotos están en cada trabajo (pantalla del día)."})]),
    [{t:"Cerrar",cls:"sec"},{t:"Excel",cls:"sec",fn:async()=>{try{bajar(await invXLSXSitio(g,F),"repeticiones-"+g.sitio.replace(/\W+/g,"_")+"-"+g.cat+".xlsx");}catch(e){toast(e.message);}return false;}},
     {t:"Informe PDF",fn:async()=>{try{bajar(await invPDFSitio(g,F),"repeticiones-"+g.sitio.replace(/\W+/g,"_")+"-"+g.cat+".pdf");}catch(e){toast(e.message);}return false;}}]);}

/* cada vez que se hizo un trabajo (o los trabajos de una fila de «Pregúntale») */
function invLista(tit,L,per){L=(L||[]).slice().sort((a,b)=>(b.fecha+(b.creado||"")).localeCompare(a.fecha+(a.creado||"")));const H=L.filter(o=>o.estado==="hecha");const min=H.reduce((x,o)=>x+invMin(o),0);
  const fila=o=>el("tr",null,[el("td",{text:fCorta(o.fecha)+(o.origen==="rapida"&&o.creado?" "+hora(o.creado):"")}),el("td",null,[el("b",{text:o.titulo}),o.descripcion?el("div",{class:"hint",style:"margin:2px 0 0",text:o.descripcion}):null]),
    el("td",{text:invSitio(o)}),el("td",{text:o.hecho_por_n||(o.nombres||[]).join(", ")||"—"}),
    el("td",{text:o.estado==="hecha"?invH(invMin(o))+(invReal(o)?"":" (est.)"):EST[o.estado]?EST[o.estado][0]:o.estado}),el("td",{text:o.nfotos?String(o.nfotos):"—"})]);
  dlg(tit,el("div",null,[el("p",{style:"margin-top:0;font-weight:600",text:L.length+(L.length===1?" vez":" veces")+" "+per+(H.length?": "+invH(min)+" en total, "+invH(min/H.length)+" de media ("+H.filter(invReal).length+" con tiempo real).":".")}),
    el("div",{style:"overflow:auto"},el("table",{class:"g-tab"},[el("thead",null,el("tr",null,["Cuándo","Qué","Dónde","Quién","Tiempo","Fotos"].map(h=>el("th",{text:h})))),el("tbody",null,L.slice(0,300).map(fila))])),
    el("p",{class:"hint",text:"«(est.)»: no se pulsó «Empezar» y se cuenta el tiempo previsto. Las fotos están en cada trabajo (pantalla del día)."})]),
    [{t:"Cerrar",cls:"sec"},{t:"Excel",fn:async()=>{try{await libXLSX();const wb=XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(L.map(o=>({"Fecha":o.fecha,"Trabajo":o.titulo,"Descripción":o.descripcion||"","Dónde":invSitio(o),"Quién":o.hecho_por_n||(o.nombres||[]).join(", "),"Estado":o.estado,
        "Minutos":o.estado==="hecha"?Math.round(invMin(o)):null,"Tiempo real":invReal(o)?"Sí":"Estimado","Fotos":o.nfotos||0}))),"Trabajos");
      bajar(new Blob([await ExcelFormato.escribe(wb,{titulo:"Trabajos: "+tit,sub:"Limpieza CIE"})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),"trabajos-"+tit.replace(/\W+/g,"_").slice(0,40)+".xlsx");}catch(e){toast(e.message);}return false;}}]);}

/* ---------- PDF ---------- */
async function invDoc(tit,sub){await libPDF();const {jsPDF}=window.jspdf;const doc=new jsPDF({unit:"mm",format:"a4"});const W=210,M=14,AZ=[31,78,121];
  doc.setFillColor(...AZ);doc.rect(0,0,W,24,"F");doc.setTextColor(255);doc.setFont("helvetica","bold");doc.setFontSize(15);doc.text(pdfTxt(tit),M,11);
  doc.setFont("helvetica","normal");doc.setFontSize(10);doc.text(pdfTxt(sub),M,18);doc.setTextColor(0);
  const o={doc,y:32,M,AZ,W};
  o.titulo=t=>{if(o.y>260){doc.addPage();o.y=18;}doc.setFont("helvetica","bold");doc.setFontSize(12);doc.setTextColor(...AZ);doc.text(pdfTxt(t),M,o.y);doc.setTextColor(0);o.y+=4;};
  o.texto=t=>{doc.setFont("helvetica","normal");doc.setFontSize(10);const L=doc.splitTextToSize(pdfTxt(t),W-2*M);if(o.y+L.length*5>280){doc.addPage();o.y=18;}doc.text(L,M,o.y+2);o.y+=L.length*5+4;};
  o.tabla=(head,body,opt)=>{doc.autoTable(Object.assign({startY:o.y,head:[head],body:body.map(r=>r.map(x=>pdfTxt(String(x)))),margin:{left:M,right:M},styles:{fontSize:9,cellPadding:1.8,overflow:"linebreak"},
    headStyles:{fillColor:AZ,textColor:255,fontStyle:"bold"},alternateRowStyles:{fillColor:[245,248,251]}},opt||{}));o.y=doc.lastAutoTable.finalY+9;};
  return o;}
async function invPDF(X,F,A){const o=await invDoc("Investigación de Limpieza","Limpieza CIE · "+fDMA(F.d0)+" al "+fDMA(F.d1));const T=X.tot;
  o.texto("Horas de jornada del equipo: "+invH(T.jor)+". En trabajos: "+invH(T.min)+". Desplazamiento y preparación entre trabajos: "+invH(T.desp)+". Sin justificar: "+invH(T.sin)+"."+(T.jor?" Saturación: "+invPct(T.cont,T.jor)+" %.":"")+" Tiempo empleado en problemas (fugas, derrames, agua, roturas…): "+invH(T.prob)+" en "+T.np+" avisos.");
  o.titulo("Saturación de cada trabajador");
  o.tabla(["Persona","Jornada","En trabajos","Desplaz. y preparación","Sin justificar","Saturación","En problemas","Trabajos"],X.sat.map(p=>[p.n,invH(p.jor),invH(p.min),invH(p.desp),invH(p.sin),p.jor?invPct(p.cont,p.jor)+" %":"—",invH(p.prob),p.nt]));
  o.texto("Saturación = (tiempo en trabajos + desplazamiento y preparación) / horas de jornada, día a día y sin pasar nunca de la jornada del día. Tiempo en trabajos: de «Empezar» a «Terminar», sin pausas; los trabajos sin tiempo real cuentan con su tiempo estimado. Desplazamiento y preparación: huecos de hasta "+INV_HUECO+" min entre un trabajo y el siguiente de la misma persona.");
  if(T.sinNada.length)o.texto("Sin ningún trabajo apuntado a su nombre: "+T.sinNada.map(p=>p.n).join(", ")+" ("+invH(T.sinNada.reduce((s,p)=>s+p.jor,0))+" de jornada). Saturación de quien sí apunta sus trabajos: "+(T.jorAp?invPct(T.contAp,T.jorAp)+" %":"—")+".");
  if(X.raros.length){o.titulo("Tiempos que no cuadran (ajustados)");o.tabla(["Día","Persona","Qué","Tiempo","Por qué"],X.raros.slice(0,40).map(r=>[fDMA(r.f),r.n,r.t,invH(r.min),r.motivo]));}
  if(X.tipos.length){o.titulo("Tiempo perdido en problemas");o.tabla(["Problema","Veces","Tiempo","Media por vez","Sitios distintos","Periodo anterior"],X.tipos.map(t=>[t.t,t.n,invH(t.min),t.n?invH(t.min/t.n):"—",t.sitios,t.ant]));}
  if(X.rep.length){o.titulo("Máquinas y zonas donde se repite");o.tabla(["Sitio","Problema","Veces","Tiempo","Cada (días)","Primera","Última","Sigue"],X.rep.map(g=>[g.sitio,invCatN(g.cat),g.n,invH(g.min),g.cada!=null?String(Math.round(g.cada*10)/10).replace(".",","):"—",fDMA(g.pri),fDMA(g.ult),g.sigue?"Sí":"No"]));
    X.rep.slice(0,5).forEach(g=>o.texto("· "+invFrase(g)));}
  if(X.trab.length){o.titulo("En qué se va el tiempo (los 15 que más)");o.tabla(["Trabajo","Veces","Tiempo","Media","Máximo"],X.trab.slice(0,15).map(t=>[t.t+(t.prob?" (problema)":""),t.n,invH(t.min),invH(t.min/t.n),invH(t.max)]));}
  return o.doc.output("blob");}
async function invPDFSitio(g,F){const o=await invDoc(g.sitio+" · "+invCatN(g.cat),"Limpieza CIE · repeticiones · "+fDMA(F.d0)+" al "+fDMA(F.d1));
  o.texto(invFrase(g));
  o.tabla(["Fecha","Hora","Qué","Descripción","Quién","Tiempo","Fotos"],g.L.map(x=>[fDMA(x.fecha),x.creado?hora(x.creado):"",x.titulo,x.descripcion||"",x.hecho_por_n||x.creado_por_n||"",x.estado==="hecha"?invH(invMin(x))+(invReal(x)?"":" (est.)"):x.estado,x.nfotos||0]),
    {columnStyles:{0:{cellWidth:20},1:{cellWidth:12},5:{cellWidth:18},6:{cellWidth:12}}});
  o.texto("Cada fila es un aviso apuntado en la app de Limpieza, con su hora y quién lo atendió. Las fotos están guardadas en cada aviso.");
  return o.doc.output("blob");}
/* ---------- Excel ---------- */
const invLibro=()=>XLSX.utils.book_new();
const invHoja=(wb,nom,filas)=>XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(filas.length?filas:[{"":"Nada en este periodo"}]),nom);
const invHd=m=>Math.round((m||0)/6)/10;
async function invXLSX(X,F){await libXLSX();const wb=invLibro();
  invHoja(wb,"Saturación",X.sat.map(p=>({"Persona":p.n,"Jornada (h)":invHd(p.jor),"En trabajos (h)":invHd(p.min),"Desplazamiento y preparación (h)":invHd(p.desp),"Sin justificar (h)":invHd(p.sin),"Saturación (%)":p.jor?invPct(p.cont,p.jor):null,"En problemas (h)":invHd(p.prob),"Planificado (h)":invHd(p.plan),"Otros (h)":invHd(p.otros),"Trabajos":p.nt,"Con tiempo real":p.real,"Días trabajados":p.dias,"Faltas":p.faltas})));
  invHoja(wb,"No cuadran",X.raros.map(r=>({"Día":r.f,"Persona":r.n,"Qué":r.t,"Minutos":Math.round(r.min),"Por qué":r.motivo})));
  invHoja(wb,"Problemas",X.tipos.map(t=>({"Problema":t.t,"Veces":t.n,"Tiempo (h)":invHd(t.min),"Media (min)":t.n?Math.round(t.min/t.n):null,"Sitios":t.sitios,"Periodo anterior":t.ant})));
  invHoja(wb,"Repetidos",X.rep.map(g=>({"Sitio":g.sitio,"Problema":invCatN(g.cat),"Veces":g.n,"Tiempo (h)":invHd(g.min),"Cada (días)":g.cada!=null?Math.round(g.cada*10)/10:null,"Primera":g.pri,"Última":g.ult,"Sigue pasando":g.sigue?"Sí":"No","Periodo anterior":g.ant})));
  invHoja(wb,"Avisos de problemas",X.P.map(o=>({"Fecha":o.fecha,"Hora":o.creado?hora(o.creado):"","Sitio":invSitio(o),"Problema":invCatN(invCat(o)),"Trabajo":o.titulo,"Descripción":o.descripcion||"","Quién lo atendió":o.hecho_por_n||"","Estado":o.estado,"Minutos":o.estado==="hecha"?Math.round(invMin(o)):null,"Tiempo real":invReal(o)?"Sí":"Estimado"})));
  invHoja(wb,"Trabajos",X.trab.map(t=>({"Trabajo":t.t,"Tipo":t.prob?"Problema":t.plan?"Fija":"Otro","Veces":t.n,"Tiempo (h)":invHd(t.min),"Media (min)":Math.round(t.min/t.n),"Máximo (min)":Math.round(t.max)})));
  return new Blob([await ExcelFormato.escribe(wb,{titulo:"Investigar: tiempos y problemas de limpieza",sub:"CIE Inyectametal  ·  del "+fDMA(F.d0)+" al "+fDMA(F.d1)})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});}
async function invXLSXSitio(g,F){await libXLSX();const wb=invLibro();
  invHoja(wb,"Repeticiones",g.L.map(o=>({"Fecha":o.fecha,"Hora":o.creado?hora(o.creado):"","Sitio":g.sitio,"Problema":invCatN(g.cat),"Trabajo":o.titulo,"Descripción":o.descripcion||"","Quién lo atendió":o.hecho_por_n||o.creado_por_n||"","Minutos":o.estado==="hecha"?Math.round(invMin(o)):null,"Tiempo real":invReal(o)?"Sí":"Estimado","Fotos":o.nfotos||0})));
  invHoja(wb,"Resumen",[{"Resumen":invFrase(g)}]);
  return new Blob([await ExcelFormato.escribe(wb,{titulo:"Problema que se repite: "+g.sitio,sub:"Limpieza CIE  ·  del "+fDMA(F.d0)+" al "+fDMA(F.d1)})],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});}
