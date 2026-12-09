/* ===== REVISAR BARRAS USADAS (9/12/2026) =====
   Lo que pidió Cristian: ir midiendo un montón de barras expulsoras usadas y que la app diga de cada una
   si es justo un modelo (para grabarla), a qué modelo más corto se puede cortar o si va a chatarra.
   · Se compara la LONGITUD IMPORTANTE con la del plano vigente de cada modelo: tiene que ser exacta (±0,2).
   · Solo vale para modelos del mismo grosor y el mismo extremo de atrás (agujero M16, M12, M20 o espárrago).
   · Cortar: solo se puede acortar. Si la rosca de la punta está mal, la nueva se saca del cuerpo (se pierde su
     largo: 25, o lo que diga el plano); si la de atrás está mal, se corta el agujero viejo (35 de taladro).
   · Entre los modelos posibles propone el que tiene menos stock (contando las ya aprovechadas en esta revisión),
     luego el que más se gasta (6 meses) y luego el más largo (menos desperdicio).
   colección «brev», doc «lista», items {id,f,n,d,ext,L,pm,am,res:"grabar"|"cortar"|"chatarra",art,cod,nota,por,ts,cerrada}
   Una revisión (un palé) queda abierta hasta «Terminar revisión»: entonces se marca cerrada y deja de contar. */
let BREV=[];
async function brevGuarda(fn){BREV=await listaGuarda("brev/lista",fn);}
const BREV_EXT={M16i:"Agujero M16",M12i:"Agujero M12",M20i:"Agujero M20",M16e:"Espárrago"};
const BREV_TOL=0.2,BREV_FONDO=35;
const brevAbiertas=()=>BREV.filter(r=>!r.cerrada);
function brevModelos(){const C={};cambiosBT("barra",sumaDias(hoy(),-180)).forEach(m=>{C[m.art]=(C[m.art]||0)+(+m.cant||0);});
  return artsBT("barra").map(a=>{const v=revVig(a),g0=(v&&v.gen)||a.geo;if(!g0||!(+g0.L>0))return null;const g=geoDef(g0);
    return{a,cod:a.cod||a.desc,d:+g.d,e:g.ext,L:+g.L,lr:+g.lr||25,st:stockDe(a.id),gas:C[a.id]||0,maq:maqsArt(a).join(", ")};}).filter(Boolean);}
const brevAprov=id=>brevAbiertas().filter(r=>r.art===id&&r.res!=="chatarra").length;
/* lo que dice la app para una barra medida */
function brevCalcula(x,M){const L=parseN(x.L);if(!(L>0))return null;const T=M.filter(m=>m.d===x.d&&m.e===x.e);if(!T.length)return{L,T,ops:[],res:"chatarra"};
  const mal=x.pm||x.am,margen=m=>(x.pm?m.lr:0)+(x.am?BREV_FONDO:0),stk=m=>m.st+brevAprov(m.a.id);
  const igual=mal?null:T.filter(m=>Math.abs(m.L-L)<=BREV_TOL)[0]||null;
  const cortes=T.filter(m=>mal?m.L<=L-margen(m):m.L<L-BREV_TOL).sort((p,q)=>stk(p)-stk(q)||q.gas-p.gas||q.L-p.L);
  const ops=(igual?[igual]:[]).concat(cortes);if(!ops.length)return{L,T,ops,res:"chatarra",margen};
  const m=ops.find(o=>o.a.id===x.elegido)||igual||cortes[0];return{L,T,ops,m,res:m===igual?"grabar":"cortar",margen,stk};}
