/* ===== Con el teclado del móvil abierto, que se vea lo que escribes (27/11/2026, arreglado 28/11/2026) =====
   En el móvil, al escribir en una casilla el teclado tapa media pantalla. Lo que va pegado abajo (la barra de
   pestañas, «Volver a la ronda», la barra de «Guardar recuento») se quedaba encima del teclado y no dejaba ver
   nada. Mientras el teclado está abierto, eso se esconde (o deja de ir pegado) y la casilla se coloca a la vista.
   Solo en pantallas táctiles: en el ordenador no cambia nada.
   28/11: antes se escondía al entrar en una casilla y volvía al salir de ella. Pero si la casilla desaparecía
   (al entrar con la contraseña, al guardar un apunte y redibujarse la pantalla) o se cerraba el teclado sin salir
   de ella, el móvil no avisaba y la barra se quedaba escondida para siempre. Ahora se mira si el teclado está
   abierto de verdad: la parte visible de la pantalla (visualViewport) encoge cuando sale el teclado. */
(function(){
  try{if(!window.matchMedia||!matchMedia("(pointer:coarse)").matches)return;}catch(e){return;}
  var st=document.createElement("style");
  st.textContent="html.teclado nav#tabs,html.teclado .ronda-volver,html.teclado .bar-teclado{display:none!important}"+
    "html.teclado .rd-bar{position:static!important;box-shadow:none!important}"+
    "html.teclado #app{padding-bottom:0!important}";
  document.head.appendChild(st);
  var H=document.documentElement,vv=window.visualViewport;
  var escribe=function(n){if(!n||!n.tagName||!n.isConnected)return false;var t=n.tagName;if(t==="TEXTAREA")return true;if(t==="SELECT")return false;
    if(t!=="INPUT")return !!n.isContentEditable;var ty=(n.type||"text").toLowerCase();return ["checkbox","radio","button","submit","reset","file","range","color","date","time","datetime-local","month","week"].indexOf(ty)<0;};
  /* alto de la pantalla visible sin teclado (el mayor visto con este ancho: al girar el móvil se vuelve a medir) */
  var alto=0,ancho=0;
  var mide=function(){if(!vv)return;if(innerWidth!==ancho){ancho=innerWidth;alto=0;}if(vv.height>alto)alto=vv.height;};
  var tecladoAbierto=function(){if(!vv)return true;return alto-vv.height>120;};
  var vigila=null;
  var mira=function(){mide();var si=escribe(document.activeElement)&&tecladoAbierto();
    if(si!==H.classList.contains("teclado"))H.classList.toggle("teclado",si);
    /* mientras está escondida, se vuelve a mirar cada segundo por si la casilla ha desaparecido sin avisar */
    if(si&&!vigila)vigila=setInterval(mira,1000);else if(!si&&vigila){clearInterval(vigila);vigila=null;}};
  mide();
  if(vv)vv.addEventListener("resize",mira);
  addEventListener("orientationchange",function(){setTimeout(mira,400);});
  document.addEventListener("focusin",function(e){if(!escribe(e.target))return;
    var n=e.target;setTimeout(mira,0);setTimeout(mira,450);
    setTimeout(function(){try{n.scrollIntoView({block:"center",behavior:"smooth"});}catch(x){}},300);});
  /* espera un poco: si pasas a la casilla siguiente, el teclado no se cierra */
  document.addEventListener("focusout",function(e){if(!escribe(e.target))return;setTimeout(mira,250);});
})();
