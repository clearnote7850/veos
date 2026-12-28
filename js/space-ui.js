/* ============================================================
   js/space-ui.js — واجهة الحلقات (المرحلة الأولى، الخطوة 1أ)
   ------------------------------------------------------------
   ثلاث شاشات فوق نواة واحدة (space-core.js):
     directory : قائمة الحلقات + البحث + الإنشاء + دعواتي
     halqa     : حلقة واحدة (معاينة، انضمام، أعضاء، دعوات، طلبات)
     join      : صفحة رابط الدعوة
   الشاشة تُركّب داخل أي عنصر (mount)، فيمكن نقلها إلى تبويب داخل
   chat.html لاحقاً دون إعادة كتابة: نفس الواجهة، حاوية أخرى.
   ============================================================ */

import {
  SpaceCore, SPACE_LIMITS, HALQA_VIS, MEMBER_ROLE, INVITE_MODE,
} from './space-core.js';

/* ------------------------------------------------------------
   1) أدوات DOM صغيرة
   ------------------------------------------------------------ */

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const ICONS = {
  back: 'M9 18l6-6-6-6',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
  plus: 'M12 5v14M5 12h14',
  chevron: 'M15 18l-6-6 6-6',
  users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20',
  check: 'M20 6L9 17l-5-5',
  x: 'M18 6L6 18M6 6l12 12',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 6v6l4 2',
  camera: 'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  door: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z',
  reply: 'M9 17l-5-5 5-5M4 12h11a5 5 0 0 1 5 5v2',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z',
  forward: 'M15 17l5-5-5-5M20 12H9a5 5 0 0 0-5 5v2',
  mic: 'M12 2a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3zM19 11a7 7 0 0 1-14 0M12 18v4M8 22h8',
  play: 'M6 4l14 8-14 8z',
  pause: 'M8 4h4v16H8zM16 4h4v16h-4z',
  smile: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01',
};

function icon(name, cls = '') {
  const span = h('span', { class: cls, 'aria-hidden': 'true' });
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[name] || ''}"/></svg>`;
  return span;
}

const initialOf = (name) => (String(name || '').trim().charAt(0) || '؟').toUpperCase();

