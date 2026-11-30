/* ---------- Informe mensual para el jefe (30/11/2026) ----------
   Por cada persona: días trabajados; horas de su jornada, por sustitución, extra y fuera de presupuesto; ausencias
   (baja, vacaciones, permiso, formación…) con su nota; a quién cubrió y quién le cubrió; y su mes día a día.
   Usa los mismos cálculos que el Excel de horas del mes (datosMes), para que los números sean los mismos.
   PDF para leer y Excel con el detalle. Solo el jefe (sust_rango es solo del jefe). */
const DSEM_C=["dom","lun","mar","mié","jue","vie","sáb"];
const fDiaC=f=>DSEM_C[new Date(f+"T12:00:00").getDay()]+" "+fDM(f);
const mesNom=ym=>{const[y,m]=ym.split("-").map(Number);return new Date(y,m-1,15).toLocaleDateString("es-ES",{month:"long",year:"numeric"});};
const faltaNom=k=>({baja:"Baja",vacaciones:"Vacaciones",permiso:"Permiso",formacion:"Formación",compensa:"Compensa horas de la bolsa",otro:"Otra falta"})[k]||k;
const motNom=m=>m==="Otro"?"Otra falta":(m||"Falta");/* el motivo «Otro» de «Faltas y sustituciones» */
const tr_=s=>String(s||"").trim();
const r2=n=>Math.round((+n||0)*100)/100;
const hTxt=n=>dec(r2(n))+" h";
const plural=(n,a,b)=>n+" "+(n===1?a:b);
function jornadaTxt(w){const c=w.horas_contrato!=null&&w.horas_contrato!==""?+w.horas_contrato:null;
  return(w.jornada==="completa"?"Jornada completa":w.jornada==="parcial"?"Jornada parcial":"Jornada sin poner")+(c!=null?" ("+c+" h a la semana)":"");}

