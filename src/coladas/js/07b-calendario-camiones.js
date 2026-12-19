/* ---------- Calendario de camiones (como la hoja del mes) ----------
   Un cuadro por día con lo que habrá en fábrica de cada línea al empezar el día y los camiones que llegan
   («+37», del color de su proveedor; «B» = traída del almacén externo). Se toca un camión para moverlo de día,
   de nave o de proveedor, o se arrastra a otro día o a otra nave en el ordenador. Tocar un hueco añade un camión.
   Datos: cfg.plan[mes].entradas. Desde el 1/12/2026 es la ÚNICA pantalla de camiones del mes: aquí están también
   los contratados por proveedor, las traídas del externo (B), los que tienen la nave por decidir y «Completar plan». */
/* «pincel»: se toca un proveedor de arriba y luego los camiones, y cada uno toma ese proveedor (un toque por camión) */
let pincelProv=null;
/* proveedores que solo pueden descargar en una nave (cfg.provNave = {proveedor: "Nave 2"}); GRUPAL ART solo en Nave 2 */
const PROV_NAVE0={"GRUPAL ART":"Nave 2"};
function naveProv(p){if(!p)return"";const P=Object.assign({},PROV_NAVE0,cfg.provNave||{}),k=Object.keys(P).find(x=>x.toUpperCase()===String(p).toUpperCase());return k?P[k]||"":"";}
function permiteNave(p,k){const n=naveProv(p);return !n||!k||k.split("|")[0]===n;}
const msgNave=p=>"Descarga no permitida. Los camiones de "+p+" solo pueden descargar en "+naveProv(p)+". Asígnalo a "+naveProv(p)+" o elige otro proveedor.";
function avisoNave(p){const ov=el("div",{class:"dlg-ov",onclick:e=>{if(e.target===ov)ov.remove();}});
  ov.appendChild(el("div",{class:"dlg",role:"alertdialog","aria-modal":"true"},[el("h3",{text:"Descarga no permitida"}),
    el("p",{text:"Los camiones de "+p+" solo pueden descargar en "+naveProv(p)+"."}),el("p",{class:"hint",text:"Asígnalo a "+naveProv(p)+" o elige otro proveedor."}),
    el("div",{class:"dlg-b"},[el("button",{type:"button",class:"btn",id:"nave-ok",text:"Entendido",onclick:()=>ov.remove()})])]));document.body.appendChild(ov);}
/* colores de la fábrica: azul BEFESA, rojo GRUPAL ART, verde IDALSA y negro Estrella; los demás, de esta lista */
const PROV_FAB=[[/befesa/i,"#1F5FBF"],[/grupal/i,"#C62828"],[/idalsa/i,"#2E7D32"],[/estrella/i,"#111111"]];
const PROV_COL=["#9A6B14","#6B4FA0","#2A7F86","#A6497C","#5D6B78"];
function colProv(p,provs){if(!p)return"var(--mut)";const f=PROV_FAB.find(([re])=>re.test(p));if(f)return f[1];
  const otros=provs.filter(x=>!PROV_FAB.some(([re])=>re.test(x))),i=otros.indexOf(p);return PROV_COL[(i<0?otros.length:i)%PROV_COL.length];}
const mesDeF=f=>f.slice(0,7);
/* 1/12/2026: los camiones se meten una sola vez, en el calendario (como la hoja de papel del jefe de compras).
   Los «camiones contratados» de cada proveedor y aleación suben solos hasta los que hay colocados (nunca bajan solos:
   si el jefe cancela uno, se quita con «−1» en «Camiones del mes por proveedor»). */
function contratadosConCalendario(cams,lista){const C=(cams||[]).map(c=>Object.assign({},c)),N={};
  lista.forEach(x=>{if(x.o==="B"||!x.p||!x.k)return;const m=x.k.split("|")[1],k=x.p+"|"+m;N[k]=(N[k]||0)+1;});
  Object.keys(N).forEach(k=>{const[p,m]=k.split("|");const c=C.find(z=>z.p===p&&z.m===m);if(c){if((c.n||0)<N[k])c.n=N[k];}else C.push({p,m,n:N[k]});});
  return C;}
async function guardarEntradas(mes,lista){const c=Object.assign({},cfg.plan||{});const P=Object.assign({camiones:[],consumo:{},entradas:[]},c[mes]||{});
  c[mes]=Object.assign(P,{entradas:lista,camiones:contratadosConCalendario(P.camiones,lista)});cfg.plan=c;await saveCfg();}
/* proveedor que se propone para un camión nuevo: el que más camiones contratados tiene sin colocar de esa aleación (y que pueda descargar en esa nave) */
function provPropuesto(m,k){const P=(cfg.plan||{})[m]||{},cams=P.camiones||[],ents=P.entradas||[];if(!k)return"";const mm=k.split("|")[1];let mejor="",max=0;
  cams.filter(c=>c.m===mm&&c.p&&permiteNave(c.p,k)).forEach(c=>{const pend=(c.n||0)-ents.filter(x=>x.o!=="B"&&x.p===c.p&&x.k&&x.k.split("|")[1]===mm).length;if(pend>max){max=pend;mejor=c.p;}});
  return mejor;}
