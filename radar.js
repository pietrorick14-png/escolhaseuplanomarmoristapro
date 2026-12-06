/* Radar · rastreio da página de vendas (substitui a Utmify)
   - guarda as UTMs do anúncio (e o fbclid) por 90 dias, no domínio principal (vale para os subdomínios)
   - recoloca as UTMs no endereço da página, para o checkout (compra-site) mandar para a Stripe
   - leva as UTMs nos links para as outras páginas do mesmo domínio e para a Stripe
   - pixel da Meta direto (PageView e InitiateCheckout), nos pixels de data-pixels; o InitiateCheckout vai também pelo servidor (API de Conversões)
   - no clique de comprar, avisa o Radar (navegador, IP, fbp/fbc) para a compra ir certinha pela API de Conversões
   - guarda o código de conversão do VTurb (src=v3_..., posto pelo botão do vídeo) e manda no clique; o Radar avisa o VTurb quando a venda cai
   Uso: <script src="/radar.js" data-pixels="ID1,ID2"></script> no <head>, ANTES dos outros scripts da página (não usar async). */
(function () {
  var S = document.currentScript, PX = ((S && S.getAttribute('data-pixels')) || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  var R = 'https://radar-trafego.saudevidasev.workers.dev';
  var H = location.hostname.split('.'), ROOT = H.length > 2 ? H.slice(-2).join('.') : location.hostname;
  var K = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'];
  function gc(n) { var m = document.cookie.match('(?:^|;)\\s*' + n + '=([^;]*)'); return m ? decodeURIComponent(m[1]) : ''; }
  function sc(n, v, d) { try { document.cookie = n + '=' + encodeURIComponent(v) + ';path=/;max-age=' + d * 86400 + ';domain=.' + ROOT + ';SameSite=Lax'; } catch (e) {} }
  var q = new URLSearchParams(location.search), novo = {}, tem = false;
  // o link pode vir com a mesma UTM duas vezes (modelo colado no endereço do anúncio + parâmetros da Meta):
  // fica a que veio preenchida; modelo sem preencher ({{ad.id}}) não serve
  function boa(v) { return v && v.indexOf('{{') < 0 && v.indexOf('%7B%7B') < 0; }
  K.forEach(function (k) { var all = q.getAll(k), v = all.filter(boa)[0]; if (v) { novo[k] = v; tem = true; } if (all.length > 1 || (all[0] && !boa(all[0]))) { q.delete(k); if (v) q.set(k, v); } });
  var s = {};
  try { s = JSON.parse(gc('rd_utm') || localStorage.getItem('rd_utm') || '{}') || {}; } catch (e) { s = {}; }
  if (tem && (novo.utm_source || novo.fbclid || novo.utm_campaign)) s = novo; // clique novo num anúncio vale mais
  // identificador da visita (só letras, para não confundir com número de anúncio)
  var sid = gc('rd_sid');
  if (!sid) { sid = ''; var L = 'abcdefghijklmnopqrstuvwxyz'; for (var i = 0; i < 14; i++) sid += L[Math.floor(Math.random() * 26)]; }
  sc('rd_sid', sid, 90);
  window.radarSid = sid;
  // código de conversão do VTurb: chega como ?src=v3_... pelo botão do vídeo; vale 3 dias (o último clique no vídeo ganha)
  var vt = (q.get('src') || '').trim();
  if (/^v3_[A-Za-z0-9_.-]{10,300}$/.test(vt)) { sc('rd_vt', vt, 3); try { localStorage.setItem('rd_vt', vt); } catch (e) {} }
  else { vt = gc('rd_vt'); if (!/^v3_/.test(vt)) vt = ''; }
  window.radarVt = vt;
  // fbc (clique do anúncio) para a Meta reconhecer quem comprou
  if (novo.fbclid && !gc('_fbc')) sc('_fbc', 'fb.1.' + Date.now() + '.' + novo.fbclid, 90);
  // utm_content leva o clique e a visita até a Stripe: "anúncio|ID::fbclid::rd_visita"
  // (a visita vem antes do clique porque algumas páginas cortam a UTM em 200 letras)
  if (s.utm_content || s.fbclid) {
    var pt = (s.utm_content || '').split('::'), base = pt[0], fb = s.fbclid || pt.slice(1).filter(function (x) { return x && x.indexOf('rd_') !== 0; })[0] || '';
    s.utm_content = base + '::rd_' + sid + (fb ? '::' + fb : '');
  }
  try { localStorage.setItem('rd_utm', JSON.stringify(s)); } catch (e) {}
  sc('rd_utm', JSON.stringify(s), 90);
  // recoloca no endereço (sem recarregar) para o checkout da página ler
  var mudou = false;
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach(function (k) { if (s[k] && q.get(k) !== s[k]) { q.set(k, s[k]); mudou = true; } });
  if (mudou) { try { history.replaceState(history.state, '', location.pathname + '?' + q.toString() + location.hash); } catch (e) {} }
  // links para o mesmo domínio e para a Stripe levam as UTMs
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]'); if (!a) return;
    try {
      var u = new URL(a.href, location.href);
      if (!(u.hostname === ROOT || u.hostname.slice(-ROOT.length - 1) === '.' + ROOT || /stripe\.com$/.test(u.hostname))) return;
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach(function (k) { if (s[k] && !u.searchParams.get(k)) u.searchParams.set(k, s[k]); });
      a.href = u.toString();
    } catch (x) {}
  }, true);
  // pixel da Meta
  if (PX.length) {
    !function (f, b, e, v, n, t, x) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; x = b.getElementsByTagName(e)[0]; x.parentNode.insertBefore(t, x); }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    // correspondência avançada: o id da visita liga o que o navegador manda com o que o servidor manda (InitiateCheckout e compra)
    PX.forEach(function (id) { fbq('init', id, { external_id: sid }); fbq('trackSingle', id, 'PageView'); });
  }
  // clique em comprar (a página chama a função compra-site): InitiateCheckout + avisa o Radar
  var avisado = 0;
  function checkout() {
    if (Date.now() - avisado < 3000) return; avisado = Date.now();
    var eid = 'ic_' + sid + '_' + Date.now(); // o mesmo id vai pelo navegador e pelo servidor (a Meta junta e não conta em dobro)
    PX.forEach(function (id) { try { fbq('trackSingle', id, 'InitiateCheckout', { currency: 'BRL' }, { eventID: eid }); } catch (e) {} });
    try {
      var body = JSON.stringify({ sid: sid, fbp: gc('_fbp'), fbc: gc('_fbc'), url: location.href.split('?')[0], utm: s, eid: eid, px: PX, vt: vt || undefined });
      if (!(navigator.sendBeacon && navigator.sendBeacon(R + '/c', new Blob([body], { type: 'text/plain' })))) fetch(R + '/c', { method: 'POST', body: body, mode: 'no-cors', keepalive: true });
    } catch (e) {}
  }
  if (window.fetch) {
    var of = window.fetch;
    window.fetch = function (u) { try { if (String(u && u.url || u).indexOf('compra-site') >= 0) checkout(); } catch (e) {} return of.apply(this, arguments); };
  }
  window.radarCheckout = checkout;
})();