async function datosInformeMes(mes,pr){
  pr&&pr("Calculando las horas…",10);
  const D=await datosMes(mes);
  pr&&pr("Leyendo los trabajos hechos…",30);
  /* trabajos hechos por persona y día (para que se vea que trabajó). Si no se pueden leer, el informe sale igual */
  const TR={};try{const O=await rpc("ots_rango",{p_tok:S.tok,p_desde:D.ini,p_hasta:D.lim});await prepGestInf();
    O.filter(o=>o.estado==="hecha"&&!o.no_se_hace).forEach(o=>quienDe(o).forEach(n=>{const k=o.fecha+"|"+n;TR[k]=(TR[k]||0)+1;}));}catch(e){}
  const dias=[];for(let f=D.ini;f<=D.lim;f=D.addDia(f,1))dias.push(f);
  const gente=D.W.filter(w=>w.activo&&w.rol!=="admin"&&w.jornada!=="externo").sort((a,b)=>a.nombre.localeCompare(b.nombre,"es"));
  const P=[],sinAct=[];
  gente.forEach(w=>{
    const L=dias.map(f=>{const d=D.dd(w,f),x=d.x;
      const fsA=faltaSust(D.SU,w.id,f);/* falta en «Faltas y sustituciones» ese día (aunque también esté en «Horas del día») */
      const fs=d.fa?fsA:null;
      /* reparto de las horas del día: extra pagada, por sustitución, de su jornada (hasta su horario) y otras de más */
      const esp=d.esF?0:d.esp,em=Math.min(d.em,d.h),sj=Math.min(d.sj,Math.max(0,d.h-em)),jor=Math.min(esp,Math.max(0,d.h-em-sj)),mas=Math.max(0,d.h-em-sj-jor);
      const hor=(w.horario||{})[diaClave(f)]||[];
      const tr=TR[f+"|"+w.nombre]||0;
      let txt,tipo,nota="",cubre="",lecubre="";
      if(d.fa){tipo="falta";const hd=x&&x.falta;/* apuntada en «Horas del día»: manda esa (es la que cuenta para la bolsa) */
        const mot=hd?faltaNom(d.fa):motNom(fs.mot);nota=[tr_(fs&&fs.nota),tr_(hd&&x.nota)].filter(Boolean).join(" · ");lecubre=fs&&fs.sust||"";
        txt=(d.fa==="compensa"?"No viene: compensa horas de la bolsa":mot)+(nota?": "+nota:"")+(fs?(lecubre?" · le cubre "+lecubre:" · nadie le cubre"):"")
          +(hd&&fs&&FALTA_MOT[fs.mot]!==d.fa?" (ojo: en «Faltas y sustituciones» pone "+fs.mot.toLowerCase()+")":"");}
      else if(d.h>0){const cu=d.su&&d.su.h>0;/* cubre solo si la persona que falta tenía que trabajar ese día */tipo=cu?"cubre":"trabaja";const p=[];
        if(cu){cubre=d.su.aus;p.push("Cubre a "+d.su.aus+" ("+motNom(d.su.mot).toLowerCase()+(tr_(d.su.nota)?": "+tr_(d.su.nota):"")+")");}
        else p.push(d.esF?"Trabaja en festivo":hor.length?"Su jornada ("+horTxt(hor)+")":"Trabaja (no tenía horario ese día)");
        if(sj>0)p.push(hTxt(sj)+" de más por la sustitución");
        if(mas>0)p.push(hTxt(mas)+" de más sobre su horario");
        if(em>0)p.push(hTxt(em)+" extra pagada");
        if(d.fu>0)p.push(hTxt(d.fu)+" fuera de presupuesto");
        if(x&&x.trabajadas!=null&&d.def>0&&r2(x.trabajadas)!==r2(d.def))p.push("horas apuntadas a mano (por horario serían "+hTxt(d.def)+")");
        if(tr_(x&&x.nota))p.push("motivo: "+tr_(x.nota));
        txt=p.join(" · ");}
      else{tipo="libra";txt=d.esF?(hor.length?"Festivo":"Festivo (libra)"):hor.length?(x&&x.trabajadas!=null?"No trabajó: 0 h apuntadas, sin falta":"No trabajó"):"Libra";if(tr_(x&&x.nota))txt+=" · "+tr_(x.nota);}
      return{f,d,fs,fsA,tipo,txt,nota,cubre,lecubre,h:d.h,jor,sj,em,mas,fu:Math.min(d.fu,d.h),tr,hor,esp,esF:d.esF,dow:d.dow};});
    const T={dias:0,h:0,jor:0,sj:0,em:0,mas:0,ew:0,sa:0,fes:0,fu:0,tr:0,prev:0,cubD:0,cubH:0,cubA:{},fal:{},falLab:{}};
    L.forEach(r=>{T.prev+=r.esp;T.tr+=r.tr;
      if(r.h>0){T.dias++;T.h+=r.h;T.jor+=r.jor;T.sj+=r.sj;T.em+=r.em;T.mas+=r.mas;T.fu+=r.fu;if(r.em>0){if(r.esF||r.dow===0)T.fes+=r.em;else if(r.dow===6)T.sa+=r.em;else T.ew+=r.em;}}
      if(r.cubre){T.cubD++;T.cubH+=r.h;const k=r.cubre+" ("+motNom(r.d.su.mot).toLowerCase()+")";T.cubA[k]=(T.cubA[k]||0)+1;}
      if(r.tipo==="falta"){const k=r.d.fa;T.fal[k]=(T.fal[k]||0)+1;if(r.esp>0)T.falLab[k]=(T.falLab[k]||0)+1;}});
    if(!T.prev&&!T.h&&!Object.keys(T.fal).length){sinAct.push(w.nombre);return;}
    P.push({w,L,T,B:D.B[w.id]||null});});
  /* ausencias: las de «Faltas y sustituciones» (con su nota y quién cubrió) y las apuntadas solo en «Horas del día» */
  pr&&pr("Juntando las ausencias…",45);
  const A=[],WN={};D.W.forEach(w=>WN[w.id]=w);
  D.SU.filter(s=>s.motivo!=="Horas extra"&&s.hasta>=D.ini&&s.desde<=D.lim).forEach(s=>{
    const de=s.desde<D.ini?D.ini:s.desde,ha=s.hasta>D.lim?D.lim:s.hasta;const wa=WN[s.ausente];let nat=0,lab=0;
    for(let f=de;f<=ha;f=D.addDia(f,1)){nat++;if(wa&&!D.FES.has(f)&&horasTramos((wa.horario||{})[diaClave(f)]||[])>0)lab++;}
    let hc=0,sjc=0,dc=0;const ws=s.sustituto&&WN[s.sustituto];
    if(ws)for(let f=de;f<=ha;f=D.addDia(f,1)){const d=D.dd(ws,f);if(d.su&&d.su.sid===s.id&&d.su.h>0&&d.h>0){dc++;hc+=d.h;sjc+=Math.min(d.sj,d.h);}}
    A.push({nombre:s.ausente_n||(wa&&wa.nombre)||"?",mot:motNom(s.motivo),de,ha,nat,lab,nota:tr_(s.nota),cub:s.sustituto_n||"",dc,hc,sjc,de_d:"Faltas y sustituciones",
      corta:s.desde<D.ini||s.hasta>D.lim?"del "+fDM(s.desde)+" al "+fDM(s.hasta):""});});
  P.forEach(p=>{let g=null;const cierra=()=>{if(g){A.push(g);g=null;}};
    p.L.forEach(r=>{const x=r.d.x;
      if(r.tipo==="falta"&&!r.fsA&&x&&x.falta){const mot=faltaNom(x.falta);
        if(g&&g.k===x.falta&&D.addDia(g.ha,1)===r.f){g.ha=r.f;g.nat++;if(r.esp>0)g.lab++;if(tr_(x.nota)&&g.notas.indexOf(tr_(x.nota))<0){g.notas.push(tr_(x.nota));g.nota=g.notas.join(" · ");}}
        else{cierra();g={k:x.falta,nombre:p.w.nombre,mot,de:r.f,ha:r.f,nat:1,lab:r.esp>0?1:0,notas:tr_(x.nota)?[tr_(x.nota)]:[],nota:tr_(x.nota),cub:"",dc:0,hc:0,sjc:0,de_d:"Horas del día",corta:""};}}
      else cierra();});cierra();});
  A.sort((a,b)=>a.de.localeCompare(b.de)||a.nombre.localeCompare(b.nombre,"es"));
  return{D,dias,P,A,sinAct,ym:D.ym,ini:D.ini,fin:D.fin,lim:D.lim};}

/* frases para que se entienda sin mirar las tablas */
function frasesPersona(p,I){const T=p.T,F=[];
  F.push("Trabajó "+plural(T.dias,"día","días")+" y "+hTxt(T.h)+": "+hTxt(T.jor)+" de su jornada"+(T.sj?", "+hTxt(T.sj)+" de más por sustituir a otra persona":"")+(T.em?", "+hTxt(T.em)+" extra pagadas":"")+(T.mas?", "+hTxt(T.mas)+" de más sobre su horario":"")+"."+(T.fu?" De esas horas, "+hTxt(T.fu)+" son fuera de presupuesto.":""));
  const ca=Object.keys(T.cubA);if(ca.length)F.push("Cubrió a otra persona "+plural(T.cubD,"día","días")+" ("+hTxt(T.cubH)+" trabajadas esos días): "+ca.map(k=>k+", "+plural(T.cubA[k],"día","días")).join("; ")+".");
  const mis=I.A.filter(a=>a.nombre===p.w.nombre);
  if(mis.length)F.push("Ausencias: "+mis.map(a=>a.mot.toLowerCase()+" "+(a.de===a.ha?"el "+fDM(a.de):"del "+fDM(a.de)+" al "+fDM(a.ha))+(a.nota?" ("+a.nota+")":"")+(a.cub?", le cubrió "+a.cub:a.de_d==="Faltas y sustituciones"?", nadie le cubrió":"")).join("; ")+".");
  else F.push("No tuvo ninguna ausencia.");
  if(p.B)F.push("Bolsa de horas: empezó el mes con "+hTxt(p.B.ini)+", "+(p.B.dl>=0?"suma ":"resta ")+hTxt(Math.abs(p.B.dl))+" y queda en "+hTxt(p.B.fin)+" (se cierra cada domingo).");
  return F;}

