/* ---------- REVISIÓN CON FOTOS AL LLEGAR Y AL TERMINAR · 25/12/2026 ----------
   Limpiezas de inyectora del fin de semana: cada punto de estado y seguridad (llaves, setas, fugas…) lleva una foto antes de
   tocar nada y otra al acabar. Cada punto se guarda al momento, con su hora: si se cierra la app, se sigue donde estaba.
   Los puntos se cambian en Encargado › Ajustes (grupos «Con foto al llegar y al terminar»). Tablas ot_revision y ot_revision_punto.
   o.revision = null si el trabajo no la lleva; si no, {llegada, salida, olvidada, mal}. */
Object.assign(ERR,{FALTA_REVISION:"Antes de darla por hecha faltan las fotos del final",FALTA_LLEGADA:"Primero haz las fotos al llegar",FALTA_FOTO_PUNTO:"Haz la foto de este punto",REV_CERRADA:"Esa revisión ya está cerrada",
  REV_CAMBIADA:"Han cambiado los puntos: cierra y vuelve a entrar",REV_FALTA:"Falta algún punto por revisar",FOTO_REVISION:"Es una foto de la revisión: no se puede borrar",YA_HECHO:"Ese trabajo ya está terminado",DATOS_MAL:"Hay algún dato mal"});
const faltaLlegada=o=>!!(o.revision&&!o.revision.llegada);
const REV_VAL={OK:["Bien","ok"],"NO-OK":["Mal","bad"],"N/A":["No tiene","na"]};
const _revEmp=new Set();const revEmpezada=o=>_revEmp.has(o.id);
function pillsRev(o){const r=o.revision;if(!r)return[];const viva=o.estado==="pendiente"||o.estado==="en_curso";
  return[r.llegada?el("span",{class:r.olvidada?"pill warn":"pill ok",text:r.olvidada?"Sin fotos al llegar":"Fotos al llegar: "+hora(r.llegada)}):viva?el("span",{class:"pill warn",text:"Faltan las fotos al llegar"}):null,
    r.salida?el("span",{class:"pill ok",text:"Fotos al terminar: "+hora(r.salida)}):null,r.mal?el("span",{class:"pill bad",text:r.mal===1?"1 punto mal":r.mal+" puntos mal"}):null];}
const bloqueRev=o=>o.revision&&o.revision.llegada?el("div",null,[el("h4",{text:"Cómo estaba al llegar y al terminar"}),el("button",{class:"btn sec",type:"button",style:"width:100%",text:"Comparar las fotos",onclick:()=>compararRev(o)})]):null;
async function verRev(o){const R=await rpc("revision_ver",{p_tok:S.tok,p_ot:o.id});await firmarFotos((R.hechos||[]).map(h=>h.foto).filter(Boolean));return R;}

