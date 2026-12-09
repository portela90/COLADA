/* ===== REVISAR BARRAS USADAS (9/12/2026) =====
   Lo que pidió Cristian: ir midiendo un montón de barras expulsoras usadas y que la app diga de cada una
   si es justo un modelo (para grabarla), a qué modelo más corto se puede cortar o si va a chatarra.
   · Se compara la LONGITUD IMPORTANTE con la del plano vigente de cada modelo: tiene que ser exacta (±0,2).
   · Solo vale para modelos del mismo grosor y el mismo extremo de atrás (agujero M16, M12, M20 o espárrago).
   · Cortar: solo se puede acortar. Si la rosca de la punta está mal, la nueva se saca del cuerpo (se pierde su
     largo: 25, o lo que diga el plano); si la de atrás está mal, se corta el agujero viejo (35 de taladro).
   · Si coincide justo con un modelo, se graba (aunque de ese haya de sobra). Si hay que cortarla, se guardan TODOS los
     modelos a los que se puede cortar y se decide después («Decidir los cortes»), con el stock de ese momento: primero
     las barras con menos opciones, y a cada una el modelo con menos stock, luego el que más se gasta, luego el más largo.
   colección «brev», doc «lista», items {id,f,n,d,ext,L,pm,am,res:"grabar"|"cortar"|"chatarra",art,cod,ops,fdec,nota,por,ts,cerrada}
   (en «cortar», art/cod vacíos hasta decidir; las opciones se recalculan siempre con los planos vigentes)
   Una revisión (un palé) queda abierta hasta «Terminar revisión»: entonces se marca cerrada y deja de contar. */
let BREV=[];
async function brevGuarda(fn){BREV=await listaGuarda("brev/lista",fn);}
const BREV_EXT={M16i:"Agujero M16",M12i:"Agujero M12",M20i:"Agujero M20",M16e:"Espárrago"};
const BREV_TOL=0.2,BREV_FONDO=35;
const brevAbiertas=()=>BREV.filter(r=>!r.cerrada);
function brevModelos(){const C={};cambiosBT("barra",sumaDias(hoy(),-180)).forEach(m=>{C[m.art]=(C[m.art]||0)+(+m.cant||0);});
  return artsBT("barra").map(a=>{const v=revVig(a),g0=(v&&v.gen)||a.geo;if(!g0||!(+g0.L>0))return null;const g=geoDef(g0);
    return{a,cod:a.cod||a.desc,d:+g.d,e:g.ext,L:+g.L,lr:+g.lr||25,st:stockDe(a.id),gas:C[a.id]||0,maq:maqsArt(a).join(", ")};}).filter(Boolean);}
/* barras que ya tienen modelo en esta revisión (las de grabar y los cortes ya decididos), por modelo */
const brevAprov=(id,sin)=>brevAbiertas().filter(r=>r.art===id&&r.res!=="chatarra"&&(!sin||!sin.has(r.id))).length;
/* lo que dice la app para una barra medida: si coincide justo con un modelo, se graba (aunque haya de sobra);
   si no, todos los modelos más cortos a los que se puede cortar (se decide después, con «Decidir los cortes») */
function brevCalcula(x,M){const L=parseN(x.L);if(!(L>0))return null;const T=M.filter(m=>m.d===+x.d&&m.e===x.e);
  const mal=x.pm||x.am,margen=m=>(x.pm?m.lr:0)+(x.am?BREV_FONDO:0);
  const igual=mal?null:T.filter(m=>Math.abs(m.L-L)<=BREV_TOL)[0]||null;
  const cortes=igual?[]:T.filter(m=>mal?m.L<=L-margen(m):m.L<L-BREV_TOL).sort((p,q)=>q.L-p.L);
  return{L,T,igual,cortes,margen,res:igual?"grabar":cortes.length?"cortar":"chatarra"};}
