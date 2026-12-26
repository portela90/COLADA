/* ---------- PLANNING DE INYECTORAS · 26/12/2026 ----------
   Registro del año: qué inyectoras se han limpiado cada fin de semana y cuánto lleva cada una sin limpiarse.
   No se rellena a mano: sale de los trabajos «Limpieza F…» del fin de semana (Excel, encargado o a mano). planning_ver. */
const MESES_P=["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const PL={anio:null,vista:"findes"};
const plDia=f=>+f.slice(8,10),plMes=f=>MESES_P[+f.slice(5,7)-1].slice(0,3).toLowerCase();
const findeTxt=s=>{const d=sumaD(s,1);return plMes(s)===plMes(d)?plDia(s)+" y "+plDia(d)+" "+plMes(s):plDia(s)+" "+plMes(s)+" y "+plDia(d)+" "+plMes(d);};
const porCod=(a,b)=>a.codigo.localeCompare(b.codigo,"es",{numeric:true});
const plEst=e=>{const o=e.ot;return o.estado==="hecha"?["Hecha","ok"]:o.estado==="en_curso"||(o.estado==="pendiente"&&o.revision&&o.revision.llegada)?["En marcha","info"]:o.estado==="no_hecha"||o.fecha<hoyISO()?["Sin hacer","bad"]:["Pendiente",""];};
const plSem=f=>Math.max(0,Math.floor((new Date(hoyISO()+"T12:00:00")-new Date(f+"T12:00:00"))/6048e5));
const plHace=f=>{if(f>hoyISO())return"";const n=plSem(f);return n===0?"Esta semana":n===1?"Hace 1 semana":"Hace "+n+" semanas";};

async function vPlanning(v){const este=+hoyISO().slice(0,4);if(PL.anio==null)PL.anio=este;
  const a=PL.anio,re=()=>{if(S.tab==="planning")pinta();},box=el("div",{id:"planning"}),otro=n=>()=>{PL.anio=a+n;re();};
  v.append(el("div",{class:"seg sel",style:"margin:0 0 12px"},[["findes","Fines de semana"],["maquinas","Máquinas"]].map(([k,t])=>el("button",{type:"button","aria-pressed":String(PL.vista===k),text:t,onclick:()=>{PL.vista=k;re();}}))));
  if(PL.vista==="findes")v.append(el("div",{class:"datebar"},[el("button",{class:"btn sec",type:"button","aria-label":"Año anterior",text:"◀",onclick:otro(-1)}),el("b",{text:String(a)}),el("button",{class:"btn sec",type:"button","aria-label":"Año siguiente",text:"▶",disabled:a>este,onclick:otro(1)})]));
  v.append(box);box.appendChild(el("div",{class:"empty",text:"Cargando…"}));
  let D;try{D=await rpc("planning_ver",{p_tok:S.tok,p_anio:a});}catch(e){box.textContent="";box.appendChild(el("div",{class:"empty",text:e.message}));return;}
  if(!box.isConnected)return;box.textContent="";
  PL.vista==="maquinas"?plMaquinas(box,D,re):plFindes(box,D,a);}

function plFindes(box,D,a){const E=D.entradas;
  if(!E.length)box.appendChild(el("div",{class:"card"},el("div",{class:"empty",text:"Todavía no hay limpiezas de máquinas en "+a+"."})));
  else{const n=E.filter(e=>e.ot.estado==="hecha").length;box.appendChild(el("p",{class:"hint",style:"margin:0 0 10px;font-size:15px",text:n===1?"1 limpieza hecha en "+a:n+" limpiezas hechas en "+a}));
    const g=el("div",{class:"plg"});box.appendChild(g);
    [...new Set(E.map(e=>e.sabado.slice(0,7)))].sort().reverse().forEach(m=>{const nom=MESES_P[+m.slice(5)-1],Sb=[...new Set(E.filter(e=>e.sabado.slice(0,7)===m).map(e=>e.sabado))].sort().reverse();
      g.appendChild(el("section",{class:"card","aria-label":nom},[el("div",{class:"hd"},el("h2",{text:nom})),el("div",{class:"bd"},Sb.map(s=>el("div",{class:"plr",role:"group","aria-label":findeTxt(s)},[el("b",{class:"plfe",text:findeTxt(s)}),
        el("div",{class:"plfs"},E.filter(e=>e.sabado===s).sort(porCod).map(e=>{const [t,c]=plEst(e);return el("button",{type:"button",class:"plf "+c,onclick:()=>plVer(e)},[el("b",{text:e.codigo}),el("small",{text:t})]);}))])))]));});}
  box.appendChild(el("p",{class:"hint",text:"Se rellena solo con los trabajos «Limpieza F…» del fin de semana, los del Excel y los que se crean a mano. Toca una máquina para ver quién la hizo y sus fotos."}));}

function plVer(e){const o=e.ot,fila=(k,x)=>x?el("tr",null,[el("th",{text:k}),el("td",{text:x})]):null;
  dlg(e.codigo+" · "+findeTxt(e.sabado),el("div",null,[el("table",{class:"det"},[fila("Dónde",e.nave),fila("Estado",plEst(e)[0]),fila("Día",fLarga(o.fecha)),fila(o.estado==="hecha"?"La hizo":"La hace",o.quien||"Sin asignar"),fila("Nota",o.nota)].filter(Boolean)),typeof bloqueRev==="function"?bloqueRev(o):null]));}

/* las máquinas, primero la que lleva más sin limpiarse */
function plMaquinas(box,D,re){const M=D.maquinas,dentro=M.filter(m=>!m.fuera).sort((a,b)=>(a.ultima||"").localeCompare(b.ultima||"")||porCod(a,b)),fuera=M.filter(m=>m.fuera).sort(porCod);
  const cambia=async(id,f,t)=>{await rpc("planning_maquina",{p_tok:S.tok,p_el:id,p_fuera:f});toast(t);re();};
  const abre=m=>m.fuera?dlg(m.codigo,el("p",{style:"margin:0",text:"Esta máquina ya no se limpia. Lo que se hizo sigue guardado."}),[{t:"Cerrar",cls:"sec"},{t:"Volver a limpiarla",cls:"ok",fn:()=>cambia(m.id,false,m.codigo+" vuelve a la lista")}])
    :dlg(m.codigo,el("table",{class:"det"},[["Dónde",m.nave||"—"],["Última limpieza",m.ultima?findeTxt(m.ultima)+" "+m.ultima.slice(0,4):"No hay ninguna apuntada"],["Limpiezas",String(m.veces)]].map(([k,x])=>el("tr",null,[el("th",{text:k}),el("td",{text:x})]))),
      [{t:"Ya no se limpia",cls:"bad",fn:()=>{setTimeout(()=>confirma("¿La "+m.codigo+" ya no se limpia?","Sale de esta lista. Lo que ya se hizo se queda guardado.","Ya no se limpia",()=>cambia(m.id,true,m.codigo+" ya no sale en la lista")),0);}},{t:"Cerrar",cls:"sec"}]);
  const linea=m=>el("button",{type:"button",class:"linea elx",onclick:()=>abre(m)},[el("b",{class:"plcod",text:m.codigo}),el("span",{style:"flex:1;min-width:0"},[el("span",{text:m.fuera?"Ya no se limpia":m.ultima?plHace(m.ultima):"Sin limpiezas apuntadas"}),el("small",{class:"hint",style:"display:block;margin:0",text:[m.ultima?findeTxt(m.ultima)+" "+m.ultima.slice(0,4):"",m.nave].filter(Boolean).join(" · ")})])]);
  box.appendChild(el("section",{class:"card","aria-label":"Máquinas que se limpian"},[el("div",{class:"hd"},el("h2",{text:"Primero, las que llevan más"})),el("div",{class:"bd"},dentro.length?dentro.map(linea):el("div",{class:"empty",text:"No hay máquinas."}))]));
  if(D.libres.length)box.appendChild(el("button",{class:"btn sec",type:"button",style:"margin:0 0 12px",text:"＋ Añadir máquina",onclick:()=>{const c=dlg("Añadir una máquina",el("div",{class:"chips"},D.libres.slice().sort(porCod).map(m=>el("button",{type:"button",class:"chip",text:m.codigo,onclick:async()=>{try{await cambia(m.id,false,m.codigo+" añadida");c();}catch(e){toast(e.message);}}}))));}}));
  if(fuera.length)box.appendChild(el("details",{class:"card"},[el("summary",{class:"hd",style:"cursor:pointer"},el("h2",{text:"Ya no se limpian ("+fuera.length+")"})),el("div",{class:"bd"},fuera.map(linea))]));}
