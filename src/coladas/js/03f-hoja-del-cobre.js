/* ---------- Hoja del cobre (30/11/2026) ----------
   Para pasar la hoja de papel de la granalla de cobre de golpe, línea por línea, como está escrita:
   nº de operario · fecha · hora · máquina · kilos de aluminio · kilos de cobre.
   Pensada para ir rápido:
   - cada línea nueva copia el operario, la fecha y la máquina de la anterior (solo cambias lo que cambia);
   - se escribe todo con el teclado de números: fecha «27» o «27/11», hora «11», «1100» o «7.10», máquina «22» (= F22);
   - «Siguiente» del teclado (o Intro) pasa a la casilla siguiente y, al acabar una línea, abre otra;
   - se guardan todas las líneas de una vez, y antes se ve el total de cada relevo.
   La app pone cada carga en su relevo según la hora: mañana de 6 a 14, tarde de 14 a 22, noche de 22 a 6
   (de 0 a 6 es la noche del día anterior). Cada carga se guarda como un consumo de granalla (t:"G", kg en negativo)
   de su relevo y nave, igual que los de «Por relevo»: el stock, el cierre y «Falta por apuntar» la cuentan sin más.
   Lo de la hoja va en r.cg = {f: fecha de la hoja, h: hora, mq: máquina, op: nº de operario, al: kg de aluminio}.
   Lo que se está pasando se guarda en este dispositivo (por si se cierra la app a medias). */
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
/* --- lo que se escribe, a datos --- */
/* fecha: «27» (el día 27 más cercano a la línea anterior —o a hoy— sin pasar de hoy: después del 30/11, «1» es el 1/12),
   «27.11», «27,11», «2711», «27/11», «27-11-26», «27/11/2026». En el móvil el teclado de números no tiene «/»: vale el punto o la coma */
const fechaCuTxt=f=>f?["dom","lun","mar","mié","jue","vie","sáb"][new Date(f+"T12:00:00").getDay()]+" "+dmy(f):"";
function leerFechaCu(t,base){t=String(t||"").trim();if(!t)return null;base=base||hoy();
  let d,m,y;const p=t.split(/[\/\-.,\s]+/).filter(Boolean);
  if(p.length===1&&/^\d{3,4}$/.test(p[0])){const s=p[0].padStart(4,"0");d=+s.slice(0,2);m=+s.slice(2);}
  else if(p.length===1){d=+p[0];}else{d=+p[0];m=+p[1];if(p[2])y=+p[2];}
  if(y!=null&&y<100)y+=2000;
  if(!(d>=1&&d<=31))return null;
  const ok=(Y,M)=>{const x=new Date(Y,M-1,d);return x.getMonth()===M-1?Y+"-"+String(M).padStart(2,"0")+"-"+String(d).padStart(2,"0"):null;};
  if(!m){/* solo el día: el mes de la línea anterior, el siguiente o el anterior; el más cercano que no pase de hoy */
    const bY=+base.slice(0,4),bM=+base.slice(5,7),bt=new Date(base+"T12:00:00").getTime(),H=hoy();let mejor=null,dist=1e15;
    [0,1,-1].forEach(k=>{let M=bM+k,Y=bY;if(M>12){M=1;Y++;}if(M<1){M=12;Y--;}const f=ok(Y,M);if(!f||f>H)return;const dd=Math.abs(new Date(f+"T12:00:00").getTime()-bt);if(dd<dist){dist=dd;mejor=f;}});
    return mejor;}
  const Y=y||+base.slice(0,4);if(!(m>=1&&m<=12))return null;return ok(Y,m);}
/* hora: «11» → 11:00 · «1100» o «11:00» o «11.00» → 11:00 · «710» o «7.10» o «7,10» → 07:10 */
function leerHoraCu(t){t=String(t||"").trim();if(!t)return null;let h,mi;
  const p=t.split(/[:.,h\s]+/).filter(Boolean);
  if(p.length>=2){h=+p[0];mi=+p[1].padEnd(2,"0").slice(0,2);}
  else if(/^\d{1,2}$/.test(t)){h=+t;mi=0;}else if(/^\d{3,4}$/.test(t)){h=+t.slice(0,t.length-2);mi=+t.slice(-2);}else return null;
  if(!(h>=0&&h<24&&mi>=0&&mi<60))return null;return String(h).padStart(2,"0")+":"+String(mi).padStart(2,"0");}
