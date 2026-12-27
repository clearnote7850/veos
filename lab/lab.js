/* ========== المختبر — بيرسم السجل ==========
   بيقرا window.LAB_EXPERIMENTS من experiments.js وبيبني الكروت.
   مش بيتكلم مع أي حاجة برّه الصفحة. */
(function () {
  'use strict';

  var host = document.getElementById('groups');
  if (!host) return;

  var data = Array.isArray(window.LAB_EXPERIMENTS) ? window.LAB_EXPERIMENTS.slice() : [];

  var AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var GROUPS = [
    { key: 'ready', label: 'جاهز', en: 'ready' },
    { key: 'wip', label: 'قيد الشغل', en: 'in progress' }
  ];

  function arNum(value) {
    return String(value).replace(/\d/g, function (d) { return AR_DIGITS[Number(d)]; });
  }

  function arDate(iso) {
    if (!iso) return '';
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return iso;
    var month = parseInt(m[2], 10) - 1;
    if (month < 0 || month > 11) return iso;
    return arNum(parseInt(m[3], 10)) + ' ' + MONTHS[month] + ' ' + arNum(m[1]);
  }

  function node(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  function statusKey(item) {
    return item.status === 'ready' ? 'ready' : 'wip';
  }

  function statusLabel(item) {
    return statusKey(item) === 'ready' ? 'جاهز' : 'قيد الشغل';
  }

  function card(item) {
    var href = item.href || ('./' + item.slug + '/');
    var a = node('a', 'card');
    a.href = href;
    if (/^https?:/i.test(href)) {
      a.target = '_blank';
      a.rel = 'noopener';
    }

    var top = node('div', 'card-top');
    top.appendChild(node('h3', 'card-name', item.name || item.slug || 'تجربة'));
    top.appendChild(node('span', 'chip chip--' + statusKey(item), statusLabel(item)));
    a.appendChild(top);

    if (item.en) a.appendChild(node('p', 'card-slug', item.en));
    if (item.desc) a.appendChild(node('p', 'card-desc', item.desc));

    var foot = node('div', 'card-foot');
    foot.appendChild(node('span', 'card-date', arDate(item.date)));

    if (item.where) {
      var where = node('span', 'card-where');
      where.appendChild(node('span', 'lbl', 'الكود في'));
      var code = node('code', null, item.where);
      code.setAttribute('dir', 'ltr');
      where.appendChild(code);
      foot.appendChild(where);
    }

    var go = node('span', 'card-go', '←');
    go.setAttribute('aria-hidden', 'true');
    foot.appendChild(go);

    a.appendChild(foot);
    return a;
  }

  function byNewest(a, b) {
    var da = String(a.date || '');
    var db = String(b.date || '');
    if (da !== db) return db.localeCompare(da);
    return String(a.name || '').localeCompare(String(b.name || ''), 'ar');
  }

  var shown = 0;

  GROUPS.forEach(function (group) {
    var items = data.filter(function (item) { return statusKey(item) === group.key; }).sort(byNewest);
    if (!items.length) return;
    shown += items.length;

    var section = node('section', 'group');
    var head = node('div', 'group-head');
    head.appendChild(node('h2', 'group-title', group.label));
    head.appendChild(node('span', 'group-count', arNum(items.length)));
    head.appendChild(node('span', 'group-en', group.en));
    section.appendChild(head);

    var grid = node('div', 'cards');
    items.forEach(function (item) { grid.appendChild(card(item)); });
    section.appendChild(grid);
    host.appendChild(section);
  });

  if (!shown) {
    host.appendChild(node('p', 'empty', 'لسه مفيش تجارب مسجّلة. أول تجربة بتتضاف بسطر واحد في السجل.'));
  }
})();
