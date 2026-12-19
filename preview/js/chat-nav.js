// ============================================================
// ClearNote · js/chat-nav.js
// شريط التنقل المشترك لصفحة الدردشات، مطابق لشريط app.html:
// جانبي على الكمبيوتر، وسفلي على الهاتف (يختفي داخل المحادثة).
// يربط زر الرجوع بالمحادثة وبوضع التحديد وبالنوافذ المفتوحة.
// ============================================================
import { ChatCore } from './chat-core.js';
import { ChatSelect } from './chat-select.js';
import { NavBack } from './nav-back.js';

const ICONS = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  book: 'M4 5a2 2 0 0 1 2-2h5v16H6a2 2 0 0 0-2 2zM20 5a2 2 0 0 0-2-2h-5v16h5a2 2 0 0 1 2 2z',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.2A8 8 0 1 1 21 12z',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 7v5l3 2',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
};

const ITEMS = [
  { id: 'home', label: 'الرئيسية', icon: 'home', href: 'app.html' },
  { id: 'content', label: 'المحتوى', icon: 'book', href: 'app.html?view=content' },
  { id: 'chats', label: 'الدردشات', icon: 'chat', href: 'chat.html' },
  { id: 'pomodoro', label: 'بومودورو', icon: 'clock', href: 'app.html?view=pomodoro' },
  { id: 'profile', label: 'حسابي', icon: 'user', href: 'profile.html' },
];

const CSS = `
.cn-shell{display:flex;flex-direction:row;width:100%;height:100vh;height:100dvh}
.cn-main{order:1;flex:1 1 auto;min-width:0;min-height:0;position:relative}
.cn-main>*{max-height:100%}
.cn-side{order:0;flex:0 0 84px;display:flex;flex-direction:column;gap:6px;padding:14px 8px;background:var(--navy,#152741);box-shadow:-2px 0 12px rgba(0,0,0,.12)}
.cn-bottom{display:none;order:2;flex:0 0 auto;align-items:stretch;justify-content:space-around;gap:2px;padding:6px 4px calc(6px + env(safe-area-inset-bottom,0px));background:var(--navy,#152741);box-shadow:0 -2px 12px rgba(0,0,0,.12)}
.cn-item{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:46px;padding:6px 4px;border-radius:12px;color:rgba(255,255,255,.72);text-decoration:none;font-size:11px;font-weight:700;line-height:1.2;transition:background .15s ease,color .15s ease;-webkit-tap-highlight-color:transparent}
.cn-item span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.cn-item svg{width:22px;height:22px;flex:0 0 auto}
.cn-item:hover{background:rgba(255,255,255,.1);color:#fff}
.cn-item[aria-current="page"]{color:var(--accent,#e0a040);background:rgba(255,255,255,.08)}
.cn-item:focus-visible{outline:2px solid var(--accent,#e0a040);outline-offset:2px}
.cn-bottom .cn-item{flex:1 1 0;min-width:0}
@media (max-width:760px){
  .cn-shell{flex-direction:column}
  .cn-side{display:none}
  .cn-bottom{display:flex}
  html.cn-room .cn-bottom{display:none}
}
@media (prefers-reduced-motion:reduce){.cn-item{transition:none}}
`;

let started = false;

function injectStyle() {
  if (document.getElementById('cn-nav-style')) return;
  const style = document.createElement('style');
  style.id = 'cn-nav-style';
  style.textContent = CSS;
  document.head.append(style);
}

function buildNav(cls) {
  const nav = document.createElement('nav');
  nav.className = `cn-nav ${cls}`;
  nav.setAttribute('aria-label', 'التنقل الرئيسي');
  for (const it of ITEMS) {
    const a = document.createElement('a');
    a.className = 'cn-item';
    a.href = it.href;
    if (it.id === 'chats') a.setAttribute('aria-current', 'page');
    a.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[it.icon]}"/></svg><span>${it.label}</span>`;
    a.addEventListener('click', (e) => {
      e.preventDefault();
      if (it.id === 'chats') return;      // نحن في الدردشات
      NavBack.goPage(it.href);
    });
    nav.append(a);
  }
  return nav;
}

// نغلف محتوى الصفحة في حاوية مرنة، فيقف شريط التنقل بجانبها أو أسفلها دون أن يغطيها
function buildShell() {
  const body = document.body;
  const shell = document.createElement('div');
  shell.className = 'cn-shell';
  const main = document.createElement('div');
  main.className = 'cn-main';
  for (const n of [...body.childNodes]) {
    if (n.nodeType === 1 && /^(SCRIPT|STYLE|LINK|TEMPLATE)$/.test(n.tagName)) continue;
    main.append(n);
  }
  shell.append(main, buildNav('cn-side'), buildNav('cn-bottom'));
  body.append(shell);
}

function onRoute(key) {
  // الرجوع من المحادثة إلى القائمة يغلق المحادثة
  if (key === 'list' && typeof ChatCore.closeChat === 'function') {
    try { ChatCore.closeChat(); } catch (err) { console.warn('[chat-nav] closeChat', err); }
  }
}

// وضع التحديد خطوة: الرجوع يخرج منه أولاً
function watchSelection() {
  const root = document.documentElement;
  const sync = () => {
    const on = root.classList.contains('cs-sel-on');
    if (on && !NavBack.hasLayer('select')) {
      NavBack.openLayer('select', () => { if (typeof ChatSelect.exit === 'function') ChatSelect.exit(); });
    } else if (!on) {
      NavBack.closeLayer('select');
    }
  };
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
}

// المحادثة المفتوحة = شاشة داخل الدردشات يرجع عنها الزر إلى القائمة
function syncRoom(roomId) {
  const cur = NavBack.currentRoute();
  const root = document.documentElement;
  if (roomId) {
    root.classList.add('cn-room');
    const key = `room:${roomId}`;
    if (cur === key) return;
    NavBack.navigate(key, { replace: cur.startsWith('room:') });
  } else {
    root.classList.remove('cn-room');
    if (cur === 'list') return;
    if (cur.startsWith('room:')) NavBack.back();
    else NavBack.navigate('list');
  }
}

function start() {
  if (started) return;
  started = true;
  NavBack.init({ root: 'list', onRoute });
  injectStyle();
  buildShell();
  NavBack.watchDialogs();
  watchSelection();
  ChatCore.on('chat:active', (payload) => syncRoom(payload?.chat?.id || null));
  const active = typeof ChatCore.getActive === 'function' ? ChatCore.getActive() : null;
  const activeId = typeof active === 'string' ? active : (active?.id || active?.chat?.id);
  if (activeId) syncRoom(activeId);
}

export const ChatNav = Object.freeze({ start });