/* máquina: «22», «f22», «F-22» → F22 (tiene que estar en la lista de máquinas de alguna nave) */
function leerMaqCu(t){let s=String(t||"").toUpperCase().replace(/[\s\-_.]/g,"");if(!s)return null;if(/^\d+$/.test(s))s="F"+s;
  return NAVES.some(n=>(MAQ[n]||[]).includes(s))?s:null;}
/* 1/12/2026: una cuchara puede ir a varias máquinas (de la misma nave) y los horneros las ponen en una sola línea:
   «22 25», «22, 25», «22+25», «22/25», «22-25», «F-27/32». Devuelve {ms:[máquinas], mal:[lo que no se entiende]} */
function leerMaqsCu(t){const ms=[],mal=[];String(t||"").split(/[\s,+\/;&]+/).filter(Boolean).forEach(tk=>{
    const m=leerMaqCu(tk);if(m){if(!ms.includes(m))ms.push(m);return;}
    const pz=tk.split("-").filter(Boolean),L=pz.map(leerMaqCu);/* «22-25»: dos máquinas */
    if(pz.length>1&&L.every(Boolean))L.forEach(x=>{if(!ms.includes(x))ms.push(x);});else mal.push(tk);});
  return{ms,mal};}
/* una línea escrita → la carga que sale (o qué le falta) */
function cargaDeLinea(x,base){const M=leerMaqsCu(x.mq);const o={f:leerFechaCu(x.f,base),h:leerHoraCu(x.h),ms:M.ms,mq:M.mal.length||!M.ms.length?null:M.ms.join("+"),cu:kgCobre(x.cu),al:x.al===""||x.al==null?null:numES(x.al),op:String(x.op||"").trim()};
  const mal=[];
  if(!o.f)mal.push(x.f?"fecha":"falta la fecha");else if(o.f>hoy())mal.push("la fecha aún no ha llegado");
  if(!o.h)mal.push(x.h?"hora":"falta la hora");
  if(M.mal.length)mal.push("no conozco la máquina «"+M.mal.join(" ")+"»");else if(!M.ms.length)mal.push("falta la máquina");
  else if(new Set(M.ms.map(naveDeMaq)).size>1)mal.push("son de naves distintas ("+M.ms.map(m=>m+" "+naveDeMaq(m)).join(", ")+"): una cuchara va a una sola nave");
  if(!(o.cu>0))mal.push(x.cu?"kilos de cobre":"faltan los kilos de cobre");else if(o.cu>60)mal.push(kg3(o.cu)+" kg de cobre en una carga es mucho");
  if(o.al!=null&&!(o.al>0))mal.push("kilos de aluminio");
  o.mal=mal;o.ok=!mal.length;if(o.ok){o.R=relevoCobre(o.f,o.h);o.nv=naveDeMaq(o.ms[0]);
    /* 2/12/2026: si el relevo cae en un mes ya cerrado (p. ej. las 05:00 del día 1 son la noche del último día del mes
       anterior), la carga se apunta en el primer relevo del mes abierto: un mes cerrado no se toca */
    if(mesCerrado(mesDe(o.R.f))){let m=mesDe(o.R.f);while(mesCerrado(m))m=mesSig(m);o.R0=o.R;o.R={f:m+"-01",u:TURNOS[0]};}}
  /* ¿ya está apuntada? (misma fecha, hora, máquina y kilos) */
  if(o.ok)o.ya=cargasCobre().some(r=>r.cg.f===o.f&&r.cg.h===o.h&&r.cg.mq===o.mq&&Math.abs(-r.kg-o.cu)<0.0005);
  return o;}

/* borrador de la hoja que se está pasando (también en este dispositivo, por si se cierra la app) */
function hojaCu(){if(draft.hojaCu)return draft.hojaCu;let g=null;try{g=JSON.parse(localStorage.getItem("cobre.hoja")||"null");}catch(e){}
  if(!g||!Array.isArray(g.L)||!g.L.length){let u={};try{u=JSON.parse(localStorage.getItem("cobre.ult")||"{}");}catch(e){}
    g={L:[{op:u.op||"",f:"",h:"",mq:u.mq||"",al:"",cu:""}]};}
  draft.hojaCu=g;return g;}
const guardaHojaCu=()=>{try{localStorage.setItem("cobre.hoja",JSON.stringify(draft.hojaCu));}catch(e){}};
const lineaNuevaCu=p=>({op:p?p.op:"",f:p?p.f:"",h:"",mq:p?p.mq:"",al:"",cu:""});