const brevOps=(r,M)=>{const c=brevCalcula({d:r.d,e:r.ext,L:r.L,pm:r.pm,am:r.am},M);return c?c.cortes:[];};
const brevStk=(m,sin)=>m.st+brevAprov(m.a.id,sin);
function formBrev(){const M=brevModelos();if(!M.length){toast("Ninguna barra tiene medidas en su plano");return;}
  const Ds=[...new Set(M.map(m=>m.d))].sort((a,b)=>a-b);const x={d:Ds[0],e:"",L:"",pm:false,am:false,nota:""};
  const exts=()=>Object.keys(BREV_EXT).filter(k=>M.some(m=>m.d===x.d&&m.e===k));x.e=exts()[0];
  const sD=el("div",{class:"seg",role:"group","aria-label":"Grosor"}),sE=el("div",{class:"seg",role:"group","aria-label":"Atrás"}),sR=el("div",{class:"seg",role:"group","aria-label":"Rosca mal"});
  const iL=inp("brvL","",z=>{x.L=z;pinta();},{inputmode:"decimal",class:"num",autocomplete:"off",placeholder:"mm",style:"font-size:22px"});
  const iN=inp("brvN","",z=>{x.nota=z;},{autocomplete:"off",placeholder:"p. ej. punta golpeada"});
  const res=el("div"),bG=el("button",{type:"button",class:"btn"}),cuenta=el("p",{class:"hint",style:"margin:0"});
  const seg=(box,ops,act,on)=>{box.textContent="";ops.forEach(([k,t])=>box.appendChild(el("button",{type:"button","aria-pressed":String(act(k)),text:t,onclick:()=>{on(k);pinta();}})));};
  const pinta=()=>{seg(sD,Ds.map(d=>[d,"Ø "+d]),k=>x.d===k,k=>{x.d=k;if(!exts().includes(x.e))x.e=exts()[0];});
    seg(sE,exts().map(k=>[k,BREV_EXT[k]]),k=>x.e===k,k=>{x.e=k;});
    seg(sR,[["pm","La de la punta"],["am","La de atrás"]],k=>x[k],k=>{x[k]=!x[k];});
    const r=brevCalcula(x,M);res.textContent="";const n=brevAbiertas().length;cuenta.textContent=n?"En esta revisión llevas "+n+(n===1?" barra.":" barras."):"";
    if(!r){res.appendChild(el("p",{class:"hint",style:"margin:0",text:"Escribe la longitud importante que has medido."}));bG.disabled=true;bG.textContent="Guardar";return;}
    bG.disabled=false;
    if(r.res==="chatarra"){const corto=r.T.slice().sort((p,q)=>p.L-q.L)[0];
      res.appendChild(el("div",{class:"banner b",style:"margin:0"},[el("b",{text:"Chatarra. "}),document.createTextNode(!corto?"No hay ningún modelo de este tipo.":(x.pm||x.am)?"No llega a ningún modelo más corto dejando el margen para rehacer "+(x.pm&&x.am?"las dos roscas":x.pm?"la rosca de la punta":"el agujero de atrás")+" ("+r.margen(corto)+" mm). El más corto es la "+corto.cod+", de "+fmtN(corto.L)+" mm.":"Es más corta que el modelo más corto de su tipo ("+corto.cod+", "+fmtN(corto.L)+" mm).")]));
      bG.textContent="Guardar: chatarra";return;}
    if(r.res==="grabar"){const m=r.igual;
      res.appendChild(el("div",{class:"banner ok",style:"margin:0;display:grid;gap:6px"},[el("b",{style:"font-size:18px",text:"Es la "+m.cod+": grábala"}),el("span",{text:(m.maq?"Va en "+m.maq+". ":"")+"Hay "+fmtN(brevStk(m))+" en stock."})]));
      bG.textContent="Guardar: grabar "+m.cod;return;}
    res.appendChild(el("div",{class:"banner w",style:"margin:0;display:grid;gap:6px"},[el("b",{style:"font-size:18px",text:"Para cortar: vale para "+r.cortes.length+(r.cortes.length===1?" modelo":" modelos")}),
      el("span",{text:"Se decide después con «Decidir los cortes», mirando el stock de ese momento."+(x.pm||x.am?" Ya cuenta con "+[x.pm?"la rosca de la punta":null,x.am?"el agujero de atrás ("+BREV_FONDO+" mm)":null].filter(Boolean).join(" y ")+".":"")}),
      el("div",{class:"chips",style:"flex-wrap:wrap;overflow:visible"},r.cortes.map(o=>el("span",{class:"chip",text:o.cod+" · "+fmtN(o.L)+" mm · "+fmtN(brevStk(o))+" en stock"})))]));
    bG.textContent="Guardar: para cortar";};
  const guarda=async chat=>{const r=brevCalcula(x,M);if(!r){toast("Escribe el largo");return;}const res0=chat?"chatarra":r.res,m=!chat&&r.res==="grabar"?r.igual:null;
    const n=BREV.reduce((s,z)=>Math.max(s,+z.n||0),0)+1;
    const rec={id:uid(),f:hoy(),n,d:x.d,ext:x.e,L:r.L,pm:x.pm,am:x.am,res:res0,art:m?m.a.id:null,cod:m?m.cod:null,ops:res0==="cortar"?r.cortes.map(o=>o.cod):null,nota:String(x.nota||"").trim(),por:(window.yoNombre&&window.yoNombre())||"",ts:Date.now()};
    try{await brevGuarda(L=>L.concat([rec]));}catch(e){toast("No se pudo guardar");return;}
    toast("Barra "+n+" guardada: "+(res0==="chatarra"?"chatarra":res0==="grabar"?"grabar "+rec.cod:"para cortar"));
    Object.assign(x,{L:"",pm:false,am:false,nota:""});iL.value="";iN.value="";pinta();try{iL.focus();}catch(e){}render(true);};
  bG.onclick=()=>guarda(false);
  pinta();
  dlg("Revisar barras usadas",[el("p",{class:"hint",style:"margin:0",text:"Mide la longitud importante (sin la rosca de la punta). Te digo si es un modelo para grabarla, a qué modelos se puede cortar o si va a chatarra."}),
    fld("Grosor del cuerpo",sD),fld("Atrás",sE),fld("Longitud importante (mm)",iL),fld("¿Qué rosca está mal?",sR),res,fld("Nota (opcional)",iN),
    el("div",{class:"row"},[bG,el("button",{type:"button",class:"btn sec",style:"color:var(--bad)",text:"Chatarra",onclick:()=>guarda(true)})]),cuenta],
    [{t:"Cerrar",cls:"sec"}]);
  setTimeout(()=>{try{iL.focus();}catch(e){}},50);}