function formBrev(){const M=brevModelos();if(!M.length){toast("Ninguna barra tiene medidas en su plano");return;}
  const Ds=[...new Set(M.map(m=>m.d))].sort((a,b)=>a-b);const x={d:Ds[0],e:"",L:"",pm:false,am:false,elegido:null,nota:""};
  const exts=()=>Object.keys(BREV_EXT).filter(k=>M.some(m=>m.d===x.d&&m.e===k));x.e=exts()[0];
  const sD=el("div",{class:"seg",role:"group","aria-label":"Grosor"}),sE=el("div",{class:"seg",role:"group","aria-label":"Atrás"}),sR=el("div",{class:"seg",role:"group","aria-label":"Rosca mal"});
  const iL=inp("brvL","",z=>{x.L=z;x.elegido=null;pinta();},{inputmode:"decimal",class:"num",autocomplete:"off",placeholder:"mm",style:"font-size:22px"});
  const iN=inp("brvN","",z=>{x.nota=z;},{autocomplete:"off",placeholder:"p. ej. punta golpeada"});
  const res=el("div"),bG=el("button",{type:"button",class:"btn"}),cuenta=el("p",{class:"hint",style:"margin:0"});
  const seg=(box,ops,act,on)=>{box.textContent="";ops.forEach(([k,t])=>box.appendChild(el("button",{type:"button","aria-pressed":String(act(k)),text:t,onclick:()=>{on(k);x.elegido=null;pinta();}})));};
  const pinta=()=>{seg(sD,Ds.map(d=>[d,"Ø "+d]),k=>x.d===k,k=>{x.d=k;if(!exts().includes(x.e))x.e=exts()[0];});
    seg(sE,exts().map(k=>[k,BREV_EXT[k]]),k=>x.e===k,k=>{x.e=k;});
    seg(sR,[["pm","La de la punta"],["am","La de atrás"]],k=>x[k],k=>{x[k]=!x[k];});
    const r=brevCalcula(x,M);res.textContent="";const n=brevAbiertas().length;cuenta.textContent=n?"En esta revisión llevas "+n+(n===1?" barra.":" barras."):"";
    if(!r){res.appendChild(el("p",{class:"hint",style:"margin:0",text:"Escribe la longitud importante que has medido."}));bG.disabled=true;bG.textContent="Guardar";return;}
    bG.disabled=false;
    if(r.res==="chatarra"){const corto=r.T.slice().sort((p,q)=>p.L-q.L)[0];
      res.appendChild(el("div",{class:"banner b",style:"margin:0"},[el("b",{text:"Chatarra. "}),document.createTextNode(!corto?"No hay ningún modelo de este tipo.":(x.pm||x.am)?"No llega a ningún modelo más corto dejando el margen para rehacer "+(x.pm&&x.am?"las dos roscas":x.pm?"la rosca de la punta":"el agujero de atrás")+" ("+r.margen(corto)+" mm). El más corto es la "+corto.cod+", de "+fmtN(corto.L)+" mm.":"Es más corta que el modelo más corto de su tipo ("+corto.cod+", "+fmtN(corto.L)+" mm).")]));
      bG.textContent="Guardar: chatarra";return;}
    const m=r.m,st=r.stk(m);
    res.appendChild(el("div",{class:"banner "+(r.res==="grabar"?"ok":"w"),style:"margin:0;display:grid;gap:6px"},[
      el("b",{style:"font-size:18px",text:r.res==="grabar"?"Es la "+m.cod+": grábala":"Córtala a "+m.cod+" ("+fmtN(m.L)+" mm)"}),
      el("span",{text:(m.maq?"Va en "+m.maq+". ":"")+"Hay "+fmtN(st)+" en stock"+(m.gas?" y se han gastado "+fmtN(m.gas)+" en 6 meses":"")+"."+(r.res==="cortar"?" Sobran "+fmtN(Math.round(r.L-m.L))+" mm"+(x.pm||x.am?" ("+[x.pm?m.lr+" para rehacer la rosca de la punta":null,x.am?BREV_FONDO+" para rehacer el agujero de atrás":null].filter(Boolean).join(" y ")+"; el resto se corta por atrás)":"")+".":"")})]));
    if(r.ops.length>1)res.appendChild(el("div",{class:"chips",style:"flex-wrap:wrap;overflow:visible;margin-top:8px"},r.ops.slice(0,5).map(o=>el("button",{type:"button",class:"chip","aria-pressed":String(o===m),text:o.cod+" · "+fmtN(o.L)+" · "+fmtN(r.stk(o))+" en stock",onclick:()=>{x.elegido=o.a.id;pinta();}}))));
    bG.textContent=r.res==="grabar"?"Guardar: grabar "+m.cod:"Guardar: cortar a "+m.cod;};
  const guarda=async chat=>{const r=brevCalcula(x,M);if(!r){toast("Escribe el largo");return;}const res0=chat?"chatarra":r.res,m=chat?null:r.m;
    const n=BREV.reduce((s,z)=>Math.max(s,+z.n||0),0)+1;
    const rec={id:uid(),f:hoy(),n,d:x.d,ext:x.e,L:r.L,pm:x.pm,am:x.am,res:res0,art:m?m.a.id:null,cod:m?m.cod:null,nota:String(x.nota||"").trim(),por:(window.yoNombre&&window.yoNombre())||"",ts:Date.now()};
    try{await brevGuarda(L=>L.concat([rec]));}catch(e){toast("No se pudo guardar");return;}
    toast("Barra "+n+" guardada: "+(res0==="chatarra"?"chatarra":res0==="grabar"?"grabar "+rec.cod:"cortar a "+rec.cod));
    Object.assign(x,{L:"",pm:false,am:false,elegido:null,nota:""});iL.value="";iN.value="";pinta();try{iL.focus();}catch(e){}render(true);};
  bG.onclick=()=>guarda(false);
  pinta();
  dlg("Revisar barras usadas",[el("p",{class:"hint",style:"margin:0",text:"Mide la longitud importante (sin la rosca de la punta). Te digo qué modelo es para grabarla, a cuál cortarla o si va a chatarra."}),
    fld("Grosor del cuerpo",sD),fld("Atrás",sE),fld("Longitud importante (mm)",iL),fld("¿Qué rosca está mal?",sR),res,fld("Nota (opcional)",iN),
    el("div",{class:"row"},[bG,el("button",{type:"button",class:"btn sec",style:"color:var(--bad)",text:"Chatarra",onclick:()=>guarda(true)})]),cuenta],
    [{t:"Cerrar",cls:"sec"}]);
  setTimeout(()=>{try{iL.focus();}catch(e){}},50);}
