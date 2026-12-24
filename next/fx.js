/* Small motion for the first screen: the photograph moves a little slower than the page, and the title fades as you scroll. */
(function(){
  'use strict';
  var img=document.querySelector('.hero-img'),copy=document.querySelector('.hero-copy'),mast=document.querySelector('.mast');
  if(!img||!mast)return;
  if(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  var tick=false;
  function paint(){
    tick=false;
    var y=window.scrollY||0,h=mast.offsetHeight||1;
    if(y>h)return;
    img.style.transform='translate3d(0,'+(y*.28).toFixed(1)+'px,0)';
    if(copy){copy.style.transform='translate3d(0,'+(y*.12).toFixed(1)+'px,0)';copy.style.opacity=Math.max(0,1-y/(h*.55)).toFixed(3)}
  }
  window.addEventListener('scroll',function(){if(!tick){tick=true;requestAnimationFrame(paint)}},{passive:true});
})();