/* un punto cada vez: foto, Bien o Mal, y al siguiente */
async function revision(o,momento,re,luego){let R;try{R=await verRev(o);}catch(e){toast(e.message);return;}
  const lleg=momento==="llegada",P=R.puntos||[],H={},A={};(R.hechos||[]).forEach(h=>{if(h.momento===momento)H[h.texto]=h;if(h.momento==="llegada")A[h.texto]=h;});
  let i=P.findIndex(p=>!H[p.texto]);if(i<0)i=P.length;
  const ov=el("div",{class:"ov"}),d=el("div",{class:"dlg rev",role:"dialog","aria-modal":"true","aria-label":lleg?"Revisión al llegar":"Revisión al terminar"});ov.appendChild(d);document.body.appendChild(ov);
  let sinGuardar=false;
  const cerrar=()=>{ov.remove();re();};
  const salirRev=()=>{if(sinGuardar)confirma("¿Salir sin guardar esta foto?","La foto de este punto todavía no está guardada. Lo anterior sí.","Salir",()=>{setTimeout(cerrar,0);});else cerrar();};
  const cab=t=>[el("div",{class:"rev-cab"},[placaDe(o),el("h3",{text:t}),el("button",{class:"btn sec peq",type:"button",text:"Salir",onclick:salirRev})]),
    el("div",{class:"rev-barra","aria-hidden":"true"},P.map((p,k)=>el("i",{class:H[p.texto]?(H[p.texto].valor==="NO-OK"?"mal":"ok"):k===i?"aqui":""})))];
  const ir=k=>{i=k;sinGuardar=false;dib();d.scrollTop=0;};
  const siguiente=()=>{const n=P.findIndex(p=>!H[p.texto]);ir(n<0?P.length:n);};
  function dib(){d.textContent="";if(i>=P.length)return resumen();
    const p=P[i],ya=H[p.texto],an=!lleg?A[p.texto]:null;let foto=null,fid=null,val=null,nota=(ya&&ya.nota)||"";
    const prev=el("div",{class:"rev-foto"}),seg=el("div",{class:"seg"}),mas=el("div"),bG=el("button",{class:"btn grande ok",type:"button",text:"Guardar y seguir"});
    const input=el("input",{type:"file",accept:"image/*",capture:"environment",class:"rev-in","aria-label":"Foto de "+p.texto,onchange:async e=>{const f=(e.target.files||[])[0];e.target.value="";if(!f)return;
      try{foto=await comprime(f);fid=null;sinGuardar=true;pF();}catch(er){toast("Esa foto no se ha podido leer. Prueba otra vez.");}}});
    const bF=el("label",{class:"btn grande"},[el("span"),input]);
    const pF=()=>{prev.textContent="";if(foto)prev.appendChild(el("img",{src:foto,alt:"Foto de "+p.texto}));bF.firstChild.textContent=foto?"Repetir la foto":"Hacer la foto";bF.className=foto?"btn sec":"btn grande";seg.hidden=!foto;bG.hidden=!foto;pV();};
    const pV=()=>{seg.textContent="";[["OK","v-ok"],["NO-OK","v-no"]].forEach(([k,c])=>seg.appendChild(el("button",{type:"button",class:c,"aria-pressed":String(val===k),text:REV_VAL[k][0],onclick:()=>{val=k;pV();}})));
      mas.textContent="";if(foto&&val==="NO-OK")mas.append(el("div",{class:"aviso"},lleg?["No lo toques.",el("small",{text:"Al acabar la revisión se avisa al encargado y al jefe."})]:["Se avisará al encargado y al jefe."]),fld("¿Qué le pasa? (opcional)",area(nota,x=>nota=x)));
      bG.disabled=!foto||!val;};
    const guarda=async(v)=>{try{if(v!=="N/A"&&!fid)fid=await fotoAlmacen(o.id,foto);
        await rpc("revision_punto",{p_tok:S.tok,p_ot:o.id,p_momento:momento,p_texto:p.texto,p_valor:v,p_foto:v==="N/A"?null:fid,p_nota:v==="NO-OK"&&nota.trim()?nota.trim():null});
        H[p.texto]={texto:p.texto,momento,valor:v,nota,en:new Date().toISOString(),por:S.yo.nombre,foto:v==="N/A"?null:{id:fid,data:foto}};_revEmp.add(o.id);siguiente();}
      catch(er){toast(er.message);}};
    bG.onclick=async()=>{bG.disabled=true;bG.textContent="Guardando…";const antes=i;await guarda(val);if(i===antes){bG.disabled=false;bG.textContent="Guardar y seguir";}};
    pF();
    d.append(...cab(lleg?"Al llegar, antes de tocar nada":"Al terminar"),el("p",{class:"rev-n",text:(i+1)+" de "+P.length}),el("h2",{class:"rev-p",text:p.texto}),p.ayuda?el("p",{class:"hint",style:"font-size:15px",text:p.ayuda}):"",
      an?el("div",{class:"rev-an"},[an.foto?miniFoto(an.foto,p.texto+" · al llegar"):null,el("span",null,["Al llegar: ",el("b",{class:"pill "+REV_VAL[an.valor][1],text:REV_VAL[an.valor][0]}),an.nota?el("small",{text:an.nota}):null])]):"",
      prev,bF,seg,mas,bG,
      el("div",{class:"row",style:"margin-top:12px;justify-content:space-between"},[i>0?el("button",{class:"btn sec peq",type:"button",text:"‹ Anterior",onclick:()=>ir(i-1)}):null,
        ya?el("button",{class:"btn sec peq",type:"button",text:"Dejarla como estaba ("+REV_VAL[ya.valor][0]+")",onclick:siguiente}):el("button",{class:"btn sec peq",type:"button",text:"Esta máquina no tiene",onclick:()=>guarda("N/A")})]),
      lleg&&!Object.keys(H).length?el("button",{class:"rev-olv",type:"button",text:"Ya he empezado a limpiar y no hice las fotos",onclick:()=>confirma("¿Seguir sin fotos al llegar?","Quedará apuntado que no se hicieron. Si luego hay alguna queja, no podrás enseñar cómo estaba la máquina.","Seguir sin fotos",()=>cierra(true))}):"");}
  function resumen(){const b=el("button",{class:"btn grande ok",type:"button",text:lleg?"Listo, empiezo a limpiar":"Listo, seguir",onclick:async()=>{b.disabled=true;await cierra(false);b.disabled=false;}});
    d.append(...cab(lleg?"Revisión al llegar":"Revisión al terminar"),el("p",{class:"hint",style:"font-size:15px",text:"Toca un punto si quieres repetirlo. Después ya no se puede cambiar."}),
      el("div",{class:"lst"},P.map((p,k)=>el("button",{type:"button",class:"linea elx",onclick:()=>ir(k)},[el("span",{style:"flex:1;min-width:0",text:p.texto}),el("span",{class:"pill "+REV_VAL[H[p.texto].valor][1],text:REV_VAL[H[p.texto].valor][0]})]))),b);}
  async function cierra(olv){try{const n=await rpc("revision_cerrar",{p_tok:S.tok,p_ot:o.id,p_momento:momento,p_olvidada:olv});if(n&&n.revision)o.revision=n.revision;else o.revision=Object.assign({},o.revision,{[momento]:new Date().toISOString(),olvidada:lleg?olv:o.revision.olvidada});
      ov.remove();toast(lleg?(olv?"Apuntado: sin fotos al llegar":"Guardado. Ya puedes empezar a limpiar"):"Fotos guardadas");if(luego)luego();else re();}
    catch(e){toast(e.message);return false;}}
  dib();}

