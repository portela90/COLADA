/* ---------------- CALENDARIO VERIFICADO (17/12/2026) ----------------
   Para que la firma sirva de prueba si un día hay una reclamación:
   · cada calendario enviado tiene una huella (SHA-256) y un código de comprobación que va en el PDF;
   · el PDF lleva una «hoja de pruebas»: cuándo se envió, cuándo lo abrió, cuándo firmó, desde qué dispositivo y conexión;
   · cualquiera con el código puede comprobarlo en calendario.html?v=CÓDIGO (sin entrar en la app);
   · el jefe apunta los pasos legales del año: consulta al delegado, su informe y el calendario colgado en el tablón.
   Todo con «function» (no «const»): se usan desde el arranque, antes de que se lea este archivo. */

function codTxt(c){return String(c||"").replace(/[^A-Za-z0-9]/g,"").toUpperCase().replace(/(.{4})(?=.)/g,"$1-");}
function cuandoS(ts){return new Date(ts).toLocaleString("es-ES",{timeZone:"Europe/Madrid",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit"});}
function fAnio(f){return fTxt(f)+" "+String(f).slice(0,4);}
function urlComprobar(c){try{return new URL("calendario.html?v="+codTxt(c),location.href).href;}catch(e){return "calendario.html?v="+codTxt(c);}}
function queTxt(q){return ({enviado:"Enviado para firmar",abierto:"Lo abre en la app",firmado:"Firma",copia:"Se descarga su copia",sustituido:"Anulado sin firmar (se mandó otro)",comprobado:"Se comprueba con el código"})[q]||q;}
/* «Mozilla/5.0 (Linux; Android 14…) … Chrome/120…» → «Android · Chrome» */
function dispTxt(ua){ua=String(ua||"");if(!ua)return "";
  const so=/iPhone|iPad/.test(ua)?"iPhone/iPad":/Android/.test(ua)?"Android":/Windows/.test(ua)?"Windows":/Mac OS/.test(ua)?"Mac":/Linux/.test(ua)?"Linux":"";
  const nav=/Edg\//.test(ua)?"Edge":/SamsungBrowser/.test(ua)?"Samsung Internet":/Firefox\//.test(ua)?"Firefox":/CriOS|Chrome\//.test(ua)?"Chrome":/Safari\//.test(ua)?"Safari":"";
  return [so,nav].filter(Boolean).join(" · ")||ua.slice(0,40);}
async function sha256Hex(datos){try{if(!(window.crypto&&crypto.subtle))return null;
  const buf=typeof datos==="string"?new TextEncoder().encode(datos):datos;
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256",buf))].map(b=>b.toString(16).padStart(2,"0")).join("");}catch(e){return null;}}
function bajaBlob(blob,nombre){const a=el("a",{href:URL.createObjectURL(blob),download:nombre});document.body.appendChild(a);a.click();a.remove();}

/* ---------- hoja de pruebas del PDF (una por calendario firmado o enviado) ---------- */
function hojaPruebas(doc,F){const D=F.datos||{};doc.addPage();
  const gris=()=>doc.setTextColor(90,100,110),negro=()=>doc.setTextColor(22,33,44);
  doc.setFont("helvetica","bold");doc.setFontSize(15);doc.setTextColor(31,78,121);doc.text("Hoja de pruebas de la firma",12,14);
  doc.setFont("helvetica","normal");doc.setFontSize(9);gris();doc.text("Calendario laboral "+D.anio+" · "+(D.nombre||"")+([D.empresa,D.centro].filter(Boolean).length?" · "+[D.empresa,D.centro].filter(Boolean).join(" · "):""),12,20);
  let y=30;const fila=(et,val,mono)=>{doc.setFont("helvetica","bold");doc.setFontSize(8.5);negro();doc.text(et,12,y);
    doc.setFont(mono?"courier":"helvetica","normal");doc.setFontSize(mono?8:8.5);const ln=doc.splitTextToSize(String(val||"—"),150);doc.text(ln,62,y);y+=ln.length*3.8+2.2;};
  fila("Código de comprobación",codTxt(F.codigo));
  fila("Comprobar en",urlComprobar(F.codigo));
  fila("Huella del calendario",F.huella||"—",true);
  if(D.cambia)fila("Cambia el firmado",(D.cambia.codigo?"código "+codTxt(D.cambia.codigo):"")+(D.cambia.firmado_en?" · firmado el "+cuandoS(D.cambia.firmado_en):"")+" · Motivo: "+(D.motivo||"—"));
  fila("Enviado",F.enviado?cuandoS(F.enviado)+(F.enviado_por?" por "+F.enviado_por:""):"—");
  if(F.firmado_en){
    fila("Firmado",cuandoS(F.firmado_en)+" · "+(F.conforme?"Recibido y conforme":"Recibido, con observaciones")+(F.comentario?": «"+F.comentario+"»":""));
    fila("Huella de la firma",F.huella_firma||"—",true);
    fila("Firmado desde",[dispTxt(F.firmado_ua),F.firmado_ip?"conexión (IP) "+F.firmado_ip:null].filter(Boolean).join(" · ")||"—");
    if(F.firmado_ua)fila("Dispositivo completo",F.firmado_ua);}
  else fila("Firmado","Pendiente de firma");
  fila("Identificación","El trabajador entra en la app de Limpieza con su nombre y su PIN personal. Solo desde su propia sesión se puede firmar su calendario.");
  /* QR para comprobar */
  try{if(window.qrcode){const q=qrcode(0,"M");q.addData(urlComprobar(F.codigo));q.make();const n=q.getModuleCount(),t=46,c=t/n,x0=236,y0=26;
    doc.setFillColor(22,33,44);for(let r=0;r<n;r++)for(let k=0;k<n;k++)if(q.isDark(r,k))doc.rect(x0+k*c,y0+r*c,c+0.02,c+0.02,"F");
    doc.setFont("helvetica","normal");doc.setFontSize(7);gris();doc.text("Escanéalo para comprobarlo",x0+t/2,y0+t+4,{align:"center"});}}catch(e){}
  /* registro */
  y=Math.max(y+2,80);doc.setFont("helvetica","bold");doc.setFontSize(10);doc.setTextColor(31,78,121);doc.text("Registro (hora del servidor, hora de Madrid)",12,y);y+=5;
  const col=[12,52,110,160];doc.setFontSize(7.5);negro();["Fecha y hora","Qué pasó","Quién","Dispositivo · conexión"].forEach((t,i)=>doc.text(t,col[i],y));
  doc.setDrawColor(200,208,216);doc.line(12,y+1.5,285,y+1.5);y+=5.5;doc.setFont("helvetica","normal");
  (F.eventos||[]).filter(e=>e.que!=="comprobado").forEach(e=>{if(y>192)return;
    doc.text(cuandoS(e.cuando),col[0],y);doc.text(queTxt(e.que),col[1],y);doc.text(String(e.quien||"—"),col[2],y,{maxWidth:48});
    doc.text([dispTxt(e.ua),e.ip?"IP "+e.ip:null].filter(Boolean).join(" · ")||"—",col[3],y,{maxWidth:125});y+=5;});
  doc.setFontSize(7);gris();
  doc.text(doc.splitTextToSize("La huella es como la huella dactilar del calendario: si se cambia un solo día o una sola hora, sale otra distinta. Un calendario firmado no se puede cambiar ni borrar en la app; si hay que cambiarlo, se manda uno nuevo y el anterior queda guardado. Con el código de arriba cualquiera puede comprobar que este PDF coincide con lo que se firmó.",273),12,199);}

/* ---------- comprobar con el código (sin entrar en la app) ---------- */
function vComprobar(c0){v.textContent="";document.title="Comprobar calendario firmado";
  const inpC=el("input",{value:codTxt(c0||""),placeholder:"XXXX-XXXX-XXXX-XXXX","aria-label":"Código de comprobación",autocomplete:"off",autocapitalize:"characters",spellcheck:"false",class:"cod-in"});
  const res=el("div",{"aria-live":"polite"});
  const form=el("form",{class:"row",onsubmit:e=>{e.preventDefault();ir();}},[inpC,el("button",{class:"btn",type:"submit",text:"Comprobar"})]);
  v.appendChild(el("div",{class:"card"},[el("div",{class:"hd"},el("h2",{text:"Comprobar un calendario firmado"})),el("div",{class:"bd"},[
    el("p",{class:"hint",style:"margin-top:0",text:"Escribe el código de comprobación que sale en el PDF del calendario (16 letras y números)."}),form])]));
  v.appendChild(res);
  async function ir(){res.textContent="";res.appendChild(el("div",{class:"empty",text:"Comprobando…"}));
    let R;try{R=await rpc("cal_comprobar",{p_codigo:inpC.value});}catch(e){res.textContent="";res.appendChild(el("div",{class:"veredicto mal",text:e.message}));return;}
    res.textContent="";
    if(!R||!R.datos_txt){res.appendChild(el("div",{class:"veredicto mal"},[el("b",{text:"No hay ningún calendario con ese código."}),el("span",{text:"Revisa que lo has copiado bien del PDF."})]));return;}
    const h=await sha256Hex(R.datos_txt);
    const hf=R.firmado_en?await sha256Hex([R.huella,R.firmado_txt,String(R.conforme),R.comentario||"",R.firma_huella].join("|")):null;
    const ok=h!=null&&h===R.huella&&(!R.firmado_en||hf===R.huella_firma);
    const nombre=R.nombre||"";
    if(h==null)res.appendChild(el("div",{class:"veredicto aviso"},[el("b",{text:"Este navegador no puede calcular la huella."}),el("span",{text:"Ábrelo con Chrome, Safari o Edge actualizados."})]));
    else if(ok)res.appendChild(el("div",{class:"veredicto ok"},[el("b",{text:"✓ Auténtico"}),el("span",{text:"Es el calendario "+R.anio+" que se envió a "+nombre+" el "+cuandoS(R.enviado)+(R.firmado_en?". Firmado el "+cuandoS(R.firmado_en)+": "+(R.conforme?"recibido y conforme.":"recibido, con observaciones."):". Todavía no está firmado.")})]));
    else res.appendChild(el("div",{class:"veredicto mal"},[el("b",{text:"✗ No coincide"}),el("span",{text:"Los datos guardados no corresponden a su huella. No des este calendario por bueno y avisa a la empresa."})]));
    if(R.anulado)res.appendChild(el("div",{class:"veredicto aviso",text:"Este calendario se anuló sin firmar porque se mandó otro."}));
    else if(R.hay_otro_posterior)res.appendChild(el("div",{class:"veredicto aviso",text:"Después se le mandó otro calendario de "+R.anio+": este ya no es el último."}));
    const D=JSON.parse(R.datos_txt),mapa={};(D.dias||[]).forEach(d=>mapa[d.fecha]=d);const vac=D.vac||[],P=D.modo==="persona";
    res.appendChild(el("div",{class:"card"},el("div",{class:"bd"},[
      el("dl",{class:"pruebas"},[["Trabajador",nombre],["Código",codTxt(R.codigo)],["Enviado",cuandoS(R.enviado)],
        ["Firma",R.firmado_en?cuandoS(R.firmado_en)+" · "+(R.conforme?"Recibido y conforme":"Con observaciones: «"+(R.comentario||"")+"»"):"Sin firmar"],
        ["Huella del calendario",R.huella],R.firmado_en?["Huella de la firma",R.huella_firma]:null].filter(Boolean).map(([a,b])=>[el("dt",{text:a}),el("dd",{class:/^Huella/.test(a)?"huella":null,text:b||"—"})])),
      el("p",{class:"hint",text:"Compara las huellas con las de la hoja de pruebas del PDF: si son iguales, el PDF es el que se firmó."})])));
    if(P){const RP=resumenP(D.anio,mapa,vac);
      res.appendChild(el("div",{class:"res"},[["Horas del año",hTxt(RP.horas)],["Días de trabajo",RP.lab],["Festivos y puentes",RP.fes],["Vacaciones",RP.vac]].map(([a,b])=>el("div",null,[el("b",{text:String(b)}),el("small",{text:a})]))));
      res.appendChild(el("div",{class:"hoja"},[hojaP(D.anio,mapa,f=>enVac(vac,f)),leyendaP()]));}
    else res.appendChild(el("div",{class:"hoja"},[hoja(D.anio,D.equipo,mapa,vac),leyenda(true)]));
    res.appendChild(el("div",{class:"card",style:"margin-top:12px"},[el("div",{class:"hd"},el("h2",{text:"Registro"})),
      (R.eventos||[]).map(e=>el("div",{class:"linea"},[el("span",{class:"meta",style:"min-width:150px",text:cuandoS(e.cuando)}),el("span",{style:"flex:1",text:queTxt(e.que)})]))]));}
  if(c0)ir();else inpC.focus();}

/* ---------- jefe: pasos legales del año ---------- */
function pasosDe(k){return ((A.P&&A.P.tram&&A.P.tram.pasos)||[]).filter(x=>x.paso===k);}
function resTxt(r){return ({conforme:"Conforme",observaciones:"Con observaciones",no_conforme:"No conforme",sin_respuesta:"No ha contestado"})[r]||"";}
function cardPasos(){const card=el("div",{class:"card pasos"}),TR=A.P.tram||{};
  const hechos=["consulta","informe","tablon"].filter(k=>pasosDe(k).length).length;
  card.appendChild(el("div",{class:"hd"},[el("h2",{text:"Pasos legales de "+A.anio}),el("span",{class:"meta",text:hechos+" de 3 hechos"})]));
  if(TR.error)card.appendChild(el("p",{class:"hint",style:"padding:0 14px",text:"No se han podido cargar: "+TR.error}));
  const paso=(n,k,titulo,vacio,botones,linea)=>{const L=pasosDe(k);
    card.appendChild(el("div",{class:"paso"+(L.length?" hecho":"")},[el("span",{class:"num","aria-hidden":"true",text:L.length?"✓":String(n)}),
      el("div",{class:"pcuerpo"},[el("b",{text:titulo}),
        L.length?L.map(x=>el("div",{class:"pdato"},[el("span",{text:linea(x)}),x.texto?el("small",{text:x.texto}):null,
          el("div",{class:"row"},[x.adjunto?el("button",{type:"button",class:"doc",onclick:()=>abrirTram(x),"aria-label":"Abrir "+x.adjunto.nombre},[el("b",{text:/^image/.test(x.adjunto.tipo)?"Foto":/pdf/.test(x.adjunto.tipo)?"PDF":"Archivo"}),el("span",{text:x.adjunto.nombre})]):null,
            el("button",{type:"button",class:"enlace",text:"Quitar",onclick:()=>quitarPaso(x)})])])):el("small",{class:"hint",text:vacio}),
        el("div",{class:"row"},botones(L.length))])]));};
  paso(1,"consulta","Consulta al delegado","Mándale la propuesta de calendario para que dé su opinión antes de mandarlo a firmar.",
    n=>[el("button",{class:"btn sec peq",text:n?"Mandarle otra versión…":"Enviar al delegado…",onclick:formConsulta})],
    x=>"Enviado el "+fAnio(x.fecha)+(x.quien?" a "+x.quien:"")+(x.como?" por "+x.como:""));
  paso(2,"informe","Informe del delegado",pasosDe("consulta").length?"Esperando su respuesta. Cuando te la dé, apúntala aquí (si es por escrito, sube una foto).":"Primero mándale la propuesta.",
    n=>[el("button",{class:"btn sec peq",text:n?"Apuntar otro informe…":"Apuntar su informe…",onclick:formInforme})],
    x=>resTxt(x.resultado)+" · "+fAnio(x.fecha)+(x.quien?" · "+x.quien:""));
  paso(3,"tablon","Calendario en el tablón","Cuélgalo en un sitio visible del centro de trabajo y apunta el día.",
    n=>[el("button",{class:"btn sec peq",text:"PDF para el tablón",onclick:pdfTablon}),el("button",{class:"btn sec peq",text:n?"Apuntar otra vez…":"Apuntar que está colgado…",onclick:formTablon})],
    x=>"Colgado el "+fAnio(x.fecha)+(x.quien?" en "+x.quien:""));
  card.appendChild(el("div",{class:"row",style:"padding:2px 14px 12px"},[el("button",{type:"button",class:"enlace",text:"Comprobar el registro de pruebas",onclick:comprobarRegistro})]));
  return card;}

/* PDF con el calendario: «consulta» = páginas generales + una por trabajador (propuesta sin firmar); «tablon» = solo las generales */
async function pdfCalendarios(tipo){const P=A.P,TR=P.tram||{},anio=A.anio;
  const R=await rpc("cal_p_ver",{p_tok:S.tok,p_anio:anio,p_trab:P.T.map(w=>w.id)})||{};
  const conv=P.conv!=null?"Jornada anual del convenio: "+hTxt(P.conv)+" h (jornada completa). A quien tiene jornada parcial le toca su parte.":null;
  const lista=[];
  ["Semana","Finde"].forEach(eq=>{const dias=(R.fab||[]).filter(x=>x.equipo===eq).map(x=>({fecha:x.fecha,tipo:x.tipo,nombre:x.nombre,horario:x.horario}));
    if(!dias.length&&!P.T.some(w=>(w.equipos||[]).includes(eq)))return;
    lista.push({datos:{anio,equipo:eq,nombre:"Equipo de "+eqTxt(eq),dias,vac:[],empresa:TR.empresa,centro:TR.centro},
      caja:tipo==="consulta"?{titulo:"Propuesta para consulta al delegado",lineas:["Calendario laboral "+anio+": festivos, puentes y cierres del equipo de "+eqTxt(eq)+".",conv,"El calendario de cada trabajador, con su horario y sus horas de cada día, va en las páginas siguientes.","Se entrega al delegado de personal para que dé su informe antes de cerrar el calendario (art. 34.6 del Estatuto de los Trabajadores y disp. adicional 3ª del RD 1561/1995)."].filter(Boolean)}
        :{titulo:"Calendario laboral "+anio,lineas:[conv,"Cada trabajador tiene además su calendario personal, con su horario y sus horas de cada día, firmado en la app.","Expuesto en el centro de trabajo (art. 34.6 del Estatuto de los Trabajadores)."].filter(Boolean)}});});
  if(tipo==="consulta")P.T.forEach(w=>{const dias=(R.dias||[]).filter(d=>d.trabajador===w.id).map(d=>({fecha:d.fecha,tipo:d.tipo,horas:d.horas==null?null:+d.horas,nombre:d.nombre||null}));
    if(!dias.length)return;
    const vac=(R.vac||[]).filter(x=>x.trabajador===w.id).map(x=>({desde:x.desde,hasta:x.hasta,nota:x.nota})),h=P.H[w.id]?+P.H[w.id].horas:0;
    lista.push({datos:{modo:"persona",anio,equipo:"Persona",nombre:w.nombre,horario:w.horario,horas:h,debe:w.debe,recup:w.recup,bolsa:bolsaDe(w.debe,h,w.recup),dias,vac,empresa:TR.empresa,centro:TR.centro},
      caja:{titulo:"Propuesta para consulta",lineas:["Calendario propuesto para "+w.nombre+".","Sin firmar: es la propuesta que se consulta al delegado antes de mandarla a firmar."]}});});
  if(!lista.length)throw new Error("No hay nada que poner en el calendario de "+anio);
  return pdfDe(lista);}
async function pdfTablon(){try{toast("Preparando el PDF…");guardaPDF(await pdfCalendarios("tablon"),"Calendario-"+A.anio+"-tablon.pdf");}catch(e){toast(e.message);}}

/* guardar un paso (y su archivo, si lleva) */
async function guardaPaso(p,arch){const q=Object.assign({anio:A.anio},p);
  if(arch){q.adj_tipo=arch.tipo;q.adj_tamano=arch.blob.size;q.adj_nombre=arch.nombre;q.adj_huella=await sha256Hex(await arch.blob.arrayBuffer());}
  const r=await rpc("cal_tramite_guardar",{p_tok:S.tok,p:q})||{};
  if(arch&&r.ruta){const x=await fetch(URL_SB+"/storage/v1/object/docs/"+r.ruta,{method:"POST",headers:{apikey:KEY,Authorization:"Bearer "+KEY,"Content-Type":arch.tipo},body:arch.blob});
    if(!x.ok)throw new Error("Se ha apuntado, pero el archivo no se ha subido ("+x.status+"). Quítalo y apúntalo otra vez.");
    await rpc("cal_tramite_confirmar",{p_tok:S.tok,p_id:r.id});}
  return r;}
async function abrirTram(x){const w=window.open("","_blank");
  try{const ruta=await rpc("cal_tramite_abrir",{p_tok:S.tok,p_id:x.id});
    const r=await fetch(URL_SB+"/storage/v1/object/sign/docs/"+ruta,{method:"POST",headers:{apikey:KEY,Authorization:"Bearer "+KEY,"Content-Type":"application/json"},body:JSON.stringify({expiresIn:600})});
    const j=await r.json().catch(()=>({}));if(!r.ok||!j.signedURL)throw new Error("No se ha podido abrir el archivo");
    const url=URL_SB+"/storage/v1"+j.signedURL+"&download="+encodeURIComponent(x.adjunto.nombre);if(w)w.location.href=url;else location.href=url;}
  catch(e){if(w)w.close();toast(e.message);}}
function quitarPaso(x){let m="";
  dlg("Quitar lo apuntado",el("div",null,[el("p",{class:"hint",style:"margin-top:0",text:"No se borra: queda guardado como quitado, con el motivo, en el registro de pruebas."}),
    fld("¿Por qué lo quitas?",inp("",t=>m=t,{placeholder:"p. ej. me equivoqué de fecha"}))]),
    [{t:"Cancelar",cls:"sec"},{t:"Quitar",cls:"bad",fn:async()=>{if(!m.trim()){toast(ERR.FALTA_MOTIVO);return false;}await rpc("cal_tramite_quitar",{p_tok:S.tok,p_id:x.id,p_motivo:m});toast("Quitado");vJefe();}}]);}
/* elegir una foto o un PDF (opcional) */
function campoArchivo(s){const nom=el("span",{class:"hint",text:"Ninguno"});
  const fi=el("input",{type:"file",accept:"application/pdf,image/jpeg,image/png",style:"display:none",onchange:e=>{const f=e.target.files[0];if(!f)return;
    if(!/^(application\/pdf|image\/jpeg|image\/png)$/.test(f.type)){toast(ERR.TIPO_ARCHIVO);return;}if(f.size>10485760){toast(ERR.ARCHIVO_GRANDE);return;}
    s.arch={blob:f,nombre:f.name,tipo:f.type};nom.textContent=f.name;}});
  return el("div",{class:"f"},[el("span",{text:"Foto o PDF (opcional)"}),el("div",{class:"row"},[el("button",{type:"button",class:"btn sec peq",text:"Elegir archivo",onclick:()=>fi.click()}),nom,fi])]);}
function chipsUno(opc,s,k){const box=el("div",{class:"chips"});const pinta=()=>{box.textContent="";opc.forEach(([v,t])=>box.appendChild(el("button",{type:"button",class:"chip","aria-pressed":String(s[k]===v),text:t,onclick:()=>{s[k]=v;pinta();}})));};pinta();return box;}
function ultimoQuien(){const L=pasosDe("consulta").concat(pasosDe("informe"));return L.length?L[L.length-1].quien||"":"";}

function formConsulta(){const s={fecha:hoyISO(),quien:ultimoQuien(),como:"WhatsApp",texto:""};
  dlg("Enviar al delegado · "+A.anio,el("div",null,[
    el("p",{class:"hint",style:"margin-top:0",text:"Se hace un PDF con la propuesta: los festivos y puentes y el calendario de cada trabajador. Se guarda una copia exacta aquí (para poder demostrar qué se le mandó) y se descarga para que se lo mandes."}),
    fld("Día que se lo mandas",inp(s.fecha,x=>s.fecha=x,{type:"date",max:hoyISO()})),
    fld("Delegado",inp(s.quien,x=>s.quien=x,{placeholder:"Nombre del delegado"})),
    el("div",{class:"f"},[el("span",{text:"Cómo se lo mandas"}),chipsUno([["WhatsApp","WhatsApp"],["correo","Correo"],["mano","En mano"]],s,"como")]),
    fld("Nota (opcional)",inp("",x=>s.texto=x,{placeholder:"p. ej. está de vacaciones, contesta a la vuelta"}))]),
    [{t:"Cancelar",cls:"sec"},{t:"Hacer PDF y apuntar",cls:"ok",fn:async()=>{if(!s.fecha){toast("Pon la fecha");return false;}if(!s.quien.trim()){toast("Escribe el nombre del delegado");return false;}
      toast("Preparando el PDF…");const doc=await pdfCalendarios("consulta"),blob=doc.output("blob"),nombre="Calendario-"+A.anio+"-propuesta-delegado.pdf";
      await guardaPaso({paso:"consulta",fecha:s.fecha,quien:s.quien,como:s.como==="mano"?"en mano":s.como,texto:s.texto},{blob,nombre,tipo:"application/pdf"});
      bajaBlob(blob,nombre);toast("Apuntado. Se ha descargado el PDF: mándaselo.");vJefe();}}]);}
function formInforme(){const s={fecha:hoyISO(),quien:ultimoQuien(),resultado:"conforme",texto:"",arch:null};
  dlg("Informe del delegado · "+A.anio,el("div",null,[
    fld("Día que te lo da",inp(s.fecha,x=>s.fecha=x,{type:"date",max:hoyISO()})),
    fld("Delegado",inp(s.quien,x=>s.quien=x,{placeholder:"Nombre del delegado"})),
    el("div",{class:"f"},[el("span",{text:"¿Qué dice?"}),chipsUno([["conforme","Conforme"],["observaciones","Con observaciones"],["no_conforme","No conforme"],["sin_respuesta","No ha contestado"]],s,"resultado")]),
    fld("Lo que dice (con sus palabras)",inp("",x=>s.texto=x,{placeholder:"p. ej. de acuerdo con el calendario"})),
    campoArchivo(s)]),
    [{t:"Cancelar",cls:"sec"},{t:"Apuntar",cls:"ok",fn:async()=>{if(!s.fecha){toast("Pon la fecha");return false;}
      if(s.resultado!=="conforme"&&!s.texto.trim()){toast(s.resultado==="sin_respuesta"?"Escribe qué ha pasado (p. ej. le mandé el PDF el día… y no ha contestado)":"Escribe lo que dice");return false;}
      await guardaPaso({paso:"informe",fecha:s.fecha,quien:s.quien,resultado:s.resultado,texto:s.texto},s.arch);toast("Informe apuntado");vJefe();}}]);}
function formTablon(){const s={fecha:hoyISO(),quien:"",arch:null};
  dlg("Calendario en el tablón · "+A.anio,el("div",null,[
    el("p",{class:"hint",style:"margin-top:0",text:"Usa el botón «PDF para el tablón» para imprimirlo. Una foto del tablón con el calendario colgado es la mejor prueba."}),
    fld("Día que lo cuelgas",inp(s.fecha,x=>s.fecha=x,{type:"date",max:hoyISO()})),
    fld("Dónde",inp("",x=>s.quien=x,{placeholder:"p. ej. tablón de la entrada"})),
    campoArchivo(s)]),
    [{t:"Cancelar",cls:"sec"},{t:"Apuntar",cls:"ok",fn:async()=>{if(!s.fecha){toast("Pon la fecha");return false;}if(!s.quien.trim()){toast("Escribe dónde está colgado");return false;}
      await guardaPaso({paso:"tablon",fecha:s.fecha,quien:s.quien},s.arch);toast("Apuntado");vJefe();}}]);}
async function comprobarRegistro(){let R;try{R=await rpc("cal_registro_ok",{p_tok:S.tok});}catch(e){toast(e.message);return;}
  dlg("Registro de pruebas",el("div",null,R.ok?[el("p",{class:"veredicto ok"},[el("b",{text:"✓ Entero"}),el("span",{text:R.anotaciones+" anotaciones. Ninguna se ha cambiado ni quitado."})])]
    :[el("p",{class:"veredicto mal"},[el("b",{text:"✗ El registro tiene cambios"}),el("span",{text:(R.cambiada?"La anotación nº "+R.cambiada+" se ha cambiado. ":"")+(R.huecos?"Faltan o sobran "+R.huecos+" anotaciones. ":"")+"Alguien ha tocado la base de datos por fuera de la app."})])]));}

/* ---------- cambio de un calendario ya firmado (26/12/2026) ----------
   Si alguien ya firmó y se le cambia algo (p. ej. viene a trabajar un día de vacaciones por una urgencia), se le manda
   una versión nueva con el motivo y la lista de días que cambian respecto a lo firmado. Lo firmado no se toca. */
function cambiosTxt(D){const C=D.cambia||{},L=D.cambios||[];
  return ["CAMBIA EL CALENDARIO FIRMADO"+(C.firmado_en?" EL "+cuando(C.firmado_en):"")+(C.codigo?" (código "+codTxt(C.codigo)+")":""),"Motivo: "+(D.motivo||"—")]
    .concat(L.length?L.map(x=>fTxt(x.fecha)+": "+x.antes+" → "+x.ahora):["No cambia ningún día (se vuelve a mandar igual)"]);}
function cardCambios(D){const C=D.cambia||{},L=D.cambios||[];
  return el("div",{class:"card cambios"},[el("div",{class:"hd"},el("h2",{text:"Qué cambia"})),el("div",{class:"bd"},[
    el("p",{class:"hint",style:"margin-top:0",text:"Respecto al calendario que firmaste"+(C.firmado_en?" el "+cuando(C.firmado_en):"")+(C.codigo?" (código "+codTxt(C.codigo)+")":"")+". Aquel se queda guardado tal cual."}),
    el("p",{style:"margin:0 0 8px"},["Motivo: ",el("b",{text:D.motivo||"—"})]),
    L.length?el("div",null,L.map(x=>el("div",{class:"linea"},[el("span",{style:"min-width:92px",text:fTxt(x.fecha)}),el("s",{class:"antes",text:x.antes}),el("span",{text:"→"}),el("b",{text:x.ahora})])))
      :el("div",{class:"empty",text:"No cambia ningún día: se vuelve a mandar igual."})])]);}
})();
