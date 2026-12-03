// Aplica o tema antes de desenhar a página (evita piscar a cor errada).
// Preferência guardada só neste aparelho: 'claro' | 'escuro' | 'sistema'.
(function () {
  var CHAVE = 'pmmabo.tema';
  var COR_TOPO = { claro: '#0b2f5b', escuro: '#0b1f3a' };
  function ler() {
    try { var t = localStorage.getItem(CHAVE); if (t === 'claro' || t === 'escuro' || t === 'sistema') return t; } catch (e) { /* armazenamento bloqueado */ }
    return 'escuro';
  }
  function efetivo(t) {
    if (t !== 'sistema') return t;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'escuro';
  }
  function aplicar(t) {
    var raiz = document.documentElement;
    raiz.setAttribute('data-tema', efetivo(t));
    raiz.setAttribute('data-tema-escolhido', t);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', COR_TOPO[efetivo(t)]);
  }
  window.temaBO = {
    atual: ler,
    definir: function (t) { try { localStorage.setItem(CHAVE, t); } catch (e) { /* */ } aplicar(t); },
  };
  aplicar(ler());
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: light)');
    var reagir = function () { if (ler() === 'sistema') aplicar('sistema'); };
    if (mq.addEventListener) mq.addEventListener('change', reagir); else if (mq.addListener) mq.addListener(reagir);
  }
})();
