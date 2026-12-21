/* ---------- COMUNICADOS CON RESPUESTA · 21/12/2026 ----------
   El jefe (o Muse, que solo puede PREPARARLOS) manda un comunicado a una persona, a un equipo / turno o a todos.
   Se crea como borrador y solo llega a los operarios cuando el jefe pulsa «Enviar» (pestaña Avisos).
   Cada operario lo recibe en el móvil (notificación, si las tiene activadas) y lo ve arriba en «Mi día»:
   «Enterado», «Sí» / «No» o una respuesta corta, según el tipo. El jefe ve quién lo ha leído, confirmado o respondido,
   quién no tiene notificaciones y puede preparar un recordatorio solo para los que no han contestado.
   Nada se borra: los borradores se descartan y los enviados se archivan o caducan (tablas comunicados y comunicado_dest). */
const COM_TIPO={aviso:"Aviso (solo leer)",confirmacion:"Confirmar «Enterado»",sino:"Pregunta sí / no",respuesta:"Respuesta corta"};
Object.assign(ERR,{YA_CADUCADO:"Este aviso ya ha caducado",NO_ES_TUYO:"Este aviso no es para ti",ARCHIVADO:"Este aviso ya está archivado",
  RESPUESTA_MAL:"Escribe una respuesta (hasta 300 letras)",TEXTO_MAL:"Pon un título (hasta 80 letras) y un texto de hasta 1000",TIPO_MAL:"Elige el tipo de comunicado",
  FECHA_MAL:"La fecha de caducidad no es válida",DESTINO_MAL:"Elige a quién va",PERSONA_NO_EXISTE:"Alguna de esas personas no existe o no está activa",
  SIN_DESTINATARIOS:"No hay nadie a quien enviarlo",YA_ENVIADO:"Ya estaba enviado",NADIE_PENDIENTE:"Ya han contestado todos",NO_SE_PUEDE:"No se puede hacer con este comunicado"});