/* mover una entrada (de día, de línea o de proveedor); si cambia de mes pasa al plan de ese mes */
async function moverEntrada(m,ents,idx,cambio){const x=ents[idx],nx=Object.assign({},x,cambio);
  if(nx.o!=="B"&&nx.p&&!permiteNave(nx.p,nx.k)){avisoNave(nx.p);return false;}
  if(nx.o==="B"&&cambio.k&&x.k&&cambio.k.split("|")[0]!==x.k.split("|")[0]){toast("Lo del externo ya está facturado a su nave: no se puede pasar a la otra");return false;}
  const m2=mesDeF(nx.f);
  if(m2===m){const L=ents.slice();L[idx]=nx;await guardarEntradas(m,L.sort((a,b)=>(a.f||"").localeCompare(b.f||"")));}
  else{const L=ents.filter((_,i)=>i!==idx),P2=((cfg.plan||{})[m2]||{}).entradas||[];await guardarEntradas(m,L);await guardarEntradas(m2,P2.concat([nx]).sort((a,b)=>(a.f||"").localeCompare(b.f||"")));}
  return true;}
function dlgCamion(m,ents,idx,provs,nuevo){const x=nuevo||ents[idx],f={f:x.f,k:x.k||"",p:x.p||(nuevo?provPropuesto(m,x.k):""),fa:String(x.fa||Math.round(mediaCamion((x.k||"|L-2630").split("|")[1]).fa))};
  const esB=x.o==="B";
  const ov=el("div",{class:"dlg-ov",onclick:e=>{if(e.target===ov)ov.remove();}});const cerrar=()=>ov.remove();
  const lin=LINEAS.filter(([n])=>!esB||!x.k||n===x.k.split("|")[0]).map(([n,mm])=>{const k=key(n,mm);const o=el("option",{value:k,text:etiqLinea(k)});if(f.k===k)o.selected=true;return o;});
  const err=el("div");
  const guardar=async()=>{const fa=parseInt(f.fa,10);if(!f.f||!(fa>0)){err.className="banner b";err.textContent="Pon el día y los fardos.";return;}
    if(!esB&&f.p&&!permiteNave(f.p,f.k)){err.className="banner b";err.textContent=msgNave(f.p);return;}
    try{if(nuevo){const L=ents.concat([{f:f.f,k:f.k,fa,o:"C",p:f.p||undefined}]);if(mesDeF(f.f)===m)await guardarEntradas(m,L.sort((a,b)=>(a.f||"").localeCompare(b.f||"")));else{const P2=((cfg.plan||{})[mesDeF(f.f)]||{}).entradas||[];await guardarEntradas(mesDeF(f.f),P2.concat([{f:f.f,k:f.k,fa,o:"C",p:f.p||undefined}]));}toast("Camión añadido el "+dmy(f.f));}
      else{const c={f:f.f,k:f.k,fa};if(!esB)c.p=f.p||undefined;if(!(await moverEntrada(m,ents,idx,c)))return;toast("Camión movido: "+diaSem(f.f)+" "+dmy(f.f)+" · "+etiqLinea(f.k));}
      cerrar();render();}catch(e){toast("No se pudo guardar");}};
  const box=el("div",{class:"dlg",role:"dialog","aria-modal":"true","aria-label":"Camión"},[
    el("h3",{text:nuevo?"Añadir camión":esB?"Traída del externo (B)":"Camión"+(x.p?" de "+x.p:"")}),
    el("label",{text:"Día"},[el("input",{id:"cm-f",type:"date",value:f.f,onchange:e=>{f.f=e.target.value;}})]),
    el("label",{text:"Entra en"},[el("select",{id:"cm-k",onchange:e=>{f.k=e.target.value;}},(esB?[]:[(()=>{const o=el("option",{value:"",text:"Por decidir"});if(!f.k)o.selected=true;return o;})()]).concat(lin))]),
    esB?el("p",{class:"hint",text:"Lo del externo ya está facturado a su nave: solo se puede cambiar de día."}):
      el("label",{text:"Proveedor"},[el("select",{id:"cm-p",onchange:e=>{f.p=e.target.value;}},[el("option",{value:"",text:"—"})].concat(provs.filter(p=>!nuevo||permiteNave(p,f.k)||f.p===p).map(p=>{const o=el("option",{value:p,text:p+(naveProv(p)?" (solo "+naveProv(p)+")":"")});if(f.p===p)o.selected=true;return o;})))]),
    el("label",{text:"Fardos"},[el("input",{id:"cm-fa",class:"num",type:"text",inputmode:"numeric",value:f.fa,oninput:e=>{f.fa=e.target.value;}})]),
    err,
    el("div",{class:"dlg-b",style:"flex-wrap:wrap"},[
      nuevo?null:el("button",{type:"button",class:"btn sec",text:"Quitar",onclick:async()=>{if(!(await confirmar("¿Quitar este camión del calendario?",{titulo:"Quitar camión",ok:"Quitar"})))return;try{await guardarEntradas(m,ents.filter((_,i)=>i!==idx));toast("Quitado");cerrar();render();}catch(e){toast("No se pudo");}}}),
      esB&&!nuevo&&!x.rec?el("button",{type:"button",class:"btn sec",text:"Traído",onclick:async()=>{
          if(!(await confirmar("¿Marcar como traída la B del "+dmy(x.f)+"?\n\nEl traslado de fardos se hace en Lotes → «Traer a nave». Esto solo la quita de la previsión.",{titulo:"B traída",ok:"Marcar"})))return;
          try{await marcarPlan(Object.assign({mes:m},x),{f:hoy()});toast("Marcada como traída");cerrar();render();}catch(er){toast("No se pudo");}}}):null,
      esB&&!nuevo&&!x.rec?el("button",{type:"button",class:"btn sec",text:"Traído en parte",onclick:()=>{cerrar();bpEnParte(x,m);}}):null,
      nuevo||esB?null:el("button",{type:"button",class:"btn sec",text:"Ha llegado",onclick:()=>{cerrar();llegaCamion(Object.assign({mes:m},x));}}),
      nuevo||esB||x.rec?null:el("button",{type:"button",class:"btn sec",text:"Ya está metido",onclick:()=>{cerrar();yaMetido(Object.assign({mes:m},x));}}),
      el("button",{type:"button",class:"btn sec",text:"Cancelar",onclick:cerrar}),
      el("button",{type:"button",class:"btn",id:"cm-ok",text:nuevo?"Añadir":"Guardar",onclick:guardar})])]);
  ov.appendChild(box);document.body.appendChild(ov);}
