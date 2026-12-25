/* =========================================================
   ClearNote — js/birthday.js
   ---------------------------------------------------------
   عيد الميلاد:
   1) أول دخول في اليوم: تهنئة (إشعار في نفس مسار إشعارات المنصة
      + نافذة التهنئة الموجودة) ورشّة ذهبية مرة واحدة.
   2) طول اليوم: مظاهر الاحتفال فاضلة ظاهرة في التطبيق.

   مصدر تاريخ الميلاد: nationalId في users/{uid}/private/data
   (14 رقم، الخانة الأولى القرن وبعدها YYMMDD). مفيش حقل ميلاد
   تاني في المنصة، والملف ده مش بيضيف حقل جديد.

   الكتابة الوحيدة في قاعدة البيانات هي إشعار واحد بالـ
   createNotification، ومرة واحدة في اليوم لكل حساب.
   ========================================================= */

import { db, onAuth, getUserData, getPrivateData, createNotification } from '../shared.js';
import {
  collection, getDocs, query, orderBy, limit
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { celebrate, sprinkle, firstName } from './birthday-ui.js';

const TZ = 'Africa/Cairo';
const DAY_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit'
});

/* مفتاح اليوم بتوقيت القاهرة: YYYY-MM-DD — نفس أساس المرصد */
function dayKey(d = new Date()) {
  return DAY_FMT.format(d);
}

/* الأرقام العربي والفارسي بتتحول لأرقام إنجليزي قبل أي قراءة.
   الطلاب بيكتبوا الرقم القومي بالحروف العربي، والفحص القديم كان
   بيرميها كلها ويطلع "مفيش ميلاد". */
function digits(value) {
  return String(value == null ? '' : value)
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) & 0x0f))
    .replace(/\D+/g, '');
}

/* nationalId (14 رقم) -> { y, m, d } أو null لو الرقم مش صالح */
function birthdayFromNationalId(nid) {
  const d = digits(nid);
  if (d.length !== 14) return null;
  const centuryDigit = d[0];
  if (centuryDigit !== '2' && centuryDigit !== '3') return null;
  const m = Number(d.slice(3, 5));
  const day = Number(d.slice(5, 7));
  if (!(m >= 1 && m <= 12) || !(day >= 1 && day <= 31)) return null;
  const century = centuryDigit === '2' ? 1900 : 2000;
  return { y: century + Number(d.slice(1, 3)), m, d: day };
}

/* localStorage ممكن يكون مقفول (تصفح متخفي) — كل حاجة بتتلف في try */
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
};

/* هل دي أول مرة النهاردة لهذا الحساب على الجهاز ده؟ */
function onceToday(uid, day, kind) {
  const key = 'cn-bday:' + kind + ':' + uid + ':' + day;
  if (store.get(key) === '1') return false;
  store.set(key, '1');
  return true;
}

function tsToMs(v) {
  try {
    if (!v) return 0;
    if (typeof v.toDate === 'function') return v.toDate().getTime();
    if (typeof v.seconds === 'number') return v.seconds * 1000;
    if (typeof v === 'string') return Date.parse(v) || 0;
    if (typeof v === 'number') return v;
  } catch (e) { /* ignore */ }
  return 0;
}

/* حارس على مستوى الحساب: لو التهنئة اتبعتت من جهاز تاني النهاردة
   ما نبعتهاش تاني. بيقرأ نفس استعلام لوحة الإشعارات (مفيش index جديد). */
async function greetingSentToday(uid, day) {
  try {
    const q = query(
      collection(db, 'notifications', uid, 'items'),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.some((docSnap) => {
      const n = docSnap.data() || {};
      if (n.type !== 'birthday') return false;
      const ms = tsToMs(n.createdAt);
      return ms > 0 && dayKey(new Date(ms)) === day;
    });
  } catch (e) {
    return false;
  }
}

function greetingText(fullName) {
  const first = firstName(fullName);
  return {
    title: first ? ('عيد ميلاد سعيد يا ' + first) : 'عيد ميلاد سعيد',
    message: 'كل سنة وانت طيب. ClearNote تتمنى لك سنة مليانة نجاح وتوفيق، وتحقق فيها كل اللي بتتمناه في مذاكرتك وفي حياتك.'
  };
}

async function sendGreeting(uid, fullName, day) {
  if (await greetingSentToday(uid, day)) return false;

  const { title, message } = greetingText(fullName);
  try {
    await createNotification(uid, 'birthday', title, message, 'app.html', { kind: 'birthday', day });
    return true;
  } catch (e) {
    /* القواعد الحالية بتسمح بأنواع محددة بس (chat_added, message_request,
       message_request_accepted, mention)؛ نوع birthday محتاج سطر في
       userNotifTypes. لحد ما ده يتعتمد، التهنئة بتظهر كتوست
       ومظاهر الاحتفال شغالة عادي. */
    const code = (e && (e.code || e.message)) || '';
    if (String(code).indexOf('permission') !== -1) {
      console.info('cn-bday: إشعار العيد محتاج إذن نوع birthday في firestore.rules — الاحتفال شغال بدون إشعار.');
    } else {
      console.warn('cn-bday: تعذر إنشاء الإشعار', e);
    }
    try {
      if (window.CNNotify && typeof window.CNNotify.toast === 'function') {
        window.CNNotify.toast({ title, message });
      }
    } catch (err) { /* ignore */ }
    return false;
  }
}

let running = false;

async function run(user, profileData) {
  if (!user || !user.uid || running) return;
  running = true;
  try {
    const uid = user.uid;
    const priv = await getPrivateData(uid);
    const bday = birthdayFromNationalId(priv && priv.nationalId);
    if (!bday) return;

    const today = dayKey();
    const [ty, tm, td] = today.split('-').map(Number);
    if (bday.m !== tm || bday.d !== td) return;

    let name = (profileData && profileData.name) || user.displayName || '';
    if (!name) {
      try {
        const profile = await getUserData(uid);
        name = (profile && profile.name) || '';
      } catch (e) { /* ignore */ }
    }

    /* طول اليوم: المظاهر ظاهرة مع كل فتحة */
    celebrate(name);

    /* أول دخول في اليوم: رشّة + نافذة التهنئة + الإشعار */
    if (onceToday(uid, today, 'fx')) sprinkle();
    if (typeof window.showBirthday === 'function' && onceToday(uid, today, 'modal')) {
      window.showBirthday(name);
    }
    if (onceToday(uid, today, 'notif')) await sendGreeting(uid, name, today);
  } catch (e) {
    console.warn('cn-bday', e);
  } finally {
    running = false;
  }
}

/* ---------- المعاينة ----------
   ?bday=preview على أي صفحة فيها كارت ترحيب بيظهر الاحتفال من غير
   أي حساب ولا قاعدة بيانات، عشان الشكل يتشاف ويتصور. */
function autoPreview() {
  let params;
  try { params = new URLSearchParams(window.location.search); } catch (e) { return; }
  if (params.get('bday') !== 'preview') return;
  celebrate(params.get('name') || 'محمد');
  if (params.get('fx') !== '0') sprinkle();
}

autoPreview();
onAuth((user, profile) => { run(user, profile); });

window.CNBirthday = {
  run,
  celebrate,
  sprinkle,
  dayKey,
  birthdayFromNationalId
};
