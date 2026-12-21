/* ---------- PAUSAR LOS TRABAJOS FIJOS · 21/12/2026 ----------
   Para un parón de la fábrica: entre dos fechas no se crean los trabajos de las tareas fijas y los ya creados sin empezar
   se quitan de las listas (no se borran: quedan como «pausados»). Al pasar la fecha «hasta» todo vuelve solo;
   «Reanudar ya» lo deshace antes. Horas, calendario y nómina no cambian. Tabla pausas_fijas. */
Object.assign(ERR,{PAUSA_LARGA:"Una pausa puede durar como mucho 4 meses",EQUIPO_MAL:"Elige el equipo"});
const pausaTxt=z=>"Trabajos fijos en pausa "+(z.desde>hoyISO()?"del "+fDMA(z.desde)+" ":"")+"hasta el "+fDMA(z.hasta)+(z.equipo?" (equipo "+z.equipo+")":"")+" · "+z.motivo;

/* aviso arriba en «Mi día» para todos mientras dure */
let _pzN=0;const _pintaPz=pinta;pinta=function(){_pintaPz();const n=++_pzN;
  if(!S.tok||!S.yo||S.tab!=="hoy")return;
  rpc("pausas_listar",{p_tok:S.tok}).then(L=>{if(n!==_pzN||!Array.isArray(L))return;const hoy=hoyISO();
    const z=L.find(x=>x.desde<=hoy&&x.hasta>=hoy);if(!z)return;
    const v=$("v");if(!v||v.querySelector("#pausaBan"))return;
    const b=el("div",{class:"aviso",id:"pausaBan"},[pausaTxt(z),el("small",{text:"Hasta entonces solo salen los trabajos que se apunten aparte (limpiezas especiales)."})]);
    const hd=v.querySelector(":scope>.pg-hd");if(hd)hd.after(b);else v.prepend(b);}).catch(()=>{});};

/* tarjeta en «Tareas» (jefe) */
const _vTareasSinPz=vTareas;vTareas=async function(v){const box=el("div");v.appendChild(box);pausaCard(box);return _vTareasSinPz(v);};
async function pausaCard(box){const re=()=>pausaCard(box);let L;
  try{L=await rpc("pausas_listar",{p_tok:S.tok});}catch(e){box.textContent="";return;}
  box.textContent="";const card=el("div",{class:"card",id:"cardPausa",style:"padding:12px 14px"});box.appendChild(card);
  card.appendChild(el("h2",{style:"margin:0 0 4px",text:"Pausar los trabajos fijos"}));
  card.appendChild(el("p",{class:"hint",style:"margin:0 0 10px",text:"Para un parón de la fábrica: entre esas fechas no salen los trabajos de las tareas fijas y los ya creados sin empezar se quitan de la lista de cada uno (quedan guardados). Al acabar vuelve todo solo. Las horas y la nómina no cambian."}));
  (L||[]).forEach(z=>card.appendChild(el("div",{class:"ot pz-item",style:"border-left:4px solid var(--warn)"},[el("div",{class:"t",text:z.motivo}),
    el("div",{class:"meta"},[el("span",{text:"Del "+fDMA(z.desde)+" al "+fDMA(z.hasta)}),el("span",{text:z.equipo?"Equipo "+z.equipo:"Los dos equipos"}),
      z.quitados!=null?el("span",{text:z.quitados+(z.quitados===1?" trabajo pausado":" trabajos pausados")}):null]),
    el("div",{class:"row",style:"margin-top:8px"},el("button",{class:"btn sec",type:"button",text:"Reanudar ya",onclick:()=>dlg("¿Reanudar los trabajos fijos?",
      el("p",{text:"Vuelven los trabajos fijos de hoy en adelante, también los que se quitaron."}),[{t:"Cancelar",cls:"sec"},{t:"Reanudar ya",fn:async()=>{const r=await rpc("pausa_cancelar",{p_tok:S.tok,p_id:z.id});toast("Reanudado: vuelven "+r.vuelven+" trabajos");re();}}])}))])));
  card.appendChild(el("button",{class:"btn",type:"button",style:"width:100%",text:"Pausar trabajos fijos…",onclick:()=>pausaForm(re)}));}
function pausaForm(re){const p={desde:hoyISO(),hasta:"",equipo:"",motivo:"Parón de la fábrica"};
  dlg("Pausar trabajos fijos",el("div",null,[fld("Desde",inp(p.desde,v=>p.desde=v,{type:"date","aria-label":"Desde"})),fld("Hasta (incluido)",inp("",v=>p.hasta=v,{type:"date","aria-label":"Hasta"})),
    fld("Equipo",sel([["","Los dos equipos"],["Semana","Semana"],["Finde","Fin de semana"]],"",v=>p.equipo=v)),fld("Motivo",inp(p.motivo,v=>p.motivo=v,{maxlength:80,"aria-label":"Motivo"}))]),
    [{t:"Cancelar",cls:"sec"},{t:"Pausar",fn:async()=>{if(!p.desde||!p.hasta){toast("Pon las dos fechas");return false;}if(p.hasta<p.desde){toast("«Hasta» tiene que ser después de «Desde»");return false;}
      const r=await rpc("pausa_crear",{p_tok:S.tok,p:{desde:p.desde,hasta:p.hasta,equipo:p.equipo||null,motivo:p.motivo}});
      toast("En pausa hasta el "+fDMA(p.hasta)+(r.quitados?" · "+r.quitados+" trabajos quitados de las listas":""));re();}}]);}