function avatar(name, photo, cls = '') {
  const el = h('span', { class: `sp-avatar ${cls}`.trim(), 'aria-hidden': 'true' });
  const src = String(photo || '');
  if (/^https:\/\//.test(src)) {
    const img = h('img', { src, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
    img.addEventListener('error', () => { img.remove(); el.textContent = initialOf(name); });
    el.append(img);
  } else {
    el.textContent = initialOf(name);
  }
  return el;
}

const arNum = (n) => new Intl.NumberFormat('ar-EG').format(Number(n) || 0);

function membersLabel(n) {
  const count = Number(n) || 0;
  if (count === 1) return 'عضو واحد';
  if (count === 2) return 'عضوان';
  return `${arNum(count)} عضو`;
}

function timeAgo(ms) {
  if (!ms) return '';
  const diff = Date.now() - ms;
  if (diff < 60000) return 'الآن';
  const mins = Math.round(diff / 60000);
  if (mins < 60) return `قبل ${arNum(mins)} دقيقة`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `قبل ${arNum(hours)} ساعة`;
  const days = Math.round(hours / 24);
  if (days < 30) return `قبل ${arNum(days)} يوم`;
  return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long' }).format(new Date(ms));
}

const visChip = (vis) => {
  const label = vis === HALQA_VIS.INVITE ? 'بالدعوة'
    : vis === HALQA_VIS.REQUEST ? 'بطلب انتساب' : 'عامة';
  const ic = vis === HALQA_VIS.INVITE ? 'lock' : vis === HALQA_VIS.REQUEST ? 'shield' : 'globe';
  return h('span', { class: `sp-chip ${vis === HALQA_VIS.INVITE ? 'sp-chip--gold' : ''}`.trim() },
    icon(ic), label);
};

/* ------------------------------------------------------------
   2) تنبيهات وحوارات
   ------------------------------------------------------------ */

function ensureToasts() {
  let host = document.querySelector('.sp-toasts');
  if (!host) {
    host = h('div', { class: 'sp-toasts', role: 'status', 'aria-live': 'polite' });
    document.body.append(host);
  }
  return host;
}

function toast(type, text) {
  const host = ensureToasts();
  const el = h('div', { class: `sp-toast is-${type || 'info'}`, text: String(text || '') });
  host.append(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

/** حوار تأكيد بسيط */
function confirmDialog({ title, body, confirmText = 'تأكيد', danger = false }) {
  return new Promise((resolve) => {
    const overlay = h('div', { class: 'sp-dialog', role: 'dialog', 'aria-modal': 'true' });
    const close = (val) => {
      overlay.classList.remove('is-open');
      setTimeout(() => overlay.remove(), 200);
      resolve(val);
    };
    const panel = h('div', { class: 'sp-dialog__panel' },
      h('h3', { text: title }),
      body ? h('p', { text: body }) : null,
      h('div', { class: 'sp-dialog__actions' },
        h('button', { class: 'sp-btn sp-btn--ghost', type: 'button', onclick: () => close(false) }, 'إلغاء'),
        h('button', {
          class: `sp-btn ${danger ? 'sp-btn--danger' : ''}`.trim(),
          type: 'button',
          onclick: () => close(true),
        }, confirmText)));
    overlay.append(panel);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(false); });
    document.body.append(overlay);
    requestAnimationFrame(() => overlay.classList.add('is-open'));
  });
}

/** ورقة سفلية تُبنى بمحتوى جاهز */
function openSheet({ title, body, actions }) {
  const overlay = h('div', { class: 'sp-sheet', role: 'dialog', 'aria-modal': 'true' });
  const close = () => {
    overlay.classList.remove('is-open');
    setTimeout(() => overlay.remove(), 220);
  };
  const panel = h('div', { class: 'sp-sheet__panel' },
    h('div', { class: 'sp-sheet__head' },
      h('h2', { text: title }),
      h('button', { class: 'sp-sheet__close', type: 'button', 'aria-label': 'إغلاق', onclick: close }, icon('x'))),
    body,
    actions ? h('div', { class: 'sp-sheet__actions' }, actions) : null);
  overlay.append(panel);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
  requestAnimationFrame(() => overlay.classList.add('is-open'));
  return { close, panel };
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (err) { /* نكمل بالطريقة البديلة */ }
  try {
    const area = h('textarea', { style: 'position:fixed;opacity:0' });
    area.value = text;
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch (err) {
    return false;
  }
}

const errText = (err) => (err && (err.message || err.code)) || 'حدث خطأ غير متوقع';

/** يلفّ الإجراء: يعطّل الزر أثناء التنفيذ ويعرض الخطأ */
function action(btn, fn) {
  return async (ev) => {
    if (ev) ev.preventDefault();
    if (!btn) { await fn(); return; }
    if (btn.dataset.busy === '1') return;
    btn.dataset.busy = '1';
    btn.disabled = true;
    try {
      await fn();
    } catch (err) {
      console.warn('[SpaceUI]', err);
      toast('danger', errText(err));
    } finally {
      btn.dataset.busy = '0';
      btn.disabled = false;
    }
  };
}

/* ------------------------------------------------------------
   3) الحالة المحلية للواجهة
   ------------------------------------------------------------ */

const U = {
  root: null,
  page: 'directory',
  opts: {},
  query: '',
  found: [],
  searchTimer: null,
  tab: 'overview',
  halqa: null,
  members: [],
  requests: [],
  mine: [],
  invitations: [],
  links: [],
  offs: [],
  messages: [],
  replyTo: '',
  editId: '',
  draft: '',
  uid: '',
};

function off(fn) {
  if (typeof fn === 'function') U.offs.push(fn);
}

function clearOffs() {
  U.offs.splice(0).forEach((fn) => { try { fn(); } catch (e) { /* تجاهل */ } });
}

/* ------------------------------------------------------------
   4) قائمة الحلقات (directory)
   ------------------------------------------------------------ */

function halqaCard(view, { showJoin = false } = {}) {
  const card = h('button', { class: 'sp-halqa', type: 'button' },
    avatar(view.name, view.photo),
    h('span', { class: 'sp-halqa__main' },
      h('span', { class: 'sp-halqa__name', text: view.name }),
      view.desc ? h('span', { class: 'sp-halqa__desc', text: view.desc }) : null,
      h('span', { class: 'sp-halqa__foot' },
        visChip(view.visibility),
        h('span', { class: 'sp-chip' }, icon('users'), membersLabel(view.memberCount)),
        view.isMember ? h('span', { class: 'sp-chip sp-chip--ok' }, 'عضو') : null,
        showJoin && !view.isMember && view.visibility === HALQA_VIS.PUBLIC
          ? h('span', { class: 'sp-chip sp-chip--navy' }, 'انضم مباشرة')
          : null)),
    h('span', { class: 'sp-halqa__go' }, icon('chevron')));
  card.addEventListener('click', () => {
    if (typeof U.opts.onOpenHalqa === 'function') { U.opts.onOpenHalqa(view.id); return; }
    location.href = `halqa.html?c=${encodeURIComponent(view.id)}`;
  });
  return card;
}

function inviteCard(inv) {
  const acceptBtn = h('button', { class: 'sp-btn sp-btn--sm', type: 'button' }, 'انضمام');
  const declineBtn = h('button', { class: 'sp-btn sp-btn--sm sp-btn--ghost', type: 'button' }, 'تجاهل');
  acceptBtn.addEventListener('click', action(acceptBtn, async () => {
    await SpaceCore.acceptInvitation(inv.halqaId);
    if (typeof U.opts.onOpenHalqa === 'function') { U.opts.onOpenHalqa(inv.halqaId); return; }
    location.href = `halqa.html?c=${encodeURIComponent(inv.halqaId)}`;
  }));
  declineBtn.addEventListener('click', action(declineBtn, async () => {
    await SpaceCore.declineInvitation(inv.halqaId);
  }));
  return h('div', { class: 'sp-invite' },
    h('div', { class: 'sp-invite__top' },
      avatar(inv.halqaName, ''),
      h('div', { style: 'flex:1 1 auto;min-width:0' },
        h('div', { class: 'sp-invite__name', text: inv.halqaName }),
        h('div', { class: 'sp-invite__from', text: `دعوة من ${inv.fromName} · ${timeAgo(inv.createdAt)}` }))),
    h('div', { class: 'sp-invite__actions' }, acceptBtn, declineBtn));
}

function renderDirectory() {
  const root = U.root;
  root.replaceChildren();

  const newBtn = h('button', { class: 'sp-btn sp-btn--sm', type: 'button' }, icon('plus'), 'حلقة جديدة');
  newBtn.addEventListener('click', () => openCreateSheet());

  const searchInput = h('input', {
    type: 'search',
    placeholder: 'ابحث باسم الحلقة',
    autocomplete: 'off',
    'aria-label': 'بحث في الحلقات',
  });
  searchInput.value = U.query;

  const invitesSection = h('section', { class: 'sp-section', hidden: true });
  const mineSection = h('section', { class: 'sp-section' });
  const foundSection = h('section', { class: 'sp-section' });

  const backEl = U.opts.embedded
    ? h('button', { class: 'sp-back', type: 'button', onclick: () => U.opts.onBack && U.opts.onBack() }, icon('back'), 'الدردشات')
    : h('a', { class: 'sp-back', href: 'chat.html' }, icon('back'), 'الدردشات');

  const page = h('div', { class: 'sp-page' },
    h('header', { class: 'sp-topbar' },
      backEl,
      h('h1', { text: 'الحلقات' }),
      newBtn),
    h('div', { class: 'sp-search' }, icon('search'), searchInput),
    invitesSection,
    mineSection,
    foundSection);

  root.append(page);
  U.els = { invitesSection, mineSection, foundSection, searchInput };

  const runSearch = () => {
    const q = searchInput.value.trim();
    U.query = q;
    clearTimeout(U.searchTimer);
    U.searchTimer = setTimeout(async () => {
      try {
        if (!q) {
          await SpaceCore.browseHalqat();
        } else if (q.length >= SPACE_LIMITS.SEARCH_MIN) {
          await SpaceCore.searchHalqat(q);
        } else {
          U.found = [];
          renderFound();
        }
      } catch (err) {
        toast('danger', errText(err));
      }
    }, 260);
  };
  searchInput.addEventListener('input', runSearch);

  renderInvites();
  renderMine();
  renderFound();

  SpaceCore.browseHalqat().catch((err) => {
    if (err?.code === 'permission-denied') {
      renderFound('لا يمكن عرض الحلقات الآن. لم تُنشر قواعد Firestore الجديدة بعد.');
      return;
    }
    toast('danger', errText(err));
  });
}

function renderInvites() {
  const section = U.els?.invitesSection;
  if (!section) return;
  const list = U.invitations || [];
  section.hidden = !list.length;
  section.replaceChildren();
  if (!list.length) return;
  section.append(
    h('div', { class: 'sp-section__head' },
      h('h2', { text: 'دعواتي' }),
      h('span', { class: 'sp-count', text: arNum(list.length) })),
    ...list.map(inviteCard));
}

function renderMine() {
  const section = U.els?.mineSection;
  if (!section) return;
  const list = (U.mine || []).filter((x) => !x.archived);
  section.replaceChildren();
  section.append(
    h('div', { class: 'sp-section__head' },
      h('h2', { text: 'حلقاتي' }),
      h('span', { class: 'sp-count', text: list.length ? arNum(list.length) : '' })));
  if (!list.length) {
    section.append(h('div', { class: 'sp-empty sp-card' },
      h('strong', { text: 'لا توجد حلقات بعد' }),
      'أنشئ حلقة لمجموعتك، أو ابحث عن حلقة وانضم إليها.'));
    return;
  }
  section.append(...list.map((x) => halqaCard(x)));
}

function renderFound(emptyText) {
  const section = U.els?.foundSection;
  if (!section) return;
  const list = U.found || [];
  const searching = !!U.query;
  section.replaceChildren();
  section.append(h('div', { class: 'sp-section__head' },
    h('h2', { text: searching ? 'نتائج البحث' : 'حلقات متاحة' }),
    h('span', { class: 'sp-count', text: list.length ? arNum(list.length) : '' })));
  if (!list.length) {
    section.append(h('div', { class: 'sp-empty sp-card' },
      h('strong', { text: searching ? 'لا توجد حلقة بهذا الاسم' : 'لا توجد حلقات متاحة الآن' }),
      emptyText || (searching
        ? 'جرّب بداية الاسم فقط، فالبحث يطابق أول الكلمة.'
        : 'الحلقات الخاصة بالدعوة لا تظهر في القائمة.')));
    return;
  }
  section.append(...list.map((x) => halqaCard(x, { showJoin: true })));
}

/* ------------------------------------------------------------
   5) ورقة إنشاء حلقة
   ------------------------------------------------------------ */

function openCreateSheet() {
  let photoUrl = '';
  let visibility = HALQA_VIS.PUBLIC;

  const nameInput = h('input', {
    class: 'sp-input',
    type: 'text',
    maxlength: String(SPACE_LIMITS.NAME_MAX),
    placeholder: 'مثال: حلقة التشريح — الفرقة الأولى',
  });
  const descInput = h('textarea', {
    class: 'sp-textarea',
    maxlength: String(SPACE_LIMITS.DESC_MAX),
    placeholder: 'سطر أو سطران يوضحان هدف الحلقة',
  });
  const photoInput = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const photoState = h('span', { class: 'sp-hint', text: 'اختياري' });
  const photoBtn = h('button', { class: 'sp-btn sp-btn--sm sp-btn--ghost', type: 'button' }, icon('camera'), 'صورة الحلقة');

  photoBtn.addEventListener('click', () => photoInput.click());
  photoInput.addEventListener('change', async () => {
    const file = photoInput.files?.[0];
    if (!file) return;
    photoState.textContent = 'جارٍ الرفع…';
    photoBtn.disabled = true;
    try {
      const { uploadChatImage } = await import('../shared.js');
      photoUrl = await uploadChatImage(file);
      photoState.textContent = 'تم رفع الصورة';
    } catch (err) {
      console.warn('[SpaceUI] photo upload', err);
      photoState.textContent = 'تعذّر رفع الصورة، يمكنك المتابعة بدونها';
      photoUrl = '';
    } finally {
      photoBtn.disabled = false;
    }
  });

  const choices = [
    { id: HALQA_VIS.PUBLIC, title: 'عامة', desc: 'تظهر في البحث، وأي طالب يستطيع الانضمام مباشرة.' },
    { id: HALQA_VIS.REQUEST, title: 'بطلب انتساب', desc: 'تظهر في البحث، والطالب يطلب ويوافق المؤسِّس.' },
    { id: HALQA_VIS.INVITE, title: 'بالدعوة', desc: 'لا تظهر في البحث، والدخول برابط دعوة أو دعوة باسمه.' },
  ].map((c) => {
    const input = h('input', { type: 'radio', name: 'sp-vis', value: c.id, checked: c.id === visibility });
    const label = h('label', { class: `sp-choice ${c.id === visibility ? 'is-on' : ''}`.trim() },
      input,
      h('span', { class: 'sp-choice__body' },
        h('span', { class: 'sp-choice__title', text: c.title }),
        h('span', { class: 'sp-choice__desc', text: c.desc })));
    input.addEventListener('change', () => {
      visibility = c.id;
      label.parentElement.querySelectorAll('.sp-choice').forEach((el) => el.classList.remove('is-on'));
      label.classList.add('is-on');
    });
    return label;
  });

  const createBtn = h('button', { class: 'sp-btn', type: 'button' }, 'إنشاء الحلقة');
  const sheet = openSheet({
    title: 'حلقة جديدة',
    body: h('div', null,
      h('div', { class: 'sp-field' }, h('label', { text: 'اسم الحلقة' }), nameInput),
      h('div', { class: 'sp-field' },
        h('label', { text: 'الوصف' }), descInput,
        h('span', { class: 'sp-hint', text: 'يظهر في المعاينة قبل الانضمام' })),
      h('div', { class: 'sp-field' },
        h('label', { text: 'الصورة' }),
        h('div', { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap' }, photoBtn, photoState),
        photoInput),
      h('div', { class: 'sp-field' },
        h('label', { text: 'من يستطيع الانضمام' }),
        h('div', { class: 'sp-choices' }, ...choices))),
    actions: [createBtn],
  });

  createBtn.addEventListener('click', action(createBtn, async () => {
    const name = nameInput.value.trim();
    if (name.length < SPACE_LIMITS.NAME_MIN) {
      toast('danger', 'اكتب اسم الحلقة أولاً');
      nameInput.focus();
      return;
    }
    const { id } = await SpaceCore.createHalqa({
      name,
      desc: descInput.value,
      photo: photoUrl,
      visibility,
    });
    sheet.close();
    if (typeof U.opts.onOpenHalqa === 'function') { U.opts.onOpenHalqa(id); return; }
    location.href = `halqa.html?c=${encodeURIComponent(id)}`;
  }));

  setTimeout(() => nameInput.focus(), 220);
}

/* ------------------------------------------------------------
   6) صفحة الحلقة (halqa)
   ------------------------------------------------------------ */

function viewSig(view) {
  if (!view) return 'none';
  const pending = (U.requests || []).filter((r) => r.status === 'pending').length;
  return [
    view.id, view.name, view.desc, view.photo, view.visibility, view.memberCount,
    view.status, view.role, view.isMember, view.isManager, view.ownerName,
    view.myRequest ? `${view.myRequest.status}:${view.myRequest.cooldownUntil || 0}` : '',
    U.tab, (U.members || []).length, pending, (U.links || []).length,
  ].join('|');
}

function renderHalqa(force = false) {
  const root = U.root;
  const view = U.halqa;
  const sig = viewSig(view);
  if (!force && sig === U.sig) return;
  U.sig = sig;
  root.replaceChildren();

  const backEl = U.opts.embedded
    ? h('button', { class: 'sp-back', type: 'button', onclick: () => U.opts.onBack && U.opts.onBack() }, icon('back'), 'الحلقات')
    : h('a', { class: 'sp-back', href: 'halqat.html' }, icon('back'), 'الحلقات');

  const page = h('div', { class: 'sp-page' },
    h('header', { class: 'sp-topbar' },
      backEl,
      h('h1', { text: view ? view.name : 'الحلقة' })));

  root.append(page);

  if (!view) {
    page.append(h('div', { class: 'sp-empty sp-card' },
      h('strong', { text: 'جارٍ التحميل…' })));
    return;
  }

  page.append(renderCover(view), renderTabs(view), renderTabBody(view));
}

function renderCover(view, opts = {}) {
  const cover = h('div', { class: 'sp-cover' });

  if (view.photo) {
    const media = h('div', { class: 'sp-cover__media' });
    media.append(h('img', { src: view.photo, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' }));
    cover.append(media);
  }

  const actions = h('div', { class: 'sp-cover__actions' });

  if (view.isMember) {
    actions.append(h('span', { class: 'sp-chip sp-chip--gold' }, roleLabelOf(view.role)));
    const leaveBtn = view.isOwner
      ? null
      : h('button', { class: 'sp-btn sp-btn--sm sp-btn--danger', type: 'button' }, icon('door'), 'مغادرة');
    if (leaveBtn) leaveBtn.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'مغادرة الحلقة',
        body: 'ستخرج من الحلقة، ويمكنك العودة بدعوة جديدة. رسائلك تبقى باسمك.',
        confirmText: 'مغادرة',
        danger: true,
      });
      if (!ok) return;
      try {
        await SpaceCore.leaveHalqa(view.id);
        if (typeof U.opts.onBack === 'function') U.opts.onBack();
        else location.href = 'halqat.html';
      } catch (err) {
        toast('danger', errText(err));
      }
    });
    if (leaveBtn) actions.append(leaveBtn);
  } else if (view.archived) {
    actions.append(h('span', { class: 'sp-chip' }, 'مؤرشفة'));
  } else if (view.visibility === HALQA_VIS.PUBLIC) {
    const joinBtn = h('button', { class: 'sp-btn sp-btn--sm', type: 'button' }, icon('check'), 'انضم إلى الحلقة');
    joinBtn.addEventListener('click', action(joinBtn, async () => {
      await SpaceCore.joinPublic(view.id);
    }));
    actions.append(joinBtn);
  } else if (view.visibility === HALQA_VIS.REQUEST) {
    const req = view.myRequest;
    if (req && req.status === 'pending') {
      const cancelBtn = h('button', { class: 'sp-btn sp-btn--sm sp-btn--ghost', type: 'button' }, 'إلغاء الطلب');
      cancelBtn.addEventListener('click', action(cancelBtn, async () => {
        await SpaceCore.cancelRequest(view.id);
      }));
      actions.append(h('span', { class: 'sp-chip' }, 'طلبك في انتظار القرار'), cancelBtn);
    } else {
      const askBtn = h('button', { class: 'sp-btn sp-btn--sm', type: 'button' }, 'اطلب الانتساب');
      askBtn.addEventListener('click', () => openRequestSheet(view));
      actions.append(askBtn);
      if (req && req.status === 'rejected' && req.cooldownUntil > Date.now()) {
        const days = Math.ceil((req.cooldownUntil - Date.now()) / 86400000);
        actions.append(h('span', { class: 'sp-chip' }, `إعادة الطلب بعد ${arNum(days)} يوم`));
      }
    }
  } else {
    actions.append(h('span', { class: 'sp-chip sp-chip--gold' }, icon('lock'), 'بالدعوة فقط'));
  }

  cover.append(h('div', { class: 'sp-cover__body' },
    h('div', { class: 'sp-cover__head' },
      avatar(view.name, view.photo, 'sp-avatar--lg'),
      h('div', { class: 'sp-cover__id' },
        h('h2', { class: 'sp-cover__name', text: view.name }),
        h('div', { class: 'sp-cover__meta' },
          visChip(view.visibility),
          h('span', { class: 'dot' }),
          h('span', { text: membersLabel(view.memberCount) }),
          h('span', { class: 'dot' }),
          h('span', { text: `المؤسِّس ${view.ownerName}` })))),
    view.desc ? h('p', { class: 'sp-cover__desc', text: view.desc }) : null,
    opts.actions === false ? null : actions));
  return cover;
}

function roleLabelOf(role) {
  if (role === MEMBER_ROLE.OWNER) return 'المؤسِّس';
  if (role === MEMBER_ROLE.ADMIN) return 'وكيل';
  return 'عضو';
}

function renderTabs(view) {
  const tabs = [];
  if (view.isMember) tabs.push({ id: 'messages', label: 'الرسائل' });
  tabs.push({ id: 'overview', label: 'نظرة عامة' }, { id: 'members', label: 'الأعضاء' });
  if (view.isManager) {
    tabs.push({ id: 'invites', label: 'الدعوات' });
    tabs.push({ id: 'requests', label: 'الطلبات', badge: (U.requests || []).length });
  }
  const bar = h('div', { class: 'sp-tabs', role: 'tablist' });
  for (const t of tabs) {
    const btn = h('button', {
      class: `sp-tab ${U.tab === t.id ? 'is-on' : ''}`.trim(),
      type: 'button',
      role: 'tab',
      'aria-selected': U.tab === t.id ? 'true' : 'false',
    }, t.label, t.badge ? h('span', { class: 'sp-tab__badge', text: arNum(t.badge) }) : null);
    btn.addEventListener('click', () => {
      U.tab = t.id;
      renderHalqa(true);
    });
    bar.append(btn);
  }
  return bar;
}

function renderTabBody(view) {
  const body = h('div', { class: 'sp-section' });
  if (U.tab === 'messages' && view.isMember) return renderMessagesTab(view);
  if (U.tab === 'members') return renderMembers(view);
  if (U.tab === 'invites' && view.isManager) return renderInvitesTab(view);
  if (U.tab === 'requests' && view.isManager) return renderRequestsTab(view);
  return renderOverview(view);
}

function renderOverview(view) {
  const wrap = h('div', { class: 'sp-section' });
  const rows = h('div', { class: 'sp-card' });

  const info = [
    ['النوع', view.visibility === HALQA_VIS.INVITE ? 'خاصة بالدعوة'
      : view.visibility === HALQA_VIS.REQUEST ? 'بطلب انتساب' : 'عامة'],
    ['الأعضاء', membersLabel(view.memberCount)],
    ['المؤسِّس', view.ownerName],
    ['أُنشئت', view.createdAt ? timeAgo(view.createdAt) : '—'],
  ];
  for (const [k, v] of info) {
    rows.append(h('div', { class: 'sp-row', style: 'cursor:default' },
      h('span', { class: 'sp-row__main' }, h('span', { class: 'sp-row__title', text: k })),
      h('span', { class: 'sp-row__end' }, h('span', { class: 'sp-row__sub', text: v }))));
  }
  wrap.append(rows);

  if (view.isManager) {
    const modes = [
      { id: 'all', label: 'كل الأعضاء يكتبون' },
      { id: 'admins', label: 'الوكلاء فقط يكتبون' },
    ];
    const current = view.whoCanWrite || 'all';
    const row = h('div', { class: 'sp-card', style: 'padding:12px 14px;margin-top:12px' },
      h('div', { style: 'font-weight:800;font-size:13.5px;margin-bottom:8px', text: 'من يكتب في الحلقة' }),
      h('div', { class: 'sp-choices' }, ...modes.map((mo) => {
        const input = h('input', { type: 'radio', name: 'sp-who', value: mo.id, checked: mo.id === current });
        input.addEventListener('change', async () => {
          try { await SpaceCore.setWhoCanWrite(view.id, mo.id); } catch (err) { toast('danger', errText(err)); }
        });
        return h('label', { class: `sp-choice ${mo.id === current ? 'is-on' : ''}`.trim(), style: 'padding:9px 12px' },
          input, h('span', { class: 'sp-choice__body' }, h('span', { class: 'sp-choice__title', text: mo.label })));
      })));
    wrap.append(row);
  }

  if (!view.isMember) {
    wrap.append(h('div', { class: 'sp-note', style: 'margin-top:12px' },
      view.visibility === HALQA_VIS.INVITE
        ? 'هذه الحلقة بالدعوة. اطلب رابط دعوة من المؤسِّس للانضمام.'
        : view.visibility === HALQA_VIS.REQUEST
          ? 'الانضمام بموافقة المؤسِّس. اكتب سبب طلبك اختيارياً، ويصلك القرار.'
          : 'حلقة عامة: اضغط «انضم إلى الحلقة» للدخول مباشرة.'));
  } else {
    wrap.append(h('div', { class: 'sp-note sp-note--ok', style: 'margin-top:12px' },
      `أنت ${roleLabelOf(view.role)} في هذه الحلقة. الرسائل والمعلَّقات في الخطوة التالية.`));
  }
  return wrap;
}

function renderMembers(view) {
  const wrap = h('div', { class: 'sp-section' });
  const list = U.members || [];
  if (!view.isMember) {
    wrap.append(h('div', { class: 'sp-empty sp-card' },
      h('strong', { text: 'قائمة الأعضاء للأعضاء فقط' }),
      'انضم إلى الحلقة لتشاهد الأعضاء.'));
    return wrap;
  }
  if (!list.length) {
    wrap.append(h('div', { class: 'sp-empty sp-card' }, 'لا يوجد أعضاء بعد.'));
    return wrap;
  }
  const card = h('div', { class: 'sp-card sp-members-grid' });
  for (const m of list) {
    card.append(h('div', { class: 'sp-row', style: 'cursor:default' },
      avatar(m.name, m.photo, 'sp-avatar--sm sp-avatar--round'),
      h('span', { class: 'sp-row__main' },
        h('span', { class: 'sp-row__title', text: m.name }),
        h('span', { class: 'sp-row__sub', text: m.joinedAt ? `انضم ${timeAgo(m.joinedAt)}` : '' })),
      h('span', { class: 'sp-row__end' },
        m.role === MEMBER_ROLE.OWNER ? h('span', { class: 'sp-chip sp-chip--gold', text: 'المؤسِّس' })
          : m.role === MEMBER_ROLE.ADMIN ? h('span', { class: 'sp-chip sp-chip--navy', text: 'وكيل' })
            : null,
        view.isManager && m.uid !== U.uid ? muteButton(view, m) : null)));
  }
  wrap.append(card);
  return wrap;
}

function muteButton(view, member) {
  const btn = h('button', { class: 'sp-btn sp-btn--sm sp-btn--ghost', type: 'button', title: 'كتم' }, icon('lock'));
  btn.addEventListener('click', () => {
    const options = [
      { label: 'كتم ساعة', mode: '1h' },
      { label: 'كتم ٢٤ ساعة', mode: '24h' },
      { label: 'كتم دائم', mode: 'forever' },
      { label: 'رفع الكتم', mode: null },
    ].map((o) => {
      const b = h('button', { class: 'sp-btn sp-btn--ghost', type: 'button', style: 'justify-content:flex-start' }, o.label);
      b.addEventListener('click', action(b, async () => {
        await SpaceCore.muteHalqaMember(view.id, member.uid, o.mode);
        sheet.close();
      }));
      return b;
    });
    const sheet = openSheet({
      title: `كتم ${member.name}`,
      body: h('div', null,
        h('div', { class: 'sp-note', style: 'margin-bottom:12px' },
          'المكتوم يقرأ ويتفاعل، ولا يكتب حتى ينتهي الكتم. يُسجَّل القرار في سجل القرارات.'),
        h('div', { class: 'sp-choices' }, ...options)),
    });
  });
  return btn;
}

function renderRequestsTab(view) {
  const wrap = h('div', { class: 'sp-section' });
  const list = (U.requests || []).filter((r) => r.status === 'pending');
  wrap.append(h('div', { class: 'sp-section__head' },
    h('h2', { text: 'طلبات الانتساب' }),
    h('span', { class: 'sp-count', text: list.length ? arNum(list.length) : '' })));

  if (!list.length) {
    wrap.append(h('div', { class: 'sp-empty sp-card' }, 'لا توجد طلبات في انتظار القرار.'));
    return wrap;
  }
  for (const r of list) {
    const approve = h('button', { class: 'sp-btn sp-btn--sm', type: 'button' }, 'قبول');
    const reject = h('button', { class: 'sp-btn sp-btn--sm sp-btn--ghost', type: 'button' }, 'رفض');
    approve.addEventListener('click', action(approve, () => SpaceCore.approveRequest(view.id, r.uid)));
    reject.addEventListener('click', action(reject, async () => {
      const ok = await confirmDialog({
        title: 'رفض الطلب',
        body: 'لن يعرف الطالب سبباً، ويمكنه إعادة الطلب بعد أسبوع.',
        confirmText: 'رفض',
        danger: true,
      });
      if (!ok) return;
      await SpaceCore.rejectRequest(view.id, r.uid);
    }));
    wrap.append(h('div', { class: 'sp-card', style: 'padding:13px 14px;margin-bottom:9px' },
      h('div', { style: 'display:flex;align-items:center;gap:10px' },
        avatar(r.name, r.photo, 'sp-avatar--sm sp-avatar--round'),
        h('div', { style: 'flex:1 1 auto;min-width:0' },
          h('div', { style: 'font-weight:700;font-size:14.5px', text: r.name }),
          h('div', { class: 'sp-row__sub', text: r.createdAt ? `طلب ${timeAgo(r.createdAt)}` : '' }))),
      r.reason ? h('div', { class: 'sp-note', style: 'margin-top:10px', text: r.reason }) : null,
      h('div', { style: 'display:flex;gap:8px;margin-top:11px' }, approve, reject)));
  }
  return wrap;
}

function renderInvitesTab(view) {
  const wrap = h('div', { class: 'sp-section' });

  // رابط دعوة جديد
  const createLinkBtn = h('button', { class: 'sp-btn sp-btn--sm', type: 'button' }, icon('link'), 'رابط دعوة جديد');
  createLinkBtn.addEventListener('click', () => openInviteLinkSheet(view));

  // دعوة بالاسم
  const byNameBtn = h('button', { class: 'sp-btn sp-btn--sm sp-btn--gold', type: 'button' }, icon('users'), 'دعوة بالاسم');
  byNameBtn.addEventListener('click', () => openInviteByNameSheet(view));

  wrap.append(h('div', { class: 'sp-section__head' },
    h('h2', { text: 'الدعوات' })),
    h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px' }, createLinkBtn, byNameBtn));

  const links = U.links || [];
  if (!links.length) {
    wrap.append(h('div', { class: 'sp-note' },
      'لا توجد روابط دعوة. الرابط يسمح بالدخول لحلقة بالدعوة، وله خيار استخدام واحد أو عدد محدد أو بلا حد، وصلاحية يوم أو أسبوع أو دائم.'));
    return wrap;
  }
  for (const link of links) {
    const copyBtn = h('button', { class: 'sp-btn sp-btn--sm sp-btn--ghost', type: 'button' }, icon('copy'), 'نسخ');
    copyBtn.addEventListener('click', async () => {
      const ok = await copyText(link.url);
      toast(ok ? 'success' : 'danger', ok ? 'تم نسخ الرابط' : 'تعذّر النسخ، انسخ الرابط يدوياً');
    });
    const revokeBtn = h('button', { class: 'sp-btn sp-btn--sm sp-btn--danger', type: 'button' }, 'إلغاء');
    revokeBtn.addEventListener('click', action(revokeBtn, async () => {
      const ok = await confirmDialog({
        title: 'إلغاء الرابط',
        body: 'سيتوقف الرابط عن العمل فوراً لمن لم يدخل بعد.',
        confirmText: 'إلغاء الرابط',
        danger: true,
      });
      if (!ok) return;
      await SpaceCore.revokeInviteLink(view.id, link.code);
      U.links = U.links.filter((x) => x.code !== link.code);
      renderHalqa(true);
    }));

    const modeLabel = link.mode === INVITE_MODE.UNLIMITED
      ? 'بلا حد'
      : link.mode === INVITE_MODE.LIMITED
        ? `${arNum(link.maxUses)} استخدام`
        : 'استخدام واحد';
    const used = `${arNum(link.uses)}/${link.mode === INVITE_MODE.UNLIMITED ? '∞' : arNum(link.maxUses)}`;
    const expiry = link.expiresAt
      ? `ينتهي ${new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long' }).format(new Date(link.expiresAt))}`
      : 'دائم';
    const dead = link.revoked || link.uses >= link.maxUses || (link.expiresAt && link.expiresAt < Date.now());

    wrap.append(h('div', { class: 'sp-card', style: 'padding:13px 14px;margin-bottom:9px' },
      h('div', { style: 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px' },
        h('span', { class: `sp-chip ${dead ? '' : 'sp-chip--ok'}`.trim(), text: dead ? 'متوقف' : 'يعمل' }),
        h('span', { class: 'sp-chip', text: modeLabel }),
        h('span', { class: 'sp-chip', text: `استُخدم ${used}` }),
        h('span', { class: 'sp-chip', text: expiry })),
      h('div', { class: 'sp-linkbox' }, h('code', { text: link.url })),
      h('div', { style: 'display:flex;gap:8px;margin-top:10px' }, copyBtn, dead ? null : revokeBtn)));
  }
  return wrap;
}

/* ------------------------------------------------------------
   6ب) رسائل الحلقة (1ب)
   ------------------------------------------------------------ */

const MSG_LIMITS = SpaceCore.constants?.HALQA_MSG_LIMITS || {
  TEXT_MAX: 4000, EDIT_WINDOW_MS: 15 * 60 * 1000, VIDEO_MAX: 104857600, OTHER_MAX: 52428800,
  VOICE_MAX_MS: 180000,
};

const clockFmt = new Intl.DateTimeFormat('ar-EG', { hour: 'numeric', minute: '2-digit' });
const fmtClock = (ms) => (ms ? clockFmt.format(new Date(ms)) : '');
const arDigits = (v) => String(v).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

function msgById(id) {
  return (U.messages || []).find((m) => m.id === id) || null;
}

/** مشغّل تسجيل صوتي بسيط: زر تشغيل + المدة، بدل عناصر المتصفح الافتراضية */
function voicePlayer(voice) {
  const total = Math.max(0, Math.round((voice.durationMs || 0) / 1000));
  const audio = h('audio', { preload: 'metadata', src: voice.url, style: 'display:none' });
  const label = h('span', { class: 'sp-voice__time', dir: 'ltr', text: arDigits(`${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`) });
  const playBtn = h('button', { class: 'sp-voice__play', type: 'button', 'aria-label': 'تشغيل التسجيل' }, icon('play'));
  const bar = h('span', { class: 'sp-voice__bar' }, h('span', { class: 'sp-voice__fill', style: 'width:0%' }));
  playBtn.addEventListener('click', () => {
    if (audio.paused) { audio.play().catch(() => toast('danger', 'تعذّر تشغيل التسجيل')); }
    else audio.pause();
  });
  audio.addEventListener('play', () => { playBtn.innerHTML = icon('pause').innerHTML; });
  audio.addEventListener('pause', () => { playBtn.innerHTML = icon('play').innerHTML; });
  audio.addEventListener('ended', () => { playBtn.innerHTML = icon('play').innerHTML; bar.firstChild.style.width = '0%'; });
  audio.addEventListener('timeupdate', () => {
    const d = audio.duration || total || 1;
    bar.firstChild.style.width = `${Math.min(100, (audio.currentTime / d) * 100)}%`;
    const left = Math.max(0, Math.round((audio.duration || total) - audio.currentTime));
    label.textContent = arDigits(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
  });
  return h('div', { class: 'sp-voice' }, playBtn, bar, label, audio);
}

function messageNode(view, m) {
  const mine = m.senderUid === U.uid;
  const wrap = h('div', { class: `sp-msg ${mine ? 'sp-msg--mine' : ''}`.trim(), dataset: { id: m.id } });

  if (!mine) {
    wrap.append(avatar(m.senderName, m.senderPhoto, 'sp-msg__avatar'));
  }

  const bubble = h('div', { class: 'sp-bubble' });
  if (!mine) bubble.append(h('div', { class: 'sp-bubble__sender', text: m.senderName }));

  if (m.forwardedFrom) {
    bubble.append(h('div', { class: 'sp-bubble__quote', text: `مُعاد توجيهه من ${m.forwardedFrom.halqaName || 'حلقة'}` }));
  }
  if (m.replyToId) {
    const orig = msgById(m.replyToId);
    bubble.append(h('div', { class: 'sp-bubble__quote' },
      orig ? (orig.text || (orig.attachment ? `📎 ${orig.attachment.name}` : 'تسجيل صوتي')).slice(0, 90) : 'رسالة محذوفة'));
  }
  if (m.attachment) {
    const a = m.attachment;
    if (a.kind === 'image' && /^https:\/\//.test(a.url || '')) {
      const img = h('img', { class: 'sp-attach-img', src: a.url, alt: a.name || '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
      img.addEventListener('error', () => img.remove());
      bubble.append(img);
    } else {
      bubble.append(h('a', { class: 'sp-attach-file', href: a.url, target: '_blank', rel: 'noopener', download: a.name || '' },
        icon('link'), h('span', { text: a.name || 'ملف' }),
        h('span', { class: 'sp-chip', text: `${Math.max(1, Math.round((a.size || 0) / 1024))} ك.ب` })));
    }
  }
  if (m.voice?.url) {
    bubble.append(voicePlayer(m.voice));
  }
  if (m.text) bubble.append(h('div', { text: m.text }));

  const meta = h('div', { class: 'sp-bubble__meta' },
    h('span', { text: fmtClock(m.createdAt) }),
    m.isEdited ? h('span', { class: 'sp-bubble__edited', text: 'عُدِّلت' }) : null);
  bubble.append(meta);

  // التفاعلات
  const reacts = h('div', { class: 'sp-reacts' });
  for (const r of m.reactionList || []) {
    const mineR = r.uid === U.uid;
    reacts.append(h('span', { class: `sp-react ${mineR ? 'is-on' : ''}`.trim(), title: mineR ? 'تفاعلك' : '' },
      r.emoji, h('span', { text: '' })));
  }
  const addReact = h('button', { class: 'sp-react sp-react--add', type: 'button', title: 'تفاعل', 'aria-label': 'تفاعل' }, icon('smile'));
  addReact.addEventListener('click', async () => {
    const emoji = await pickEmoji();
    if (!emoji) return;
    try { await SpaceCore.reactHalqaMessage(view.id, m.id, emoji); } catch (err) { toast('danger', errText(err)); }
  });
  reacts.append(addReact);

  const body = h('div', { class: 'sp-msg__body' }, bubble, reacts);

  // أزرار الإجراءات
  const actions = h('div', { class: 'sp-msg__actions' });
  const replyBtn = h('button', { type: 'button', title: 'رد', 'aria-label': 'رد' }, icon('reply'));
  replyBtn.addEventListener('click', () => startReply(m));
  actions.append(replyBtn);
  if (m.text) {
    const copyBtn = h('button', { type: 'button', title: 'نسخ', 'aria-label': 'نسخ' }, icon('copy'));
    copyBtn.addEventListener('click', async () => {
      const ok = await copyText(m.text);
      toast(ok ? 'success' : 'danger', ok ? 'تم نسخ النص' : 'تعذّر النسخ');
    });
    actions.append(copyBtn);
  }
  if (mine && Date.now() - m.createdAt < MSG_LIMITS.EDIT_WINDOW_MS && m.text) {
    const editBtn = h('button', { type: 'button', title: 'تعديل', 'aria-label': 'تعديل' }, icon('edit'));
    editBtn.addEventListener('click', () => startEdit(m));
    actions.append(editBtn);
  }
  const fwdBtn = h('button', { type: 'button', title: 'إعادة توجيه', 'aria-label': 'إعادة توجيه' }, icon('forward'));
  fwdBtn.addEventListener('click', () => openForwardSheet(view, m));
  actions.append(fwdBtn);
  if (mine || view.isManager) {
    const delBtn = h('button', { type: 'button', title: 'حذف', 'aria-label': 'حذف' }, icon('x'));
    delBtn.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'حذف الرسالة',
        body: 'الحذف نهائي: لا يبقى أثر للمحتوى. يُسجَّل في سجل القرارات من حذف ومتى، دون نص الرسالة.',
        confirmText: 'حذف',
        danger: true,
      });
      if (!ok) return;
      try { await SpaceCore.deleteHalqaMessage(view.id, m.id); } catch (err) { toast('danger', errText(err)); }
    });
    actions.append(delBtn);
  }

  wrap.append(body, actions);
  return wrap;
}

function pickEmoji() {
  return new Promise((resolve) => {
    const list = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
    const row = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' },
      ...list.map((e) => {
        const b = h('button', { class: 'sp-react', type: 'button', style: 'font-size:20px;padding:6px 12px' }, e);
        b.addEventListener('click', () => { sheet.close(); resolve(e); });
        return b;
      }));
    const sheet = openSheet({ title: 'تفاعل', body: row });
    sheet.panel.addEventListener('click', (e) => { if (e.target === sheet.panel) resolve(''); });
  });
}

function startReply(m) {
  U.replyTo = m.id;
  renderHalqa(true);
  setTimeout(() => {
    const input = U.root?.querySelector('.sp-composer textarea');
    if (input) input.focus();
  }, 60);
}

function startEdit(m) {
  U.editId = m.id;
  U.replyTo = '';
  renderHalqa(true);
  setTimeout(() => {
    const input = U.root?.querySelector('.sp-composer textarea');
    if (input) { input.value = m.text; input.focus(); }
  }, 60);
}

function openForwardSheet(view, m) {
  const list = (SpaceCore.getMine() || []).filter((x) => !x.archived);
  if (!list.length) {
    toast('info', 'لا توجد حلقة أخرى تنقلها إليها');
    return;
  }
  const picked = new Set();
  const rows = list.map((x) => {
    const box = h('input', { type: 'checkbox', value: x.id });
    box.addEventListener('change', () => {
      if (box.checked) picked.add(x.id); else picked.delete(x.id);
    });
    return h('label', { class: 'sp-choice', style: 'padding:10px 12px' },
      box,
      h('span', { class: 'sp-choice__body' },
        h('span', { class: 'sp-choice__title', text: x.name }),
        h('span', { class: 'sp-choice__desc', text: `${x.memberCount || 0} عضو` })));
  });
  const sendBtn = h('button', { class: 'sp-btn', type: 'button' }, 'إعادة التوجيه');
  const sheet = openSheet({
    title: 'إعادة توجيه الرسالة',
    body: h('div', null,
      h('div', { class: 'sp-note', style: 'margin-bottom:12px', text: (m.text || 'مرفق').slice(0, 120) }),
      h('div', { class: 'sp-choices' }, ...rows)),
    actions: [sendBtn],
  });
  sendBtn.addEventListener('click', action(sendBtn, async () => {
    if (!picked.size) { toast('danger', 'اختر حلقة واحدة على الأقل'); return; }
    await SpaceCore.forwardHalqaMessage(view.id, m.id, [...picked]);
    sheet.close();
  }));
}

/* ---------- تسجيل صوتي حتى ٣ دقائق ---------- */
const REC = { recorder: null, stream: null, chunks: [], startedAt: 0, timer: null, maxTimer: null, bar: null, input: null };

function stopRecording(send = true) {
  const r = REC.recorder;
  if (!r) return;
  clearInterval(REC.timer);
  clearTimeout(REC.maxTimer);
  REC.timer = null;
  REC.maxTimer = null;
  try { r.stop(); } catch (e) { /* تجاهل */ }
  if (send) r._sendOnStop = true;
}

async function startRecording(view, input) {
  if (REC.recorder) return;
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    toast('danger', 'المتصفح لا يدعم التسجيل الصوتي');
    return;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    toast('danger', 'تعذّر الوصول للميكروفون');
    return;
  }
  const chunks = [];
  let recorder;
  try {
    recorder = new MediaRecorder(stream);
  } catch (err) {
    toast('danger', 'تعذّر بدء التسجيل');
    stream.getTracks().forEach((t) => t.stop());
    return;
  }
  REC.stream = stream;
  REC.recorder = recorder;
  REC.chunks = chunks;
  REC.startedAt = Date.now();
  recorder.addEventListener('dataavailable', (e) => { if (e.data && e.data.size) chunks.push(e.data); });
  recorder.addEventListener('stop', async () => {
    const durationMs = Date.now() - REC.startedAt;
    const send = recorder._sendOnStop === true;
    stream.getTracks().forEach((t) => t.stop());
    REC.recorder = null;
    REC.stream = null;
    if (REC.bar) { REC.bar.remove(); REC.bar = null; }
    if (!send || !chunks.length) return;
    const blob = new Blob(chunks, { type: chunks[0].type || 'audio/webm' });
    toast('info', 'جارٍ رفع التسجيل…');
    try {
      const mod = await import('../shared.js');
      const url = await mod.uploadVoice(blob);
      await SpaceCore.sendHalqaVoice(view.id, {
        url, durationMs, size: blob.size, mime: blob.type || 'audio/webm',
      }, { replyToId: U.replyTo || '' });
      U.replyTo = '';
      renderHalqa(true);
    } catch (err) {
      toast('danger', errText(err));
    }
  });
  recorder.start(250);

  // شريط التسجيل
  const label = h('span', { text: '٠:٠٠' });
  const bar = h('div', { class: 'sp-replybar', style: 'background:var(--sp-danger-soft);color:var(--sp-danger)' },
    h('span', { style: 'font-weight:800', text: '● تسجيل' }),
    label,
    h('span', { style: 'flex:1 1 auto' }),
    h('button', { class: 'sp-btn sp-btn--sm sp-btn--ghost', type: 'button', onclick: () => stopRecording(false) }, 'إلغاء'),
    h('button', { class: 'sp-btn sp-btn--sm', type: 'button', onclick: () => stopRecording(true) }, 'إرسال'));
  REC.bar = bar;
  const host = U.root?.querySelector('.sp-composer');
  if (host) host.parentElement.insertBefore(bar, host);
  else if (U.root) U.root.append(bar);

  REC.timer = setInterval(() => {
    const s = Math.floor((Date.now() - REC.startedAt) / 1000);
    label.textContent = arDigits(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
  }, 500);
  // الحد ٣ دقائق: يتوقف ويُرسل تلقائياً
  REC.maxTimer = setTimeout(() => stopRecording(true), MSG_LIMITS.VOICE_MAX_MS || 180000);
}

function renderMessagesTab(view) {
  const wrap = h('div', { class: 'sp-section' });
  const list = U.messages || [];

  if (!list.length) {
    wrap.append(h('div', { class: 'sp-empty sp-card' },
      h('strong', { text: 'لا توجد رسائل بعد' }),
      'اكتب أول رسالة في الحلقة.'));
  } else {
    const box = h('div', { class: 'sp-msgs' });
    let lastSender = '';
    for (const m of list) {
      box.append(messageNode(view, m));
      lastSender = m.senderUid;
    }
    wrap.append(box);
  }

  // شريط الرد/التعديل
  if (U.replyTo) {
    const orig = msgById(U.replyTo);
    const bar = h('div', { class: 'sp-replybar' },
      h('span', { text: `رد على: ${(orig?.text || 'رسالة').slice(0, 70)}` }),
      h('button', { class: 'sp-sheet__close', type: 'button', 'aria-label': 'إلغاء', onclick: () => { U.replyTo = ''; renderHalqa(true); } }, icon('x')));
    wrap.append(bar);
  }
  if (U.editId) {
    const bar = h('div', { class: 'sp-replybar' },
      h('span', { text: 'تعديل رسالة (متاح ١٥ دقيقة)' }),
      h('button', { class: 'sp-sheet__close', type: 'button', 'aria-label': 'إلغاء', onclick: () => { U.editId = ''; renderHalqa(true); } }, icon('x')));
    wrap.append(bar);
  }

  // المحرر
  const blocked = SpaceCore.writeBlockReason(view);
  if (blocked) {
    wrap.append(h('div', { class: 'sp-locked', text: blocked }));
    return wrap;
  }

  const input = h('textarea', {
    class: 'sp-input',
    rows: '1',
    placeholder: 'اكتب رسالة…',
    title: 'استخدم @الاسم للإشارة إلى عضو',
    maxlength: String(MSG_LIMITS.TEXT_MAX),
    'aria-label': 'نص الرسالة — استخدم @الاسم للإشارة إلى عضو',
  });
  input.value = U.draft || '';
  input.addEventListener('input', () => { U.draft = input.value; });

  const fileInput = h('input', { type: 'file', hidden: true });
  const attachBtn = h('button', { class: 'sp-composer__icon', type: 'button', title: 'إرفاق ملف', 'aria-label': 'إرفاق ملف' }, icon('camera'));
  attachBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    await uploadAndSend(view, file, input);
  });

  const micBtn = h('button', { class: 'sp-composer__icon', type: 'button', title: 'تسجيل صوتي (حتى ٣ دقائق)', 'aria-label': 'تسجيل صوتي' }, icon('mic'));
  micBtn.addEventListener('click', () => {
    if (REC.recorder) stopRecording(true);
    else startRecording(view, input);
  });

  const sendBtn = h('button', { class: 'sp-composer__send', type: 'button', title: 'إرسال', 'aria-label': 'إرسال' }, icon('send'));
  const doSend = async () => {
    const text = input.value.trim();
    if (U.editId) {
      if (!text) { toast('danger', 'اكتب النص أولاً'); return; }
      try {
        await SpaceCore.editHalqaMessage(view.id, U.editId, text);
        U.editId = '';
        U.draft = '';
        renderHalqa(true);
      } catch (err) { toast('danger', errText(err)); }
      return;
    }
    if (!text) return;
    sendBtn.disabled = true;
    try {
      await SpaceCore.sendHalqaText(view.id, text, { replyToId: U.replyTo || '' });
      U.draft = '';
      U.replyTo = '';
      renderHalqa(true);
      setTimeout(() => {
        const el = U.root?.querySelector('.sp-msgs');
        if (el) el.scrollIntoView({ block: 'end', behavior: 'smooth' });
      }, 80);
    } catch (err) {
      toast('danger', errText(err));
    } finally {
      sendBtn.disabled = false;
    }
  };
  sendBtn.addEventListener('click', doSend);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doSend(); }
  });

  wrap.append(h('div', { class: 'sp-composer' }, attachBtn, micBtn, input, sendBtn, fileInput));
  return wrap;
}