/* reparto de las barras para cortar entre los modelos posibles: primero las que tienen menos opciones; a cada una,
   el modelo con menos stock en ese momento (stock + grabadas + lo ya repartido), luego el que más se gasta, luego el más largo */
function brevReparto(B,M){const sin=new Set(B.map(r=>r.id)),extra={};const stk=m=>brevStk(m,sin)+(extra[m.a.id]||0);const P={};
  B.map(r=>({r,ops:brevOps(r,M)})).filter(x=>x.ops.length).sort((a,b)=>a.ops.length-b.ops.length||a.r.L-b.r.L).forEach(({r,ops})=>{
    const m=ops.slice().sort((p,q)=>stk(p)-stk(q)||q.gas-p.gas||q.L-p.L)[0];P[r.id]=m.a.id;extra[m.a.id]=(extra[m.a.id]||0)+1;});return P;}
function formDecidir(){const M=brevModelos(),B=brevAbiertas().filter(r=>r.res==="cortar").sort((a,b)=>(a.n||0)-(b.n||0));if(!B.length){toast("No hay barras para cortar");return;}
  const sin=new Set(B.map(r=>r.id)),P=brevReparto(B,M),resumen=el("div"),lista=el("div",{class:"lst"});
  const pintaRes=()=>{const C={};Object.values(P).forEach(id=>{if(id)C[id]=(C[id]||0)+1;});const fil=M.filter(m=>C[m.a.id]).sort((p,q)=>p.L-q.L);
    resumen.textContent="";resumen.appendChild(fil.length?cTabla(["Modelo","Stock ahora","Grabadas","Cortes","Quedan"],fil.map(m=>[m.cod,fmtN(m.st),fmtN(brevAprov(m.a.id,sin)),"+"+fmtN(C[m.a.id]),fmtN(m.st+brevAprov(m.a.id,sin)+C[m.a.id])]),[1,2,3,4]):el("p",{class:"hint",text:"Ninguna barra tiene modelo."}));};
  B.forEach(r=>{const ops=brevOps(r,M);
    lista.appendChild(el("div",{class:"it",style:"cursor:default;flex-wrap:wrap;gap:8px"},[el("div",{class:"ppal"},[el("div",{class:"t1",text:"Barra "+r.n+" · "+fmtN(r.L)+" mm"}),el("div",{class:"t2",text:"Ø "+r.d+" · "+(BREV_EXT[r.ext]||r.ext)+(r.pm||r.am?" · "+[r.pm?"punta mal":null,r.am?"atrás mal":null].filter(Boolean).join(", "):"")})]),
      ops.length?sel("brD"+r.id,ops.map(o=>[o.a.id,o.cod+" · "+fmtN(o.L)+" mm"]),P[r.id]||"",z=>{P[r.id]=z;pintaRes();}):el("span",{class:"sub",text:"Ya no vale para ningún modelo"})]));});
  pintaRes();
  dlg("Decidir los cortes",[el("p",{class:"hint",style:"margin:0",text:"Te propongo a qué modelo cortar cada barra, mirando el stock de hoy: primero a los que menos hay. Cámbialo si quieres y pulsa Guardar."}),resumen,lista],
    [{t:"Cancelar",cls:"sec"},{t:"Guardar",fn:async()=>{const byId=new Map(M.map(m=>[m.a.id,m]));
      try{await brevGuarda(L=>L.map(z=>P[z.id]&&byId.get(P[z.id])?Object.assign({},z,{art:P[z.id],cod:byId.get(P[z.id]).cod,fdec:hoy()}):z));toast("Cortes decididos");}catch(e){toast("No se pudo guardar");return false;}render(true);}}]);}
