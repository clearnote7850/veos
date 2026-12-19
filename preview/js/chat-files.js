// ============================================================
// ClearNote · js/chat-files.js — الجزء 1/2
// معاينة المرفقات وتنزيلها ونسخها داخل الشات.
// - لا يُضاف أي عنصر داخل فقاعة الرسالة (لا تغيير في الأبعاد أو التخطيط).
// - شريط إجراءات عائم صغير يظهر فوق المرفق عند تمرير الفأرة فقط.
// - أنماط CSS محقونة ذاتياً، ولا تحتاج ملفات خارجية.
// ============================================================

const ICONS = {
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  copy: 'M9 9h11v11H9zM5 15V5h10',
  download: 'M12 3v12m0 0-4-4m4 4 4-4M4 17v3h16v-3',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  reset: 'M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4',
  rotate: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  prev: 'M15 6l-6 6 6 6',
  next: 'M9 6l6 6-6 6',
  wrap: 'M4 7h16M4 12h12a3 3 0 0 1 0 6h-4m0 0 2-2m-2 2 2 2M4 17h5',
  code: 'M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14',
  page: 'M7 3h7l5 5v13H7zM14 3v5h5',
};

// تصنيف الامتدادات: كل فئة لها وصف ولون ولائحة امتدادات
const CAT = {
  image: { label: 'صورة', tone: 'teal', exts: 'jpg jpeg jfif png apng gif webp bmp svg avif ico heic heif' },
  video: { label: 'فيديو', tone: 'pink', exts: 'mp4 webm ogv m4v mov 3gp mkv avi' },
  audio: { label: 'مقطع صوتي', tone: 'teal', exts: 'mp3 wav ogg oga m4a aac flac opus weba amr' },
  pdf: { label: 'مستند PDF', tone: 'red', exts: 'pdf' },
  word: { label: 'مستند Word', tone: 'blue', exts: 'doc docx odt rtf' },
  sheet: { label: 'جدول Excel', tone: 'green', exts: 'xls xlsx ods' },
  slides: { label: 'عرض PowerPoint', tone: 'orange', exts: 'ppt pptx odp' },
  csv: { label: 'جدول بيانات', tone: 'green', exts: 'csv tsv' },
  html: { label: 'صفحة ويب', tone: 'indigo', exts: 'html htm xhtml' },
  code: { label: 'ملف برمجي', tone: 'purple', exts: 'js mjs cjs jsx ts tsx py java kt kts c h cpp cc cxx hpp cs go rs rb php swift dart r lua pl sh bash ps1 bat cmd vb scala sql vue svelte asm' },
  style: { label: 'ملف تنسيق', tone: 'purple', exts: 'css scss sass less' },
  data: { label: 'ملف بيانات', tone: 'slate', exts: 'json jsonc geojson xml yaml yml toml ipynb' },
  text: { label: 'ملف نصي', tone: 'slate', exts: 'txt md markdown log rst tex bib srt vtt ini cfg conf env properties' },
  archive: { label: 'ملف مضغوط', tone: 'gray', exts: 'zip rar 7z tar gz tgz bz2 xz' },
  ebook: { label: 'كتاب إلكتروني', tone: 'orange', exts: 'epub' },
  font: { label: 'خط', tone: 'gray', exts: 'ttf otf woff woff2' },
  app: { label: 'ملف تنفيذي', tone: 'gray', exts: 'exe msi apk dmg deb' },
};
const EXT_MAP = new Map();
for (const [cat, def] of Object.entries(CAT)) {
  for (const ext of def.exts.split(' ')) EXT_MAP.set(ext, cat);
}

// طريقة المعاينة لكل فئة
const MODE_OF_CAT = {
  image: 'image', video: 'video', audio: 'audio', pdf: 'pdf',
  word: 'office', sheet: 'office', slides: 'office',
  csv: 'table', html: 'html',
  code: 'text', style: 'text', data: 'text', text: 'text',
};

const TEXT_MAX_BYTES = 2 * 1024 * 1024;   // أقصى حجم للمعاينة كنص
const TEXT_MAX_CHARS = 400000;
const TABLE_MAX_ROWS = 2000;
const TABLE_MAX_COLS = 80;
const AVATAR_SEL = '[class*="avatar"]';
const TARGET_SEL = 'img, a[href], video, audio, iframe';
const OFFICE_VIEWERS = {
  ms: (u) => `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(u)}`,
  google: (u) => `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(u)}`,
};

