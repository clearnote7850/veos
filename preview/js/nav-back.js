// ============================================================
// ClearNote · js/nav-back.js
// زر الرجوع (الهاتف والماوس) يعمل كخطوات داخل البرنامج:
// 1) يغلق أي نافذة أو لوحة مفتوحة أولاً.
// 2) يعود إلى الشاشة السابقة داخل البرنامج.
// 3) في الشاشة الرئيسية يطلب ضغطة ثانية خلال ثانيتين للخروج.
// ============================================================

const INTERNAL_KEY = 'cn-internal';
const INTERNAL_WINDOW_MS = 8000;
const EXIT_WINDOW_MS = 2000;
const BACK_TOKEN = '__back__';
const DIALOG_SEL = [
  '[role="dialog"]', '[role="menu"]', '[aria-modal="true"]',
  '.cs-menu', '.cs-sheet', '.cs-dialog', '.cs-modal',
  '.cs-lightbox', '.cs-media-overlay', '.cf-viewer',
].join(',');

const layers = [];          // الطبقات المفتوحة من الأقدم إلى الأحدث: { id, close }
let currentKey = 'home';    // الشاشة الحالية داخل البرنامج
let onRouteCb = () => {};
let pendingKey = null;      // تنقل مؤجل حتى تُغلق الطبقات
let pendingReplace = false;
let backPending = false;    // هل هناك رجوع قيد التنفيذ؟
let exitArmedAt = 0;
let started = false;
let toastTimer = 0;

function safeCall(fn, ...args) {
  try { return fn(...args); } catch (err) { console.warn('[nav-back]', err); }
}

function entryState(route, count) {
  return { cn: 1, layers: count, route };
}

// هل جاء المستخدم من صفحة داخلية للبرنامج (مثل زر من شريط التنقل)؟
function takeInternalFlag() {
  try {
    const t = Number(sessionStorage.getItem(INTERNAL_KEY)) || 0;
    sessionStorage.removeItem(INTERNAL_KEY);
    return t > 0 && Date.now() - t < INTERNAL_WINDOW_MS;
  } catch { return false; }
}

// يُستدعى مرة واحدة عند تحميل الصفحة
function init({ root = 'home', onRoute = () => {}, guard = true } = {}) {
  if (started) return;
  started = true;
  currentKey = root;
  onRouteCb = onRoute;
  const internal = takeInternalFlag();
  if (history.state && history.state.cn) {
    history.replaceState(entryState(root, 0), '');
  } else if (guard && !internal) {
    // مدخل حارس أسفل الشاشة الرئيسية: الرجوع إليه يطلب تأكيد الخروج
    history.replaceState({ cn: 1, guard: true, layers: 0, route: root }, '');
    history.pushState(entryState(root, 0), '');
  } else {
    history.replaceState(entryState(root, 0), '');
  }
  window.addEventListener('popstate', onPop);
}

// فتح صفحة أخرى من البرنامج دون حاجة لضغطتين عند الرجوع
function goPage(url) {
  try { sessionStorage.setItem(INTERNAL_KEY, String(Date.now())); } catch { /* تجاهل */ }
  window.location.href = url;
}

function currentRoute() {
  return currentKey;
}

function hasLayer(id) {
  return layers.some((l) => l.id === id);
}

// فتح نافذة: تُضاف خطوة إلى سجل الرجوع
function openLayer(id, close = () => {}) {
  if (hasLayer(id)) return false;
  layers.push({ id, close });
  history.pushState(entryState(currentKey, layers.length), '');
  return true;
}

function stepBack() {
  if (backPending) return false;
  backPending = true;
  history.back();
  return true;
}

// إغلاق نافذة من واجهتها (زر إغلاق مثلاً): يعادل زر الرجوع لها
function closeLayer(id) {
  const top = layers[layers.length - 1];
  if (!top || top.id !== id || backPending) return false;
  return stepBack();
}

function unwindLayers() {
  backPending = true;
  history.go(-layers.length);
}

// الانتقال إلى شاشة داخل البرنامج
function navigate(key, { replace = false } = {}) {
  if (layers.length > 0) {
    pendingKey = key;
    pendingReplace = replace;
    if (!backPending) unwindLayers();
    return;
  }
  if (key === currentKey && !replace) { safeCall(onRouteCb, key); return; }
  currentKey = key;
  if (replace) history.replaceState(entryState(key, 0), '');
  else history.pushState(entryState(key, 0), '');
  safeCall(onRouteCb, key);
}