async function pdfMes(I,pr){await libPDF();const{jsPDF}=window.jspdf;const doc=new jsPDF({unit:"mm",format:"a4"});const W=210,M=12;let y=0;
  const AZ=[31,78,121],GR=[92,107,122],NAR=[253,236,214],CEL=[221,236,250],GRC=[150,160,170];
  const sub="CIE Inyectametal  ·  "+mesNom(I.ym)+"  ·  del "+fDMA(I.ini)+" al "+fDMA(I.lim)+(I.lim<I.fin?" (mes en curso: datos hasta hoy)":"");
  const cab=(t,s)=>{doc.setFillColor(...AZ);doc.rect(0,0,W,24,"F");doc.setTextColor(255);doc.setFont("helvetica","bold");doc.setFontSize(16);doc.text(pdfTxt(t),M,11);
    doc.setFont("helvetica","normal");doc.setFontSize(10);doc.text(pdfTxt(s||sub),M,18);doc.setTextColor(0);y=32;};
  const nueva=n=>{if(y>n){doc.addPage();y=16;}};
  const titulo=t=>{nueva(255);doc.setFont("helvetica","bold");doc.setFontSize(12);doc.setTextColor(...AZ);doc.text(pdfTxt(t),M,y);doc.setDrawColor(...AZ);doc.line(M,y+1.5,W-M,y+1.5);doc.setTextColor(0);y+=6;};
  const parrafo=(t,o)=>{o=o||{};doc.setFont("helvetica",o.b?"bold":"normal");doc.setFontSize(o.fs||9.5);doc.setTextColor(...(o.c||[22,33,44]));
    const L=doc.splitTextToSize(pdfTxt(t),W-2*M-(o.ind||0));L.forEach(l=>{nueva(282);doc.text(l,M+(o.ind||0),y);y+=(o.fs||9.5)*0.45;});y+=o.sp==null?1.5:o.sp;doc.setTextColor(0);};
  const punto=t=>{nueva(278);doc.setFillColor(...AZ);doc.circle(M+1.3,y-1.1,0.8,"F");parrafo(t,{ind:4});};
  const tabla=(head,body,opt)=>{doc.autoTable(Object.assign({startY:y,head:[head],body:body.map(r=>r.map(pdfTxt)),margin:{left:M,right:M,top:16},styles:{fontSize:8,cellPadding:1.4,overflow:"linebreak",valign:"middle"},
    headStyles:{fillColor:AZ,textColor:255,fontStyle:"bold",fontSize:7.5},alternateRowStyles:{fillColor:[245,248,251]}},opt||{}));y=doc.lastAutoTable.finalY+7;};
  const kpis=(K,cols)=>{const bw=(W-2*M-(cols-1)*3)/cols;K.forEach((k,i)=>{const cx=M+(i%cols)*(bw+3),cy=y+Math.floor(i/cols)*18;doc.setFillColor(238,242,246);doc.roundedRect(cx,cy,bw,15,2,2,"F");
    doc.setFont("helvetica","bold");doc.setFontSize(13);doc.setTextColor(22,33,44);doc.text(pdfTxt(k[1]),cx+bw/2,cy+7,{align:"center"});
    doc.setFont("helvetica","normal");doc.setFontSize(7.2);doc.setTextColor(...GR);doc.text(pdfTxt(k[0]),cx+bw/2,cy+12,{align:"center"});});doc.setTextColor(0);y+=Math.ceil(K.length/cols)*18+4;};
  const S0={dias:0,h:0,jor:0,sj:0,em:0,mas:0,fu:0};I.P.forEach(p=>Object.keys(S0).forEach(k=>S0[k]+=p.T[k]));
  const dAus=I.A.reduce((t,a)=>t+a.nat,0);
  /* 1. Resumen */
  cab("Informe mensual de limpieza: horas y ausencias");
  kpis([["Personas",String(I.P.length)],["Días trabajados",String(S0.dias)],["Horas trabajadas",hTxt(S0.h)],["De su jornada",hTxt(S0.jor)],
    ["Por sustitución",hTxt(S0.sj)],["Extra pagadas",hTxt(S0.em)],["Fuera de presupuesto",hTxt(S0.fu)],["Días de ausencia",String(dAus)]],4);
  parrafo("Horas trabajadas = de su jornada + por sustitución + extra pagadas + otras de más. Las de fuera de presupuesto ya están dentro de las trabajadas.",{fs:8,c:GR,sp:3});
  titulo("Lo más importante del mes");
  const cubs=I.A.filter(a=>a.cub);
  cubs.forEach(a=>punto(a.cub+" cubrió a "+a.nombre+" "+(a.de===a.ha?"el "+fDiaC(a.de):"del "+fDiaC(a.de)+" al "+fDiaC(a.ha))+" por "+a.mot.toLowerCase()+(a.nota?" ("+a.nota+")":"")+": "+plural(a.dc,"día trabajado","días trabajados")+", "+hTxt(a.hc)+(a.sjc?", de ellas "+hTxt(a.sjc)+" de más por la sustitución":"")+"."));
  I.A.filter(a=>!a.cub).forEach(a=>punto(a.nombre+": "+a.mot.toLowerCase()+" "+(a.de===a.ha?"el "+fDiaC(a.de):"del "+fDiaC(a.de)+" al "+fDiaC(a.ha))+(a.nota?" ("+a.nota+")":"")+". "+(a.de_d==="Faltas y sustituciones"?"Nadie le cubrió.":"Apuntado en las horas del día.")));
  if(!I.A.length)punto("Nadie ha faltado este mes.");
  I.P.filter(p=>p.T.fu>0).forEach(p=>punto(p.w.nombre+" hizo "+hTxt(p.T.fu)+" fuera de presupuesto (el motivo de cada día está en su página)."));
  I.P.filter(p=>p.T.em>0).forEach(p=>punto(p.w.nombre+" hizo "+hTxt(p.T.em)+" extra pagadas"+((q=>q.length?" ("+q.join(", ")+")":"")([p.T.ew?hTxt(p.T.ew)+" entre semana":"",p.T.sa?hTxt(p.T.sa)+" en sábado":"",p.T.fes?hTxt(p.T.fes)+" en domingo o festivo":""].filter(Boolean)))+"."));
  y+=2;titulo("Resumen por persona");
  const ausTxt=p=>Object.keys(p.T.fal).map(k=>p.T.fal[k]+" "+faltaNom(k).toLowerCase()).join(", ")||"—";
  const o=n=>n?hTxt(n):"—";
  tabla(["Persona","Jornada","Días trab.","Horas trab.","De su jornada","Por sustitución","Extra pagadas","Otras de más","Fuera de presup.","Días de ausencia","Bolsa al cierre"],
    I.P.map(p=>[p.w.nombre,p.w.jornada==="completa"?"Completa":p.w.jornada==="parcial"?"Parcial":"—",p.T.dias,hTxt(p.T.h),o(p.T.jor),o(p.T.sj),o(p.T.em),o(p.T.mas),o(p.T.fu),ausTxt(p),p.B?hTxt(p.B.fin):"—"])
      .concat([["Total","",S0.dias,hTxt(S0.h),hTxt(S0.jor),hTxt(S0.sj),hTxt(S0.em),hTxt(S0.mas),hTxt(S0.fu),dAus+" días",""]]),
    {styles:{fontSize:7.4,cellPadding:1.2,overflow:"linebreak",valign:"middle"},columnStyles:{0:{cellWidth:30,fontStyle:"bold"},9:{cellWidth:24}},didParseCell:c=>{if(c.section==="body"&&c.row.index===I.P.length){c.cell.styles.fontStyle="bold";c.cell.styles.fillColor=[226,234,242];}}});
  if(I.sinAct.length)parrafo("Sin horario ni horas este mes (no salen en el informe): "+I.sinAct.join(", ")+".",{fs:8,c:GR});
  /* 2. Ausencias */
  doc.addPage();y=16;titulo("Ausencias y quién cubrió");
  if(I.A.length)tabla(["Quién faltó","Motivo","Días","Cuántos días","Nota","Le cubrió","Horas de quien cubrió"],
    I.A.map(a=>[a.nombre,a.mot,(a.de===a.ha?fDiaC(a.de):fDiaC(a.de)+" al "+fDiaC(a.ha))+(a.corta?" (la falta va "+a.corta+")":""),a.nat+(a.nat!==a.lab?" ("+a.lab+" laborables)":""),a.nota||"—",a.cub||(a.de_d==="Faltas y sustituciones"?"Nadie":"—"),a.cub?hTxt(a.hc)+" en "+plural(a.dc,"día","días")+(a.sjc?"; "+hTxt(a.sjc)+" de más por sustitución":""):"—"]),
    {columnStyles:{0:{cellWidth:30,fontStyle:"bold"},2:{cellWidth:30},4:{cellWidth:38},6:{cellWidth:34}}});
  else parrafo("Nadie ha faltado este mes.");
  /* 3. Cómo leer */
  titulo("Cómo leer este informe");
  [["Días trabajados","días en que la persona tiene horas trabajadas (más de 0 h)."],
   ["Horas trabajadas","lo que trabajó cada día. Si no se apuntó nada, cuentan las horas de su horario; si se apuntaron a mano en «Horas del día», cuentan esas."],
   ["De su jornada","las horas de su horario normal."],
   ["Por sustitución","cuando cubre a alguien que falta y la jornada de esa persona es más larga que la suya: las horas de más que hace por cubrirle. Están justificadas por la ausencia."],
   ["Extra pagadas","horas que se pagan como extra (apuntadas a mano), separadas en entre semana, sábado y domingo o festivo en el Excel."],
   ["Otras de más","horas trabajadas por encima de su horario que no son ni sustitución ni extra pagada (por ejemplo, un día que se quedó más o trabajó en festivo). En jornada completa van a la bolsa de horas."],
   ["Fuera de presupuesto","de las horas trabajadas, las que no paga el servicio. Ya están dentro de las horas trabajadas, no se suman aparte. Cada día lleva su motivo."],
   ["Ausencias","baja, vacaciones, permiso, formación u otra falta. «Cuántos días» son días naturales del mes; entre paréntesis, los que tenía que trabajar según su horario."],
   ["Le cubrió","quién hizo su trabajo esos días. «Horas de quien cubrió» son las que trabajó esa persona mientras cubría, y de ellas las de más por la sustitución."],
   ["Bolsa de horas","solo jornada completa. Cada semana (de lunes a domingo) lo trabajado se compara con sus horas de contrato: lo que sobra se guarda y lo que falta se resta. La baja, las vacaciones, los permisos, la formación y los festivos no restan; «otra falta» y «compensa horas» sí. Una semana cuenta en el mes de su domingo."],
   ["Día a día","una página por persona con cada día del mes: en azul los días que cubre a otra persona, en naranja sus ausencias y en gris los días que libra."]]
   .forEach(([a,b])=>{nueva(276);doc.setFont("helvetica","bold");doc.setFontSize(9);doc.text(pdfTxt(a),M,y);doc.setFont("helvetica","normal");
     const L=doc.splitTextToSize(pdfTxt(b),W-2*M-40);doc.text(L,M+40,y);y+=Math.max(1,L.length)*4.1+1.6;});
  /* 4. Una página por persona */
  let n=0;for(const p of I.P){n++;pr&&pr("Página de "+p.w.nombre+"…",50+45*n/I.P.length);doc.addPage();
    cab(p.w.nombre,jornadaTxt(p.w)+([p.w.turno_semana,p.w.turno_finde].filter(Boolean).length?"  ·  Turno: "+[p.w.turno_semana,p.w.turno_finde].filter(Boolean).join(" y "):"")+"  ·  "+mesNom(I.ym));
    const ausD=Object.values(p.T.fal).reduce((t,v)=>t+v,0);
    kpis([["Días trabajados",String(p.T.dias)],["Horas trabajadas",hTxt(p.T.h)],["Por sustitución",hTxt(p.T.sj)],["Días cubriendo a otros",String(p.T.cubD)],["Días de ausencia",String(ausD)],["Bolsa al cierre",p.B?hTxt(p.B.fin):"—"]],6);
    frasesPersona(p,I).forEach(punto);y+=1;
    const fila=r=>[fDiaC(r.f),r.txt,o(r.h),o(r.jor),o(r.sj),o(r.em),o(r.mas),o(r.fu),r.tr||"—"];
    tabla(["Día","Lo que pasó","Horas trab.","Su jornada","Sustitu- ción","Extra pagada","Otras de más","Fuera presup.","Trabajos hechos"],p.L.map(fila).concat([["Total","",hTxt(p.T.h),hTxt(p.T.jor),hTxt(p.T.sj),hTxt(p.T.em),hTxt(p.T.mas),hTxt(p.T.fu),String(p.T.tr)]]),
      {styles:{fontSize:7.2,cellPadding:1,overflow:"linebreak",valign:"middle"},headStyles:{fillColor:AZ,textColor:255,fontStyle:"bold",fontSize:6.8},alternateRowStyles:{},
       columnStyles:{0:{cellWidth:16},1:{cellWidth:"auto"},2:{cellWidth:12,halign:"right"},3:{cellWidth:12,halign:"right"},4:{cellWidth:13,halign:"right"},5:{cellWidth:12,halign:"right"},6:{cellWidth:12,halign:"right"},7:{cellWidth:13,halign:"right"},8:{cellWidth:13,halign:"center"}},
       didParseCell:c=>{if(c.section!=="body")return;const r=p.L[c.row.index];
         if(!r){c.cell.styles.fontStyle="bold";c.cell.styles.fillColor=[226,234,242];return;}
         if(r.tipo==="falta")c.cell.styles.fillColor=NAR;else if(r.tipo==="cubre")c.cell.styles.fillColor=CEL;else if(r.tipo==="libra")c.cell.styles.textColor=GRC;}});}
  const np=doc.getNumberOfPages();for(let i=1;i<=np;i++){doc.setPage(i);doc.setFontSize(7.5);doc.setTextColor(...GR);doc.text(pdfTxt("Generado el "+fDMA(hoyISO())+" por "+S.yo.nombre+" · App Limpieza CIE"),M,292);doc.text("Página "+i+" de "+np,W-M,292,{align:"right"});}
  return doc.output("blob");}

