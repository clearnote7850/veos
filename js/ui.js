/* =========================================================
   ClearNote — طبقة الواجهة (UI layer)
   الملف: js/ui.js
   ---------------------------------------------------------
   1) مؤشر التحميل بنقاط تتجمّع (SVG + CSS فقط).
   2) شريط تنقّل سفلي متحوّل مع فتحة دائرية تنتقل بين العناصر.
   لا يغيّر أي نص أو رابط أو وجهة موجودة، ويعمل بلا JS بشكل طبيعي.
   ========================================================= */
(function () {
  'use strict';

  var START = Date.now();
  var uid = 0;

  /* ---------- هندسة النقاط: قلب + حلقة داخلية + حلقة خارجية ---------- */
  var R_IN = 6.8, R_OUT = 16.2;
  var dots = [{ x: 0, y: 0, core: true }];
  for (var k = 0; k < 4; k++) {
    var a = (Math.PI / 4) + k * (Math.PI / 2);
    dots.push({ x: +(Math.cos(a) * R_IN).toFixed(2), y: +(Math.sin(a) * R_IN).toFixed(2) });
  }
  for (var j = 0; j < 8; j++) {
    var b = j * (Math.PI / 4) + Math.PI / 8;
    dots.push({ x: +(Math.cos(b) * R_OUT).toFixed(2), y: +(Math.sin(b) * R_OUT).toFixed(2) });
  }

  function svgMarkup(size) {
    var id = 'cnu-goo-' + (++uid);
    var out = '<svg viewBox="-24 -24 48 48" aria-hidden="true" focusable="false">';
    out += '<defs><filter id="' + id + '" x="-40%" y="-40%" width="180%" height="180%" color-interpolation-filters="sRGB">';
    out += '<feGaussianBlur in="SourceGraphic" stdDeviation="1.6" result="blur"/>';
    out += '<feColorMatrix in="blur" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 21 -8.4"/>';
    out += '</filter></defs><g filter="url(#' + id + ')">';
    for (var i = 0; i < dots.length; i++) {
      var d = dots[i];
      out += '<circle class="cnu-dot' + (d.core ? ' cnu-dot--core' : '') + '" r="4.6" cx="0" cy="0"' +
        ' style="--x:' + d.x + 'px;--y:' + d.y + 'px;--i:' + i + '"/>';
    }
    out += '</g>';
    out += '<circle class="cnu-resolve" cx="0" cy="0" r="11.5"/></svg>';
    return out;
  }

  function inline(size) {
    var cls = 'cnu-loader' + (size ? ' cnu-loader--' + size : '');
    return '<span class="' + cls + '" role="status" aria-label="جارٍ التحميل">' + svgMarkup(size) + '</span>';
  }

  /* يستبدل أي عنصر <... data-cnu-loader="sm|md|lg|onDark"> بالمؤشر */
  function mount(root) {
    var scope = root || document;
    var nodes = scope.querySelectorAll('[data-cnu-loader]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var spec = el.getAttribute('data-cnu-loader') || 'lg';
      var cls = 'cnu-loader';
      spec.split(/\s+/).forEach(function (s) { if (s) cls += ' cnu-loader--' + s; });
      el.innerHTML = '<span class="' + cls + '" role="status" aria-label="جارٍ التحميل">' + svgMarkup() + '</span>';
      el.removeAttribute('data-cnu-loader');
    }
  }

  /* تنفيذ بعد حد أدنى من الزمن حتى لا يظهر المؤشر ويختفي في لمحة */
  function afterMin(fn, ms) {
    var wait = Math.max(0, (ms || 820) - (Date.now() - START));
    return window.setTimeout(fn, wait);
  }


  /* =========================================================
     2) شريط التنقّل السفلي المتحوّل
     ========================================================= */
  var NS = 'http://www.w3.org/2000/svg';
  var H = 60, R = 20, GAP = 7, RG = R + GAP, CY = -2;

  function arcSeg(cx, cy, r, a0, a1, out) {
    var n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2)));
    var da = (a1 - a0) / n, k = 4 / 3 * Math.tan(da / 4);
    for (var i = 0; i < n; i++) {
      var s = a0 + i * da, e = s + da;
      var x0 = cx + r * Math.cos(s), y0 = cy + r * Math.sin(s);
      var x1 = cx + r * Math.cos(e), y1 = cy + r * Math.sin(e);
      out.push('C' + (x0 - r * Math.sin(s) * k).toFixed(2) + ',' + (y0 + r * Math.cos(s) * k).toFixed(2) +
        ' ' + (x1 + r * Math.sin(e) * k).toFixed(2) + ',' + (y1 - r * Math.cos(e) * k).toFixed(2) +
        ' ' + x1.toFixed(2) + ',' + y1.toFixed(2));
    }
  }

  function navPath(W, cx) {
    var CR = 12, dy = CY, dx = Math.sqrt(Math.max(1, RG * RG - dy * dy));
    var phi = 0.42, f = Math.min(22, Math.max(12, (W - 2 * dx) * 0.18));
    var a1 = Math.atan2(-dy, -dx), a2 = Math.atan2(-dy, dx);
    var aL = a1 - phi, aR = a2 + phi;
    var x1 = cx - dx, x2 = cx + dx;
    var pL = [cx + RG * Math.cos(aL), CY + RG * Math.sin(aL)];
    var pR = [cx + RG * Math.cos(aR), CY + RG * Math.sin(aR)];
    var tL = [-Math.sin(aL), Math.cos(aL)];
    var tR = [-Math.sin(aR), Math.cos(aR)];
    var startL = Math.max(x1 - f, CR), startR = Math.min(x2 + f, W - CR);
    var kR = Math.max(8, Math.abs(startR - pR[0]) * 0.5);
    var kL = Math.max(8, Math.abs(pL[0] - startL) * 0.5);
    var d = ['M' + (W - CR).toFixed(2) + ',0'];
    d.push('L' + startR.toFixed(2) + ',0');
    d.push('C' + (startR - kR).toFixed(2) + ',0 ' + (pR[0] - tR[0] * kR).toFixed(2) + ',' + (pR[1] - tR[1] * kR).toFixed(2) + ' ' + pR[0].toFixed(2) + ',' + pR[1].toFixed(2));
    arcSeg(cx, CY, RG, aR, aL, d);
    d.push('C' + (pL[0] + tL[0] * kL).toFixed(2) + ',' + (pL[1] + tL[1] * kL).toFixed(2) + ' ' + (startL + kL).toFixed(2) + ',0 ' + startL.toFixed(2) + ',0');
    d.push('L' + CR.toFixed(2) + ',0');
    d.push('A' + CR + ',' + CR + ' 0 0 0 0,' + CR);
    d.push('L0,' + (H - CR) + 'A' + CR + ',' + CR + ' 0 0 0 ' + CR + ',' + H);
    d.push('L' + (W - CR) + ',' + H + 'A' + CR + ',' + CR + ' 0 0 0 ' + W + ',' + (H - CR));
    d.push('L' + W + ',' + CR + 'A' + CR + ',' + CR + ' 0 0 0 ' + (W - CR) + ',0 Z');
    return d.join('');
  }

  function upgradeNav(nav) {
    if (nav.dataset.cnuNav || nav.dataset.cnuOff !== undefined) return;
    var items = [].filter.call(nav.children, function (el) { return el.tagName === 'A' || el.tagName === 'BUTTON'; });
    if (items.length < 2) return;
    nav.dataset.cnuNav = '1';
    nav.classList.add('cnu-nav');

    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'cnu-nav-svg');
    svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS(NS, 'path');
    path.setAttribute('class', 'cnu-nav-path');
    svg.appendChild(path);
    var bubble = document.createElement('span');
    bubble.className = 'cnu-bubble';
    bubble.setAttribute('aria-hidden', 'true');
    var icon = document.createElement('i');
    bubble.appendChild(icon);
    nav.insertBefore(svg, nav.firstChild);
    nav.insertBefore(bubble, nav.firstChild);

    var target = 0, cur = 0, W = 0, timer = 0;
    var reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false;

    function centerOf(el) {
      var nr = nav.getBoundingClientRect(), er = el.getBoundingClientRect();
      return er.left - nr.left + er.width / 2;
    }
    function active() {
      for (var i = 0; i < items.length; i++) if (items[i].classList.contains('active')) return items[i];
      return null;
    }
    function apply(x) {
      cur = x;
      bubble.style.transform = 'translate3d(' + (x - R).toFixed(2) + 'px,' + (CY - R) + 'px,0)';
      path.setAttribute('d', navPath(W, x));
    }
    function animateTo(to) {
      window.clearInterval(timer);
      var from = cur, t0 = Date.now(), dur = 470;
      timer = window.setInterval(function () {
        var p = Math.min(1, (Date.now() - t0) / dur);
        var e = 1 - Math.pow(1 - p, 3);
        apply(from + (to - from) * e);
        if (p >= 1) { window.clearInterval(timer); apply(to); }
      }, 16);
    }
    function measure() {
      W = nav.clientWidth || nav.getBoundingClientRect().width;
      if (W < 1) return;
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      var a = active();
      if (a) { target = centerOf(a); apply(target); }
    }
    function sync(instant) {
      var a = active();
      if (!a || W < 1) return;
      target = centerOf(a);
      var src = a.querySelector('i');
      if (src) icon.className = src.className;
      for (var i = 0; i < items.length; i++) {
        items[i].classList.toggle('cnu-is-active', items[i] === a);
      }
      bubble.classList.add('cnu-swap');
      window.setTimeout(function () { bubble.classList.remove('cnu-swap'); }, 480);
      if (instant || reduce) { apply(target); return; }
      animateTo(target);
    }

    measure();
    sync(true);
    window.addEventListener('resize', function () { measure(); }, { passive: true });
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        if (items.indexOf(muts[i].target) >= 0) { sync(false); return; }
      }
    }).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  function upgradeNavs(root) {
    var list = (root || document).querySelectorAll('nav.bottom-nav');
    for (var i = 0; i < list.length; i++) upgradeNav(list[i]);
  }
  upgradeNavs(document);

  window.CNU = { inline: inline, mount: mount, afterMin: afterMin };

  /* يلتقط أي مؤشر يُضاف لاحقًا عبر innerHTML (قوائم، لوحات، صفوف) */
  if (window.MutationObserver) {
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var added = muts[i].addedNodes;
        for (var k = 0; k < added.length; k++) {
          var n = added[k];
          if (n.nodeType !== 1) continue;
          if (n.hasAttribute && n.hasAttribute('data-cnu-loader')) { mount(n.parentNode || document); return; }
          if (n.querySelector && n.querySelector('[data-cnu-loader]')) { mount(n); return; }
        }
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { mount(document); }, { once: true });
  } else {
    mount(document);
  }
})();