// مغادرة الشاشة الحالية والعودة إلى السابقة (تُستخدم من الدردشة)
function back() {
  if (layers.length > 0) {
    pendingKey = BACK_TOKEN;
    if (!backPending) unwindLayers();
    return;
  }
  stepBack();
}

function onPop(e) {
  backPending = false;
  const s = e.state;
  if (!s || !s.cn) return;                 // سجل ليس من هذا البرنامج
  const want = Number(s.layers) || 0;
  // أغلق كل طبقة أعلى من المستوى المطلوب
  while (layers.length > want) {
    const top = layers.pop();
    safeCall(top.close);
  }
  if (s.guard) { onGuard(); return; }
  if (pendingKey !== null) {
    const key = pendingKey;
    const replace = pendingReplace;
    pendingKey = null;
    pendingReplace = false;
    if (key === BACK_TOKEN) { if (layers.length === 0) stepBack(); return; }
    navigate(key, { replace });
    return;
  }
  if (layers.length === 0 && s.route && s.route !== currentKey) {
    currentKey = s.route;
    safeCall(onRouteCb, s.route);
  }
}

function onGuard() {
  if (Date.now() - exitArmedAt < EXIT_WINDOW_MS) {
    history.back();                        // الخروج الفعلي
    return;
  }
  exitArmedAt = Date.now();
  showHint('اضغط زر الرجوع مرة أخرى للخروج');
  history.pushState(entryState(currentKey, 0), '');
}

function showHint(text) {
  if (!document.getElementById('nb-style')) {
    const st = document.createElement('style');
    st.id = 'nb-style';
    st.textContent = '#nb-toast{position:fixed;left:50%;bottom:calc(88px + env(safe-area-inset-bottom,0px));transform:translate(-50%,12px);opacity:0;pointer-events:none;background:rgba(21,39,65,.95);color:#fff;padding:10px 18px;border-radius:12px;font:600 13px/1.4 system-ui,sans-serif;z-index:20000;transition:opacity .25s ease,transform .25s ease;max-width:88vw;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.25)}#nb-toast.nb-show{opacity:1;transform:translate(-50%,0)}@media (prefers-reduced-motion:reduce){#nb-toast{transition:none}}';
    document.head.append(st);
  }
  let box = document.getElementById('nb-toast');
  if (!box) {
    box = document.createElement('div');
    box.id = 'nb-toast';
    box.setAttribute('role', 'status');
    document.body.append(box);
  }
  box.textContent = text;
  box.classList.add('nb-show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('nb-show'), EXIT_WINDOW_MS);
}

// ---------- النوافذ غير المعروفة (تُكتشف تلقائياً) ----------
function isShown(n) {
  if (!n.isConnected || n.hidden || n.getAttribute('aria-hidden') === 'true') return false;
  return n.getClientRects().length > 0;
}

// إغلاق نافذة لا نعرف طريقة إغلاقها: نرسل Escape، ثم نخفيها إن بقيت ظاهرة
function dismiss(n) {
  if (!isShown(n)) return;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  setTimeout(() => { if (isShown(n)) n.hidden = true; }, 350);
}

// يراقب ظهور النوافذ وإخفاءها ويجعل كلاً منها طبقة. النوافذ الظاهرة قبل البدء تُتجاهل.
function watchDialogs() {
  if (!document.body) return;
  const tracked = new Map();   // العنصر -> معرّف الطبقة
  const ignored = new WeakSet();
  let seq = 0;
  let scheduled = 0;

  document.querySelectorAll(DIALOG_SEL).forEach((n) => { if (isShown(n)) ignored.add(n); });

  function reconcile() {
    scheduled = 0;
    const shownNow = new Set();
    document.querySelectorAll(DIALOG_SEL).forEach((n) => {
      if (isShown(n)) {
        shownNow.add(n);
        if (!tracked.has(n) && !ignored.has(n)) {
          const id = `dlg-${++seq}`;
          tracked.set(n, id);
          openLayer(id, () => dismiss(n));
        }
      } else {
        ignored.delete(n);
      }
    });
    for (const [n, id] of [...tracked]) {
      if (!shownNow.has(n)) {
        tracked.delete(n);
        closeLayer(id);
      }
    }
  }

  new MutationObserver(() => {
    if (!scheduled) scheduled = requestAnimationFrame(reconcile);
  }).observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['hidden', 'class', 'style', 'aria-hidden'],
  });
}

export const NavBack = Object.freeze({
  init,
  navigate,
  back,
  goPage,
  openLayer,
  closeLayer,
  hasLayer,
  currentRoute,
  watchDialogs,
});