/* traer del almacén externo (B): lo del externo ya está facturado a su nave, así que solo puede entrar en esa nave */
function dlgBP(m,ents,o){const {lineasBP,bpPlan,faExt}=o;
  if(!lineasBP.length){toast("No hay nada en el almacén externo que traer");return;}
  const f={f:hoy()<m+"-01"?m+"-01":hoy(),k:lineasBP[0],fa:""};
  const ov=el("div",{class:"dlg-ov",onclick:e=>{if(e.target===ov)ov.remove();}}),cerrar=()=>ov.remove(),err=el("div");
  const guardar=async()=>{const fa=parseInt(f.fa,10);if(!f.f||!(fa>0)){err.className="banner b";err.textContent="Pon el día y los fardos.";return;}
    if((bpPlan[f.k]||0)+fa>faExt(f.k)){err.className="banner b";err.textContent="Te pasas: en el externo hay "+fmt(faExt(f.k))+" fardos de "+etiqLinea(f.k)+" y con esta llevarías "+fmt((bpPlan[f.k]||0)+fa)+" previstos.";return;}
    const nx={f:f.f,k:f.k,fa,o:"B"},m2=mesDeF(f.f);
    try{if(m2===m)await guardarEntradas(m,ents.concat([nx]).sort((a,b)=>(a.f||"").localeCompare(b.f||"")));
      else{const P2=((cfg.plan||{})[m2]||{}).entradas||[];await guardarEntradas(m2,P2.concat([nx]).sort((a,b)=>(a.f||"").localeCompare(b.f||"")));}
      toast("Traída del externo: "+diaSem(f.f)+" "+dmy(f.f)+" · "+etiqLinea(f.k));cerrar();render();}catch(e){toast("No se pudo guardar");}};
  ov.appendChild(el("div",{class:"dlg",role:"dialog","aria-modal":"true","aria-label":"Traer del externo"},[el("h3",{text:"Traer del almacén externo (B)"}),
    el("p",{class:"hint",text:"Lo del externo ya está facturado a su nave, así que solo puede entrar ahí. Hay: "+lineasBP.map(k=>etiqLinea(k)+" "+fmt(faExt(k))+" f").join(" · ")+"."}),
    el("label",{text:"Día"},[el("input",{id:"bp-f",type:"date",value:f.f,onchange:e=>{f.f=e.target.value;}})]),
    el("label",{text:"Entra en"},[el("select",{id:"bp-k",onchange:e=>{f.k=e.target.value;}},lineasBP.map(k=>el("option",{value:k,text:etiqLinea(k)})))]),
    el("label",{text:"Fardos"},[el("input",{id:"bp-fa",class:"num",type:"text",inputmode:"numeric",value:f.fa,oninput:e=>{f.fa=e.target.value;}})]),
    err,el("div",{class:"dlg-b"},[el("button",{type:"button",class:"btn sec",text:"Cancelar",onclick:cerrar}),el("button",{type:"button",class:"btn",id:"bp-ok",text:"Añadir",onclick:guardar})])]));
  document.body.appendChild(ov);}
/* 1/12/2026 «Idea de reparto»: dónde pondría la app los camiones contratados que aún no tienen día. Es solo una idea para
   compararla con la hoja del jefe de compras: sale punteada en el calendario, no se guarda y no cuenta en el stock.
   Criterio: se reparten TODOS los contratados sin día, de forma que el stock de las naves quede lo más alto e igualado posible:
   - Se prueba un «nivel» por encima del mínimo de cada nave y se recorre el mes día a día: cuando una nave va a bajar de
     ese nivel, se le pone un camión el último día de descarga posible (si hay dos naves, primero la que esté más baja).
   - Se busca el nivel más alto con el que llegan los camiones contratados hasta fin de mes: así se gastan todos y quedan
     repartidos según lo que gasta cada nave.
   Reglas de descarga: de lunes a jueves laborables, como mucho 2 de AlSi9 y 1 de AlSi12 al día (contando los de verdad),
   y cada proveedor solo en las naves donde puede descargar (primero se usan los que solo pueden en una nave). */
