/* ---------- Hoja del cobre (30/11/2026) ----------
   Como la hoja de papel de la granalla de cobre: cada vez que se echa cobre se apunta una línea
   (nº de operario, fecha, hora, máquina, kilos de aluminio y kilos de cobre). La app pone cada
   carga en su relevo según la hora y suma el cobre de cada relevo:
     mañana de 6 a 14 · tarde de 14 a 22 · noche de 22 a 6 (de 0 a 6 es la noche del día anterior).
   Cada carga se guarda como un consumo de granalla (t:"G", kg en negativo) de su relevo y nave, igual que
   los de «Por relevo», así que el stock, el cierre y «Falta por apuntar» la cuentan sin cambiar nada.
   Lo de la hoja va en r.cg = {f: fecha de la hoja, h: hora, mq: máquina, op: nº de operario, al: kg de aluminio}. */
const COBRE_REL=[[6,"Mañana"],[14,"Tarde"],[22,"Noche"]];
/* relevo y día de relevo de una hora: la noche empieza a las 22 y termina a las 6 del día siguiente */
function relevoCobre(f,h){const hh=parseInt(String(h||"").split(":")[0],10);if(!(hh>=0&&hh<24)||!f)return null;
  if(hh<6)return{f:diaAntes(f),u:"Noche"};return{f,u:hh<14?"Mañana":hh<22?"Tarde":"Noche"};}
