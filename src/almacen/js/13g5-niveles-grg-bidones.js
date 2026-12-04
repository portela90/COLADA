/* ===== NIVEL DE LOS GRG DE ACEITE Y CAMBIO DE BIDONES (4/12/2026) =====
   Lo que pidió Cristian: que la app le avise ESA MISMA MAÑANA (a él; él decide) y le vaya dando el nivel de los GRG de abajo.

   GRG: en cada grifo hay dos. El de arriba se cambia entero; el de abajo se rellena a mano desde el de arriba (no se llena
   solo: el 11/11 había arriba 1000 l y abajo 750 l). De él se consume, y lo que sale lo marcan los contadores de las dos naves.
   · Abajo ≈ lo que tenía en el último apunte del nivel − lo que han marcado los contadores desde ese día.
   · Arriba ≈ lo que tenía en el último apunte (si después se ha cambiado, lleno).
   · Al rellenar el de abajo, se apunta el nivel («Apuntar lecturas» → GRG → «Solo apuntar cuánto hay») y se cuenta desde ahí.

   Bidones: cada «Cambiar bidón…» / «Reponer…» que termina Limpieza llega al almacén como una salida con la nota
   «Limpieza: <tarea> · <nave>». Por cada producto y punto de consumo se mira cada cuántos días de trabajo se cambia
   (la mediana de los últimos cambios) y se calcula cuándo toca el siguiente. */
const NIV_AVISO_PCT=0.25,NIV_AVISO_DIAS=2;
/* litros que han marcado los contadores de un grifo (las dos naves) desde el día d0 (sin contar el consumo hasta d0) */
function litrosDesde(k,d0){let s=0,hay=false;NAVES_CT.forEach(nv=>tramos(nv,k).forEach(t=>{hay=true;if(!(t.dif>0)||t.f<=d0)return;
  const a=Math.max(msD(t.f0),msD(d0)),z=msD(t.f),tot=z-msD(t.f0);if(z<=a||tot<=0)return;s+=t.dif*(z-a)/tot;}));return hay?s:null;}
function nivelesGRG(){return CONT_GRG.map(([k,nom])=>{const C=cfgCot(k),N=notasGRG(k),u=N[N.length-1];if(!u)return{k,nom,cap:C.cap,sin:true};
  /* ¿se ha cambiado el de arriba después del último apunte? (salida del almacén de ese aceite) */
  const cambio=C.art?todosMov().filter(m=>m.tipo==="salida"&&m.art===C.art&&m.f>u.f).map(m=>m.f).sort().pop():null;
  const gas=litrosDesde(k,u.f),g=gastoCont(k),lpd=g&&g.lpd>0?g.lpd:null;
  const ab=u.ab-(gas||0),ar=cambio?C.cap:(u.ar!=null?u.ar:C.cap);
  return{k,nom,cap:C.cap,desde:u.f,ab0:u.ab,gas,ab:Math.max(0,ab),neg:ab<-20,ar,cambio,lpd,dias:lpd?Math.max(0,ab)/lpd:null};});}
const nivBajo=x=>!x.sin&&(x.ab<=x.cap*NIV_AVISO_PCT||(x.dias!=null&&x.dias<=NIV_AVISO_DIAS));
/* suma n días de trabajo (lunes a viernes) a una fecha */
function sumaLab(f,n){const d=new Date(f+"T12:00:00");while(n>0){d.setDate(d.getDate()+1);const w=d.getDay();if(w>0&&w<6)n--;}return d.toISOString().slice(0,10);}
function bidonesPrev(){const h=hoy(),d0=sumaDias(h,-150),P={};
  todosMov().forEach(m=>{if(m.tipo!=="salida"||!m.f||m.f<d0)return;const nt=String(m.nota||"");if(!/^Limpieza:/.test(nt)||/\bGRG\b|\bsaca\b/i.test(nt))return;
    const nv=(nt.match(/·\s*(Nave\s*[0-9][AB]?)\b/i)||[])[1];if(!nv)return;const a=art(m.art);if(!a||!GRUPOS_Q.includes(grupoDe(a)))return;
    const k=a.id+"|"+nv;(P[k]=P[k]||{a,nave:nv,D:new Set()}).D.add(m.f);});
  const L=Object.values(P).map(p=>Object.assign(p,{F:[...p.D].sort()}));
  /* un punto que se dividió (Nave 1 → Nave 1A y 1B) deja de contar cuando empiezan los nuevos */
  return L.filter(p=>!L.some(q=>q!==p&&q.a.id===p.a.id&&q.nave!==p.nave&&q.nave.startsWith(p.nave)&&q.F[0]>=p.F[p.F.length-1])).map(p=>{const F=p.F,ult=F[F.length-1];
    const iv=[];for(let i=1;i<F.length;i++){const l=laborables(F[i-1],F[i]);if(l>0)iv.push(l);}
    const r=iv.slice(-6).sort((x,y)=>x-y),cada=r.length?r[Math.floor(r.length/2)]:null,prox=cada!=null?sumaLab(ult,cada):null;
    const est=prox==null?"sin":prox<h?"tarde":prox===h?"hoy":"luego";
    return{a:p.a,nave:p.nave,n:F.length,ult,cada,prox,est,poco:F.length<4,falta:prox&&prox>h?laborables(h,prox):0,tarde:prox&&prox<h?laborables(prox,h):0};})
    .filter(x=>x.ult>=sumaDias(h,-60)).sort((a,b)=>(a.prox||"9").localeCompare(b.prox||"9")||a.a.desc.localeCompare(b.a.desc,"es"));}
