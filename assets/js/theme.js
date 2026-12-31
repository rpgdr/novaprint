/* Shared local NovaPrint theme — available on every page. */
(function () {
  'use strict';
  var KEY='np_theme';
  function stored(){try{return localStorage.getItem(KEY)}catch(e){return null}}
  function save(value){try{localStorage.setItem(KEY,value)}catch(e){}}
  function apply(value){
    var mode=value==='light'?'light':'dark';
    document.documentElement.setAttribute('data-theme',mode);
    document.documentElement.setAttribute('data-bs-theme',mode);
    document.querySelectorAll('[data-theme-toggle]').forEach(function(b){
      b.setAttribute('aria-pressed',String(mode==='dark'));
      b.setAttribute('aria-label',mode==='dark'?'تغییر به حالت روشن / Switch to light mode':'تغییر به حالت تیره / Switch to dark mode');
      b.setAttribute('title',mode==='dark'?'Light mode / حالت روشن':'Dark mode / حالت تیره');
      b.innerHTML='<i class="bi bi-'+(mode==='dark'?'sun':'moon-stars')+'" aria-hidden="true"></i>';
    });
  }
  window.NovaThemeRefresh=function(){apply(stored())};
  apply(stored());
  document.addEventListener('click',function(e){
    var b=e.target.closest('[data-theme-toggle]');if(!b)return;
    var next=document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark';
    save(next);apply(next);
  });
  document.addEventListener('DOMContentLoaded',function(){apply(stored())});
})();
