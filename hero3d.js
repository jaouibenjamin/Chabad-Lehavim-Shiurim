/* The masthead's open Torah scroll, drawn live in 3D.
   Everything is lit by matcaps painted here on small canvases, so no lights, no image files and no environment map
   are needed. The parchment "writing" is rows of plain strokes, never letters or words. */
(function(root){
  'use strict';

  function rng(seed){var s=seed>>>0;return function(){s=(s*1664525+1013904223)>>>0;return s/4294967296}}

  /* ---- painted textures ---- */
  function matcap(T,stops,opt){
    opt=opt||{};
    var S=256,c=T.canvas(S,S),x=c.getContext('2d');
    x.fillStyle=stops[stops.length-1][1];x.fillRect(0,0,S,S);
    var g=x.createRadialGradient(S*(opt.hx||.36),S*(opt.hy||.3),S*.02,S*.5,S*.5,S*.62);
    stops.forEach(function(s){g.addColorStop(s[0],s[1])});
    x.fillStyle=g;x.fillRect(0,0,S,S);
    if(opt.band){ /* a dark horizon and a warm bounce below it: what makes metal read as metal */
      var b=x.createLinearGradient(0,0,0,S);
      b.addColorStop(0,'rgba(255,255,255,0)');b.addColorStop(.50,'rgba(255,255,255,0)');
      b.addColorStop(.58,opt.band);b.addColorStop(.70,'rgba(0,0,0,0)');
      b.addColorStop(.86,opt.bounce||'rgba(0,0,0,0)');b.addColorStop(1,'rgba(0,0,0,0)');
      x.fillStyle=b;x.fillRect(0,0,S,S);
    }
    if(opt.spec){
      var h=x.createRadialGradient(S*.33,S*.26,0,S*.33,S*.26,S*(opt.specR||.13));
      h.addColorStop(0,opt.spec);h.addColorStop(1,'rgba(255,255,255,0)');
      x.fillStyle=h;x.fillRect(0,0,S,S);
    }
    if(opt.rim){
      var r=x.createRadialGradient(S*.5,S*.5,S*.40,S*.5,S*.5,S*.52);
      r.addColorStop(0,'rgba(0,0,0,0)');r.addColorStop(1,opt.rim);
      x.fillStyle=r;x.fillRect(0,0,S,S);
    }
    return T.texture(c);
  }
  function sheetTexture(T,P){
    var W=1024,H=512,c=T.canvas(W,H),x=c.getContext('2d'),r=rng(7);
    var g=x.createLinearGradient(0,0,0,H);
    g.addColorStop(0,P.paperHi);g.addColorStop(1,P.paperLo);
    x.fillStyle=g;x.fillRect(0,0,W,H);
    /* faint fibres */
    for(var i=0;i<900;i++){x.fillStyle='rgba(120,90,40,'+(0.02+r()*0.035)+')';x.fillRect(r()*W,r()*H,2+r()*26,1)}
    /* columns of writing, right to left */
    var cols=6,mx=62,gap=34,cw=(W-2*mx-(cols-1)*gap)/cols,top=52,lines=30,lh=(H-2*top)/lines;
    for(var k=0;k<cols;k++){
      var x0=mx+k*(cw+gap);
      for(var l=0;l<lines;l++){
        var y=top+l*lh,end=x0,right=x0+cw;
        x.fillStyle='rgba(150,120,70,.12)';x.fillRect(x0,y,cw,1); /* the scored line the letters hang from */
        if(r()<.07){continue}                                     /* an open paragraph break */
        var stop=(r()<.12)?x0+cw*(.25+r()*.4):end,px=right;
        while(px>stop+10){
          var w=Math.min(5+r()*15,px-stop);
          x.fillStyle='rgba(38,24,12,'+(0.62+r()*0.3)+')';
          x.fillRect(px-w,y+2,w,lh*.42);
          /* little crowns on some strokes */
          if(r()<.35){x.fillRect(px-w+1+r()*(w-2),y,1.4,2)}
          px-=w+3+r()*4;
        }
      }
    }
    /* the sheet darkens as it turns into each roll */
    var e=x.createLinearGradient(0,0,W,0);
    e.addColorStop(0,'rgba(70,45,15,.55)');e.addColorStop(.07,'rgba(70,45,15,0)');
    e.addColorStop(.93,'rgba(70,45,15,0)');e.addColorStop(1,'rgba(70,45,15,.55)');
    x.fillStyle=e;x.fillRect(0,0,W,H);
    var v=x.createLinearGradient(0,0,0,H);
    v.addColorStop(0,'rgba(70,45,15,.22)');v.addColorStop(.1,'rgba(70,45,15,0)');
    v.addColorStop(.9,'rgba(70,45,15,0)');v.addColorStop(1,'rgba(70,45,15,.25)');
    x.fillStyle=v;x.fillRect(0,0,W,H);
    return T.texture(c);
  }
  function rollTexture(T,P){
    var W=256,H=256,c=T.canvas(W,H),x=c.getContext('2d'),r=rng(3);
    x.fillStyle=P.paperLo;x.fillRect(0,0,W,H);
    for(var i=0;i<260;i++){x.fillStyle='rgba(120,90,40,'+(0.03+r()*0.05)+')';x.fillRect(r()*W,r()*H,1,6+r()*40)}
    return T.texture(c);
  }

  /* ---- the scroll ---- */
  var PALETTE={paperHi:'#FBF3DC',paperLo:'#EADBB6'};
  function build(THREE,T,P){
    P=P||PALETTE;
    var gold=new THREE.MeshMatcapMaterial({matcap:matcap(T,
      [[0,'#FFF4C4'],[.16,'#F3CF68'],[.42,'#C9962F'],[.72,'#8A5A18'],[1,'#3B2408']],
      {band:'rgba(58,34,6,.55)',bounce:'rgba(255,214,120,.5)',spec:'rgba(255,255,255,.95)',specR:.11})});
    var wood=new THREE.MeshMatcapMaterial({matcap:matcap(T,
      [[0,'#C48A55'],[.2,'#935730'],[.5,'#63351A'],[.8,'#3A1C0C'],[1,'#190B04']],
      {spec:'rgba(255,232,200,.55)',specR:.08,rim:'rgba(255,190,120,.14)'})});
    var paperCap=matcap(T,[[0,'#FFFFFF'],[.3,'#F6EEDC'],[.62,'#D9CBA6'],[.9,'#A8946A'],[1,'#7C6A45']],{hx:.4,hy:.32});
    var sheetMat=new THREE.MeshMatcapMaterial({matcap:paperCap,map:sheetTexture(T,P),side:THREE.DoubleSide});
    var rollMat=new THREE.MeshMatcapMaterial({matcap:paperCap,map:rollTexture(T,P)});

    var g=new THREE.Group(),H=1.62,X=2.0,RR=.40,RL=.28;
    function stave(x,R){
      var s=new THREE.Group();s.position.x=x;
      var roll=new THREE.Mesh(new THREE.CylinderGeometry(R,R,H,48,1),rollMat);s.add(roll);
      [1,-1].forEach(function(d){
        var disc=new THREE.Mesh(new THREE.CylinderGeometry(.5,.5,.07,56),wood);disc.position.y=d*(H/2+.035);s.add(disc);
        var rim=new THREE.Mesh(new THREE.TorusGeometry(.5,.017,10,72),gold);rim.rotation.x=Math.PI/2;rim.position.y=d*(H/2+.035);s.add(rim);
      });
      function lathe(pts,mat,y,flip){
        var v=pts.map(function(p){return new THREE.Vector2(p[0],p[1])});
        var m=new THREE.Mesh(new THREE.LatheGeometry(v,40),mat);m.position.y=y;if(flip)m.scale.y=-1;
        if(flip)m.material=mat.clone(),m.material.side=THREE.BackSide,m.material.matcap=mat.matcap;
        s.add(m);return m;
      }
      /* handle below, turned on a lathe */
      lathe([[0,.0],[.09,.0],[.125,.035],[.125,.075],[.075,.115],[.07,.16],[.095,.27],[.112,.40],[.10,.52],[.072,.60],[.062,.635],[.09,.675],[.098,.72],[.07,.77],[0,.79]],wood,-(H/2+.07),true);
      /* finial above, wood then gold */
      var top=H/2+.07;
      lathe([[0,0],[.09,0],[.125,.035],[.125,.07],[.07,.11],[.068,.15],[.088,.24],[.094,.31],[.07,.38],[.052,.42],[0,.42]],wood,top,false);
      var collar=new THREE.Mesh(new THREE.TorusGeometry(.06,.022,10,40),gold);collar.rotation.x=Math.PI/2;collar.position.y=top+.425;s.add(collar);
      lathe([[0,0],[.03,0],[.075,.04],[.10,.10],[.10,.15],[.07,.21],[.03,.245],[.045,.27],[.03,.30],[0,.33]],gold,top+.43,false);
      return s;
    }
    g.add(stave(X,RR));g.add(stave(-X,RL));
    /* the open sheet, hanging between the fronts of the two rolls with a slight bow */
    var seg=48,geo=new THREE.PlaneGeometry(2*X,H*.985,seg,1),pos=geo.attributes.position;
    for(var i=0;i<pos.count;i++){
      var t=pos.getX(i)/X,z=(RR+RL)/2+(RR-RL)/2*t-.10*(1-t*t);
      pos.setZ(i,z-.004);
    }
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo,sheetMat));
    return g;
  }

  var api={build:build,PALETTE:PALETTE};
  if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
  root.SHIURIM_SCROLL=api;

  /* ---- in the page ---- */
  function boot(){
    var canvas=document.getElementById('hero3d'),stage=canvas&&canvas.parentNode;
    if(!canvas)return;
    var note=function(w){if(/[?&]debug/.test(location.search)){var d=document.getElementById('demoStrip');if(d){d.hidden=false;d.textContent='3D: '+w}}};
    var fail=function(e){stage.classList.add('flat');note('off, '+(e&&e.message||e||'no webgl'))};
    var probe=document.createElement('canvas');
    if(!(probe.getContext('webgl2')||probe.getContext('webgl'))){fail();return}
    var still=window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches;
    import('./vendor/three.module.min.js').then(function(THREE){
      var T={canvas:function(w,h){var c=document.createElement('canvas');c.width=w;c.height=h;return c},
             texture:function(c){var t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}};
      var renderer=new THREE.WebGLRenderer({canvas:canvas,alpha:true,antialias:true,powerPreference:'low-power'});
      renderer.setClearColor(0x000000,0);
      var scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(26,2,.1,50),scroll=build(THREE,T);
      scene.add(scroll);cam.position.set(0,.35,8.4);cam.lookAt(0,-.03,0);
      var px=0,py=0,tx=0,ty=0,visible=true,raf=0,t0=performance.now();
      function size(){
        var w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.setSize(w,h,false);
        cam.aspect=w/h;cam.position.z=cam.aspect<1.7?8.4*1.7/cam.aspect:8.4;cam.updateProjectionMatrix();
      }
      function frame(now){
        raf=0;var t=(now-t0)/1000;
        px+=(tx-px)*.06;py+=(ty-py)*.06;
        scroll.rotation.y=(still?.22:Math.sin(t*.45+1.008)*.26)+px*.35;
        scroll.rotation.x=.20+(still?0:Math.sin(t*.31)*.03)+py*.12;
        scroll.position.y=still?0:Math.sin(t*.8)*.035;
        renderer.render(scene,cam);
        if(!still&&visible&&!document.hidden)raf=requestAnimationFrame(frame);
      }
      function kick(){if(!raf)raf=requestAnimationFrame(frame)}
      size();frame(performance.now());stage.classList.add('live');note('live');setTimeout(function(){stage.classList.add('swap')},700);
      window.addEventListener('resize',function(){size();kick()});
      document.addEventListener('visibilitychange',kick);
      if('IntersectionObserver' in window)new IntersectionObserver(function(e){visible=e[0].isIntersecting;if(visible)kick()}).observe(stage);
      var mast=stage.closest('.mast')||stage;
      mast.addEventListener('pointermove',function(e){var r=mast.getBoundingClientRect();tx=((e.clientX-r.left)/r.width-.5)*2;ty=((e.clientY-r.top)/r.height-.5)*2;kick()});
      mast.addEventListener('pointerleave',function(){tx=0;ty=0});
      window.addEventListener('deviceorientation',function(e){if(e.gamma==null)return;tx=Math.max(-1,Math.min(1,e.gamma/30));kick()});
      canvas.addEventListener('webglcontextlost',function(e){e.preventDefault();stage.classList.remove('swap','live');fail('context lost')});
    }).catch(fail);
  }
  if(typeof document!=='undefined'){
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
  }
})(typeof window!=='undefined'?window:this);
