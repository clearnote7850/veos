/* ============================================================
   js/space-tab.js — تبويب «الحلقات» داخل صفحة الدردشات
   ------------------------------------------------------------
   إضافي بالكامل: يضيف زراً في صف التبويبات الموجود نفسه، ويفتح
   طبقة تغطي صفحة الدردشات فيها واجهة الحلقات (SpaceUI) بلا أي تغيير
   في تبويبات المحادثات أو منطقها.
   - الضغط على أي تبويب آخر يغلق الطبقة ويرجع المحادثات كما كانت.
   - زر الرجوع في النظام يغلق الطبقة قبل أي شيء آخر.
   ============================================================ */

import { SpaceCore } from './space-core.js';
import { SpaceUI } from './space-ui.js';
import { NavBack } from './nav-back.js';

const TAB_ID = 'cs-tab-halqat';

const S = {
  started: false,
  tabs: null,
  tab: null,
  overlay: null,
  host: null,
  view: 'directory',   // directory | halqa
  halqaId: '',
  opened: false,
};

/* ------------------------------------------------------------
   الطبقة
   ------------------------------------------------------------ */

function ensureOverlay() {
  if (S.overlay) return S.overlay;
  const overlay = document.createElement('div');
  overlay.className = 'sp-embed';
  overlay.hidden = true;
  overlay.setAttribute('dir', 'rtl');
  overlay.setAttribute('role', 'region');
  overlay.setAttribute('aria-label', 'الحلقات');
  const host = document.createElement('div');
  host.className = 'sp-embed__host';
  overlay.append(host);
  document.body.append(overlay);
  S.overlay = overlay;
  S.host = host;
  return overlay;
}

function markTab(on) {
  if (!S.tab) return;
  S.tab.classList.toggle('is-open', !!on);
  S.tab.setAttribute('aria-selected', on ? 'true' : 'false');
}

async function render() {
  const host = S.host;
  if (!host) return;
  host.replaceChildren();
  if (S.view === 'halqa' && S.halqaId) {
    await SpaceUI.mount(host, {
      page: 'halqa',
      halqaId: S.halqaId,
      embedded: true,
      onBack: () => openDirectory(),
      onOpenHalqa: (id) => openHalqa(id),
    });
    return;
  }
  await SpaceUI.mount(host, {
    page: 'directory',
    embedded: true,
    onBack: () => close(),
    onOpenHalqa: (id) => openHalqa(id),
  });
}

export async function openDirectory() {
  ensureOverlay();
  S.view = 'directory';
  S.halqaId = '';
  await show();
}

export async function openHalqa(id) {
  ensureOverlay();
  S.view = 'halqa';
  S.halqaId = id;
  await show();
}

async function show() {
  const overlay = ensureOverlay();
  overlay.hidden = false;
  overlay.scrollTop = 0;
  document.documentElement.classList.add('cn-space-open');
  markTab(true);
  S.opened = true;
  try { NavBack.openLayer('space', () => { close(); }); } catch (e) { /* الصفحة قد لا تستخدم NavBack */ }
  try {
    await render();
  } catch (err) {
    console.error('[space-tab] render failed', err);
    SpaceUI.toast('danger', err?.message || 'تعذّر فتح الحلقات');
  }
}

export function close() {
  if (!S.opened) return;
  S.opened = false;
  try { SpaceUI.unmount(); } catch (e) { /* تجاهل */ }
  if (S.overlay) {
    S.overlay.hidden = true;
    if (S.host) S.host.replaceChildren();
  }
  document.documentElement.classList.remove('cn-space-open');
  markTab(false);
  try { NavBack.closeLayer('space'); } catch (e) { /* تجاهل */ }
}

export function isOpen() {
  return S.opened;
}

/* ------------------------------------------------------------
   التركيب في صفحة الدردشات
   ------------------------------------------------------------ */

function buildTab() {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'cs-tab cs-tab--space';
  btn.id = TAB_ID;
  btn.dataset.tab = 'halqat';
  btn.setAttribute('role', 'tab');
  btn.setAttribute('aria-selected', 'false');
  btn.setAttribute('aria-controls', 'spaceOverlay');
  btn.tabIndex = 0;
  const label = document.createElement('span');
  label.className = 'cs-tab-label';
  label.textContent = 'الحلقات';
  // نفس بنية تبويبات المحادثات بالضبط (العدّاد مخفي) حتى لا تنكسر مزامنة التبويبات
  const count = document.createElement('span');
  count.className = 'cs-tab-count';
  count.hidden = true;
  btn.append(label, count);
  btn.addEventListener('click', () => { openDirectory(); });
  return btn;
}

/** يقفل الطبقة عند اختيار أي تبويب من تبويبات المحادثات */
function watchOtherTabs(tabs) {
  tabs.addEventListener('click', (e) => {
    const t = e.target.closest('.cs-tab');
    if (!t || t === S.tab) return;
    if (S.opened) close();
  }, true);
}

function watchEscape() {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && S.opened) {
      e.stopPropagation();
      close();
    }
  }, true);
}

/**
 * يبدأ التبويب. تُنادى بعد ChatUI.init حتى يكون صف التبويبات موجوداً.
 */
export function start() {
  if (S.started) return;
  const tabs = document.querySelector('.cs-sidebar .cs-tabs');
  if (!tabs) {
    // ننتظر بناء الواجهة إن لم تكن جاهزة بعد
    const t0 = Date.now();
    const timer = setInterval(() => {
      const found = document.querySelector('.cs-sidebar .cs-tabs');
      if (found) { clearInterval(timer); start(); }
      else if (Date.now() - t0 > 8000) clearInterval(timer);
    }, 120);
    return;
  }
  S.started = true;
  S.tabs = tabs;
  S.tab = buildTab();
  tabs.append(S.tab);
  watchOtherTabs(tabs);
  watchEscape();
  if (S.overlay) S.overlay.id = 'spaceOverlay';
  else ensureOverlay().id = 'spaceOverlay';
}

export const SpaceTab = Object.freeze({ start, open: openDirectory, openHalqa, close, isOpen });