function brevQuita(r){confirmar("Quitar la barra "+r.n,"Se quita de esta revisión.","Quitar",async()=>{try{await brevGuarda(L=>L.filter(z=>z.id!==r.id));toast("Quitada");}catch(e){toast("No se pudo quitar");}render(true);});}
function brevTermina(){const A=brevAbiertas();confirmar("Terminar la revisión","Se guardan las "+A.length+" barras revisadas y la próxima revisión empieza de cero. Las que se graban o se cortan, mételas en el almacén con una entrada cuando estén listas.","Terminar",async()=>{
  try{await brevGuarda(L=>L.map(z=>z.cerrada?z:Object.assign({},z,{cerrada:hoy()})));toast("Revisión terminada");}catch(e){toast("No se pudo guardar");}render(true);});}
/* tarjeta en Barras expulsoras */
function cardBrev(){const A=brevAbiertas().slice().sort((a,b)=>(b.n||0)-(a.n||0)),cer=BREV.filter(r=>r.cerrada);const so=window.SOLO_CONSULTA;
  const nG=A.filter(r=>r.res==="grabar").length,nC=A.filter(r=>r.res==="cortar").length,nX=A.filter(r=>r.res==="chatarra").length;
  const fila=r=>[String(r.n),"Ø "+r.d+" · "+(BREV_EXT[r.ext]||r.ext||"")+" · "+fmtN(r.L)+" mm"+(r.pm||r.am?" ("+[r.pm?"punta mal":null,r.am?"atrás mal":null].filter(Boolean).join(", ")+")":""),
    r.res==="grabar"?"Grabar "+r.cod:r.res==="cortar"?"Cortar a "+r.cod:"Chatarra",r.nota||"",so?"":el("button",{type:"button",class:"btn sec peq",text:"Quitar",onclick:()=>brevQuita(r)})];
  const porMod={};A.forEach(r=>{if(r.res!=="chatarra"&&r.cod){const k=(r.res==="grabar"?"Grabar ":"Cortar a ")+r.cod;porMod[k]=(porMod[k]||0)+1;}});
  return el("section",{class:"card",id:"cardBrev"},[el("div",{class:"hd"},[el("h2",{text:"Revisar barras usadas"}),el("span",{class:"der sub",text:A.length?A.length+" en esta revisión":cer.length?"última revisión: "+fmtF(cer.map(r=>r.cerrada).sort().pop()):"para aprovechar barras viejas"})]),
    el("div",{class:"bd",style:"display:grid;gap:10px"},[
      A.length?el("dl",{class:"kpis num"},[["A grabar",String(nG)],["A cortar",String(nC)],["Chatarra",String(nX)]].map(([p,q])=>el("div",{},[el("dt",{text:p}),el("dd",{text:q})]))):el("p",{class:"hint",style:"margin:0",text:"Mide cada barra usada y la app te dice qué modelo es para grabarla, a cuál cortarla según el stock o si va a chatarra."}),
      Object.keys(porMod).length?el("p",{class:"sub",style:"margin:0",text:Object.entries(porMod).sort().map(([k,v])=>k+": "+v).join(" · ")}):null,
      A.length?cTabla(["Nº","Medida","Qué hacer","Nota",""],A.map(fila),[]):null,
      so?null:el("div",{class:"acciones"},[el("button",{type:"button",class:"btn",text:A.length?"Revisar otra barra":"Empezar a revisar",onclick:formBrev}),A.length?el("button",{type:"button",class:"btn sec",text:"Terminar revisión",onclick:brevTermina}):null])])]);}