/* «Hecha»: primero las fotos del final (el jefe puede saltárselas) */
const _terminarSinRev=terminar;
terminar=function(o,re,PT){if(!o.revision||o.revision.salida||o.sinRev)return _terminarSinRev(o,re,PT);
  const seguir=()=>revision(o,"salida",re,()=>_terminarSinRev(o,re,PT)),fotos=()=>faltaLlegada(o)?revision(o,"llegada",re):seguir();
  if(!esAdm())return fotos();
  dlg("Faltan fotos de la revisión",el("p",{style:"margin:0",text:"Las hace quien limpia la máquina. Como jefe puedes darla por hecha sin ellas."}),[{t:"Hacer las fotos",cls:"sec",fn:()=>{setTimeout(fotos,0);}},{t:"Terminar sin fotos",cls:"ok",fn:()=>{setTimeout(()=>terminar(Object.assign({},o,{sinRev:true}),re,PT),0);}}]);};/* sinRev: terminar se llama a sí misma y no hay que volver a preguntar */

/* las dos fotos de cada punto, juntas */
async function compararRev(o){const box=el("div",null,el("div",{class:"empty",text:"Cargando…"}));dlg("Al llegar y al terminar · "+o.titulo,box);
  let R;try{R=await verRev(o);}catch(e){box.textContent=e.message;return;}box.textContent="";
  const H=R.hechos||[],T=[...new Set(H.map(h=>h.texto))],E=R.estado||{};
  if(E.olvidada)box.appendChild(el("div",{class:"aviso",text:"No se hicieron las fotos al llegar."}));
  if(!T.length)box.appendChild(el("p",{class:"empty",text:"Todavía no hay fotos."}));
  const lado=(t,h)=>el("div",{class:"rev-lado"},[el("small",{text:t+(h?" · "+fCorta(diaDe(h.en))+" "+hora(h.en):"")}),h&&h.foto?miniFoto(h.foto,h.texto+" · "+t.toLowerCase()+" · "+(h.por||"")+" · "+hora(h.en)):el("span",{class:"rev-no",text:h?"Sin foto":"—"}),
    h?el("span",{class:"pill "+REV_VAL[h.valor][1],text:REV_VAL[h.valor][0]}):null,h&&h.nota?el("small",{text:h.nota}):null,h&&h.por?el("small",{text:h.por.split(" ")[0]}):null]);
  T.forEach(t=>box.appendChild(el("section",{class:"rev-comp","aria-label":t},[el("h4",{text:t}),el("div",{class:"rev-dos"},[lado("Al llegar",H.find(h=>h.texto===t&&h.momento==="llegada")),lado("Al terminar",H.find(h=>h.texto===t&&h.momento==="salida"))])])));}