async function uploadAndSend(view, file, input) {
  const isVideo = String(file.type || '').startsWith('video/');
  const limit = isVideo ? MSG_LIMITS.VIDEO_MAX : MSG_LIMITS.OTHER_MAX;
  if (file.size > limit) {
    toast('danger', `حجم الملف أكبر من الحد (${Math.round(limit / 1048576)} ميجا)`);
    return;
  }
  toast('info', 'جارٍ رفع الملف…');
  try {
    const mod = await import('../shared.js');
    let url = '';
    let kind = 'file';
    if (String(file.type || '').startsWith('image/')) {
      url = await mod.uploadChatImage(file);
      kind = 'image';
    } else if (isVideo) {
      url = await mod.uploadVideo(file);
      kind = 'video';
    } else {
      url = await mod.uploadChatFile(file);
      kind = String(file.type || '') === 'application/pdf' ? 'pdf' : 'file';
    }
    await SpaceCore.sendHalqaAttachment(view.id, {
      kind, url, name: file.name || 'ملف', size: file.size, mime: file.type || '',
    }, { text: input?.value?.trim() || '', replyToId: U.replyTo || '' });
    U.draft = '';
    U.replyTo = '';
    if (input) input.value = '';
    renderHalqa(true);
  } catch (err) {
    toast('danger', errText(err));
  }
}