let verIdea=false;try{verIdea=localStorage.getItem("colada.ideaReparto")==="1";}catch(e){}
function ideaReparto(m,ents,cams,cons,SIp){const h=hoy(),dias=diasMes(m).filter(d=>d>=h),validos=dias.filter(d=>d>h&&diaDescarga(d));
  if(!validos.length)return[];
  const minimo=k=>((cfg.minimos||{})[k]||{}).fardosNave||0,gasto=(k,d)=>(cons[k]||0)*relevosDia(d)/3,ideas=[],uso={};
  ents.forEach(x=>{if(x.k&&!x.rec){const mt=x.k.split("|")[1];uso[x.f+mt]=(uso[x.f+mt]||0)+1;}});
  /* lo que queda sin día, por aleación y proveedor */
  const quedan={};cams.forEach(c=>{const col=ents.filter(x=>x.o!=="B"&&x.p===c.p&&x.k&&x.k.split("|")[1]===c.m).length,n=(c.n||0)-col;
    if(n>0){(quedan[c.m]=quedan[c.m]||{});quedan[c.m][c.p]=(quedan[c.m][c.p]||0)+n;}});
  /* camiones de verdad que llegan a cada nave, por día (igual que el calendario) */
  const real={};ents.forEach(x=>{if(x.k&&!x.rec&&x.f>=h)real[x.f+x.k]=(real[x.f+x.k]||0)+x.fa;});
  Object.keys(quedan).forEach(mt=>{let L=LINEAS.filter(([,mm])=>mm===mt).map(([n,mm])=>key(n,mm));
    const conGasto=L.filter(k=>(cons[k]||0)>0);if(conGasto.length)L=conGasto;
    const naves=p=>L.filter(k=>permiteNave(p,k)).length,cap=MAXDIA[mt]||1;
    /* recorre el mes con un nivel: devuelve los camiones puestos y si han llegado hasta fin de mes */
    const prueba=nivel=>{const q=Object.assign({},quedan[mt]),u=Object.assign({},uso),s={},tarde={},out=[];let ok=true;
      const libre=x=>(u[x+mt]||0)<cap;L.forEach(k=>s[k]=SIp.ini[k]||0);
      dias.forEach(d=>{const s2={},espera={};
        L.forEach(k=>{s2[k]=s[k]+(real[d+k]||0)+(tarde[d+k]||0)-gasto(k,d);});
        /* antes del primer día de descarga no se puede hacer nada: eso no cuenta */
        if(d>=validos[0])for(;;){
          const k=L.filter(k=>!espera[k]&&s2[k]<minimo(k)+nivel).sort((a,b)=>(s2[a]-minimo(a))-(s2[b]-minimo(b)))[0];if(!k)break;
          const p=Object.keys(q).filter(p=>q[p]>0&&permiteNave(p,k)).sort((a,b)=>naves(a)-naves(b)||q[b]-q[a])[0];
          if(!p){ok=false;espera[k]=1;continue;}
          const dd=validos.filter(x=>x<=d&&libre(x)).pop()||validos.find(x=>x>d&&libre(x));if(!dd){ok=false;espera[k]=1;continue;}
          const fa=Math.round(mediaCamion(mt,p).fa);q[p]--;u[dd+mt]=(u[dd+mt]||0)+1;out.push({f:dd,k,p,fa,o:"C"});
          if(dd<=d)s2[k]+=fa;else{tarde[dd+k]=(tarde[dd+k]||0)+fa;espera[k]=1;}}
        L.forEach(k=>s[k]=s2[k]);});
      return{ok,out,q,s,u};};
    /* el nivel más alto con el que los camiones llegan hasta fin de mes */
    let lo=-5000,hi=5000;for(let it=0;it<40;it++){const md=(lo+hi)/2;if(prueba(md).ok)lo=md;else hi=md;}
    const R=prueba(lo);
    /* los que sobran (con un nivel un poco más alto ya faltarían): en el último día libre, en la nave que acaba más baja */
    Object.keys(R.q).forEach(p=>{while(R.q[p]>0){const k=L.filter(k=>permiteNave(p,k)).sort((a,b)=>(R.s[a]-minimo(a))-(R.s[b]-minimo(b)))[0];
      const dd=k&&validos.filter(x=>(R.u[x+mt]||0)<cap).pop();if(!dd)break;
      const fa=Math.round(mediaCamion(mt,p).fa);R.out.push({f:dd,k,p,fa,o:"C"});R.u[dd+mt]=(R.u[dd+mt]||0)+1;R.s[k]+=fa;R.q[p]--;}});
    R.out.forEach(x=>ideas.push(x));});
  return ideas;}