function vHojaCobre(){const H=hojaCu();
  const filas=el("div",{style:"display:grid;gap:8px"}),resumen=el("div"),go=el("button",{id:"cb-go",class:"btn",type:"button",text:"Guardar"});
  const CAMPOS=[["op","Operario","numeric","174"],["f","Fecha","decimal","27"],["h","Hora","decimal","11 o 7.10"],["mq","Máquina","text","22"],["al","Kg aluminio","decimal","480"],["cu","Kg cobre","decimal","3,370"]];
  /* la fecha de cada línea se lee a partir de la de la línea anterior (y la primera, a partir de hoy) */
  const base=i=>{let b=hoy();for(let j=0;j<i;j++){const f=leerFechaCu(H.L[j].f,b);if(f)b=f;}return b;};
  const estados=[];
  /* repinta el estado de cada línea y el resumen, sin volver a pintar las casillas (así no se pierde lo que escribes) */
  const refresca=()=>{let n=0,ya=0,mal=0;const T={};
    H.L.forEach((x,i)=>{const vacia=!x.h&&!x.cu&&!x.al;const o=cargaDeLinea(x,base(i)),st=estados[i];if(!st)return;
      st.className="cb-est";st.textContent="";
      if(vacia){st.textContent=i===H.L.length-1?"Línea nueva":"Línea vacía (no se guarda)";return;}
      if(!o.ok){mal++;st.classList.add("mal");st.textContent="Falta o no se entiende: "+o.mal.join(", ");return;}
      if(o.ya){ya++;st.classList.add("ya");st.textContent="Ya está apuntada: no se vuelve a guardar";return;}
      n++;const k=o.R.f+"|"+o.R.u+"|"+o.nv;T[k]=(T[k]||0)+o.cu;
      st.classList.add("ok");st.textContent=fechaCuTxt(o.f)+(o.h?" "+o.h:"")+" → "+(o.R0?o.R0.u+" del "+dmy(o.R0.f)+", pero "+nomMes(mesDe(o.R0.f)).split(" ")[0]+" está cerrado: se apunta en "+o.R.u.toLowerCase()+" del "+dmy(o.R.f):o.R.u+" del "+dmy(o.R.f))+" · "+o.nv+(o.ms.length>1?" · "+o.ms.join(" + "):"")+(o.al?" · "+(Math.round(o.cu/o.al*10000)/100).toLocaleString("es-ES")+" % de cobre":"");});
    resumen.textContent="";const ks=Object.keys(T).sort((a,b)=>{const[fa,ua]=a.split("|"),[fb,ub]=b.split("|");return (fa+TURNOS.indexOf(ua)).localeCompare(fb+TURNOS.indexOf(ub));});
    if(ks.length)resumen.appendChild(el("div",{class:"cb-res"},[el("b",{text:"Lo que se va a guardar"})].concat(ks.map(k=>{const[f,u,nv]=k.split("|");
      return el("div",{class:"cb-res-l"},[el("span",{text:u+" del "+dmy(f)+" · "+nv}),el("b",{class:"num",text:kg3(T[k])+" kg"})]);}))));
    go.disabled=!n||mal>0;go.textContent=n?"Guardar "+n+" carga"+(n===1?"":"s"):"Guardar";
    go.title=mal?"Corrige las líneas en rojo":"";
    return{n,ya,mal};};
  const pintaFilas=foco=>{filas.textContent="";estados.length=0;
    H.L.forEach((x,i)=>{const st=el("div",{class:"cb-est"});estados[i]=st;
      const ins=CAMPOS.map(([k,t,im,ph])=>{const inp=el("input",{id:"cb-"+k+"-"+i,class:"num",inputmode:im,enterkeyhint:"next",autocomplete:"off",value:x[k]||"","aria-label":t+" (línea "+(i+1)+")",
          onfocus:e=>{try{e.target.select();}catch(z){}},
          oninput:e=>{x[k]=e.target.value;guardaHojaCu();refresca();},
          onkeydown:e=>{if(e.key!=="Enter")return;e.preventDefault();sigue(i,k);}});
        return el("label",{class:"cb-c"},[el("span",{text:t}),inp]);});
      filas.appendChild(el("div",{class:"cb-fila"},[el("b",{class:"cb-n",text:String(i+1)})].concat(ins,[
        el("button",{type:"button",class:"cb-x","aria-label":"Quitar la línea "+(i+1),text:"×",onclick:()=>{H.L.splice(i,1);if(!H.L.length)H.L.push(lineaNuevaCu());guardaHojaCu();pintaFilas();}}),st])));});
    refresca();if(foco){const n=$(foco);if(n){n.focus();try{n.select();}catch(e){}}}};
  /* «Siguiente»: a la casilla de al lado; al acabar la línea, otra nueva con lo de esta */
  const sigue=(i,k)=>{const ks=CAMPOS.map(c=>c[0]),j=ks.indexOf(k);
    if(j<ks.length-1){const n=$("cb-"+ks[j+1]+"-"+i);if(n)n.focus();return;}
    if(i===H.L.length-1){H.L.push(lineaNuevaCu(H.L[i]));guardaHojaCu();pintaFilas("cb-h-"+(i+1));}else{const n=$("cb-op-"+(i+1));if(n)n.focus();}};
  go.onclick=async()=>{const R=refresca();if(!R.n||R.mal)return;
    const recs=[],Tt={};H.L.forEach((x,i)=>{if(!x.h&&!x.cu&&!x.al)return;const o=cargaDeLinea(x,base(i));if(!o.ok||o.ya)return;
      const nota="Hoja del cobre: "+o.h+" · "+o.ms.join(" + ")+(o.op?" · operario "+o.op:"")+(o.al>0?" · "+fmt(o.al)+" kg de aluminio":"")+(o.R0?" · era del relevo "+o.R0.u+" del "+dmy(o.R0.f)+" (mes cerrado)":"");
      const r={i:uid("m"),t:"G",f:o.R.f,u:o.R.u,kg:-Math.round(o.cu*1000)/1000,nv:o.nv,n:nota,cg:{f:o.f,h:o.h,mq:o.mq}};
      if(o.op)r.cg.op=o.op;if(o.al>0)r.cg.al=o.al;recs.push(r);const k=dmy(o.R.f)+" · "+o.R.u.toLowerCase()+" · "+o.nv;Tt[k]=(Tt[k]||0)+o.cu;});
    if(!(await confirmar("Se guardan "+recs.length+" carga"+(recs.length===1?"":"s")+" de cobre:\n\n"+Object.keys(Tt).map(k=>k+": "+kg3(Tt[k])+" kg").join("\n")+(R.ya?"\n\n"+R.ya+" línea"+(R.ya===1?"":"s")+" ya estaba"+(R.ya===1?"":"n")+" apuntada"+(R.ya===1?"":"s")+" y no se vuelve"+(R.ya===1?"":"n")+" a guardar.":""),{titulo:"Guardar la hoja del cobre",ok:"Guardar"})))return;
    go.disabled=true;
    try{await addMovs(recs);const ult=H.L.filter(x=>x.h||x.cu).pop()||H.L[H.L.length-1];
      try{localStorage.setItem("cobre.ult",JSON.stringify({op:ult.op,mq:ult.mq}));}catch(e){}
      draft.cuVer=recs[recs.length-1].cg.f;draft.hojaCu={L:[lineaNuevaCu(ult)]};guardaHojaCu();
      toast(recs.length+" carga"+(recs.length===1?"":"s")+" de cobre guardada"+(recs.length===1?"":"s"));render();}
    catch(err){toast(err&&err.message?err.message:"No se pudo guardar");go.disabled=false;}};
  pintaFilas();
  const vaciar=el("button",{type:"button",class:"btn sec",text:"Empezar otra hoja",onclick:async()=>{
    if(H.L.some(x=>x.h||x.cu)&&!(await confirmar("¿Borrar lo que llevas escrito sin guardar?",{titulo:"Empezar otra hoja",ok:"Borrar"})))return;
    draft.hojaCu={L:[lineaNuevaCu(H.L[H.L.length-1])]};draft.hojaCu.L[0].f="";guardaHojaCu();render();}});
  const form=el("div",{class:"card"},[el("div",{class:"hd"},[el("span",{class:"tagm",style:"background:var(--cobre)"}),el("h2",{text:"Pasar la hoja del cobre"})]),el("div",{class:"bd"},[
    el("p",{style:"margin:0 0 6px;color:var(--mut);font-size:14px",text:"Copia las líneas como están en la hoja. Cada línea nueva ya trae el operario, la fecha y la máquina de la anterior: cambia solo lo que cambie. Con «Siguiente» del teclado pasas de casilla y al final de la línea se abre otra."}),
    el("p",{class:"cb-ayuda",text:"Fecha: 27 (solo el día) o 27.11 (día y mes; con punto o coma, o 2711) · Hora: 11, 1100 o 7.10 · Máquina: 22 (= F22; la nave sale de la máquina) o varias: 22 25 28 · Cobre: 3,370 o 3.370"}),
    filas,
    el("div",{class:"row",style:"margin-top:8px"},[el("button",{type:"button",class:"btn sec",text:"＋ Otra línea",onclick:()=>{const i=H.L.length;H.L.push(lineaNuevaCu(H.L[i-1]));guardaHojaCu();pintaFilas("cb-h-"+i);}}),vaciar]),
    resumen,go])]);
  return [form,cardCargasCobre(draft.cuVer||hoy())];
}

