/* Excel con formato (30/11/2026) — lo usan todas las apps para que todos los Excel salgan iguales:
   título en azul y subtítulo, cabecera azul fija con filtros, filas rayadas, bordes suaves, anchos a medida,
   fechas de verdad (dd/mm/aaaa), números con separador de miles, euros con €, y preparado para imprimir
   (horizontal, una página de ancho, cabecera repetida y número de página).

   Por qué ExcelJS: SheetJS (la librería gratis con la que se montan los Excel) no guarda colores, bordes ni filas fijas
   (eso es de su versión de pago). ExcelJS es gratis (licencia MIT) y sí. Se carga solo al descargar un Excel.

   Cómo se usa (devuelve un ArrayBuffer, como XLSX.write(wb,{type:"array"})):
     await ExcelFormato.escribe(wbDeSheetJS, {titulo:"Informe de…", sub:"Del 01/11 al 30/11"})
     await ExcelFormato.libro([{nombre:"Hoja", filas:[{…},{…}]  ó  filas:[[cabecera…],[…]]}], {titulo, sub})
   Las hojas tipo tabla (primera fila = cabecera) salen con cabecera fija y filtro. Las hojas «de resumen»
   (título, pares «nombre: valor» y alguna tabla dentro) salen con los nombres en negrita y las tablas con cabecera azul.
   No se usa para las plantillas que se rellenan y se vuelven a subir: ahí la cabecera tiene que estar en la primera fila. */