function calCamionesCard(o){const {m,ents,cons,SIp,B,cams,urgencia,MC}=o,h=hoy();
  /* todos los proveedores de aluminio, para poder copiar la hoja del jefe de compras con el pincel */
  const provs=[...new Set(cams.map(c=>c.p).concat(ents.map(x=>x.p),cfg.proveedores||[]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es"));
  const dias=diasMes(m),w0=(new Date(+m.slice(0,4),+m.slice(5,7)-1,1).getDay()+6)%7;
  /* líneas que se pintan: las que tienen algo en fábrica o algún camión este mes */
  const lin=LINEAS.map(([n,mm])=>key(n,mm)).filter(k=>(SIp.ini[k]||0)>0||ents.some(x=>x.k===k)||cams.some(c=>c.m===k.split("|")[1]));
  /* stock al empezar cada día (desde hoy), con la misma cuenta que la proyección */
  const ini={};lin.forEach(k=>{let f=SIp.ini[k]||0;ini[k]={};dias.forEach(d=>{if(d<h)return;ini[k][d]=Math.round(f);
    const ent=ents.filter(x=>x.f===d&&x.k===k&&!x.rec).reduce((a,x)=>a+x.fa,0);f=f+ent-(cons[k]||0)*relevosDia(d)/3;});});
  const mins=k=>((cfg.minimos||{})[k]||{}).fardosNave||0;
  const ideas=verIdea?ideaReparto(m,ents,cams,cons,SIp):[];
  const sinDia=cams.reduce((a,c)=>a+Math.max(0,(c.n||0)-ents.filter(x=>x.o!=="B"&&x.p===c.p&&x.k&&x.k.split("|")[1]===c.m).length),0);
  let arrastra=null;
  /* 19/12/2026: los camiones que ya han llegado conservan el color de su proveedor (antes salían en gris y no se
     sabía qué había entrado en cada nave); al tocarlos se ve qué colada fue */
  const conEntrada=new Set(todosMovs().filter(r=>r.t==="E"&&r.d).map(r=>r.d));
  const llegado=x=>{const L=x.rec&&x.rec.l&&conEntrada.has(x.rec.l)?lotes.find(l=>l.id===x.rec.l):null;return L?{p:L.proveedor||x.p,col:L.nombre,nave:L.nave,f:L.entrada||x.rec.f,kg:L.kg}:{p:x.p};};
  const chip=(x,i)=>{const esB=x.o==="B",R=x.rec?llegado(x):null,pp=R?R.p:x.p,c=esB?"var(--warn)":colProv(pp,provs);
    const mal=!esB&&!x.rec&&x.p&&!permiteNave(x.p,x.k);
    const b=el("button",{type:"button",class:"cc-chip"+(x.rec?" rec":"")+(esB?" b":"")+(mal?" mal":""),style:"--cc:"+c,draggable:x.rec?null:"true",
      title:(esB?"Traída del externo":"Camión"+(pp?" de "+pp:""))+" · "+fmt(x.fa)+" f"+(x.rec?" · ya ha llegado"+(R&&R.col?" · colada "+R.col:""):" · toca para moverlo"),
      onclick:async e=>{e.stopPropagation();if(x.rec){toast((esB?"Traída del externo":"Llegó"+(pp?" de "+pp:""))+(R&&R.col?" · colada "+R.col:"")+(R&&R.nave?" · "+R.nave:"")+" · "+fmt(x.fa)+" fardos"+(R&&R.f?" · "+dmy(R.f):""));return;}
        if(pincelProv&&!esB){if(x.p===pincelProv)return;try{await moverEntrada(m,ents,i,{p:pincelProv});toast(dmy(x.f)+": camión de "+pincelProv);render();}catch(er){toast("No se pudo guardar");}return;}
        dlgCamion(m,ents,i,provs);},
      ondragstart:e=>{arrastra=i;try{e.dataTransfer.setData("text/plain",String(i));e.dataTransfer.effectAllowed="move";}catch(er){}}},
      [document.createTextNode((mal?"⚠ ":x.rec?"✓ ":"+")+fmt(x.fa)),esB?el("small",{text:" B"}):null]);return b;};
  const soltar=(d,k)=>async e=>{e.preventDefault();e.currentTarget.classList.remove("over");const i=arrastra!=null?arrastra:parseInt(e.dataTransfer.getData("text/plain"),10);arrastra=null;if(!(i>=0))return;
    const x=ents[i];if(!x||(x.f===d&&x.k===k))return;try{if(await moverEntrada(m,ents,i,{f:d,k}))toast("Camión movido: "+diaSem(d)+" "+dmy(d)+" · "+etiqLinea(k));render();}catch(er){toast("No se pudo guardar");}};
  const celdas=[];for(let i=0;i<w0;i++)celdas.push(el("div",{class:"cc-d vacio"+(i>=5?" finde":"")}));
  dias.forEach((d,di)=>{const rel=relevosDia(d),pas=d<h,fin=(w0+di)%7>=5;
    const filas=lin.map(k=>{const [n,mm]=k.split("|"),v=ini[k][d],mn=mins(k);
      const est=v==null?"":v<0?" neg":mn&&v<mn?" bajo":"";
      const chips=ents.map((x,i)=>[x,i]).filter(([x])=>x.f===d&&x.k===k).map(([x,i])=>chip(x,i));
      ideas.filter(x=>x.f===d&&x.k===k).forEach(x=>chips.push(el("button",{type:"button",class:"cc-chip idea",style:"--cc:"+colProv(x.p,provs),
        "aria-label":"Idea de la app: camión de "+x.p+" el "+dmy(d)+" en "+etiqLinea(k),title:"Idea de la app: camión de "+x.p+" · "+fmt(x.fa)+" f. No cuenta. Tócalo para ponerlo de verdad.",
        onclick:async e=>{e.stopPropagation();try{await guardarEntradas(m,ents.concat([{f:x.f,k:x.k,fa:x.fa,o:"C",p:x.p}]).sort((a,b)=>(a.f||"").localeCompare(b.f||"")));
          toast("Puesto de verdad: "+x.p+" · "+diaSem(d)+" "+dmy(d)+" · "+etiqLinea(k));render();}catch(er){toast("No se pudo guardar");}}},[document.createTextNode("+"+fmt(x.fa))])));
      return el("div",{class:"cc-l",style:"--lc:"+MAT[mm].col,"data-k":k,ondragover:e=>{e.preventDefault();e.currentTarget.classList.add("over");},ondragleave:e=>e.currentTarget.classList.remove("over"),ondrop:soltar(d,k),
        onclick:async()=>{if(pas){toast("Ese día ya ha pasado");return;}
          /* con un proveedor elegido arriba: el camión se añade directamente con ese proveedor (copiar la hoja de un toque) */
          if(pincelProv){if(!permiteNave(pincelProv,k)){avisoNave(pincelProv);return;}
            try{await guardarEntradas(m,ents.concat([{f:d,k,fa:Math.round(mediaCamion(mm,pincelProv).fa),o:"C",p:pincelProv}]).sort((a,b)=>(a.f||"").localeCompare(b.f||"")));
              toast("Camión de "+pincelProv+": "+diaSem(d)+" "+dmy(d)+" · "+etiqLinea(k));render();}catch(er){toast("No se pudo guardar");}return;}
          dlgCamion(m,ents,-1,provs,{f:d,k,o:"C"});},title:etiqLinea(k)+(v!=null?": "+fmt(v)+" f al empezar el día":"")},
        [el("span",{class:"cc-n",text:n.replace("Nave ","N")+(mm==="L-2521-B"?"·12":"")}),el("b",{class:"num cc-v"+est,text:v==null?"":fmt(v)})].concat(chips));});
    celdas.push(el("div",{class:"cc-d"+(fin?" finde":"")+(rel===0?" libre":"")+(d===h?" hoy":"")+(pas?" pasado":"")},[el("div",{class:"cc-dn",text:String(+d.slice(8))+(rel===2?" · sin N":rel===1?" · 1 rel.":"")})].concat(rel===0&&!ents.some(x=>x.f===d)?[]:filas)));});
  /* resumen por proveedor: contratados, colocados y lo que falta por colocar */
  const res=provs.map(p=>{const n=cams.filter(c=>c.p===p).reduce((a,c)=>a+(c.n||0),0),col=ents.filter(x=>x.o!=="B"&&x.p===p).length,lleg=ents.filter(x=>x.o!=="B"&&x.p===p&&x.rec).length;
    return el("button",{type:"button",class:"cc-prov"+(pincelProv===p?" on":""),"aria-pressed":String(pincelProv===p),style:"--cc:"+colProv(p,provs),title:"Toca y luego toca los camiones de "+p,onclick:()=>{pincelProv=pincelProv===p?null:p;render();}},[el("span",{class:"cc-dot"}),el("b",{text:p}),el("span",{class:"num",text:(n?col+" de "+n:col+"")+((n||col)===1?" camión":" camiones")+(n?" · "+fmt(n*KG_CAM)+" kg":"")+(lleg?" · "+lleg+" llegados":"")})]);});
  const sinP=ents.filter(x=>x.o!=="B"&&!x.p).length,bp=ents.filter(x=>x.o==="B").length;
  if(sinP)res.push(el("div",{class:"cc-prov",style:"--cc:var(--mut)"},[el("span",{class:"cc-dot"}),el("b",{text:"Sin proveedor"}),el("span",{class:"num",text:sinP+" camiones"})]));
  if(bp)res.push(el("div",{class:"cc-prov",style:"--cc:var(--warn)"},[el("span",{class:"cc-dot"}),el("b",{text:"B · del externo"}),el("span",{class:"num",text:bp+(bp===1?" traída":" traídas")})]));
  const totC=cams.reduce((a,c)=>a+(c.n||0),0),colocados=ents.filter(x=>x.o!=="B").length;
  const contratos=contratadosCard(m,ents,cams,provs);
  const porDecidir=ents.map((x,i)=>[x,i]).filter(([x])=>!x.k&&!x.rec).map(([,i])=>i);
  return el("div",{class:"card"},[el("div",{class:"hd"},[el("h2",{text:"Calendario de camiones"}),el("span",{class:"sub",style:"margin-left:auto",text:colocados+" de "+totC+" camiones colocados"+(porDecidir.length?" · "+porDecidir.length+" sin nave":"")})]),
    el("div",{class:"bd",style:"display:flex;flex-direction:column;gap:10px"},[
      el("div",{style:"display:flex;gap:8px;flex-wrap:wrap"},[
        el("button",{type:"button",class:"btn",text:"Completar plan automáticamente",onclick:()=>verPropuesta(m,cons,B,false)}),
        el("button",{type:"button",class:"btn sec",text:"Rehacer desde mañana",onclick:()=>verPropuesta(m,cons,B,true)}),
        el("button",{type:"button",class:"btn sec",text:"Traer del externo (B)",onclick:()=>dlgBP(m,ents,o)}),
        el("button",{type:"button",class:"btn sec","aria-pressed":String(verIdea),text:verIdea?"Ocultar idea de reparto":"Ver idea de reparto",
          onclick:()=>{verIdea=!verIdea;try{localStorage.setItem("colada.ideaReparto",verIdea?"1":"0");}catch(e){}render();}})]),
      verIdea?el("div",{class:"banner w"},[el("span",{text:!sinDia?"No quedan camiones contratados sin día para repartir.":
        ideas.length?"Idea de la app (recuadros punteados): "+ideas.length+" de "+sinDia+" camiones contratados sin día, repartidos según lo que gasta cada nave para que el stock quede lo más igualado posible. No se guardan ni cuentan en el stock. Toca uno para ponerlo de verdad.":
        "No hay días de descarga libres este mes para repartir los "+sinDia+" camiones sin día."}),
        ideas.length<sinDia&&ideas.length?el("div",{class:"sub",text:"No caben "+(sinDia-ideas.length)+": no quedan días de descarga libres o el proveedor no puede descargar en esa nave."}):null]):null,
      (urgencia&&urgencia.length)?el("div",{class:"banner "+(urgencia[0].dias<=5?"b":"w"),text:"La que antes se queda corta es "+etiqLinea(urgencia[0].k)+": "+urgencia[0].dias+" día"+(urgencia[0].dias===1?"":"s")+" de material en fábrica"+(urgencia[1]?", seguida de "+etiqLinea(urgencia[1].k)+" ("+urgencia[1].dias+")":"")+"."+(porDecidir.length?" Ahí conviene meter los camiones sin nave.":"")}):null,
      porDecidir.length?el("div",{class:"cc-provs",style:"align-items:center"},[el("b",{style:"font-size:14px",text:"Sin nave decidida:"})].concat(porDecidir.map(i=>{const x=ents[i];
        return el("button",{type:"button",class:"cc-prov",style:"--cc:"+colProv(x.p,provs),title:"Toca para decidir la nave",onclick:()=>dlgCamion(m,ents,i,provs)},[el("span",{class:"cc-dot"}),el("b",{text:diaSem(x.f)+" "+dmy(x.f)}),el("span",{class:"num",text:(x.p?x.p+" · ":"")+fmt(x.fa)+" f"})]);}))):null,
      (()=>{const M=ents.filter(x=>x.o!=="B"&&!x.rec&&x.p&&!permiteNave(x.p,x.k));if(!M.length)return null;const ps=[...new Set(M.map(x=>x.p))];
        return el("div",{class:"banner b",text:M.length+(M.length===1?" camión de ":" camiones de ")+ps.join(", ")+(M.length===1?" está asignado":" están asignados")+" a una nave en la que no puede descargar ("+ps.map(p=>p+" solo descarga en "+naveProv(p)).join("; ")+"). Revísalo: "+M.map(x=>diaSem(x.f)+" "+dmy(x.f)+" · "+x.k.split("|")[0]).join(", ")+"."});})(),
      pincelProv?el("div",{class:"banner w cc-pincel"},[el("span",{text:"Poniendo «"+pincelProv+"»: toca la nave de un día para añadir un camión de "+pincelProv+", o toca un camión que ya esté para que sea de "+pincelProv+"."}),el("button",{type:"button",class:"btn peq",text:"Terminar",onclick:()=>{pincelProv=null;render();}})]):
        provs.length?el("p",{class:"hint",style:"margin:0",text:"Para pasar la hoja del jefe de compras: toca un proveedor de aquí abajo y luego toca la nave de cada día en que llega un camión suyo. Los camiones contratados se cuentan solos."}):null,
      res.length?el("div",{class:"cc-provs"},res):el("p",{class:"hint",style:"margin:0",text:"Toca un proveedor y luego los días en que llega un camión suyo."}),
      el("div",{class:"tw cc-tw"},[el("div",{class:"cc"},["L","M","X","J","V","S","D"].map((t,i)=>el("div",{class:"cc-h"+(i>=5?" finde":""),text:t})).concat(celdas))]),
      el("p",{class:"hint",style:"margin:0",text:"Cada día: los fardos que habrá en fábrica de cada nave al empezar (en rojo si se acaba, en amarillo bajo el mínimo) y los camiones que llegan, del color de su proveedor. Toca un camión para cambiarlo de día, de nave o de proveedor, o arrástralo en el ordenador. Toca un hueco para añadir uno."+(MC&&MC.n?" Un camión trae de media "+(Math.round(MC.fa*10)/10).toLocaleString("es-ES")+" fardos ("+fmt(MC.kg)+" kg), según los "+MC.n+" camiones registrados.":"")}),contratos])]);}
/* 1/12/2026: «Camiones contratados» dentro del calendario (antes era otra pantalla). Por proveedor y aleación:
   contratados (suben solos con el calendario), colocados en el calendario, sin día todavía, dónde descarga e importe.
   «+1 sin día» para los que el jefe ha contratado y aún no tienen día; «−1» si cancela uno (solo los que no tienen día:
   uno colocado se quita tocándolo en el calendario). */
async function guardarCams(m,nc){const c=Object.assign({},cfg.plan||{});c[m]=Object.assign({camiones:[],consumo:{},entradas:[]},c[m]||{},{camiones:nc});cfg.plan=c;await saveCfg();}
function contratadosCard(m,ents,cams,provs){
  const col=(p,mm)=>ents.filter(x=>x.o!=="B"&&x.p===p&&x.k&&x.k.split("|")[1]===mm).length;
  const totCam=cams.reduce((a,c)=>a+(c.n||0),0),totEur=cams.reduce((a,c)=>a+(c.n||0)*(KG_CAM/1000)*precioDe(m,c.p,c.m).v,0);
  const cambia=async(idx,d)=>{const c=cams[idx],n=(c.n||0)+d,cl=col(c.p,c.m);
    if(n<cl){toast("Los "+cl+" de "+c.p+" están en el calendario: para quitar uno, tócalo en el calendario y pulsa «Quitar»");return;}
    const nc=cams.slice();if(n<=0)nc.splice(idx,1);else nc[idx]=Object.assign({},c,{n});
    try{await guardarCams(m,nc);toast(n<=0?"Quitado":c.p+" · "+(MAT[c.m]?MAT[c.m].nom:c.m)+": "+n+" contratados");render();}catch(e){toast("No se pudo guardar");}};
  const filas=cams.map((c,idx)=>{const cl=col(c.p,c.m),sd=Math.max(0,(c.n||0)-cl);
    return el("tr",{},[
      el("td",{},[el("span",{class:"tagm",style:"background:"+(MAT[c.m]?MAT[c.m].col:"var(--mut)")}),document.createTextNode(c.p||"—"),el("div",{class:"sub",text:MAT[c.m]?MAT[c.m].nom:c.m})]),
      el("td",{class:"r num",text:String(c.n||0)}),el("td",{class:"r num",text:String(cl)}),el("td",{class:"r num",style:sd?"color:var(--warn);font-weight:600":"",text:String(sd)}),
      el("td",{},[el("select",{"aria-label":"Dónde descarga "+(c.p||""),style:"font-size:14px;padding:6px 8px",onchange:async e=>{const P=Object.assign({},PROV_NAVE0,cfg.provNave||{});P[c.p]=e.target.value;cfg.provNave=P;
          try{await saveCfg();toast(e.target.value?c.p+": solo descarga en "+e.target.value:c.p+": descarga en cualquier nave");render();}catch(err){toast("No se pudo guardar");}}},
        [["","Cualquier nave"]].concat(NAVES.map(n=>[n,"Solo "+n])).map(([v,tx])=>{const o=el("option",{value:v,text:tx});if(naveProv(c.p)===v)o.selected=true;return o;}))]),
      el("td",{class:"r num",text:eur((c.n||0)*(KG_CAM/1000)*precioDe(m,c.p,c.m).v)}),
      el("td",{class:"r",style:"white-space:nowrap"},[el("button",{type:"button",class:"btn sec",style:"font-size:13px;padding:5px 9px","aria-label":"Uno más sin día de "+c.p,text:"+1 sin día",onclick:()=>cambia(idx,1)}),
        el("button",{type:"button",class:"btn sec",style:"font-size:13px;padding:5px 9px;margin-left:4px","aria-label":"Uno menos de "+c.p,text:"−1",onclick:()=>cambia(idx,-1)})])]);});
  /* camiones contratados sin día de un proveedor y aleación que todavía no está */
  const nc=draft.planSD=draft.planSD||{p:"",m:"L-2630",n:"1"};
  const add=el("div",{class:"row",style:"align-items:flex-end"},[
    el("label",{text:"Proveedor"},[el("select",{id:"pc-p",onchange:e=>{nc.p=e.target.value;}},[el("option",{value:"",text:"—"})].concat(provs.map(p=>{const o=el("option",{value:p,text:p});if(nc.p===p)o.selected=true;return o;})))]),
    el("label",{text:"Aleación"},[el("select",{id:"pc-m",onchange:e=>{nc.m=e.target.value;}},Object.keys(MAT).map(k=>{const o=el("option",{value:k,text:MAT[k].nom});if(nc.m===k)o.selected=true;return o;}))]),
    el("label",{text:"Camiones"},[el("input",{id:"pc-n",class:"num",type:"text",inputmode:"numeric",value:nc.n,oninput:e=>{nc.n=e.target.value;}})]),
    el("button",{type:"button",class:"btn sec",text:"Añadir sin día",onclick:async()=>{const n=parseInt(nc.n,10);if(!nc.p||!nc.m||!(n>0)){toast("Elige proveedor, aleación y cuántos");return;}
      const L=cams.slice(),i=L.findIndex(c=>c.p===nc.p&&c.m===nc.m);if(i>=0)L[i]=Object.assign({},L[i],{n:(L[i].n||0)+n});else L.push({p:nc.p,m:nc.m,n});
      try{await guardarCams(m,L);toast(nc.p+": "+n+" sin día");draft.planSD={p:"",m:nc.m,n:"1"};render();}catch(e){toast("No se pudo guardar");}}})]);
  return el("div",{style:"display:flex;flex-direction:column;gap:8px;border-top:1px solid var(--line);padding-top:10px"},[
    el("div",{style:"display:flex;gap:8px;align-items:baseline;flex-wrap:wrap"},[el("h3",{style:"margin:0;font-size:15px",text:"Camiones del mes por proveedor"}),
      el("span",{class:"num sub",style:"margin-left:auto",text:totCam+" camiones · "+fmt(totCam*KG_CAM/1000)+" Ton · "+eur(totEur)})]),
    cams.length?el("div",{class:"tw"},[el("table",{},[el("thead",{},[el("tr",{},[el("th",{text:"Proveedor"}),el("th",{class:"r",text:"Contratados"}),el("th",{class:"r",text:"En el calendario"}),el("th",{class:"r",text:"Sin día"}),
        el("th",{text:"Descarga en"}),el("th",{class:"r",text:"Importe"}),el("th",{})])]),el("tbody",{},filas)])]):
      el("p",{class:"hint",style:"margin:0",text:"Todavía no hay camiones este mes. Se cuentan solos al ponerlos en el calendario."}),
    el("p",{class:"hint",style:"margin:0",text:"«Contratados» se cuenta solo con los camiones del calendario. «+1 sin día»: uno que el jefe ha contratado pero aún no tiene día. «−1»: si cancela uno de los que no tienen día."}),
    el("details",{},[el("summary",{style:"cursor:pointer;font-size:14px",text:"Añadir camiones contratados sin día de otro proveedor o aleación"}),add])]);}