/* las cargas apuntadas de un día de la hoja, por relevo, con el total de cada relevo y nave */
function cardCargasCobre(f){
  const L=cargasCobre().filter(r=>r.cg.f===f).sort((a,b)=>(a.cg.h||"").localeCompare(b.cg.h||""));
  const ir=d=>{draft.cuVer=fMas(f,d);render();};
  const box=el("div",{class:"card"},[el("div",{class:"hd",style:"gap:8px"},[el("h2",{text:"Apuntadas el "+dmy(f)}),
    el("span",{style:"margin-left:auto;display:flex;gap:6px;align-items:center"},[el("span",{class:"pill",text:L.length+" carga"+(L.length===1?"":"s")}),
      el("button",{class:"btn sec",type:"button",style:"padding:4px 10px","aria-label":"Día anterior",text:"◀",onclick:()=>ir(-1)}),
      el("button",{class:"btn sec",type:"button",style:"padding:4px 10px","aria-label":"Día siguiente",text:"▶",disabled:f>=hoy()?"disabled":null,onclick:()=>ir(1)})])])]);
  if(!L.length){box.appendChild(el("div",{class:"empty",text:"Este día no hay cargas apuntadas."}));return box;}
  const G=[];L.forEach(r=>{let g=G.find(x=>x.f===r.f&&x.u===r.u);if(!g){g={f:r.f,u:r.u,L:[]};G.push(g);}g.L.push(r);});
  G.forEach(g=>{const porNave={};g.L.forEach(r=>{porNave[r.nv]=(porNave[r.nv]||0)-r.kg;});
    /* lo que ya había apuntado en ese relevo por el total (sin la hoja), para no contarlo dos veces sin querer */
    const otros=todosMovs().filter(r=>r.t==="G"&&!r.aj&&!r.cg&&r.f===g.f&&r.u===g.u&&r.kg<0);
    box.appendChild(el("div",{class:"bd",style:"border-top:1px solid var(--line)"},[
      el("div",{style:"display:flex;flex-wrap:wrap;gap:8px;align-items:baseline;justify-content:space-between"},[
        el("b",{text:g.u+(g.f!==f?" del "+dmy(g.f):"")}),
        el("span",{text:Object.keys(porNave).map(n=>n+": "+kg3(porNave[n])+" kg").join(" · ")})]),
      otros.length?el("div",{class:"banner w",style:"margin:8px 0",text:"Este relevo ya tenía "+otros.map(r=>kg3(-r.kg)+" kg de "+(r.nv||"?")).join(" y ")+" apuntados por el total. Si eran estas mismas cargas, borra uno de los dos para no contarlo dos veces."}):null,
      /* una línea por carga, como en la hoja: hora · máquina · operario · aluminio y, a la derecha, el cobre */
      el("div",{style:"display:grid;gap:6px;margin-top:8px"},g.L.map(r=>el("div",{class:"cb-linea"},[
        el("b",{class:"num",style:"min-width:44px",text:r.cg.h||""}),
        el("span",{style:"flex:1;min-width:0;overflow-wrap:anywhere"},[el("b",{text:String(r.cg.mq||"").split("+").join(" + ")}),el("small",{style:"display:block;color:var(--mut)",text:[r.cg.op?"Operario "+r.cg.op:null,r.cg.al?fmt(r.cg.al)+" kg de aluminio":null].filter(Boolean).join(" · ")})]),
        el("b",{class:"num",style:"white-space:nowrap",text:kg3(-r.kg)+" kg"}),
        el("button",{class:"btn sec",type:"button",style:"font-size:13px;padding:4px 9px;flex:none","aria-label":"Borrar la carga de las "+(r.cg.h||""),text:"Borrar",onclick:async()=>{
            if(!(await confirmar("¿Borrar la carga de las "+(r.cg.h||"")+" en "+String(r.cg.mq||"").split("+").join(" + ")+" ("+kg3(-r.kg)+" kg de cobre)?",{titulo:"Borrar carga",ok:"Borrar"})))return;
            try{await delMov(r.i,r.f);toast("Carga borrada");render();}catch(e){toast(e&&e.message?e.message:"No se pudo borrar");}}})])))]));});
  return box;}