(function(){
  if(window.ExcelFormato)return;
  const URLS=["https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.3.0/exceljs.min.js","https://cdn.jsdelivr.net/npm/exceljs@4.3.0/dist/exceljs.min.js"];
  let cargando=null;
  function carga(){if(window.ExcelJS)return Promise.resolve();if(cargando)return cargando;
    cargando=(async()=>{for(const u of URLS){try{await new Promise((ok,ko)=>{const s=document.createElement("script");s.src=u;s.onload=ok;s.onerror=ko;document.head.appendChild(s);});if(window.ExcelJS)return;}catch(e){}}
      cargando=null;throw new Error("No se pudo cargar el generador de Excel. Mira la conexión y vuelve a probar.");})();
    return cargando;}
  /* colores (los mismos que los PDF) */
  const AZ="FF1F4E79",AZ2="FFDCE6F1",LIN="FFD6DEE6",ZEB="FFF5F8FB",TXT="FF16212C",GRIS="FF5C6B7A",BLANCO="FFFFFFFF";
  const borde={top:{style:"thin",color:{argb:LIN}},left:{style:"thin",color:{argb:LIN}},bottom:{style:"thin",color:{argb:LIN}},right:{style:"thin",color:{argb:LIN}}};
  const relleno=c=>({type:"pattern",pattern:"solid",fgColor:{argb:c}});
  const ISO=/^\d{4}-\d{2}-\d{2}$/,ISOH=/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;
  const vacio=v=>v==null||v==="";
  const aFecha=s=>{const[y,m,d]=s.slice(0,10).split("-").map(Number);if(ISOH.test(s)){const t=new Date(s);if(!isNaN(t))return new Date(Date.UTC(t.getFullYear(),t.getMonth(),t.getDate(),t.getHours(),t.getMinutes()));}return new Date(Date.UTC(y,m-1,d));};
  const hoy=()=>{const d=new Date();return String(d.getDate()).padStart(2,"0")+"/"+String(d.getMonth()+1).padStart(2,"0")+"/"+d.getFullYear();};
  /* objetos → filas con cabecera */
  function aFilas(filas){if(!filas||!filas.length)return[["Sin datos"]];if(Array.isArray(filas[0]))return filas;
    const cab=[];filas.forEach(o=>Object.keys(o).forEach(k=>{if(cab.indexOf(k)<0)cab.push(k);}));return[cab].concat(filas.map(o=>cab.map(k=>o[k])));}
  /* hoja de SheetJS → filas (con los formatos de número que traiga, p. ej. «0%») */
  function deSheetJS(ws){const X=window.XLSX;if(!ws||!ws["!ref"])return{filas:[["Sin datos"]],z:{}};const R=X.utils.decode_range(ws["!ref"]),filas=[],z={};
    for(let r=R.s.r;r<=R.e.r;r++){const f=[];for(let c=R.s.c;c<=R.e.c;c++){const cel=ws[X.utils.encode_cell({r,c})];let v=cel?cel.v:null;
        if(cel&&cel.t==="d"&&v instanceof Date)v=new Date(Date.UTC(v.getFullYear(),v.getMonth(),v.getDate()));
        if(cel&&cel.z&&cel.z!=="General")z[(r-R.s.r)+","+(c-R.s.c)]=cel.z;f.push(v===undefined?null:v);}filas.push(f);}
    while(filas.length&&filas[filas.length-1].every(vacio))filas.pop();
    return{filas,z,cols:ws["!cols"]};}
  /* ¿es una cabecera de tabla? (2 o más textos seguidos y nada de números) */
  const esCab=f=>{const ll=f.filter(v=>!vacio(v));return ll.length>=2&&ll.every(v=>typeof v==="string"&&v.length<=80)&&!vacio(f[0]);};
  /* formato de una columna según su cabecera y sus valores */
  function formatoCol(cab,vals){const h=String(cab||"").toLowerCase();const nums=vals.filter(v=>typeof v==="number");
    if(!nums.length)return null;
    if(/€|euros|importe|precio|coste|valor/.test(h))return'#,##0.00 "€"';
    const ent=nums.every(n=>Number.isInteger(n));return ent?"#,##0":"#,##0.00";}
  function ancho(v){if(vacio(v))return 0;if(v instanceof Date)return 11;if(typeof v==="number")return Math.min(14,String(Math.round(v*100)/100).length+3);
    return Math.max(...String(v).split("\n").map(l=>l.length))+1;}
  /* pinta una tabla (cabecera + filas) a partir de la fila r0 de la hoja; devuelve la última fila usada */
  function pintaTabla(ws,r0,filas,c0,o){const cab=filas[0],nc=cab.length,datos=filas.slice(1);o=o||{};
    const h=ws.getRow(r0);cab.forEach((t,k)=>{const x=h.getCell(c0+k);x.value=vacio(t)?null:t;x.font={bold:true,size:10,color:{argb:BLANCO}};x.fill=relleno(AZ);
      x.alignment={horizontal:"center",vertical:"middle",wrapText:true};x.border={left:{style:"thin",color:{argb:"FF4F7CA6"}},right:{style:"thin",color:{argb:"FF4F7CA6"}}};});
    h.height=Math.max(20,Math.min(48,15*Math.ceil(Math.max(...cab.map(t=>String(t||"").length))/16)+6));
    /* fechas: columnas cuyos textos son todos fechas aaaa-mm-dd */
    const esFecha=cab.map((_,k)=>{const v=datos.map(f=>f[k]).filter(x=>!vacio(x));return v.length>0&&v.every(x=>x instanceof Date||(typeof x==="string"&&(ISO.test(x)||ISOH.test(x))));});
    const conHora=cab.map((_,k)=>datos.some(f=>typeof f[k]==="string"&&ISOH.test(f[k])));
    const fmt=cab.map((t,k)=>formatoCol(t,datos.map(f=>f[k])));
    datos.forEach((f,i)=>{const row=ws.getRow(r0+1+i);for(let k=0;k<nc;k++){let v=f[k];const x=row.getCell(c0+k);
        if(esFecha[k]&&typeof v==="string"&&v)v=aFecha(v);
        x.value=vacio(v)?null:v;x.font={size:10,color:{argb:TXT},bold:k===0&&o.primeraNegrita&&typeof v==="string"};x.border=borde;
        const zz=o.z&&o.z[(o.fz+1+i)+","+k];
        if(v instanceof Date)x.numFmt=conHora[k]?"dd/mm/yyyy hh:mm":"dd/mm/yyyy";else if(zz)x.numFmt=zz;else if(typeof v==="number"&&fmt[k])x.numFmt=fmt[k];
        x.alignment={vertical:"top",horizontal:v instanceof Date?"center":typeof v==="number"?"right":"left",wrapText:typeof v==="string"&&(v.length>60||v.indexOf("\n")>=0)};
        if(i%2)x.fill=relleno(ZEB);}});
    return{fin:r0+datos.length,esFecha};}
  /* una hoja completa */
  function hoja(wb,nombre,filas,o){o=o||{};const nom=String(nombre||"Hoja").replace(/[\[\]*?:\/\\]/g,"").slice(0,31)||"Hoja";
    const ws=wb.addWorksheet(nom,{properties:{defaultRowHeight:16},views:[{showGridLines:false}],
      pageSetup:{orientation:"landscape",paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:.4,right:.4,top:.5,bottom:.5,header:.3,footer:.3}},
      headerFooter:{oddFooter:"&L&8"+String(o.pie||o.titulo||nom).replace(/&/g,"&&")+"&R&8Página &P de &N"}});
    filas=filas.map(f=>f.slice());
    const nc=Math.max(1,...filas.map(f=>f.length));
    /* ¿la hoja ya trae su título? (primera fila con un solo texto) */
    let tit=o.titulo,sub=o.sub,ini=0;
    if(filas.length>1&&filas[0].filter(v=>!vacio(v)).length===1&&typeof filas[0][0]==="string"&&!esCab(filas[0])){
      tit=filas[0][0];ini=1;
      if(filas[1]&&filas[1].filter(v=>!vacio(v)).length===1&&typeof filas[1][0]==="string"&&!esCab(filas[1])&&filas[1][0].length<140){sub=filas[1][0];ini=2;}
      while(filas[ini]&&filas[ini].every(vacio))ini++;}
    const cuerpo=filas.slice(ini);
    const tabla=cuerpo.length>=1&&esCab(cuerpo[0])&&cuerpo.slice(1).every(f=>!f.every(vacio));/* una sola tabla, sin huecos */
    const usaCols=tabla?cuerpo[0].length:nc;
    let r=1;
    if(tit){ws.mergeCells(1,1,1,Math.max(usaCols,2));const t=ws.getCell(1,1);t.value=tit;t.font={bold:true,size:15,color:{argb:BLANCO}};t.fill=relleno(AZ);t.alignment={vertical:"middle",indent:1};ws.getRow(1).height=30;
      for(let c=2;c<=Math.max(usaCols,2);c++)ws.getCell(1,c).fill=relleno(AZ);
      ws.mergeCells(2,1,2,Math.max(usaCols,2));const s=ws.getCell(2,1);s.value=(sub?sub+"  ·  ":"")+"Generado el "+hoy();s.font={italic:true,size:9,color:{argb:GRIS}};s.alignment={vertical:"middle",indent:1};ws.getRow(2).height=18;
      r=4;}
    const anchos=new Array(nc).fill(8);
    const mide=(f,esC)=>f.forEach((v,k)=>{const a=esC?Math.min(18,String(v||"").length+2):ancho(v);if(a>anchos[k])anchos[k]=a;});
    if(tabla){const fz=ini;const{fin}=pintaTabla(ws,r,cuerpo,1,{z:o.z,fz,primeraNegrita:true});mide(cuerpo[0],true);cuerpo.slice(1).forEach(f=>mide(f));
      ws.views=[{state:"frozen",xSplit:cuerpo[0].length>4?1:0,ySplit:r,activeCell:"A"+(r+1),showGridLines:false}];
      if(fin>r)ws.autoFilter={from:{row:r,column:1},to:{row:fin,column:cuerpo[0].length}};
      ws.pageSetup.printTitlesRow=r+":"+r;}
    else{/* hoja de resumen: pares «nombre: valor», títulos de apartado y tablas dentro */
      let i=0;while(i<cuerpo.length){const f=cuerpo[i];
        if(f.every(vacio)){r++;i++;continue;}
        const ll=f.filter(v=>!vacio(v));
        if(esCab(f)&&ll.length>=3&&cuerpo[i+1]&&!cuerpo[i+1].every(vacio)){/* tabla dentro de la hoja */
          let j=i+1;while(j<cuerpo.length&&!cuerpo[j].every(vacio))j++;const T=cuerpo.slice(i,j);
          const{fin}=pintaTabla(ws,r,T,1,{z:o.z,fz:ini+i,primeraNegrita:true});mide(T[0],true);T.slice(1).forEach(x=>mide(x));r=fin+1;i=j;continue;}
        if(ll.length===1&&typeof f[0]==="string"&&vacio(f[1])){/* título de apartado o texto suelto */
          const x=ws.getCell(r,1);x.value=f[0];const largo=f[0].length>60;
          x.font=largo?{size:10,color:{argb:TXT}}:{bold:true,size:12,color:{argb:AZ}};x.alignment={wrapText:largo,vertical:"top"};
          if(!largo){x.border={bottom:{style:"thin",color:{argb:AZ}}};}
          if(largo){ws.mergeCells(r,1,r,Math.max(nc,2));ws.getRow(r).height=Math.min(120,15*Math.ceil(f[0].length/110));}
          r++;i++;continue;}
        /* par «nombre: valor» (o fila corta) */
        const fc=f.slice();while(fc.length>1&&vacio(fc[fc.length-1]))fc.pop();
        fc.forEach((v,k)=>{const x=ws.getCell(r,1+k);let vv=v;if(typeof vv==="string"&&ISO.test(vv))vv=aFecha(vv);x.value=vacio(vv)?null:vv;
          if(k===0){x.font={bold:true,size:10,color:{argb:AZ}};x.fill=relleno(AZ2);x.alignment={vertical:"top",wrapText:true,indent:1};}
          else{x.font={size:10,color:{argb:TXT}};x.alignment={vertical:"top",wrapText:typeof vv==="string"&&vv.length>50,horizontal:typeof vv==="number"?"right":"left"};
            const zz=o.z&&o.z[(ini+i)+","+k];if(vv instanceof Date)x.numFmt="dd/mm/yyyy";else if(zz)x.numFmt=zz;else if(typeof vv==="number"&&!Number.isInteger(vv))x.numFmt="#,##0.00";}
          x.border=borde;});
        mide(f);r++;i++;}}
    /* anchos: los que traiga la hoja si son mayores, con un tope */
    ws.columns=anchos.map((a,k)=>{const w0=o.cols&&o.cols[k]&&o.cols[k].wch||0;return{width:Math.max(8,Math.min(60,Math.max(a,w0)))};});
    return ws;}
  async function nuevoLibro(){await carga();const wb=new window.ExcelJS.Workbook();wb.creator="Apps MAPRI / CIE";wb.created=new Date();return wb;}
  /* hojas = [{nombre, filas (objetos o filas con cabecera), titulo?, sub?}] */
  async function libro(hojas,o){o=o||{};const wb=await nuevoLibro();
    hojas.forEach(h=>hoja(wb,h.nombre,aFilas(h.filas),{titulo:h.titulo===undefined?o.titulo:h.titulo,sub:h.sub===undefined?o.sub:h.sub,pie:o.titulo,z:h.z,cols:h.cols}));
    return await wb.xlsx.writeBuffer();}
  /* libro hecho con SheetJS → el mismo libro con formato */
  async function escribe(wbX,o){o=o||{};const wb=await nuevoLibro();
    wbX.SheetNames.forEach(n=>{const d=deSheetJS(wbX.Sheets[n]);hoja(wb,n,d.filas,{titulo:o.titulo,sub:o.sub,pie:o.titulo,z:d.z,cols:d.cols});});
    return await wb.xlsx.writeBuffer();}
  /* descarga directa (para donde antes se usaba XLSX.writeFile) */
  async function guarda(wbX,nombre,o){const buf=await escribe(wbX,o);
    try{if(window.claude&&claude.use){const dl=await claude.use("downloads");if(dl){await dl.save({filename:nombre,data:buf});return;}}}catch(e){if(e&&e.code==="declined")return;}
    const u=URL.createObjectURL(new Blob([buf],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"})),a=document.createElement("a");
    a.href=u;a.download=nombre;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(u);a.remove();},2000);}
  /* Retoca un libro que ya está hecho con ExcelJS (cierre de mes y año de Coladas): mismos colores sin cambiar nada de sitio.
     Cabeceras grises centradas → azules; filas de total grises → azul claro; bordes suaves; título de la fila 1 en banda azul.
     Los colores con significado (verde «cuadra», rojo «no cuadra», externo) se quedan como están. */
  function retoca(wb,o){o=o||{};const GR="FFE7E6E6";
    wb.eachSheet(ws=>{
      ws.views=(ws.views&&ws.views.length?ws.views:[{}]).map(v=>Object.assign({},v,{showGridLines:false}));
      ws.pageSetup=Object.assign({},ws.pageSetup,{orientation:"landscape",paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0});
      ws.headerFooter={oddFooter:"&L&8"+String(o.titulo||ws.name).replace(/&/g,"&&")+"&R&8Página &P de &N"};
      const nc=Math.max(2,ws.columnCount||1);
      ws.eachRow((row)=>row.eachCell(c=>{const f=c.fill&&c.fill.fgColor&&c.fill.fgColor.argb;
        if(c.border){const b={};["top","left","bottom","right"].forEach(s=>{if(c.border[s])b[s]=Object.assign({},c.border[s],{color:{argb:LIN}});});c.border=b;}
        if(f===GR){if(c.alignment&&c.alignment.horizontal==="center"){c.fill=relleno(AZ);c.font=Object.assign({},c.font||{},{bold:true,color:{argb:BLANCO}});
            c.border={left:{style:"thin",color:{argb:"FF4F7CA6"}},right:{style:"thin",color:{argb:"FF4F7CA6"}},top:{style:"thin",color:{argb:"FF4F7CA6"}},bottom:{style:"thin",color:{argb:"FF4F7CA6"}}};}
          else{c.fill=relleno(AZ2);c.font=Object.assign({},c.font||{},{bold:true,color:{argb:TXT}});}}
        else if(c.font&&c.font.bold&&(c.font.size||11)>=12&&!f&&row.number>1)c.font=Object.assign({},c.font,{color:{argb:AZ}});/* títulos de apartado */
      }));
      /* título (fila 1 con un solo texto en negrita) y subtítulo (fila 2 con un solo texto) */
      const r1=ws.getRow(1),v1=(r1.values||[]).filter(v=>v!=null&&v!=="");const a1=ws.getCell(1,1);
      if(v1.length===1&&typeof a1.value==="string"&&a1.font&&a1.font.bold){try{ws.mergeCells(1,1,1,nc);}catch(e){}
        a1.font={bold:true,size:15,color:{argb:BLANCO}};a1.fill=relleno(AZ);a1.alignment={vertical:"middle",indent:1};r1.height=30;
        const r2=ws.getRow(2),v2=(r2.values||[]).filter(v=>v!=null&&v!=="");const a2=ws.getCell(2,1);
        if(v2.length===1&&typeof a2.value==="string"&&!a2.fill){a2.font={italic:true,size:9,color:{argb:GRIS}};}}
    });
    return wb;}
  window.ExcelFormato={carga,libro,escribe,guarda,retoca};
})();