/* Excel con formato (30/11/2026). SheetJS gratis no guarda colores ni bordes: para este informe se usa ExcelJS
   (gratis, licencia MIT), que sí. Se carga solo al descargar el informe. */
const libExcelJS=()=>cargaLib(["https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.3.0/exceljs.min.js","https://cdn.jsdelivr.net/npm/exceljs@4.3.0/dist/exceljs.min.js"],()=>!!window.ExcelJS,"el Excel");
async function xlsxMes(I){await libExcelJS();const wb=new ExcelJS.Workbook();wb.creator=S.yo.nombre;wb.created=new Date();
  const AZ="FF1F4E79",AZ2="FFDCE6F1",LIN="FFD6DEE6",ZEB="FFF5F8FB",NAR="FFFDECD6",CEL="FFDDECFA",GRIS="FF8A96A3",TXT="FF16212C";
  const H='#,##0.0;-#,##0.0;"–"',HB='#,##0.0;[Red]-#,##0.0;"–"',N='0;-0;"–"';
  const fecha=f=>{const[y,m,d]=f.split("-").map(Number);return new Date(Date.UTC(y,m-1,d));};
  const sub="CIE Inyectametal  ·  "+mesNom(I.ym)+"  ·  del "+fDMA(I.ini)+" al "+fDMA(I.lim)+(I.lim<I.fin?" (mes en curso: datos hasta hoy)":"")+"  ·  generado el "+fDMA(hoyISO())+" por "+S.yo.nombre;
  const borde={top:{style:"thin",color:{argb:LIN}},left:{style:"thin",color:{argb:LIN}},bottom:{style:"thin",color:{argb:LIN}},right:{style:"thin",color:{argb:LIN}}};
  /* hoja con título, subtítulo, (bandas de grupo), cabecera fija y filtro. cols: [{t:título, w:ancho, f:formato, al:alineación}] */
  const hoja=(nom,titulo,cols,filas,o)=>{o=o||{};const ws=wb.addWorksheet(nom,{properties:{defaultRowHeight:16},
      pageSetup:{orientation:"landscape",paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:.4,right:.4,top:.5,bottom:.5,header:.3,footer:.3}},
      headerFooter:{oddFooter:"&L&8Informe mensual de limpieza · CIE&R&8Página &P de &N"}});
    const nc=cols.length;ws.columns=cols.map(c=>({width:c.w}));
    ws.mergeCells(1,1,1,nc);const t1=ws.getCell(1,1);t1.value=titulo;t1.font={bold:true,size:15,color:{argb:"FFFFFFFF"}};t1.fill={type:"pattern",pattern:"solid",fgColor:{argb:AZ}};t1.alignment={vertical:"middle",indent:1};ws.getRow(1).height=30;
    ws.mergeCells(2,1,2,nc);const t2=ws.getCell(2,1);t2.value=sub;t2.font={italic:true,size:9,color:{argb:"FF5C6B7A"}};t2.alignment={vertical:"middle",indent:1};ws.getRow(2).height=18;
    let r=4;
    if(o.grupos){o.grupos.forEach(([de,a,txt])=>{if(a>de)ws.mergeCells(r,de,r,a);const c=ws.getCell(r,de);c.value=txt;c.font={bold:true,size:10,color:{argb:AZ}};c.fill={type:"pattern",pattern:"solid",fgColor:{argb:AZ2}};c.alignment={horizontal:"center",vertical:"middle"};
        for(let k=de;k<=a;k++){const x=ws.getCell(r,k);x.fill=c.fill;x.border={top:{style:"thin",color:{argb:AZ}},left:{style:"thin",color:{argb:"FFFFFFFF"}},right:{style:"thin",color:{argb:"FFFFFFFF"}}};}});ws.getRow(r).height=20;r++;}
    const hr=r;const cab=ws.getRow(hr);cols.forEach((c,k)=>{const x=cab.getCell(k+1);x.value=c.t;x.font={bold:true,size:10,color:{argb:"FFFFFFFF"}};x.fill={type:"pattern",pattern:"solid",fgColor:{argb:AZ}};
      x.alignment={horizontal:"center",vertical:"middle",wrapText:true};x.border={left:{style:"thin",color:{argb:"FF4F7CA6"}},right:{style:"thin",color:{argb:"FF4F7CA6"}}};});cab.height=o.altoCab||34;
    filas.forEach((f,i)=>{const row=ws.getRow(hr+1+i);f.v.forEach((v,k)=>{const x=row.getCell(k+1);x.value=v===""?null:v;const c=cols[k];
        x.font=Object.assign({size:10,color:{argb:TXT}},c.b?{bold:true}:{},f.font||{});x.border=borde;
        x.alignment={vertical:"middle",horizontal:c.al||(typeof v==="number"?"right":"left"),wrapText:!!c.wrap};if(c.f)x.numFmt=c.f;
        const fondo=f.fondo||(i%2?ZEB:null);if(fondo)x.fill={type:"pattern",pattern:"solid",fgColor:{argb:fondo}};});
      if(f.raya)row.eachCell({includeEmpty:true},x=>{x.border=Object.assign({},x.border,{top:{style:"medium",color:{argb:AZ}}});});});
    ws.views=[{state:"frozen",xSplit:o.fijaCol||1,ySplit:hr,activeCell:"A"+(hr+1),showGridLines:false}];
    if(filas.length&&!o.sinFiltro)ws.autoFilter={from:{row:hr,column:1},to:{row:hr+filas.length,column:nc}};
    ws.pageSetup.printTitlesRow=hr+":"+hr;
    return{ws,hr};};
  const jorTxt=w=>w.jornada==="completa"?"Completa":w.jornada==="parcial"?"Parcial":"";
  /* 1. Resumen por persona */
  const FK=[["baja","Baja"],["vacaciones","Vacaciones"],["permiso","Permiso"],["formacion","Formación"],["compensa","Compensa bolsa"],["otro","Otra falta"]];
  const colsR=[{t:"Persona",w:28,b:true},{t:"Jornada",w:10,al:"center"},{t:"Horas de contrato a la semana",w:10,f:N,al:"center"},{t:"Turno",w:20},
    {t:"Horas previstas por su horario",w:11,f:H},{t:"Días trabajados",w:10,f:N},{t:"Horas trabajadas",w:11,f:H,b:true},{t:"De su jornada",w:10,f:H},{t:"Por sustitución",w:11,f:H},{t:"Otras de más (sobre su horario)",w:11,f:H},{t:"Fuera de presupuesto (ya dentro de las trabajadas)",w:13,f:H},
    {t:"Entre semana",w:9,f:H},{t:"Sábado",w:9,f:H},{t:"Domingo y festivo",w:10,f:H},
    {t:"Días cubriendo a otros",w:10,f:N},{t:"A quién cubrió",w:42,wrap:true},
    ...FK.map(k=>({t:k[1],w:9,f:N})),
    {t:"Al inicio del mes",w:10,f:HB},{t:"Variación",w:10,f:HB},{t:"Al cierre",w:10,f:HB,b:true},{t:"Trabajos hechos",w:10,f:N}];
  const filasR=I.P.map(p=>{const T=p.T;return{v:[p.w.nombre,jorTxt(p.w),p.w.horas_contrato!=null&&p.w.horas_contrato!==""?+p.w.horas_contrato:"",[p.w.turno_semana,p.w.turno_finde].filter(Boolean).join(" y "),
    r2(T.prev),T.dias,r2(T.h),r2(T.jor),r2(T.sj),r2(T.mas),r2(T.fu),r2(T.ew),r2(T.sa),r2(T.fes),T.cubD,Object.keys(T.cubA).map(k=>k+": "+T.cubA[k]+(T.cubA[k]===1?" día":" días")).join("\n"),
    ...FK.map(k=>T.fal[k[0]]||0),p.B?r2(p.B.ini):"",p.B?r2(p.B.dl):"",p.B?r2(p.B.fin):"",T.tr]};});
  const{ws:wsR,hr:hrR}=hoja("Resumen","Informe mensual de limpieza: horas y ausencias por persona",colsR,filasR,
    {grupos:[[1,4,"Persona"],[5,11,"Horas del mes"],[12,14,"Extra pagadas"],[15,16,"Cubrió a otros"],[17,22,"Días de ausencia"],[23,25,"Bolsa de horas (jornada completa)"],[26,26,""]],altoCab:46});
  /* fila de totales con fórmulas (si cambias un número, el total se recalcula) */
  {const tr=hrR+filasR.length+1,row=wsR.getRow(tr),L=c=>wsR.getColumn(c).letter;row.getCell(1).value="Total";
   [5,6,7,8,9,10,11,12,13,14,15,17,18,19,20,21,22,26].forEach(c=>{const s=filasR.reduce((t,f)=>t+(+f.v[c-1]||0),0);row.getCell(c).value={formula:"SUM("+L(c)+(hrR+1)+":"+L(c)+(tr-1)+")",result:r2(s)};});
   for(let c=1;c<=colsR.length;c++){const x=row.getCell(c);x.font={bold:true,size:10,color:{argb:TXT}};x.fill={type:"pattern",pattern:"solid",fgColor:{argb:AZ2}};x.numFmt=colsR[c-1].f||x.numFmt;
     x.border={top:{style:"medium",color:{argb:AZ}},bottom:{style:"medium",color:{argb:AZ}}};x.alignment={vertical:"middle",horizontal:c===1?"left":"right"};}
   row.height=20;
   if(I.sinAct.length){const n=wsR.getCell(tr+2,1);n.value="Sin horario ni horas este mes (no salen en el informe): "+I.sinAct.join(", ")+".";n.font={italic:true,size:9,color:{argb:GRIS}};}}
  /* 2. Ausencias y quién cubrió */
  const colsA=[{t:"Quién faltó",w:26,b:true},{t:"Motivo",w:12},{t:"Desde",w:11,f:"dd/mm/yyyy",al:"center"},{t:"Hasta",w:11,f:"dd/mm/yyyy",al:"center"},{t:"Días naturales",w:9,f:N,al:"center"},{t:"Días laborables (según su horario)",w:11,f:N,al:"center"},
    {t:"Nota",w:40,wrap:true},{t:"Le cubrió",w:22},{t:"Días que trabajó quien cubrió",w:11,f:N,al:"center"},{t:"Horas de quien cubrió",w:10,f:H},{t:"De ellas, de más por sustitución",w:12,f:H},{t:"Dónde se apuntó",w:20}];
  const colorMot={Baja:"FFFBE3E1",Vacaciones:"FFE3F2E1",Permiso:NAR,"Formación":"FFEDE7F6"};
  hoja("Ausencias y quién cubrió","Ausencias del mes y quién cubrió a cada persona",colsA,
    I.A.map(a=>({v:[a.nombre,a.mot,fecha(a.de),fecha(a.ha),a.nat,a.lab,a.nota,a.cub||(a.de_d==="Faltas y sustituciones"?"Nadie":""),a.cub?a.dc:"",a.cub?r2(a.hc):"",a.cub?r2(a.sjc):"",a.de_d==="Horas del día"?"Horas del día":"Faltas y sustituciones"],fondo:colorMot[a.mot]||null})),{altoCab:46});
  /* 3. Día a día. «Quién cubre»: una sola columna con la frase entera (con dos columnas «Le cubre» y «Cubre a» juntas,
     al bajar por la hoja no se veía cuál era cuál) */
  const cobertura=r=>r.tipo==="falta"?(r.lecubre?"Le cubre "+r.lecubre:r.fs?"Nadie le cubre":""):r.cubre?"Cubre a "+r.cubre+" ("+motNom(r.d.su.mot).toLowerCase()+")":"";
  const colsD=[{t:"Persona",w:24,b:true},{t:"Fecha",w:11,f:"dd/mm/yyyy",al:"center"},{t:"Día",w:6,al:"center"},{t:"Su horario",w:20},{t:"Lo que pasó",w:58,wrap:true},
    {t:"Horas trabajadas",w:10,f:H,b:true},{t:"De su jornada",w:9,f:H},{t:"Por sustitución",w:10,f:H},{t:"Extra pagadas",w:9,f:H},{t:"Otras de más",w:9,f:H},{t:"Fuera de presupuesto",w:11,f:H},
    {t:"Ausencia",w:12},{t:"Nota de la ausencia",w:30,wrap:true},{t:"Quién cubre",w:32,wrap:true},{t:"Trabajos hechos",w:9,f:N,al:"center"}];
  const filasD=[];I.P.forEach(p=>p.L.forEach((r,i)=>filasD.push({v:[p.w.nombre,fecha(r.f),DSEM_C[r.dow],r.esF?"Festivo":horTxt(r.hor),r.txt,r2(r.h),r2(r.jor),r2(r.sj),r2(r.em),r2(r.mas),r2(r.fu),
    r.tipo==="falta"?(r.d.x&&r.d.x.falta?faltaNom(r.d.fa):motNom(r.fs.mot)):"",r.tipo==="falta"?r.nota:"",cobertura(r),r.tr],
    fondo:r.tipo==="falta"?NAR:r.tipo==="cubre"?CEL:null,font:r.tipo==="libra"?{color:{argb:GRIS}}:null,raya:i===0&&filasD.length>0})));
  hoja("Día a día","Día a día de cada persona",colsD,filasD,{fijaCol:2});
  /* 4. Cómo leer */
  const ws4=wb.addWorksheet("Cómo leer",{properties:{defaultRowHeight:16}});ws4.columns=[{width:26},{width:100}];ws4.views=[{showGridLines:false}];
  ws4.mergeCells(1,1,1,2);const c1=ws4.getCell(1,1);c1.value="Cómo leer este informe";c1.font={bold:true,size:15,color:{argb:"FFFFFFFF"}};c1.fill={type:"pattern",pattern:"solid",fgColor:{argb:AZ}};c1.alignment={vertical:"middle",indent:1};ws4.getRow(1).height=30;
  [["Días trabajados","Días con horas trabajadas (más de 0 h)."],
   ["Horas trabajadas","Si no se apuntó nada ese día, cuentan las horas de su horario; si se apuntaron a mano en «Horas del día», cuentan esas. Horas trabajadas = de su jornada + por sustitución + extra pagadas + otras de más."],
   ["De su jornada","Las horas de su horario normal."],
   ["Por sustitución","Cuando cubre a alguien que falta y la jornada de esa persona es más larga que la suya: las horas de más que hace por cubrirle. Están justificadas por la ausencia."],
   ["Extra pagadas","Horas que se pagan como extra (apuntadas a mano), separadas en entre semana, sábado y domingo o festivo."],
   ["Otras de más","Horas por encima de su horario que no son ni sustitución ni extra pagada (un día que se quedó más, un festivo trabajado…). En jornada completa van a la bolsa."],
   ["Fuera de presupuesto","Horas que no paga el servicio. Ya están dentro de las horas trabajadas: no se suman aparte."],
   ["Ausencias","Baja, vacaciones, permiso, formación u otra falta. Días naturales del mes; los laborables son los que tenía que trabajar según su horario."],
   ["Quién cubre","En «Día a día»: a quien falta, «Le cubre …» (o «Nadie le cubre»); a quien cubre, «Cubre a … (motivo)»."],
   ["Colores en «Día a día»","Naranja: ausencia. Azul: cubre a otra persona. Gris: libra (no tenía que trabajar)."],
   ["Bolsa de horas","Solo jornada completa. Por semanas de lunes a domingo: lo trabajado frente a sus horas de contrato; lo que sobra se guarda y lo que falta se resta (en rojo si es negativa). La baja, las vacaciones, los permisos, la formación y los festivos no restan; «otra falta» y «compensa bolsa» sí. Una semana cuenta en el mes de su domingo."]]
   .forEach(([a,b],i)=>{const row=ws4.getRow(3+i);const x=row.getCell(1),y=row.getCell(2);x.value=a;y.value=b;
     x.font={bold:true,size:10,color:{argb:AZ}};x.fill={type:"pattern",pattern:"solid",fgColor:{argb:AZ2}};x.alignment={vertical:"top",indent:1,wrapText:true};
     y.font={size:10,color:{argb:TXT}};y.alignment={vertical:"top",wrapText:true};x.border=borde;y.border=borde;row.height=Math.max(18,Math.ceil(b.length/105)*15);});
  const buf=await wb.xlsx.writeBuffer();
  return new Blob([buf],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});}