/* ------------------------------------------------------------
   7) أوراق الانضمام والدعوة
   ------------------------------------------------------------ */

function openRequestSheet(view) {
  const reasonInput = h('textarea', {
    class: 'sp-textarea',
    maxlength: String(SPACE_LIMITS.REASON_MAX),
    placeholder: 'سبب الطلب (اختياري)',
  });
  const sendBtn = h('button', { class: 'sp-btn', type: 'button' }, 'إرسال الطلب');
  const sheet = openSheet({
    title: `الانتساب إلى ${view.name}`,
    body: h('div', null,
      h('div', { class: 'sp-field' },
        h('label', { text: 'سبب الطلب' }),
        reasonInput,
        h('span', { class: 'sp-hint', text: 'يقرأه المؤسِّس فقط. لو رُفض الطلب لا يصلك سبب، ويمكنك إعادة الطلب بعد أسبوع.' }))),
    actions: [sendBtn],
  });
  sendBtn.addEventListener('click', action(sendBtn, async () => {
    await SpaceCore.requestJoin(view.id, reasonInput.value);
    sheet.close();
  }));
}

function openInviteLinkSheet(view) {
  let mode = INVITE_MODE.ONCE;
  let days = 0;
  const usesInput = h('input', { class: 'sp-input', type: 'number', min: '1', max: '9999', value: '10' });
  const usesField = h('div', { class: 'sp-field', hidden: true },
    h('label', { text: 'عدد الاستخدامات' }), usesInput);

  const modeChoices = [
    { id: INVITE_MODE.ONCE, title: 'استخدام واحد', desc: 'يدخل به طالب واحد ثم يتوقف.' },
    { id: INVITE_MODE.LIMITED, title: 'عدد محدد', desc: 'تختار عدد الداخلين بالرابط.' },
    { id: INVITE_MODE.UNLIMITED, title: 'بلا حد', desc: 'يبقى صالحاً حتى تلغيه أو تنتهي صلاحيته.' },
  ].map((c) => {
    const input = h('input', { type: 'radio', name: 'sp-mode', value: c.id, checked: c.id === mode });
    const label = h('label', { class: `sp-choice ${c.id === mode ? 'is-on' : ''}`.trim() },
      input,
      h('span', { class: 'sp-choice__body' },
        h('span', { class: 'sp-choice__title', text: c.title }),
        h('span', { class: 'sp-choice__desc', text: c.desc })));
    input.addEventListener('change', () => {
      mode = c.id;
      usesField.hidden = mode !== INVITE_MODE.LIMITED;
      label.parentElement.querySelectorAll('.sp-choice').forEach((el) => el.classList.remove('is-on'));
      label.classList.add('is-on');
    });
    return label;
  });

  const dayChoices = [
    { id: 1, label: 'يوم' },
    { id: 7, label: 'أسبوع' },
    { id: 30, label: 'شهر' },
    { id: 0, label: 'دائم' },
  ].map((d) => {
    const input = h('input', { type: 'radio', name: 'sp-days', value: String(d.id), checked: d.id === 0 });
    const label = h('label', { class: `sp-choice ${d.id === 0 ? 'is-on' : ''}`.trim(), style: 'padding:9px 12px' },
      input,
      h('span', { class: 'sp-choice__body' }, h('span', { class: 'sp-choice__title', text: d.label })));
    input.addEventListener('change', () => {
      days = d.id;
      label.parentElement.querySelectorAll('.sp-choice').forEach((el) => el.classList.remove('is-on'));
      label.classList.add('is-on');
    });
    return label;
  });

  const createBtn = h('button', { class: 'sp-btn', type: 'button' }, 'إنشاء الرابط');
  const sheet = openSheet({
    title: 'رابط دعوة',
    body: h('div', null,
      h('div', { class: 'sp-field' }, h('label', { text: 'الاستخدام' }), h('div', { class: 'sp-choices' }, ...modeChoices), usesField),
      h('div', { class: 'sp-field' }, h('label', { text: 'الصلاحية' }), h('div', { class: 'sp-choices' }, ...dayChoices))),
    actions: [createBtn],
  });

  createBtn.addEventListener('click', action(createBtn, async () => {
    const res = await SpaceCore.createInviteLink(view.id, {
      mode,
      maxUses: Number(usesInput.value) || 1,
      days,
    });
    sheet.close();
    await refreshLinks(view);
    U.tab = 'invites';
    renderHalqa(true);
    const ok = await copyText(res.url);
    toast(ok ? 'success' : 'info', ok ? 'تم إنشاء الرابط ونسخه' : 'تم إنشاء الرابط');
  }));
}