const naveDeMaq=mq=>NAVES.find(n=>(MAQ[n]||[]).includes(mq))||null;
/* kilos de cobre: «3,370» o «3.370» son 3,37 kg (una carga nunca es de miles de kilos) */
const kgCobre=v=>{const t=String(v==null?"":v).replace(/\s/g,"").replace(",",".");return t===""?NaN:Number(t);};
const cargasCobre=()=>todosMovs().filter(r=>r.t==="G"&&r.cg&&!r.h);
/* kilos de cobre con 3 decimales, como en la hoja (3,370) */
const kg3=v=>(Math.round((v||0)*1000)/1000).toLocaleString("es-ES",{minimumFractionDigits:3,maximumFractionDigits:3});
const fmtKg3=v=>(Math.round((v||0)*1000)/1000).toLocaleString("es-ES",{minimumFractionDigits:0,maximumFractionDigits:3});
const horaAhora=()=>{const d=new Date();return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");};
/* las máquinas donde más se echa cobre (por las cargas ya apuntadas), para tenerlas a mano */
function maqsCobreHabituales(){const c={};cargasCobre().forEach(r=>{if(r.cg.mq)c[r.cg.mq]=(c[r.cg.mq]||0)+1;});
  return Object.keys(c).sort((a,b)=>c[b]-c[a]).slice(0,8);}

function vHojaCobre(){
  let ls0={};try{ls0=JSON.parse(localStorage.getItem("cobre.ult")||"{}");}catch(e){}
  const d=draft.cobre=draft.cobre||{f:hoy(),h:horaAhora(),op:ls0.op||"",mq:ls0.mq||"",al:"",cu:""};
  const R=relevoCobre(d.f,d.h),nv=naveDeMaq(d.mq),cu=kgCobre(d.cu),al=d.al===""?null:numES(d.al);
  const errs=[];
  if(d.cu!==""&&!(cu>0))errs.push("Los kilos de cobre no son un número.");
  if(cu>60)errs.push("¿Seguro? "+fmtKg3(cu)+" kg de cobre en una carga es mucho (suelen ser 3 a 5 kg).");
  if(d.al!==""&&!(al>0))errs.push("Los kilos de aluminio no son un número.");
  if(d.mq&&!nv)errs.push("No encuentro en qué nave está la "+d.mq+".");
  if(d.f>hoy())errs.push("La fecha es de un día que todavía no ha llegado.");
  const ok=!!(R&&d.mq&&nv&&cu>0&&cu<=60&&d.f<=hoy()&&!(d.al!==""&&!(al>0)));
  const hab=maqsCobreHabituales();
  const chipMaq=mq=>el("button",{type:"button","aria-pressed":String(d.mq===mq),text:mq,onclick:()=>{d.mq=mq;render();}});
  const selMaq=el("select",{id:"cb-mq-otra","aria-label":"Otra máquina",onchange:e=>{if(e.target.value){d.mq=e.target.value;render();}}},
    [el("option",{value:"",text:hab.length?"Otra máquina…":"Elige la máquina…"})].concat(NAVES.map(n=>{const g=el("optgroup",{label:n});
      (MAQ[n]||[]).forEach(m=>{const o=el("option",{value:m,text:m});if(d.mq===m&&!hab.includes(m))o.selected=true;g.appendChild(o);});return g;})));
  const apuntar=async e=>{const b=e.currentTarget;if(!ok)return;b.disabled=true;
    const nota="Hoja del cobre: "+d.h+" · "+d.mq+(d.op?" · operario "+d.op:"")+(al>0?" · "+fmt(al)+" kg de aluminio":"");
    const rec={i:uid("m"),t:"G",f:R.f,u:R.u,kg:-Math.round(cu*1000)/1000,nv,n:nota,cg:{f:d.f,h:d.h,mq:d.mq}};
    if(d.op)rec.cg.op=String(d.op).trim();if(al>0)rec.cg.al=al;
    try{await addMov(rec);toast("Carga apuntada: "+kg3(cu)+" kg de cobre · "+R.u.toLowerCase()+" del "+dmy(R.f));
      try{localStorage.setItem("cobre.ult",JSON.stringify({op:d.op,mq:d.mq}));}catch(x){}
      draft.cobre={f:d.f,h:horaAhora(),op:d.op,mq:d.mq,al:"",cu:""};render();}
    catch(err){toast("No se pudo guardar");b.disabled=false;}};
  const campo=(t,id,k,o)=>el("label",{text:t},[el("input",Object.assign({id,value:d[k]||"",oninput:e=>{d[k]=e.target.value;render();}},o||{}))]);
  const form=el("div",{class:"card"},[el("div",{class:"hd"},[el("span",{class:"tagm",style:"background:var(--cobre)"}),el("h2",{text:"Apuntar una carga de cobre"})]),el("div",{class:"bd"},[
    el("p",{style:"margin:0 0 10px;color:var(--mut);font-size:14px",text:"Una línea por cada vez que se echa cobre, como en la hoja. La app la pone en su relevo según la hora y suma el cobre de cada relevo."}),
    el("div",{class:"row"},[
      campo("Nº de operario","cb-op","op",{inputmode:"numeric",class:"num",autocomplete:"off"}),
      el("label",{text:"Fecha"},[el("input",{id:"cb-f",type:"date",max:hoy(),value:d.f,onchange:e=>{d.f=e.target.value||hoy();render();}})]),
      el("label",{text:"Hora"},[el("input",{id:"cb-h",type:"time",value:d.h,onchange:e=>{d.h=e.target.value;render();}})])]),
    el("label",{text:"Máquina"},[hab.length?el("div",{class:"seg",style:"flex-wrap:wrap"},hab.map(chipMaq)):null,selMaq]),
    el("div",{class:"row"},[
      campo("Kilos de aluminio","cb-al","al",{inputmode:"decimal",class:"num",autocomplete:"off",placeholder:"p. ej. 480"}),
      campo("Kilos de cobre","cb-cu","cu",{inputmode:"decimal",class:"num",autocomplete:"off",placeholder:"p. ej. 3,370"})]),
    R&&d.mq&&nv?el("div",{class:"banner",style:"margin-top:10px",text:"Va al relevo de "+R.u.toLowerCase()+" del "+dmy(R.f)+(R.f!==d.f?" (la noche empieza el día anterior a las 22:00)":"")+" · granalla de "+nv+(cu>0&&al>0?" · "+(Math.round(cu/al*10000)/100).toLocaleString("es-ES")+" % de cobre":"")}):null,
    errs.length?el("div",{class:"banner b",style:"margin-top:10px",text:errs.join(" ")}):null,
    el("button",{id:"cb-go",class:"btn",type:"button",style:"margin-top:12px",text:"Apuntar carga",disabled:ok?null:"disabled",onclick:apuntar})])]);
  return [form,cardCargasCobre(d.f)];
}

/* las cargas de un día de la hoja, por relevo, con el total de cada relevo y nave */
function cardCargasCobre(f){
  const L=cargasCobre().filter(r=>r.cg.f===f).sort((a,b)=>(a.cg.h||"").localeCompare(b.cg.h||""));
  const box=el("div",{class:"card"},[el("div",{class:"hd"},[el("h2",{text:"Cargas del "+dmy(f)}),el("span",{class:"pill",style:"margin-left:auto",text:L.length+" carga"+(L.length===1?"":"s")})])]);
  if(!L.length){box.appendChild(el("div",{class:"empty",text:"Este día todavía no hay cargas apuntadas."}));return box;}
  /* grupos por relevo (día de relevo + relevo) */
  const G=[];L.forEach(r=>{let g=G.find(x=>x.f===r.f&&x.u===r.u);if(!g){g={f:r.f,u:r.u,L:[]};G.push(g);}g.L.push(r);});
  G.forEach(g=>{const porNave={};g.L.forEach(r=>{porNave[r.nv]=(porNave[r.nv]||0)-r.kg;});
    /* lo que ya había apuntado en ese relevo por el total (sin la hoja), para no contarlo dos veces sin querer */
    const otros=todosMovs().filter(r=>r.t==="G"&&!r.aj&&!r.cg&&r.f===g.f&&r.u===g.u&&r.kg<0);
    box.appendChild(el("div",{class:"bd",style:"border-top:1px solid var(--line)"},[
      el("div",{style:"display:flex;flex-wrap:wrap;gap:8px;align-items:baseline;justify-content:space-between"},[
        el("b",{text:g.u+(g.f!==f?" del "+dmy(g.f):"")}),
        el("span",{text:Object.keys(porNave).map(n=>n+": "+kg3(porNave[n])+" kg").join(" · ")})]),
      otros.length?el("div",{class:"banner w",style:"margin:8px 0",text:"Este relevo ya tenía "+otros.map(r=>fmtKg3(-r.kg)+" kg de "+(r.nv||"?")).join(" y ")+" apuntados por el total. Si eran estas mismas cargas, borra uno de los dos para no contarlo dos veces."}):null,
      /* una línea por carga, como en la hoja: hora · máquina · operario · aluminio y, a la derecha, el cobre */
      el("div",{style:"display:grid;gap:6px;margin-top:8px"},g.L.map(r=>el("div",{class:"cb-linea",style:"display:flex;gap:10px;align-items:center;padding:8px 10px;border:1px solid var(--line);border-radius:10px"},[
        el("b",{class:"num",style:"min-width:44px",text:r.cg.h||""}),
        el("span",{style:"flex:1;min-width:0;overflow-wrap:anywhere"},[el("b",{text:r.cg.mq||""}),el("small",{style:"display:block;color:var(--mut)",text:[r.cg.op?"Operario "+r.cg.op:null,r.cg.al?fmt(r.cg.al)+" kg de aluminio":null].filter(Boolean).join(" · ")})]),
        el("b",{class:"num",style:"white-space:nowrap",text:kg3(-r.kg)+" kg"}),
        el("button",{class:"btn sec",type:"button",style:"font-size:13px;padding:4px 9px;flex:none","aria-label":"Borrar la carga de las "+(r.cg.h||""),text:"Borrar",onclick:async()=>{
            if(!(await confirmar("¿Borrar la carga de las "+(r.cg.h||"")+" en la "+(r.cg.mq||"")+" ("+kg3(-r.kg)+" kg de cobre)?",{titulo:"Borrar carga",ok:"Borrar"})))return;
            try{await delMov(r.i,r.f);toast("Carga borrada");render();}catch(e){toast(e&&e.message?e.message:"No se pudo borrar");}}})])))]));});
  return box;}