async function informeMes(mes,que){const msg=el("p",{class:"hint",style:"font-size:15px",text:"Leyendo las horas…"});const bar=el("div",{class:"bar"},el("i",{style:"width:3%"}));
  const cerrar=dlg("Preparando el informe del mes",el("div",null,[msg,bar]),[]);const pr=(t,p)=>{msg.textContent=t;bar.firstChild.style.width=Math.round(p)+"%";};
  try{const I=await datosInformeMes(mes,pr);const base="informe-mensual-limpieza-"+I.ym;
    if(!I.P.length){cerrar();dlg("Sin datos ese mes",el("p",{class:"hint",style:"font-size:15px",text:"Ese mes no tiene horas de nadie. Elige otro mes con las flechas."}),[{t:"Cerrar",cls:"sec"}]);return;}
    const files=[];
    if(que!=="xlsx"){pr("Montando el PDF…",50);files.push(new File([await pdfMes(I,pr)],base+".pdf",{type:"application/pdf"}));}
    if(que!=="pdf"){pr("Montando el Excel…",96);files.push(new File([await xlsxMes(I)],base+".xlsx",{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));}
    cerrar();
    if(que==="compartir"){if(navigator.canShare&&navigator.canShare({files})){try{await navigator.share({files});}catch(e){if(e.name!=="AbortError")toast("No se pudo compartir");}return;}
      toast("Este móvil no deja compartir archivos: se descargan");}
    dlg("Informe listo",el("div",null,[el("p",{class:"hint",text:"Toca cada archivo: en el móvil se abre el menú para guardarlo (en el iPhone: «Guardar en Archivos»)."})]),
      files.map(f=>({t:f.name,cls:"ok",fn:()=>{bajar(f,f.name);return false;}})).concat([{t:"Cerrar",cls:"sec"}]));}
  catch(e){cerrar();dlg("No se pudo hacer el informe",el("p",{class:"hint",style:"font-size:15px",text:String(e.message||e)}),[{t:"Cerrar",cls:"sec"}]);}}

/* tarjeta en Resumen. Los primeros 7 días del mes sale el mes anterior (el que se acaba de cerrar) */
function bloqueInformeMes(){const hoy=hoyISO(),act=hoy.slice(0,7);
  if(!S.mesInf){const d=new Date(hoy+"T12:00:00");if(d.getDate()<=7)d.setMonth(d.getMonth()-1,15);S.mesInf=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");}
  const mv=n=>{const[y,m]=S.mesInf.split("-").map(Number);const d=new Date(y,m-1+n,15);S.mesInf=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");pinta();};
  const ym=S.mesInf;const nom=mesNom(ym);
  const comp=!!(navigator.canShare&&window.File&&(()=>{try{return navigator.canShare({files:[new File(["x"],"x.pdf",{type:"application/pdf"})]});}catch(e){return false;}})());
  return el("div",{class:"card",id:"informe-mes"},[el("div",{class:"hd"},el("h2",{text:"Informe mensual para el jefe"})),el("div",{class:"bd"},[
    el("div",{class:"datebar",style:"margin:0 0 10px"},[el("button",{class:"btn sec peq","aria-label":"Mes anterior",text:"◀",onclick:()=>mv(-1)}),
      el("b",{style:"text-transform:none",text:nom.charAt(0).toUpperCase()+nom.slice(1)+(ym===act?" (en curso)":"")}),
      el("button",{class:"btn sec peq","aria-label":"Mes siguiente",text:"▶",disabled:ym>=act,onclick:()=>mv(1)})]),
    el("p",{class:"hint",text:"Por cada persona: días trabajados, horas de su jornada, por sustitución, extra y fuera de presupuesto, sus ausencias con la nota y quién le cubrió, y su mes día a día. El Excel lleva lo mismo en tablas."}),
    el("div",{class:"row"},[comp?el("button",{class:"btn",text:"Enviar PDF + Excel",onclick:()=>informeMes(ym,"compartir")}):null,el("button",{class:"btn"+(comp?" sec":""),text:"Descargar PDF + Excel",onclick:()=>informeMes(ym,"ambos")})]),
    el("div",{class:"row",style:"margin-top:8px"},[el("button",{class:"btn sec peq",text:"Solo PDF",onclick:()=>informeMes(ym,"pdf")}),el("button",{class:"btn sec peq",text:"Solo Excel",onclick:()=>informeMes(ym,"xlsx")})])])]);}