function openInviteByNameSheet(view) {
  const input = h('input', {
    class: 'sp-input',
    type: 'text',
    placeholder: 'اكتب اسم المستخدم مثل @mohamed',
    autocomplete: 'off',
  });
  const results = h('div', { style: 'margin-top:12px' });
  let timer = null;

  const search = async () => {
    const q = input.value.trim();
    results.replaceChildren();
    if (q.replace(/^@/, '').length < 2) return;
    results.append(h('div', { class: 'sp-row__sub', text: 'جارٍ البحث…' }));
    try {
      const list = await SpaceCore.findUsersByHandle(q);
      results.replaceChildren();
      if (!list.length) {
        results.append(h('div', { class: 'sp-row__sub', text: 'لا يوجد حساب بهذا الاسم' }));
        return;
      }
      for (const u of list) {
        const btn = h('button', { class: 'sp-btn sp-btn--sm', type: 'button' }, 'دعوة');
        btn.addEventListener('click', action(btn, async () => {
          await SpaceCore.inviteByHandle(view.id, u.uid);
          btn.textContent = 'تمت الدعوة';
          btn.disabled = true;
        }));
        results.append(h('div', { class: 'sp-row', style: 'border:1px solid var(--sp-line);border-radius:14px;margin-bottom:8px;cursor:default' },
          avatar(u.name, u.photo, 'sp-avatar--sm sp-avatar--round'),
          h('span', { class: 'sp-row__main' },
            h('span', { class: 'sp-row__title', text: u.name }),
            h('span', { class: 'sp-row__sub', text: u.username || '' })),
          h('span', { class: 'sp-row__end' }, btn)));
      }
    } catch (err) {
      results.replaceChildren(h('div', { class: 'sp-row__sub', text: errText(err) }));
    }
  };

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(search, 300);
  });

  openSheet({
    title: 'دعوة بالاسم',
    body: h('div', null,
      h('div', { class: 'sp-field' },
        h('label', { text: 'اسم المستخدم' }),
        input,
        h('span', { class: 'sp-hint', text: 'تصل الدعوة إلى صندوق «دعواتي» في صفحة الحلقات، ويقبلها بنفسه.' })),
      results),
  });
  setTimeout(() => input.focus(), 220);
}