const CSS = `
.cf-dock{position:fixed;z-index:9000;display:flex;gap:2px;padding:3px;margin:0;border-radius:10px;background:rgba(17,24,39,.86);box-shadow:0 4px 14px rgba(0,0,0,.28);opacity:0;transform:translateY(-3px);transition:opacity .14s ease,transform .14s ease;pointer-events:none;direction:ltr}
.cf-dock.cf-show{opacity:1;transform:none;pointer-events:auto}
.cf-dock button{display:grid;place-items:center;width:28px;height:28px;padding:0;margin:0;border:0;border-radius:7px;background:transparent;color:#fff;cursor:pointer}
.cf-dock button:hover{background:rgba(255,255,255,.18)}
.cf-dock button:focus-visible{outline:2px solid #fff;outline-offset:1px}
.cf-dock button:disabled{opacity:.5;cursor:progress}
.cf-dock svg{width:16px;height:16px}
html.cs-sel-on .cf-dock{display:none}
.cf-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:34px;padding:6px 14px;border-radius:999px;border:1px solid rgba(127,127,127,.35);background:transparent;color:inherit;font:inherit;font-size:13px;line-height:1;cursor:pointer;white-space:nowrap;-webkit-tap-highlight-color:transparent;transition:background .15s ease}
.cf-btn:hover{background:rgba(127,127,127,.14)}
.cf-btn:focus-visible{outline:2px solid #2f7cf6;outline-offset:2px}
.cf-btn:disabled{opacity:.6;cursor:progress}
.cf-btn svg{width:15px;height:15px;flex:0 0 auto}
.cf-busy{opacity:.6;cursor:progress}
.cf-viewer{position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;background:rgba(7,10,18,.96);color:#fff;animation:cf-in .18s ease both}
.cf-viewer [hidden]{display:none!important}
.cf-viewer .cf-btn{color:#fff;border-color:rgba(255,255,255,.28)}
.cf-viewer .cf-btn:hover{background:rgba(255,255,255,.14)}
.cf-top{display:flex;align-items:center;gap:6px;padding:calc(8px + env(safe-area-inset-top,0px)) 10px 8px;border-bottom:1px solid rgba(255,255,255,.08)}
.cf-title{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.cf-title b{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cf-title small{font-size:12px;opacity:.7;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cf-tools{display:flex;align-items:center;gap:2px;flex:0 0 auto}
.cf-ib{display:grid;place-items:center;width:36px;height:36px;padding:0;border:0;border-radius:10px;background:transparent;color:#fff;cursor:pointer;flex:0 0 auto;-webkit-tap-highlight-color:transparent}
.cf-ib:hover{background:rgba(255,255,255,.12)}
.cf-ib:focus-visible{outline:2px solid #8ab4ff;outline-offset:1px}
.cf-ib[aria-pressed="true"]{background:rgba(255,255,255,.22)}
.cf-ib:disabled{opacity:.35;cursor:default;background:transparent}
.cf-ib svg{width:18px;height:18px}
.cf-stage{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden}
.cf-stage.cf-scroll{overflow:auto;padding:12px}
.cf-stage.cf-doc{display:block}
.cf-img-wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden;touch-action:none;cursor:zoom-in}
.cf-img-wrap.cf-can-pan{cursor:grab}
.cf-img-wrap.cf-dragging{cursor:grabbing}
.cf-img{max-width:92%;max-height:92%;object-fit:contain;border-radius:6px;transform-origin:center center;transition:transform .12s ease;user-select:none;-webkit-user-drag:none;will-change:transform}
.cf-img.cf-still{transition:none}
.cf-media{max-width:100%;max-height:100%;border-radius:10px;background:#000}
.cf-doc-frame{position:absolute;inset:0;width:100%;height:100%;border:0;background:#fff}
.cf-card{display:flex;flex-direction:column;align-items:center;gap:10px;width:min(420px,92vw);padding:22px;border-radius:18px;text-align:center;background:var(--cs-surface,#fff);color:var(--cs-text,#1d2433)}
.cf-card small{opacity:.7}
.cf-card audio{width:100%}
.cf-viewer .cf-card .cf-btn{color:var(--cs-text,#1d2433);border-color:rgba(0,0,0,.16)}
.cf-viewer .cf-card .cf-btn:hover{background:rgba(0,0,0,.06)}
.cf-hint{margin:0;font-size:13px;line-height:1.7;opacity:.85}
.cf-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.cf-badge{width:68px;height:68px;border-radius:18px;display:grid;place-items:center;color:#fff;font-size:14px;font-weight:700;letter-spacing:.4px;direction:ltr}
.cf-bottom{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;padding:8px 10px calc(10px + env(safe-area-inset-bottom,0px));border-top:1px solid rgba(255,255,255,.08)}
.cf-bottom:empty{display:none}
.cf-zoom-lbl{min-width:58px;text-align:center;font-size:13px;font-variant-numeric:tabular-nums}
.cf-note{padding:6px 14px;font-size:12px;opacity:.75;text-align:center}
.cf-seg{display:inline-flex;padding:3px;border-radius:10px;background:rgba(255,255,255,.1)}
.cf-seg button{padding:6px 12px;border:0;border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:12px;cursor:pointer}
.cf-seg button[aria-selected="true"]{background:#fff;color:#152741}
.cf-nav{position:absolute;top:50%;transform:translateY(-50%);z-index:2;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:rgba(0,0,0,.5);color:#fff;cursor:pointer}
.cf-nav:hover{background:rgba(0,0,0,.72)}
.cf-nav svg{width:22px;height:22px}
.cf-nav.cf-prev{right:10px}
.cf-nav.cf-next{left:10px}
.cf-code{position:absolute;inset:0;display:flex;overflow:auto;background:#0d1321;color:#dbe4f0;direction:ltr;text-align:left;font:13px/1.65 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;tab-size:4}
.cf-gut{margin:0;padding:12px 10px 12px 14px;color:#4f5d78;background:#0a0f1b;text-align:right;user-select:none;position:sticky;left:0;z-index:1;border-right:1px solid #1b2538;font:inherit;flex:0 0 auto}
.cf-src{margin:0;padding:12px 18px 24px 12px;font:inherit;white-space:pre;flex:1 1 auto;min-width:0}
.cf-code.cf-wrap .cf-gut{display:none}
.cf-code.cf-wrap .cf-src{white-space:pre-wrap;word-break:break-word}
.tk-c{color:#6a9955;font-style:italic}
.tk-s{color:#ce9178}
.tk-n{color:#b5cea8}
.tk-k{color:#c792ea}
.tk-t{color:#7fdbca}
.tk-a{color:#82aaff}
.cf-table-wrap{position:absolute;inset:0;overflow:auto;background:#fff;color:#1d2433;direction:ltr;text-align:left}
.cf-table{border-collapse:separate;border-spacing:0;font:13px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
.cf-table th,.cf-table td{padding:6px 10px;border-bottom:1px solid #e6eaf1;border-inline-end:1px solid #eef1f6;white-space:nowrap;max-width:320px;overflow:hidden;text-overflow:ellipsis;unicode-bidi:plaintext;background:#fff}
.cf-table th{position:sticky;top:0;background:#f3f6fb;font-weight:700;z-index:1}
.cf-table .cf-rn{position:sticky;left:0;background:#f8fafc;color:#7b8699;text-align:center;min-width:44px;z-index:1}
.cf-table th.cf-rn{z-index:2}
.cf-meta-bar{position:sticky;bottom:0;padding:6px 10px;font:12px system-ui,sans-serif;background:#f3f6fb;color:#4a5568;border-top:1px solid #e6eaf1}
.cf-t-red{background:#e5484d}
.cf-t-blue{background:#2f6fe4}
.cf-t-green{background:#1f9d55}
.cf-t-orange{background:#ef7d1a}
.cf-t-gray{background:#6b7280}
.cf-t-slate{background:#475569}
.cf-t-purple{background:#7c4dd6}
.cf-t-teal{background:#0f9488}
.cf-t-pink{background:#d6457a}
.cf-t-indigo{background:#4f46e5}
#cf-toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom,0px));transform:translate(-50%,16px);opacity:0;pointer-events:none;background:#1d2433;color:#fff;padding:10px 16px;border-radius:12px;font-size:13px;max-width:90vw;z-index:10001;transition:opacity .25s ease,transform .25s ease;box-shadow:0 8px 24px rgba(0,0,0,.25)}
#cf-toast.cf-show{opacity:1;transform:translate(-50%,0)}
#cf-toast[data-tone="success"]{background:#1f7a4a}
#cf-toast[data-tone="danger"]{background:#b42318}
@keyframes cf-in{from{opacity:0;transform:scale(.985)}to{opacity:1;transform:none}}
@media (max-width:640px){.cf-title small{display:none}.cf-ib{width:34px;height:34px}}
@media (prefers-reduced-motion:reduce){.cf-viewer,.cf-img{animation:none;transition:none}#cf-toast{transition:none}}
`;