const comHora=t=>{if(!t)return"";const d=new Date(t);return d.toLocaleDateString("es-ES",{day:"numeric",month:"numeric"})+" "+d.toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"});};
/* estado de una persona, en palabras */
function comEstado(c,p){if(p.respondido)return c.tipo==="sino"?(p.respuesta==="si"?"Sí":"No"):"«"+p.respuesta+"»";
  if(p.confirmado)return"Enterado";if(p.leido)return"Leído";return"Sin leer";}
try{if(new URLSearchParams(location.search).get("ir")==="comunicados"){S.comAbrir=true;history.replaceState(null,"",location.pathname);}}catch(e){}

/* ===== operario: bandeja arriba en «Mi día» ===== */
function comTarjeta(c,re){const w=el("div",{class:"com-av",style:"border-top:1px solid var(--line);padding:10px 0 4px"});
  w.appendChild(el("b",{style:"display:block;font-size:16px",text:(c.urgente?"⚠ ":"")+c.titulo}));
  if(c.texto)w.appendChild(el("p",{style:"margin:4px 0 6px;white-space:pre-wrap",text:c.texto}));
  w.appendChild(el("small",{class:"hint",style:"display:block;margin:0 0 8px",text:"Recibido "+comHora(c.enviado)+(c.caduca?" · contestar hasta el "+fDMA(c.caduca):"")}));
  if(c.contestado||c.caducado){w.appendChild(el("span",{class:"pill "+(c.contestado?"ok":""),text:c.contestado?"Contestado: "+comEstado(c,c):"Caducado"}));return w;}
  const manda=async(p,b)=>{if(b)b.disabled=true;try{await rpc("comunicado_contestar",{p_tok:S.tok,p_id:c.id,p});toast("Hecho, gracias");re();}catch(e){toast(e.message);if(b)b.disabled=false;}};
  const fila=el("div",{class:"row",style:"gap:8px;flex-wrap:wrap"});
  if(c.tipo==="sino"){fila.appendChild(el("button",{class:"btn ok",type:"button",text:"Sí",style:"min-width:90px",onclick:e=>manda({respuesta:"si"},e.target)}));
    fila.appendChild(el("button",{class:"btn bad",type:"button",text:"No",style:"min-width:90px",onclick:e=>manda({respuesta:"no"},e.target)}));}
  else if(c.tipo==="respuesta"){let r="";const i=inp("",v=>r=v,{maxlength:300,placeholder:"Escribe tu respuesta","aria-label":"Tu respuesta",style:"flex:1;min-width:0"});
    fila.appendChild(i);fila.appendChild(el("button",{class:"btn",type:"button",text:"Enviar respuesta",onclick:e=>{if(!r.trim()){toast("Escribe tu respuesta");i.focus();return;}manda({respuesta:r.trim()},e.target);}}));}
  else fila.appendChild(el("button",{class:"btn ok",type:"button",text:"Enterado",style:"min-width:140px",onclick:e=>manda({enterado:true},e.target)}));
  w.appendChild(fila);return w;}
/* todos los míos (pendientes y de los últimos 60 días) */
function comBandeja(L,re){const cuerpo=el("div",null,L.length?L.map(c=>comTarjeta(c,()=>{cerrar();re();})):el("div",{class:"empty",text:"No tienes avisos."}));
  const cerrar=dlg("Mis avisos",cuerpo,[{t:"Cerrar",cls:"sec"}]);}
let _coN=0;const _pintaCo=pinta;pinta=function(){_pintaCo();const n=++_coN;
  if(!S.tok||!S.yo||esAdm()||S.tab!=="hoy")return;
  rpc("comunicados_mios",{p_tok:S.tok}).then(L=>{if(n!==_coN||!Array.isArray(L))return;
    const pend=L.filter(c=>!c.contestado&&!c.caducado),re=()=>pinta();
    if(window.campana)campana.pon("com",pend.length?[{niv:pend.some(c=>c.urgente)?"bad":"warn",t:pend.length>1?pend.length+" avisos para contestar":"Tienes un aviso para contestar",d:"Avisos",fn:()=>comBandeja(L,re)}]:[]);
    if(S.comAbrir){S.comAbrir=false;if(!pend.length)comBandeja(L,re);}
    if(!pend.length)return;
    const box=el("div",{class:"card com-bandeja",id:"comBandeja",style:"padding:12px 14px;border-left:5px solid "+(pend.some(c=>c.urgente)?"var(--bad)":"var(--acc)")},[
      el("h2",{style:"margin:0 0 4px;font-size:18px",text:pend.length>1?"Tienes "+pend.length+" avisos":"Tienes un aviso"}),...pend.map(c=>comTarjeta(c,re)),
      L.length>pend.length?el("button",{class:"btn sec",type:"button",style:"margin-top:8px",text:"Ver avisos anteriores",onclick:()=>comBandeja(L,re)}):null]);
    const v=$("v");if(v){const hd=v.querySelector(":scope>.pg-hd");if(hd)hd.after(box);else v.prepend(box);}
    const nl=pend.filter(c=>!c.leido).map(c=>c.id);if(nl.length)rpc("comunicado_leer",{p_tok:S.tok,p_ids:nl}).catch(()=>{});}).catch(()=>{});};

/* ===== jefe: panel en la pestaña «Avisos» ===== */
const _vAvisosSinCom=vAvisos;vAvisos=async function(v){const box=el("div");v.appendChild(box);comPanel(box);return _vAvisosSinCom(v);};
async function comPanel(box){const re=()=>comPanel(box);let P;
  try{P=await rpc("comunicados_panel",{p_tok:S.tok});}catch(e){box.textContent="";box.appendChild(el("div",{class:"card",style:"padding:12px 14px"},el("div",{class:"empty",text:e.message})));return;}
  box.textContent="";const L=P.lista||[],card=el("div",{class:"card",id:"cardCom",style:"padding:12px 14px"});box.appendChild(card);
  card.appendChild(el("h2",{style:"margin:0 0 4px",text:"Comunicados con respuesta"}));
  card.appendChild(el("p",{class:"hint",style:"margin:0 0 10px",text:"Llegan al móvil de cada operario y los ve arriba en su día: «Enterado», sí / no o una respuesta corta. Muse puede prepararlos, pero solo se envían cuando tú pulsas «Enviar»."}));
  card.appendChild(el("div",{class:"row",style:"gap:8px;flex-wrap:wrap;margin:0 0 10px"},[el("button",{class:"btn",type:"button",text:"＋ Nuevo comunicado",onclick:()=>comForm(re)}),
    el("button",{class:"btn sec",type:"button",text:P.muse?"Clave de Muse (activa)":"Clave de Muse",onclick:()=>comMuse(P,re)})]));
  const bor=L.filter(c=>c.estado==="borrador"),env=L.filter(c=>c.estado==="enviado"),arc=L.filter(c=>c.estado==="archivado");
  const sinN=c=>(c.personas||[]).filter(p=>!p.push).length;
  if(bor.length){card.appendChild(el("h3",{style:"margin:6px 0",text:"Para revisar y enviar ("+bor.length+")"}));
    bor.forEach(c=>card.appendChild(el("div",{class:"ot com-bor",style:"border-left:4px solid var(--warn)"},[el("div",{class:"t",text:(c.urgente?"⚠ ":"")+c.titulo}),c.texto?el("div",{class:"d",style:"white-space:pre-wrap",text:c.texto}):null,
      el("div",{class:"meta"},[el("span",{text:COM_TIPO[c.tipo]}),el("span",{text:c.recuerda?"Recordatorio de «"+(c.recuerda_titulo||"")+"»":c.destino_txt}),el("span",{text:(c.personas||[]).length+" personas"}),
        sinN(c)?el("span",{class:"pill warn",text:sinN(c)+" sin notificaciones"}):null,el("span",{text:"Preparado por "+(c.creado_por||"—")+" · "+comHora(c.creado)}),c.caduca?el("span",{text:"Caduca el "+fDMA(c.caduca)}):null]),
      el("div",{class:"row",style:"gap:8px;flex-wrap:wrap;margin-top:8px"},[el("button",{class:"btn ok",type:"button",text:"Enviar…",onclick:()=>comEnviar(c,re)}),
        el("button",{class:"btn sec",type:"button",text:"Descartar",onclick:()=>{dlg("¿Descartar este borrador?",el("p",{text:"No se enviará. Queda en el historial como descartado."}),[{t:"Cancelar",cls:"sec"},{t:"Descartar",cls:"bad",fn:async()=>{await rpc("comunicado_cerrar",{p_tok:S.tok,p_id:c.id});toast("Descartado");re();}}]);}})])])));}
  const fila=c=>{const o=c.recuerda?L.find(x=>x.id===c.recuerda):c,ps=o?o.personas||[]:[],con=ps.filter(p=>p.contestado).length;
    return el("div",{class:"ot com-env",style:"cursor:pointer",onclick:()=>{if(o)comDetalle(o,re);}},[el("div",{class:"t",text:(c.urgente?"⚠ ":"")+c.titulo}),
      el("div",{class:"meta"},[el("span",{text:COM_TIPO[c.tipo]}),el("span",{text:c.destino_txt}),el("span",{text:"Enviado "+comHora(c.enviado)}),
        c.recuerda?null:el("span",{class:"pill "+(con===ps.length?"ok":"warn"),text:con+" de "+ps.length+" han contestado"}),
        !c.recuerda&&sinN(c)?el("span",{class:"pill warn",text:sinN(c)+" sin notificaciones"}):null,c.caducado?el("span",{class:"pill",text:"Caducado"}):null])]);};
  card.appendChild(el("h3",{style:"margin:10px 0 6px",text:"Enviados"}));
  card.appendChild(env.length?el("div",null,env.map(fila)):el("div",{class:"empty",text:"Todavía no has enviado ninguno."}));
  if(arc.length)card.appendChild(el("details",{style:"margin-top:8px"},[el("summary",{style:"cursor:pointer;font-weight:600",text:"Archivados ("+arc.length+")"}),...arc.map(fila)]));
  if(window.campana)campana.pon("comb",bor.length?[{niv:"warn",t:bor.length>1?bor.length+" comunicados para revisar":"Un comunicado para revisar",d:"Avisos",fn:()=>{S.tab="avisos";pinta();}}]:[]);}
/* confirmar el envío: a quién llega y quién no tiene notificaciones */
function comEnviar(c,re){const ps=c.personas||[],sin=ps.filter(p=>!p.push);
  dlg("Enviar «"+c.titulo+"»",el("div",null,[el("p",{style:"margin-top:0",text:"Le llegará a "+ps.length+(ps.length===1?" persona: ":" personas: ")+ps.map(p=>p.nombre).join(", ")+"."}),
    sin.length?el("p",{class:"aviso",text:"Sin notificaciones activadas: "+sin.map(p=>p.nombre).join(", ")+". Lo verán al abrir la app."}):null,
    el("p",{class:"hint",text:COM_TIPO[c.tipo]+(c.caduca?" · caduca el "+fDMA(c.caduca):"")})]),
    [{t:"Cancelar",cls:"sec"},{t:"Enviar ahora",cls:"ok",fn:async()=>{const r=await rpc("comunicado_enviar",{p_tok:S.tok,p_id:c.id});toast("Enviado a "+r.personas+(r.personas===1?" persona":" personas"));re();}}]);}
/* quién lo ha leído, confirmado o respondido */
function comDetalle(c,re){const ps=c.personas||[],pend=ps.filter(p=>!p.contestado),cuenta=k=>ps.filter(p=>p[k]).length;
  const res=[["Leído",cuenta("leido")],["Enterado",cuenta("confirmado")]];
  if(c.tipo==="sino")res.push(["Sí",ps.filter(p=>p.respuesta==="si").length],["No",ps.filter(p=>p.respuesta==="no").length]);
  if(c.tipo==="respuesta")res.push(["Respuestas",cuenta("respondido")]);
  const cuerpo=el("div",null,[c.texto?el("p",{style:"margin-top:0;white-space:pre-wrap",text:c.texto}):null,
    el("p",{class:"hint",text:COM_TIPO[c.tipo]+" · "+c.destino_txt+" · enviado "+comHora(c.enviado)+(c.caduca?" · caduca el "+fDMA(c.caduca):"")}),
    el("div",{class:"row",style:"gap:6px;flex-wrap:wrap;margin:0 0 8px"},res.map(([t,n])=>el("span",{class:"pill info",text:t+": "+n}))
      .concat([el("span",{class:"pill "+(pend.length?"warn":"ok"),text:pend.length?pend.length+" sin contestar":"Han contestado todos"})])),
    el("div",{class:"lst com-pers"},ps.map(p=>el("div",{class:"ot",style:"padding:8px 10px"},[el("div",{class:"t",text:p.nombre}),
      el("div",{class:"meta"},[el("span",{class:"pill "+(p.contestado?"ok":"warn"),text:comEstado(c,p)}),
        el("span",{text:p.respondido?comHora(p.respondido):p.confirmado?comHora(p.confirmado):p.leido?comHora(p.leido):""}),
        p.push?null:el("span",{class:"pill bad",text:"Sin notificaciones"}),p.recordatorios?el("span",{text:"Recordado "+p.recordatorios+(p.recordatorios===1?" vez":" veces")}):null])])))]);
  const bot=[{t:"Cerrar",cls:"sec"}];
  if(c.estado==="enviado")bot.unshift({t:"Archivar",cls:"sec",fn:async()=>{await rpc("comunicado_cerrar",{p_tok:S.tok,p_id:c.id});toast("Archivado");re();}});
  if(c.estado==="enviado"&&pend.length&&!c.caducado)bot.push({t:"Preparar recordatorio ("+pend.length+")",fn:async()=>{await rpc("comunicado_recordatorio",{p_tok:S.tok,p_id:c.id});toast("Recordatorio preparado: revísalo y pulsa «Enviar»");re();}});
  dlg(c.titulo,cuerpo,bot);}
/* nuevo comunicado desde la app */
async function comForm(re){let W=[];try{W=(await trabajadores(true)).filter(w=>w.activo&&w.rol!=="admin").sort((a,b)=>a.nombre.localeCompare(b.nombre,"es"));}catch(e){toast(e.message);return;}
  const c={titulo:"",texto:"",tipo:"confirmacion",urgente:false,caduca:"",a:"todos",equipo:"Semana",turno:"",per:new Set()};
  const eq=el("div",{style:"display:none"},[fld("Equipo",sel([["Semana","Semana"],["Finde","Fin de semana"]],c.equipo,v=>c.equipo=v)),fld("Turno (opcional)",inp("",v=>c.turno=v,{placeholder:"p. ej. mañana","aria-label":"Turno"}))]);
  const per=el("div",{style:"display:none;max-height:220px;overflow:auto"},W.map(w=>el("label",{style:"display:flex;gap:8px;align-items:center;padding:4px 0"},[el("input",{type:"checkbox",onchange:e=>{if(e.target.checked)c.per.add(w.id);else c.per.delete(w.id);}}),w.nombre])));
  const destino=()=>c.a==="todos"?{todos:true}:c.a==="equipo"?{equipo:c.equipo,turno:c.turno.trim()||null}:{personas:[...c.per]};
  const guarda=async()=>{if(!c.titulo.trim()){toast("Pon un título");return null;}if(c.a==="personas"&&!c.per.size){toast("Elige al menos una persona");return null;}
    const r=await rpc("comunicado_guardar",{p_tok:S.tok,p:{titulo:c.titulo.trim(),texto:c.texto.trim(),tipo:c.tipo,urgente:c.urgente,caduca:c.caduca||null,destino:destino()}});return r.id;};
  dlg("Nuevo comunicado",el("div",null,[fld("Título",inp("",v=>c.titulo=v,{maxlength:80,"aria-label":"Título"})),fld("Texto",area("",v=>c.texto=v)),
    fld("Qué tienen que hacer",sel(Object.entries(COM_TIPO),c.tipo,v=>c.tipo=v)),
    fld("A quién",sel([["todos","Todo el equipo"],["equipo","Un equipo o turno"],["personas","Personas concretas"]],c.a,v=>{c.a=v;eq.style.display=v==="equipo"?"":"none";per.style.display=v==="personas"?"":"none";})),eq,per,
    fld("Caduca el (opcional)",inp("",v=>c.caduca=v,{type:"date","aria-label":"Caduca el"})),
    el("label",{style:"display:flex;gap:8px;align-items:center;margin-top:6px"},[el("input",{type:"checkbox",onchange:e=>c.urgente=e.target.checked}),"Urgente"])]),
    [{t:"Cancelar",cls:"sec"},{t:"Guardar para revisar",cls:"sec",fn:async()=>{const id=await guarda();if(!id)return false;toast("Guardado: revísalo y pulsa «Enviar»");re();}},
     {t:"Enviar ya",cls:"ok",fn:async()=>{const id=await guarda();if(!id)return false;const r=await rpc("comunicado_enviar",{p_tok:S.tok,p_id:id});toast("Enviado a "+r.personas+(r.personas===1?" persona":" personas"));re();}}]);}
/* clave para Muse: solo deja preparar borradores y leer cómo van. Se enseña una vez; quitarla la anula */
function comMuse(P,re){const cuerpo=el("div",null,[el("p",{style:"margin-top:0",text:P.muse?"Hay una clave activa"+(P.muse_desde?" desde el "+P.muse_desde:"")+".":"Muse no tiene clave: no puede preparar comunicados."}),
    el("p",{class:"hint",text:"Con la clave, Muse solo puede preparar comunicados (borradores), preparar recordatorios y leer quién ha contestado. No puede enviarlos a nadie, ni ver o cambiar horas, trabajadores ni nada más. Si creas otra, la anterior deja de valer."})]);
  const bot=[{t:"Cerrar",cls:"sec"}];
  if(P.muse)bot.push({t:"Quitar clave",cls:"bad",fn:async()=>{await rpc("muse_clave_quitar",{p_tok:S.tok});toast("Clave quitada: Muse ya no puede entrar");re();}});
  bot.push({t:P.muse?"Crear otra clave":"Crear clave",fn:async()=>{const k=await rpc("muse_clave_nueva",{p_tok:S.tok});re();
    const i=el("input",{value:k,readonly:true,"aria-label":"Clave de Muse",style:"width:100%;font-family:monospace"});
    dlg("Clave de Muse",el("div",null,[el("p",{style:"margin-top:0",text:"Cópiala ahora y guárdala en el almacén seguro de Muse. No se vuelve a enseñar."}),i]),
      [{t:"Copiar",fn:async()=>{try{await navigator.clipboard.writeText(k);toast("Copiada");}catch(e){i.select();toast("Selecciónala y cópiala");}return false;}},{t:"Hecho",cls:"sec"}]);}});
  dlg("Clave de Muse",cuerpo,bot);}