/* ------------------------------------------------------------
   8) صفحة رابط الدعوة (join)
   ------------------------------------------------------------ */

async function renderJoinPage() {
  const root = U.root;
  const code = U.opts.code;
  root.replaceChildren();
  const page = h('div', { class: 'sp-page' },
    h('header', { class: 'sp-topbar' },
      h('a', { class: 'sp-back', href: 'halqat.html' }, icon('back'), 'الحلقات'),
      h('h1', { text: 'دعوة إلى حلقة' })));
  root.append(page);
  const body = h('div', { class: 'sp-section' });
  page.append(body);
  body.append(h('div', { class: 'sp-skeleton' }), h('div', { class: 'sp-skeleton' }));

  if (!code) {
    body.replaceChildren(h('div', { class: 'sp-empty sp-card' },
      h('strong', { text: 'رابط غير مكتمل' }),
      'الرابط لا يحتوي كود دعوة.'));
    return;
  }

  let invite;
  try {
    invite = await SpaceCore.readInvite(code);
  } catch (err) {
    body.replaceChildren(h('div', { class: 'sp-empty sp-card' },
      h('strong', { text: 'تعذّر قراءة الدعوة' }), errText(err)));
    return;
  }
  if (!invite) {
    body.replaceChildren(h('div', { class: 'sp-empty sp-card' },
      h('strong', { text: 'الدعوة غير صحيحة' }),
      'قد يكون الرابط قديماً أو محذوفاً. اطلب رابطاً جديداً من المؤسِّس.'));
    return;
  }

  let view;
  try {
    view = await SpaceCore.getHalqa(invite.halqaId);
  } catch (err) {
    body.replaceChildren(h('div', { class: 'sp-empty sp-card' },
      h('strong', { text: 'الحلقة غير متاحة' }), errText(err)));
    return;
  }

  const expired = invite.expiresAt && invite.expiresAt < Date.now();
  const exhausted = invite.uses >= invite.maxUses;
  const dead = invite.revoked || expired || exhausted || view.archived;

  const reason = invite.revoked ? 'تم إلغاء هذا الرابط.'
    : expired ? 'انتهت صلاحية هذا الرابط.'
      : exhausted ? 'انتهت استخدامات هذا الرابط.'
        : view.archived ? 'هذه الحلقة مؤرشفة.'
          : '';

  body.replaceChildren();
  body.append(renderCover(view, { actions: false }));

  if (view.isMember) {
    body.append(h('div', { class: 'sp-note sp-note--ok', style: 'margin-top:14px' },
      'أنت عضو في هذه الحلقة بالفعل.'));
    body.append(h('div', { class: 'sp-dock' },
      h('a', { class: 'sp-btn sp-btn--block', href: `halqa.html?c=${encodeURIComponent(view.id)}` }, 'افتح الحلقة')));
    return;
  }

  if (dead) {
    body.append(h('div', { class: 'sp-note sp-note--warn', style: 'margin-top:14px', text: reason }));
    return;
  }

  const joinBtn = h('button', { class: 'sp-btn sp-btn--block', type: 'button' }, 'انضم إلى الحلقة');
  joinBtn.addEventListener('click', action(joinBtn, async () => {
    await SpaceCore.joinWithCode(code);
    location.href = `halqa.html?c=${encodeURIComponent(view.id)}`;
  }));
  body.append(h('div', { class: 'sp-note', style: 'margin-top:14px' },
    `دعوة إلى ${view.name}. بالانضمام تصبح عضواً، وتستطيع المغادرة في أي وقت.`));
  body.append(h('div', { class: 'sp-dock' }, joinBtn));
}