let current = null;      // العارض المفتوح حالياً
let toastTimer = 0;
const rows = new Set();  // صفوف الرسائل المرتبطة بالوحدة (للتنقل بين المرفقات)
let dock = null;         // الشريط العائم فوق المرفق
let dockRow = null;      // صف الرسالة الحالي للشريط
let dockTarget = null;   // عنصر المرفق الحالي للشريط
let dockHideTimer = 0;
let rafId = 0;

// ---------- أدوات صغيرة ----------
function el(tag, cls = '', text = '') {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}
function svg(name, size = 16) {
  const d = ICONS[name] || '';
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
}
function escHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function ensureStyle() {
  if (document.getElementById('cf-style')) return;
  const style = el('style');
  style.id = 'cf-style';
  style.textContent = CSS;
  document.head.append(style);
}
// زر أيقونة في العارض
function ib(icon, label, onClick, extraClass = '') {
  const b = el('button', `cf-ib ${extraClass}`.trim());
  b.type = 'button';
  b.title = label;
  b.setAttribute('aria-label', label);
  b.innerHTML = svg(icon, 18);
  b.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick(b);
  });
  return b;
}
// زر نصي (للبطاقات)
function tbtn(icon, label, onClick) {
  const b = el('button', 'cf-btn');
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.innerHTML = svg(icon, 15);
  b.append(el('span', 'cf-lbl', label));
  b.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick(b);
  });
  return b;
}
function extOf(name = '') {
  const m = /\.([a-z0-9]+)$/i.exec(String(name));
  return m ? m[1].toLowerCase() : '';
}
function catOf(att) {
  const ext = extOf(att?.name);
  if (EXT_MAP.has(ext)) return EXT_MAP.get(ext);
  if (att?.kind && CAT[att.kind]) return att.kind;
  if (String(att?.mime || '').startsWith('text/')) return 'text';
  return 'file';
}
function typeOf(att) {
  const cat = catOf(att);
  const ext = extOf(att?.name);
  const def = CAT[cat];
  return {
    cat,
    label: def ? def.label : (ext ? `ملف ${ext.toUpperCase()}` : 'ملف'),
    short: (ext || cat).slice(0, 4).toUpperCase(),
    tone: def ? def.tone : 'gray',
    ext,
  };
}
function modeOf(att) {
  return MODE_OF_CAT[catOf(att)] || 'card';
}
function fmtSize(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '';
  if (n < 1024) return `${n} بايت`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} كيلوبايت`;
  return `${(n / 1048576).toFixed(1)} ميجابايت`;
}
function safeName(name) {
  const clean = String(name || 'file').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim();
  return clean.slice(0, 120) || 'file';
}
function attOf(message) {
  const a = message?.attachment;
  return a && typeof a.url === 'string' && a.url ? a : null;
}
function sameUrl(a, b) {
  const norm = (u) => String(u || '').replace(/^http:\/\//i, 'https://');
  return !!a && !!b && norm(a) === norm(b);
}
function toast(text, tone = 'info') {
  let box = document.getElementById('cf-toast');
  if (!box) {
    box = el('div');
    box.id = 'cf-toast';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    document.body.append(box);
  }
  box.textContent = text;
  box.dataset.tone = tone;
  box.classList.add('cf-show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('cf-show'), 2600);
}
function setBusy(b, busy, text = '') {
  if (!b) return;
  b.disabled = busy;
  b.classList.toggle('cf-busy', busy);
  const label = b.querySelector('.cf-lbl');
  if (label) {
    if (!label.dataset.base) label.dataset.base = label.textContent;
    label.textContent = busy ? (text || '…') : label.dataset.base;
    return;
  }
  // أزرار الأيقونات: نعرض نسبة التقدم في التلميح
  if (busy) {
    if (!b.dataset.base) b.dataset.base = b.title;
    b.title = text || '…';
  } else if (b.dataset.base) {
    b.title = b.dataset.base;
    delete b.dataset.base;
  }
}

// ---------- الحافظة ----------
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch { /* نجرب الاحتياط */ }
  try {
    const ta = el('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    Object.assign(ta.style, { position: 'fixed', opacity: '0', top: '0', left: '0' });
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
async function toPng(blob) {
  if (blob.type === 'image/png') return blob;
  const bmp = await createImageBitmap(blob);
  const canvas = el('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  canvas.getContext('2d').drawImage(bmp, 0, 0);
  bmp.close?.();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png')
  );
}
async function copyImageBlob(url) {
  try {
    if (!navigator.clipboard?.write || !window.ClipboardItem) return false;
    // نمرر وعداً (Promise) حتى يحتفظ المتصفح بإذن النقر أثناء التحميل
    const png = fetchBlob(url).then(toPng);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return true;
  } catch {
    return false;
  }
}
async function copyLink(att) {
  const ok = await copyText(att?.url || '');
  toast(ok ? 'تم نسخ الرابط' : 'تعذّر النسخ على هذا المتصفح', ok ? 'success' : 'danger');
}
// الصورة تُنسخ كصورة، وغيرها يُنسخ رابطه
async function copyAttachment(att) {
  if (!att?.url) return;
  if (catOf(att) !== 'image') return copyLink(att);
  if (await copyImageBlob(att.url)) return toast('تم نسخ الصورة إلى الحافظة', 'success');
  const ok = await copyText(att.url);
  toast(
    ok ? 'لم يسمح المتصفح بنسخ الصورة، تم نسخ رابطها' : 'تعذّر النسخ على هذا المتصفح',
    ok ? 'info' : 'danger'
  );
}
function openExternal(att) {
  if (att?.url) window.open(att.url, '_blank', 'noopener');
}

// ---------- التنزيل ----------
async function fetchBlob(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!res.body || !onProgress) return res.blob();
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (total) onProgress(Math.min(99, Math.round((got / total) * 100)));
  }
  return new Blob(parts, { type: res.headers.get('content-type') || 'application/octet-stream' });
}
function saveUrl(href, name) {
  const a = el('a');
  a.href = href;
  a.download = name;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
}
function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  saveUrl(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function download(att, btnEl = null) {
  if (!att?.url) return;
  const name = safeName(att.name);
  setBusy(btnEl, true, '0%');
  try {
    const blob = await fetchBlob(att.url, (p) => setBusy(btnEl, true, `${p}%`));
    saveBlob(blob, name);
    toast(`تم تنزيل: ${name}`, 'success');
  } catch {
    // احتياط: Cloudinary يجبر التنزيل بهذا المعامل دون فتح الملف في الصفحة
    if (att.url.includes('/upload/')) {
      saveUrl(att.url.replace('/upload/', '/upload/fl_attachment/'), name);
    } else {
      openExternal(att);
    }
    toast('بدأ التنزيل', 'info');
  } finally {
    setBusy(btnEl, false);
  }
}
async function downloadMany(messages = []) {
  const list = messages.map(attOf).filter(Boolean);
  for (const att of list) {
    await download(att);
    await new Promise((r) => setTimeout(r, 400));
  }
  return list.length;
}

// ---------- الشريط العائم فوق المرفق (لا يدخل في الرسالة أبداً) ----------
function ensureDock() {
  ensureStyle();
  if (dock) return dock;
  dock = el('div', 'cf-dock');
  dock.setAttribute('role', 'toolbar');
  dock.setAttribute('aria-label', 'إجراءات المرفق');
  dock.append(
    dockBtn('eye', 'عرض', (att, b, msg) => openViewer(msg)),
    dockBtn('copy', 'نسخ', (att) => copyAttachment(att)),
    dockBtn('download', 'تنزيل', (att, b) => download(att, b)),
    dockBtn('external', 'فتح في المتصفح', (att) => openExternal(att)),
  );
  // بقاء الشريط مفتوحاً عند مرور الفأرة عليه
  dock.addEventListener('pointerenter', () => clearTimeout(dockHideTimer));
  dock.addEventListener('pointerleave', scheduleHide);
  document.body.append(dock);
  return dock;
}
function dockBtn(icon, label, run) {
  const b = el('button');
  b.type = 'button';
  b.title = label;
  b.setAttribute('aria-label', label);
  b.innerHTML = svg(icon, 16);
  b.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const msg = dockRow?._cfMsg;
    const att = attOf(msg);
    if (att) run(att, b, msg);
  });
  return b;
}
function showDock(row, target) {
  if (current || document.documentElement.classList.contains('cs-sel-on')) return;
  ensureDock();
  clearTimeout(dockHideTimer);
  dockRow = row;
  dockTarget = target;
  positionDock();
}
function positionDock() {
  if (!dock || !dockTarget) return;
  if (!dockTarget.isConnected) return hideDock();
  const r = dockTarget.getBoundingClientRect();
  if (r.width < 40 || r.bottom < 0 || r.top > innerHeight) return hideDock();
  dock.classList.add('cf-show');
  const w = dock.offsetWidth;
  const h = dock.offsetHeight;
  const left = Math.min(Math.max(8, r.right - w - 8), innerWidth - w - 8);
  // الصوت: يظهر الشريط فوقه خارجه حتى لا يغطي أدوات المشغل
  const isAudio = dockTarget.tagName === 'AUDIO';
  let top = isAudio ? r.top - h - 6 : r.top + 8;
  if (top < 8) top = r.top + 8;
  top = Math.min(Math.max(8, top), innerHeight - h - 8);
  dock.style.left = `${left}px`;
  dock.style.top = `${top}px`;
}
function scheduleHide() {
  clearTimeout(dockHideTimer);
  dockHideTimer = setTimeout(hideDock, 160);
}
function hideDock() {
  clearTimeout(dockHideTimer);
  dockRow = null;
  dockTarget = null;
  dock?.classList.remove('cf-show');
}
function onViewportChange() {
  if (!dock || !dock.classList.contains('cf-show')) return;
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(positionDock);
}
window.addEventListener('scroll', onViewportChange, { capture: true, passive: true });
window.addEventListener('resize', onViewportChange, { passive: true });

// ---------- اكتشاف عنصر المرفق داخل الصف ----------
function attachmentTargetOf(row, node) {
  const hit = node?.closest?.(TARGET_SEL);
  if (!hit || !row.contains(hit)) return null;
  if (hit.closest(AVATAR_SEL)) return null;
  const att = attOf(row._cfMsg);
  if (!att) return null;
  const v = hit.currentSrc || hit.getAttribute('src') || hit.getAttribute('href') || '';
  if (sameUrl(v, att.url)) return hit;
  if (hit.tagName === 'IMG' && catOf(att) === 'image') return hit;
  if (hit.tagName === 'A' && /cloudinary/i.test(hit.href)) return hit;
  if (hit.tagName === 'VIDEO' || hit.tagName === 'AUDIO' || hit.tagName === 'IFRAME') return hit;
  return null;
}
function onRowPointerOver(e) {
  if (e.pointerType === 'touch') return; // الهاتف: الإجراءات داخل العارض
  const row = e.currentTarget;
  const target = attachmentTargetOf(row, e.target);
  if (target) showDock(row, target);
  else if (dockRow === row) scheduleHide();
}
function onRowPointerLeave(e) {
  if (dockRow === e.currentTarget) scheduleHide();
}
// النقر على الصورة أو الرابط المرفق يفتح العارض (الفيديو والصوت يبقيان لمشغلهما)
function onRowClick(e) {
  if (document.documentElement.classList.contains('cs-sel-on')) return; // وضع التحديد له الأولوية
  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  const row = e.currentTarget;
  const hit = e.target.closest?.('img, a[href]');
  if (!hit || !row.contains(hit)) return;
  if (!attachmentTargetOf(row, hit)) return;
  e.preventDefault();
  e.stopPropagation();
  openViewer(row._cfMsg);
}

// ============================================================
// ── نهاية الجزء 1/2 ── الجزء 2 يحتوي: التحليل والعارض والتصدير
// ============================================================
// ============================================================
// ClearNote · js/chat-files.js — الجزء 2/2
// يُلصق مباشرة بعد الجزء 1 (ليكوّنا ملفاً واحداً).
// يحتوي: تلوين الصيغ، والتحليل، والعارض، والتنقل، والتصدير.
// ============================================================

// ---------- تلوين الصيغ البرمجية ----------
const HL = {
  clike: /(?<c>\/\*[\s\S]*?\*\/|\/\/[^\n]*)|(?<s>"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(?<n>\b\d[\w.]*)|(?<k>[A-Za-z_$][\w$]*)/g,
  hash: /(?<c>#[^\n]*)|(?<s>"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(?<n>\b\d[\w.]*)|(?<k>[A-Za-z_]\w*)/g,
  sql: /(?<c>--[^\n]*|\/\*[\s\S]*?\*\/)|(?<s>'(?:''|[^'\n])*'|"(?:""|[^"\n])*")|(?<n>\b\d[\w.]*)|(?<k>[A-Za-z_]\w*)/g,
  markup: /(?<c><!--[\s\S]*?-->)|(?<t><\/?[A-Za-z][\w:-]*)|(?<s>"[^"]*"|'[^']*')|(?<a>[A-Za-z_:][\w:.-]*)(?=\s*=)/g,
  css: /(?<c>\/\*[\s\S]*?\*\/)|(?<s>"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(?<n>#[0-9a-fA-F]{3,8}\b|-?\b\d[\w.%]*)|(?<r>@[\w-]+)|(?<a>[\w-]+)(?=\s*:)/g,
  json: /(?<a>"(?:\\.|[^"\\\n])*")(?=\s*:)|(?<s>"(?:\\.|[^"\\\n])*")|(?<n>-?\b\d[\w.+-]*)|(?<k>\b(?:true|false|null)\b)/g,
};
const KW = {
  clike: new Set('abstract async await break case catch char class const continue default delete do double else enum export extends false final finally float for from function if implements import in instanceof int interface let long namespace new null of package private protected public return short signed static struct super switch this throw true try typeof undefined using var void volatile while with yield boolean string def val fun fn func go impl trait mut pub use mod match self echo'.split(' ')),
  hash: new Set('and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield end do then fi esac elsif module require puts echo export local function'.split(' ')),
  sql: new Set('SELECT FROM WHERE INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE ALTER DROP JOIN LEFT RIGHT INNER OUTER ON AND OR NOT NULL AS ORDER BY GROUP HAVING LIMIT OFFSET DISTINCT UNION PRIMARY KEY FOREIGN REFERENCES DEFAULT INDEX VIEW TRIGGER CASE WHEN THEN ELSE END IN IS LIKE BETWEEN EXISTS TRUE FALSE COUNT SUM AVG MIN MAX'.split(' ')),
  json: new Set(['true', 'false', 'null']),
};

// ---------- رسائل المعاينة ----------
const NOTE_NOPREVIEW = 'لا تتوفر معاينة مباشرة لهذا النوع. يمكنك تنزيله أو فتحه في المتصفح.';
const NOTE_FAIL = 'تعذّر تحميل المعاينة. جرّب التنزيل أو فتحه في المتصفح.';
const NOTE_LARGE = 'الملف أكبر من حد المعاينة داخل الصفحة، نزّله لفتحه على جهازك.';
const NOTE_MEDIA = 'لا يستطيع المتصفح عرض أو تشغيل هذا النوع مباشرة. نزّله لفتحه ببرنامج مناسب.';

// ---------- أدوات التحليل ----------
function langFamily(ext) {
  if (ext === 'sql') return 'sql';
  if (/^(py|rb|sh|bash|zsh|ps1|r|pl|yaml|yml|toml|ini|cfg|conf|env|properties)$/.test(ext)) return 'hash';
  if (/^(html|htm|xhtml|xml|svg|vue|svelte)$/.test(ext)) return 'markup';
  if (/^(css|scss|sass|less)$/.test(ext)) return 'css';
  if (/^(json|jsonc|geojson|ipynb)$/.test(ext)) return 'json';
  if (/^(md|markdown|txt|log|rst|tex|bib|srt|vtt)$/.test(ext)) return 'none';
  return 'clike';
}
function tokClass(g, fam) {
  if (g.c) return 'tk-c';
  if (g.s) return 'tk-s';
  if (g.a) return 'tk-a';
  if (g.t) return 'tk-t';
  if (g.r) return 'tk-k';
  if (g.n) return 'tk-n';
  if (g.k) {
    const w = fam === 'sql' ? g.k.toUpperCase() : g.k;
    if (KW[fam] && KW[fam].has(w)) return 'tk-k';
    if (fam !== 'json' && /^[A-Z]/.test(g.k)) return 'tk-t';
  }
  return '';
}
// يحوّل النص إلى HTML ملوّن مع تهريب كامل للمحتوى
function highlight(code, fam) {
  const rx = HL[fam];
  if (!rx) return escHtml(code);
  rx.lastIndex = 0;
  let out = '';
  let last = 0;
  let m;
  while ((m = rx.exec(code))) {
    const cls = tokClass(m.groups || {}, fam);
    out += escHtml(code.slice(last, m.index));
    out += cls ? `<span class="${cls}">${escHtml(m[0])}</span>` : escHtml(m[0]);
    last = m.index + m[0].length;
    if (m[0].length === 0) rx.lastIndex++;
  }
  return out + escHtml(code.slice(last));
}
// قراءة CSV/TSV مع دعم الحقول المقتبسة
function parseDelimited(text, delim) {
  const out = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === delim) {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      out.push(row);
      row = [];
      field = '';
    } else if (c !== '\r') {
      field += c;
    }
  }
  if (field || row.length) { row.push(field); out.push(row); }
  return out.filter((r) => r.length > 1 || r[0] !== '');
}
function tableNode(data) {
  const wrap = el('div', 'cf-table-wrap');
  const table = el('table', 'cf-table');
  const head = data[0] || [];
  const body = data.slice(1, TABLE_MAX_ROWS + 1);
  let cols = 1;
  for (const r of data.slice(0, 80)) cols = Math.max(cols, r.length);
  cols = Math.min(TABLE_MAX_COLS, cols);
  const headRow = el('tr');
  headRow.append(el('th', 'cf-rn', '#'));
  for (let c = 0; c < cols; c++) {
    headRow.append(el('th', '', (head[c] || '').trim() || `عمود ${c + 1}`));
  }
  const thead = el('thead');
  thead.append(headRow);
  const tbody = el('tbody');
  body.forEach((r, i) => {
    const tr = el('tr');
    tr.append(el('td', 'cf-rn', String(i + 1)));
    for (let c = 0; c < cols; c++) tr.append(el('td', '', r[c] || ''));
    tbody.append(tr);
  });
  table.append(thead, tbody);
  wrap.append(table);
  return wrap;
}
// تحميل نص الملف مع حد أقصى للحجم
async function loadText(att) {
  if ((Number(att.size) || 0) > TEXT_MAX_BYTES) throw new Error('large');
  const res = await fetch(att.url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  if (buf.byteLength > TEXT_MAX_BYTES) throw new Error('large');
  return new TextDecoder('utf-8').decode(buf);
}
function codeBlock(body, fam) {
  const wrap = el('div', 'cf-code');
  const count = body ? body.split('\n').length : 1;
  const gut = el('pre', 'cf-gut');
  gut.setAttribute('aria-hidden', 'true');
  gut.textContent = Array.from({ length: count }, (_, i) => i + 1).join('\n');
  const src = el('pre', 'cf-src');
  src.innerHTML = highlight(body, fam);
  wrap.append(gut, src);
  return wrap;
}
// مجموعة أزرار قطعة (تبويب صغير)
function seg(options, value, onPick) {
  const box = el('div', 'cf-seg');
  box.setAttribute('role', 'tablist');
  for (const [key, label] of options) {
    const b = el('button');
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(key === value));
    b.textContent = label;
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
      onPick(key);
    });
    box.append(b);
  }
  return box;
}
// بطاقة للملفات التي لا تُعرض داخلياً
function fileCard(att, note = NOTE_NOPREVIEW) {
  const type = typeOf(att);
  const card = el('div', 'cf-card');
  const name = el('b', '', att.name || 'ملف');
  name.style.wordBreak = 'break-word';
  const actions = el('div', 'cf-actions');
  actions.append(
    tbtn('download', 'تنزيل', (b) => download(att, b)),
    tbtn('external', 'فتح في المتصفح', () => openExternal(att)),
    tbtn('copy', 'نسخ الرابط', () => copyLink(att)),
  );
  card.append(
    el('div', `cf-badge cf-t-${type.tone}`, type.short),
    name,
    el('small', '', [type.label, fmtSize(att.size)].filter(Boolean).join(' · ')),
    el('p', 'cf-hint', note),
    actions,
  );
  return card;
}
function fallback(s, att, note) {
  s.stage.replaceChildren(fileCard(att, note));
  s.bottom.replaceChildren();
}
// سهم تنقل في جانب الشاشة (السابق يمين لأنه يمثل الاتجاه المعتاد في العربية)
function navArrow(icon, label, onClick, side) {
  const b = el('button', `cf-nav ${side}`);
  b.type = 'button';
  b.title = label;
  b.setAttribute('aria-label', label);
  b.innerHTML = svg(icon, 22);
  b.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick();
  });
  return b;
}

// ---------- قائمة المرفقات للتنقل ----------
function viewerList(message) {
  for (const r of [...rows]) if (!r.isConnected) rows.delete(r);
  const ordered = [...rows]
    .filter((r) => r.isConnected && attOf(r._cfMsg))
    .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    .map((r) => r._cfMsg);
  const unique = [...new Set(ordered)];
  return unique.includes(message) ? unique : [message];
}

// ---------- دورة حياة العارض ----------
function resetStage(s) {
  s.token = {};
  for (const fn of s.cleanup.splice(0)) {
    try { fn(); } catch { /* تجاهل */ }
  }
  for (const u of s.urls.splice(0)) URL.revokeObjectURL(u);
  s.stage.replaceChildren();
  s.bottom.replaceChildren();
  s.zoom = null;
}
function showItem(s, message) {
  const att = attOf(message);
  if (!att) return closeViewer();
  resetStage(s);
  s.message = message;
  s.att = att;
  s.index = Math.max(0, s.list.indexOf(message));
  const type = typeOf(att);
  const name = att.name || 'ملف';
  s.root.setAttribute('aria-label', name);
  s.tName.textContent = name;
  s.tMeta.textContent = [
    type.label,
    fmtSize(att.size),
    s.list.length > 1 ? `${s.index + 1} من ${s.list.length}` : '',
  ].filter(Boolean).join(' · ');
  const isImg = catOf(att) === 'image';
  s.tools.replaceChildren(
    ib('download', 'تنزيل', (b) => download(att, b)),
    ib('copy', isImg ? 'نسخ الصورة' : 'نسخ الرابط', () => copyAttachment(att)),
    ib('external', 'فتح في تبويب جديد', () => openExternal(att)),
    ib('close', 'إغلاق', () => closeViewer()),
  );
  s.root.querySelectorAll('.cf-nav').forEach((n) => n.remove());
  if (s.list.length > 1) {
    const prev = navArrow('next', 'السابق', () => step(s, -1), 'cf-prev');
    const next = navArrow('prev', 'التالي', () => step(s, 1), 'cf-next');
    prev.disabled = s.index <= 0;
    next.disabled = s.index >= s.list.length - 1;
    s.root.append(prev, next);
  }
  renderBody(s, att);
}
function step(s, d) {
  const i = s.index + d;
  if (i < 0 || i >= s.list.length) return;
  showItem(s, s.list[i]);
}
function renderBody(s, att) {
  switch (modeOf(att)) {
    case 'image': return viewImage(s, att);
    case 'video': return viewVideo(s, att);
    case 'audio': return viewAudio(s, att);
    case 'pdf': return viewPdf(s, att);
    case 'office': return viewOffice(s, att);
    case 'html': return viewHtml(s, att);
    case 'table': return viewTable(s, att);
    case 'text': return viewText(s, att);
    default: s.stage.append(fileCard(att));
  }
}
function onViewerKey(e, s) {
  if (e.key === 'Escape') {
    e.preventDefault();
    closeViewer();
    return;
  }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    if (s.list.length < 2) return;
    e.preventDefault();
    e.stopPropagation();
    step(s, e.key === 'ArrowRight' ? -1 : 1);
    return;
  }
  const z = s.zoom;
  if (!z) return;
  if (e.key === '+' || e.key === '=') z.zoomBy(1.25);
  else if (e.key === '-') z.zoomBy(1 / 1.25);
  else if (e.key === '0') z.fit();
  else if (e.key === '1') z.actual();
  else if (e.key === 'r' || e.key === 'R') z.rotate();
  else return;
  e.preventDefault();
}
function openViewer(message) {
  const att = attOf(message);
  if (!att) return;
  ensureStyle();
  hideDock();
  closeViewer();
  const list = viewerList(message);
  const root = el('div', 'cf-viewer');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  const top = el('div', 'cf-top');
  const titleBox = el('div', 'cf-title');
  const tName = el('b');
  const tMeta = el('small');
  titleBox.append(tName, tMeta);
  const tools = el('div', 'cf-tools');
  top.append(titleBox, tools);
  const stage = el('div', 'cf-stage');
  const bottom = el('div', 'cf-bottom');
  root.append(top, stage, bottom);
  const s = {
    root, stage, bottom, tools, tName, tMeta,
    list, index: 0, message: null, att: null,
    token: null, urls: [], cleanup: [], zoom: null,
    onKey: null, prevFocus: document.activeElement,
  };
  s.onKey = (e) => onViewerKey(e, s);
  document.addEventListener('keydown', s.onKey, true);
  current = s;
  document.body.append(root);
  document.documentElement.style.overflow = 'hidden';
  stage.addEventListener('click', (e) => { if (e.target === stage) closeViewer(); });
  showItem(s, message);
  tools.lastElementChild?.focus?.({ preventScroll: true });
}
function closeViewer() {
  const s = current;
  if (!s) return;
  current = null;
  s.token = null;
  document.removeEventListener('keydown', s.onKey, true);
  for (const fn of s.cleanup.splice(0)) {
    try { fn(); } catch { /* تجاهل */ }
  }
  for (const u of s.urls.splice(0)) URL.revokeObjectURL(u);
  s.root.remove();
  document.documentElement.style.overflow = '';
  if (s.prevFocus && s.prevFocus.isConnected) s.prevFocus.focus?.({ preventScroll: true });
}

// ---------- عارض الصور ----------
function viewImage(s, att) {
  const token = s.token;
  const wrap = el('div', 'cf-img-wrap');
  const img = el('img', 'cf-img');
  img.alt = att.name || '';
  img.draggable = false;
  img.decoding = 'async';
  img.src = att.url;
  wrap.append(img);
  s.stage.append(wrap);

  const st = { scale: 1, base: 1, rot: 0, x: 0, y: 0 };
  const label = el('span', 'cf-zoom-lbl', '100%');
  const pts = new Map();
  let pinch = 0;
  let pinchStart = 1;
  let drag = null;
  let lastTap = 0;

  const isSide = () => st.rot % 180 !== 0;
  const computeBase = () => {
    if (!isSide()) return 1;
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    const iw = img.offsetWidth || 1;
    const ih = img.offsetHeight || 1;
    return Math.min(1, (w * 0.92) / ih, (h * 0.92) / iw);
  };
  const clampPan = () => {
    const k = st.base * st.scale;
    const visW = (isSide() ? img.offsetHeight : img.offsetWidth) * k;
    const visH = (isSide() ? img.offsetWidth : img.offsetHeight) * k;
    const mx = Math.max(0, (visW - wrap.clientWidth) / 2);
    const my = Math.max(0, (visH - wrap.clientHeight) / 2);
    st.x = Math.min(mx, Math.max(-mx, st.x));
    st.y = Math.min(my, Math.max(-my, st.y));
  };
  const render = (still = false) => {
    img.classList.toggle('cf-still', still);
    img.style.transform = `translate(${st.x}px, ${st.y}px) rotate(${st.rot}deg) scale(${st.base * st.scale})`;
    label.textContent = `${Math.round(st.scale * 100)}%`;
    wrap.classList.toggle('cf-can-pan', st.base * st.scale > 1.01);
  };
  const setScale = (v, p) => {
    const next = Math.min(5, Math.max(0.25, v));
    const prev = st.scale;
    if (p && next !== prev) {
      const k = next / prev;
      st.x = p.x - (p.x - st.x) * k;
      st.y = p.y - (p.y - st.y) * k;
    }
    st.scale = next;
    clampPan();
    render();
  };
  const rel = (e) => {
    const r = wrap.getBoundingClientRect();
    return { x: e.clientX - (r.left + r.width / 2), y: e.clientY - (r.top + r.height / 2) };
  };
  const applyBase = () => {
    st.base = computeBase();
    clampPan();
    render();
  };
  const fit = () => {
    st.scale = 1;
    st.x = 0;
    st.y = 0;
    render();
  };
  const actual = () => {
    const shown = img.offsetWidth;
    if (!img.naturalWidth || !shown) return;
    st.x = 0;
    st.y = 0;
    setScale(img.naturalWidth / shown / st.base);
  };
  const rotate = () => {
    st.rot = (st.rot + 90) % 360;
    st.x = 0;
    st.y = 0;
    applyBase();
  };
  s.zoom = {
    zoomBy: (f) => setScale(st.scale * f),
    fit,
    actual,
    rotate,
  };

  img.addEventListener('load', applyBase);
  img.addEventListener('error', () => { if (s.token === token) fallback(s, att, NOTE_MEDIA); });
  if (img.complete && img.naturalWidth) applyBase();
  const onResize = () => applyBase();
  window.addEventListener('resize', onResize);
  s.cleanup.push(() => window.removeEventListener('resize', onResize));

  wrap.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    try { wrap.setPointerCapture(e.pointerId); } catch { /* تجاهل */ }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      pinchStart = st.scale;
      drag = null;
    } else if (pts.size === 1) {
      drag = { x: e.clientX, y: e.clientY, sx: st.x, sy: st.y, moved: false };
    }
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size >= 2 && pinch) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      setScale(pinchStart * (d / pinch));
      return;
    }
    if (drag && pts.size === 1 && st.base * st.scale > 1.01) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
      st.x = drag.sx + dx;
      st.y = drag.sy + dy;
      clampPan();
      render(true);
    } else if (drag && Math.abs(e.clientX - drag.x) > 6) {
      drag.moved = true;
    }
  });
  const end = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pts.size >= 1) { pinch = 0; return; }
    if (drag) {
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      const atFit = st.base * st.scale <= 1.01;
      // سحب أفقي سريع وهو في وضع الملاءمة = تنقل للمرفق التالي أو السابق
      if (atFit && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        drag = null;
        pinch = 0;
        step(s, dx < 0 ? 1 : -1);
        return;
      }
      // نقرة مزدوجة (فأرة أو إصبع): تكبير ثم عودة
      if (!drag.moved) {
        const now = Date.now();
        if (now - lastTap < 320) {
          lastTap = 0;
          if (st.scale > 1.01) {
            st.x = 0;
            st.y = 0;
            setScale(1);
          } else {
            setScale(2.5, rel(e));
          }
        } else {
          lastTap = now;
        }
      }
    }
    drag = null;
    pinch = 0;
    render();
  };
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);
  wrap.addEventListener('wheel', (e) => {
    e.preventDefault();
    setScale(st.scale * (e.deltaY < 0 ? 1.12 : 1 / 1.12), rel(e));
  }, { passive: false });

  s.bottom.append(
    ib('minus', 'تصغير', () => setScale(st.scale / 1.25)),
    label,
    ib('plus', 'تكبير', () => setScale(st.scale * 1.25)),
    ib('fit', 'ملاءمة للشاشة', () => fit()),
    ib('reset', 'الحجم الأصلي (1:1)', () => actual()),
    ib('rotate', 'تدوير 90°', () => rotate()),
  );
  render();
}

// ---------- الفيديو والصوت ----------
function viewVideo(s, att) {
  const token = s.token;
  const v = el('video', 'cf-media');
  v.controls = true;
  v.playsInline = true;
  v.preload = 'metadata';
  v.src = att.url;
  v.addEventListener('error', () => { if (s.token === token) fallback(s, att, NOTE_MEDIA); });
  s.stage.append(v);
}
function viewAudio(s, att) {
  const token = s.token;
  const type = typeOf(att);
  const card = el('div', 'cf-card');
  const a = el('audio');
  a.controls = true;
  a.preload = 'metadata';
  a.src = att.url;
  a.addEventListener('error', () => { if (s.token === token) fallback(s, att, NOTE_MEDIA); });
  card.append(
    el('div', `cf-badge cf-t-${type.tone}`, type.short),
    el('b', '', att.name || 'ملف'),
    el('small', '', fmtSize(att.size)),
    a,
  );
  s.stage.append(card);
}

// ---------- PDF ----------
function viewPdf(s, att) {
  const token = s.token;
  const frame = el('iframe', 'cf-doc-frame');
  frame.title = att.name || 'PDF';
  const status = el('div', 'cf-note', 'جارٍ تحميل المستند…');
  s.stage.append(frame, status);
  if (window.matchMedia?.('(pointer: coarse)').matches) {
    s.bottom.append(el('span', 'cf-note', 'على الهاتف قد لا تظهر معاينة PDF في بعض المتصفحات، استخدم «فتح في المتصفح».'));
  }
  fetchBlob(att.url, (p) => { status.textContent = `جارٍ تحميل المستند ${p}%`; })
    .then((blob) => {
      if (s.token !== token) return;
      const u = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      s.urls.push(u);
      frame.src = u;
      status.remove();
    })
    .catch(() => {
      if (s.token !== token) return;
      frame.src = att.url;
      status.remove();
    });
}

// ---------- Word وExcel وPowerPoint ----------
function viewOffice(s, att) {
  const frame = el('iframe', 'cf-doc-frame');
  frame.title = att.name || 'مستند';
  s.stage.append(frame);
  const setEngine = (key) => { frame.src = OFFICE_VIEWERS[key](att.url); };
  const picker = seg([['ms', 'Microsoft'], ['google', 'Google']], 'ms', setEngine);
  s.bottom.append(
    picker,
    el('span', 'cf-note', 'المعاينة تحتاج اتصالاً بالإنترنت، ولا تعمل مع الملفات المحمية بكلمة مرور. إن لم تظهر فجرّب المحرك الآخر.'),
  );
  setEngine('ms');
}

// ---------- HTML: معاينة معزولة أو الكود ----------
function viewHtml(s, att) {
  const token = s.token;
  const ext = extOf(att.name);
  const status = el('div', 'cf-note', 'جارٍ تحميل المعاينة…');
  s.stage.append(status);
  loadText(att)
    .then((raw) => {
      if (s.token !== token) return;
      const frame = el('iframe', 'cf-doc-frame');
      frame.title = att.name || 'صفحة';
      frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-modals');
      frame.srcdoc = raw;
      const shown = raw.slice(0, TEXT_MAX_CHARS);
      const code = codeBlock(shown, shown.length > 200000 ? 'none' : langFamily(ext));
      code.hidden = true;
      s.stage.replaceChildren(frame, code);
      const picker = seg([['preview', 'معاينة'], ['code', 'الكود']], 'preview', (k) => {
        frame.hidden = k !== 'preview';
        code.hidden = k !== 'code';
      });
      const copyBtn = tbtn('copy', 'نسخ الكود', async () => {
        const ok = await copyText(raw);
        toast(ok ? 'تم نسخ الكود' : 'تعذّر النسخ على هذا المتصفح', ok ? 'success' : 'danger');
      });
      s.bottom.append(
        picker,
        copyBtn,
        el('span', 'cf-note', 'المعاينة معزولة للأمان، والصور والتنسيقات المحلية للصفحة لا تظهر فيها.'),
      );
    })
    .catch((err) => {
      if (s.token !== token) return;
      fallback(s, att, err?.message === 'large' ? NOTE_LARGE : NOTE_FAIL);
    });
}

// ---------- CSV وTSV كجدول ----------
function viewTable(s, att) {
  const token = s.token;
  const delim = extOf(att.name) === 'tsv' ? '\t' : ',';
  const status = el('div', 'cf-note', 'جارٍ تحميل الجدول…');
  s.stage.append(status);
  loadText(att)
    .then((raw) => {
      if (s.token !== token) return;
      const data = parseDelimited(raw, delim);
      const rowCount = Math.max(0, data.length - 1);
      let colCount = 0;
      for (const r of data) colCount = Math.max(colCount, r.length);
      s.stage.replaceChildren(tableNode(data));
      s.bottom.append(
        tbtn('copy', 'نسخ كجدول (Excel)', async () => {
          const ok = await copyText(data.map((r) => r.join('\t')).join('\n'));
          toast(ok ? 'تم نسخ الجدول، الصقه في Excel' : 'تعذّر النسخ على هذا المتصفح', ok ? 'success' : 'danger');
        }),
        el('span', 'cf-note', `${rowCount} صفاً · ${colCount} عموداً`),
      );
      if (rowCount > TABLE_MAX_ROWS) {
        s.bottom.append(el('span', 'cf-note', `تُعرض أول ${TABLE_MAX_ROWS} صف فقط`));
      }
    })
    .catch((err) => {
      if (s.token !== token) return;
      fallback(s, att, err?.message === 'large' ? NOTE_LARGE : NOTE_FAIL);
    });
}

// ---------- الأكواد والنصوص ----------
function viewText(s, att) {
  const token = s.token;
  const ext = extOf(att.name);
  let fam = langFamily(ext);
  const status = el('div', 'cf-note', 'جارٍ تحميل المعاينة…');
  s.stage.append(status);
  loadText(att)
    .then((raw) => {
      if (s.token !== token) return;
      let body = raw;
      if (/^(json|jsonc|geojson|ipynb)$/.test(ext)) {
        try { body = JSON.stringify(JSON.parse(raw), null, 2); } catch { /* يبقى كما هو */ }
      }
      let note = '';
      if (body.length > TEXT_MAX_CHARS) {
        body = body.slice(0, TEXT_MAX_CHARS);
        note = 'المعاينة مقتصرة على جزء من الملف، نزّله لعرضه كاملاً.';
      }
      if (body.length > 200000) fam = 'none';
      s.stage.replaceChildren(codeBlock(body, fam));
      const wrapBtn = tbtn('wrap', 'التفاف الأسطر', () => {
        const code = s.stage.querySelector('.cf-code');
        if (!code) return;
        const on = code.classList.toggle('cf-wrap');
        wrapBtn.setAttribute('aria-pressed', String(on));
      });
      wrapBtn.setAttribute('aria-pressed', 'false');
      const copyBtn = tbtn('copy', 'نسخ النص', async () => {
        const ok = await copyText(raw);
        toast(ok ? 'تم نسخ النص' : 'تعذّر النسخ على هذا المتصفح', ok ? 'success' : 'danger');
      });
      const lines = body ? body.split('\n').length : 0;
      s.bottom.append(
        wrapBtn,
        copyBtn,
        el('span', 'cf-note', [`${lines} سطر`, fmtSize(att.size)].filter(Boolean).join(' · ')),
      );
      if (note) s.bottom.append(el('span', 'cf-note', note));
    })
    .catch((err) => {
      if (s.token !== token) return;
      fallback(s, att, err?.message === 'large' ? NOTE_LARGE : NOTE_FAIL);
    });
}

// ---------- الربط بالرسائل ----------
// يُستدعى لكل صف رسالة (مثل ChatSelect.attach). آمن عند تكراره.
function attach(row, message) {
  if (!row) return;
  row._cfMsg = message;
  ensureStyle();
  rows.add(row);
  if (rows.size > 300) {
    for (const r of [...rows]) if (r !== row && !r.isConnected) rows.delete(r);
  }
  if (!row._cfBound) {
    row._cfBound = true;
    row.addEventListener('pointerover', onRowPointerOver);
    row.addEventListener('pointerleave', onRowPointerLeave);
    row.addEventListener('click', onRowClick, true);
  }
}

// ---------- التصدير ----------
export const ChatFiles = Object.freeze({
  attach,
  openViewer,
  closeViewer,
  download,
  downloadMany,
  copyAttachment,
  copyLink,
  typeOf,
  fmtSize,
});