function brevQuita(r){confirmar("Quitar la barra "+r.n,"Se quita de esta revisión.","Quitar",async()=>{try{await brevGuarda(L=>L.filter(z=>z.id!==r.id));toast("Quitada");}catch(e){toast("No se pudo quitar");}render(true);});}
function brevTermina(){const A=brevAbiertas();confirmar("Terminar la revisión","Se guardan las "+A.length+" barras revisadas y la próxima revisión empieza de cero. Las que se graban o se cortan, mételas en el almacén con una entrada cuando estén listas.","Terminar",async()=>{
  try{await brevGuarda(L=>L.map(z=>z.cerrada?z:Object.assign({},z,{cerrada:hoy()})));toast("Revisión terminada");}catch(e){toast("No se pudo guardar");}render(true);});}
/* tarjeta en Barras expulsoras */
function cardBrev(){const M=brevModelos(),A=brevAbiertas().slice().sort((a,b)=>(b.n||0)-(a.n||0)),cer=BREV.filter(r=>r.cerrada);const so=window.SOLO_CONSULTA;
  const nG=A.filter(r=>r.res==="grabar").length,nC=A.filter(r=>r.res==="cortar").length,nX=A.filter(r=>r.res==="chatarra").length;
  const fila=r=>[String(r.n),"Ø "+r.d+" · "+(BREV_EXT[r.ext]||r.ext||"")+" · "+fmtN(r.L)+" mm"+(r.pm||r.am?" ("+[r.pm?"punta mal":null,r.am?"atrás mal":null].filter(Boolean).join(", ")+")":""),
    r.res==="grabar"?"Grabar "+r.cod:r.res==="cortar"?(r.cod?"Cortar a "+r.cod:"Para cortar: "+(brevOps(r,M).map(o=>o.cod).join(", ")||"ya no vale para ninguno")):"Chatarra",r.nota||"",so?"":el("button",{type:"button",class:"btn sec peq",text:"Quitar",onclick:()=>brevQuita(r)})];
  const porMod={};A.forEach(r=>{if(r.res!=="chatarra"&&r.cod){const k=(r.res==="grabar"?"Grabar ":"Cortar a ")+r.cod;porMod[k]=(porMod[k]||0)+1;}});
  return el("section",{class:"card",id:"cardBrev"},[el("div",{class:"hd"},[el("h2",{text:"Revisar barras usadas"}),el("span",{class:"der sub",text:A.length?A.length+" en esta revisión":cer.length?"última revisión: "+fmtF(cer.map(r=>r.cerrada).sort().pop()):"para aprovechar barras viejas"})]),
    el("div",{class:"bd",style:"display:grid;gap:10px"},[
      A.length?el("dl",{class:"kpis num"},[["A grabar",String(nG)],["Para cortar",String(nC)+(nC&&A.some(r=>r.res==="cortar"&&!r.cod)?" ("+A.filter(r=>r.res==="cortar"&&!r.cod).length+" sin decidir)":"")],["Chatarra",String(nX)]].map(([p,q])=>el("div",{},[el("dt",{text:p}),el("dd",{text:q})]))):el("p",{class:"hint",style:"margin:0",text:"Mide cada barra usada y la app te dice si es un modelo para grabarla, a qué modelos se puede cortar o si va a chatarra. Los cortes se deciden después, según el stock."}),
      Object.keys(porMod).length?el("p",{class:"sub",style:"margin:0",text:Object.entries(porMod).sort().map(([k,v])=>k+": "+v).join(" · ")}):null,
      A.length?cTabla(["Nº","Medida","Qué hacer","Nota",""],A.map(fila),[]):null,
      so?null:el("div",{class:"acciones"},[el("button",{type:"button",class:"btn",text:A.length?"Revisar otra barra":"Empezar a revisar",onclick:formBrev}),nC?el("button",{type:"button",class:"btn sec",text:"Decidir los cortes",onclick:formDecidir}):null,A.length?el("button",{type:"button",class:"btn sec",text:"Terminar revisión",onclick:brevTermina}):null])])]);}