/* ------------------------------------------------------------
   9) ربط النواة بالواجهة
   ------------------------------------------------------------ */

async function refreshLinks(view) {
  if (!view?.isManager) { U.links = []; return; }
  const codes = view.inviteCodes || [];
  U.links = codes.length ? await SpaceCore.listInviteLinks(view.id, codes) : [];
}

export async function mount(root, opts = {}) {
  U.root = root;
  U.page = opts.page || 'directory';
  U.opts = opts || {};
  U.query = '';
  U.found = [];
  U.tab = opts.page === 'halqa' ? 'messages' : 'overview';
  U.sig = '';

  off(SpaceCore.on('toast', ({ type, text }) => toast(type, text)));
  off(SpaceCore.on('error', (err) => toast('danger', errText(err))));
  off(SpaceCore.on('mine', (list) => { U.mine = list; if (U.page === 'directory') renderMine(); }));
  off(SpaceCore.on('invitations', (list) => { U.invitations = list; if (U.page === 'directory') renderInvites(); }));
  off(SpaceCore.on('found', ({ items }) => { U.found = items; if (U.page === 'directory') renderFound(); }));
  off(SpaceCore.on('members', (list) => {
    U.members = list;
    if (U.page === 'halqa' && U.tab === 'members') renderHalqa();
  }));
  off(SpaceCore.on('requests', (list) => {
    U.requests = list;
    if (U.page === 'halqa') renderHalqa();
  }));
  off(SpaceCore.on('messages', ({ messages }) => {
    U.messages = messages;
    if (U.page === 'halqa' && U.tab === 'messages') renderHalqa(true);
  }));
  off(SpaceCore.on('auth', (user) => { U.uid = user?.uid || ''; }));
  off(SpaceCore.on('halqa', async (view) => {
    if (U.page !== 'halqa') return;
    U.halqa = view;
    if (view?.isManager) {
      try { await refreshLinks(view); } catch (err) { console.warn('[SpaceUI] links', err); }
    } else {
      U.links = [];
    }
    renderHalqa();
  }));

  // الحالة التي وصلت قبل التركيب (المستمعات تبدأ مع تسجيل الدخول)
  U.mine = SpaceCore.getMine();
  U.invitations = SpaceCore.getInvitations();
  U.uid = SpaceCore.currentUid ? SpaceCore.currentUid() : '';

  if (U.page === 'directory') {
    renderDirectory();
    return;
  }
  if (U.page === 'join') {
    await renderJoinPage();
    return;
  }
  // halqa
  U.uid = SpaceCore.currentUid ? SpaceCore.currentUid() : U.uid;
  U.messages = SpaceCore.getMessages ? SpaceCore.getMessages() : [];
  renderHalqa(true);
  if (opts.halqaId) {
    SpaceCore.openHalqa(opts.halqaId);
    try { SpaceCore.openMessages(opts.halqaId); } catch (e) { console.warn('[SpaceUI] messages', e); }
  }
}

export function unmount() {
  clearOffs();
  U.root = null;
  SpaceCore.closeHalqa();
}

export const SpaceUI = Object.freeze({ mount, unmount, toast });