const nomBid=x=>x.a.desc.replace(/^(aceite|taladrina|jab[oó]n|desmoldeante)\s+/i,"")+" · "+x.nave;
/* avisos para «Lo importante ahora» (esa misma mañana) */
function avisosNiveles(){const o=[];
  try{const G=nivelesGRG().filter(nivBajo);if(G.length)o.push({niv:G.some(x=>x.ab<=x.cap*0.1||(x.dias!=null&&x.dias<1))?"bad":"warn",
    txt:"Rellenar "+(G.length===1?"el GRG":"los GRG")+" de abajo",det:G.map(x=>x.nom+": ≈ "+fmtL(Math.round(x.ab))+(x.dias!=null?" (para "+diasTxtN(x.dias)+")":"")+(x.ar<x.cap*0.1?" · el de arriba está vacío: hay que cambiarlo":"")).join(" · ")});}catch(e){}
  try{const B=bidonesPrev().filter(x=>x.est==="hoy"||x.est==="tarde");if(B.length)o.push({niv:B.some(x=>x.tarde>=2)?"bad":"warn",
    txt:"Hoy toca cambiar "+(B.length===1?"un bidón":B.length+" bidones"),det:B.map(x=>nomBid(x)+(x.tarde?" ("+x.tarde+(x.tarde===1?" día":" días")+" tarde)":"")).join(" · ")});}catch(e){}
  return o;}
const diasTxtN=d=>d<1?"menos de 1 día":Math.floor(d)+(Math.floor(d)===1?" día":" días");
/* tarjeta en Aceites, taladrinas y jabones */
function cardNiveles(){const G=nivelesGRG(),B=bidonesPrev(),h=hoy();if(!G.length&&!B.length)return el("div");
  const barra=(v,cap,mal)=>el("span",{class:"niv-bar","aria-hidden":"true"},el("span",{style:"width:"+Math.max(0,Math.min(100,Math.round(v/cap*100)))+"%;background:var("+(mal?"--bad":"--acc")+")"}));
  const filasG=G.map(x=>x.sin?[x.nom,"—","—","—","Apunta el nivel una vez para empezar"]:[x.nom,
    el("span",{style:"display:inline-grid;gap:4px;justify-items:start"},[el("b",{class:"num",style:"white-space:nowrap",text:"≈ "+fmtL(Math.round(x.ab))}),barra(x.ab,x.cap,nivBajo(x))]),
    x.dias!=null?diasTxtN(x.dias):"—",x.cambio?"lleno (cambiado el "+fmtF(x.cambio)+")":"≈ "+fmtL(Math.round(x.ar)),
    (x.neg?"⚠ los contadores marcan más de lo que tenía: ¿lo habéis rellenado? Apunta el nivel · ":"")+"último nivel apuntado el "+fmtF(x.desde)+" ("+fmtL(x.ab0)+" abajo)"]);
  const filasB=B.map(x=>[x.a.desc,x.nave,x.cada!=null?"cada "+x.cada+(x.cada===1?" día":" días")+(x.poco?" (pocos cambios aún)":""):"—",fmtF(x.ult),
    x.est==="tarde"?"⚠ "+fmtF(x.prox)+" ("+x.tarde+(x.tarde===1?" día":" días")+" tarde)":x.est==="hoy"?"HOY":x.prox?fmtF(x.prox)+(x.falta===1?" (mañana)":""):"—"]);
  const av=avisosNiveles();
  return el("section",{class:"card"+(av.some(x=>x.niv==="bad")?" alerta":""),id:"cardNiveles"},[el("div",{class:"hd"},[el("h2",{text:"Nivel de los GRG y cambio de bidones"}),el("span",{class:"der sub",text:"estimado con los contadores y los cambios de Limpieza"})]),
    el("div",{class:"bd",style:"display:grid;gap:10px"},[
      ...av.map(x=>el("div",{class:"banner "+(x.niv==="bad"?"b":"w"),text:x.txt+": "+x.det})),
      el("h3",{style:"margin:0;font-size:15px",text:"GRG de aceite (Nave 2): el de abajo, del que se gasta"}),
      cTabla(["Aceite","Abajo","Para","Arriba","De dónde sale"],filasG,[2]),
      window.SOLO_CONSULTA?null:el("div",{class:"acc-pri"},[el("button",{type:"button",class:"btn sec",text:"Apuntar el nivel de los GRG",onclick:()=>formLect(NAVE_GRG,h)})]),
      el("p",{class:"hint",style:"margin:0",text:"Abajo = lo que tenía en el último apunte menos lo que han marcado desde entonces los contadores de las dos naves. Cuando rellenéis el de abajo (o cambiéis el de arriba), apunta cuánto tienen y la cuenta vuelve a empezar. Aviso cuando al de abajo le queda menos del "+Math.round(NIV_AVISO_PCT*100)+" % o para "+NIV_AVISO_DIAS+" días."}),
      el("h3",{style:"margin:6px 0 0;font-size:15px",text:"Bidones en los puntos de consumo"}),
      B.length?cTabla(["Producto","Punto","Se cambia","Último cambio","Próximo"],filasB,[]):el("p",{class:"hint",style:"margin:0",text:"Todavía no hay cambios de bidón con la nave apuntada."}),
      el("p",{class:"hint",style:"margin:0",text:"Sale de los cambios que termina Limpieza (llegan al almacén como salidas). «Se cambia cada…» es lo normal de los últimos cambios, en días de trabajo; el aviso sale la mañana del día que toca. Con pocos cambios, la fecha es orientativa."})])]);}
