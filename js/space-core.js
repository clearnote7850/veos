/* ============================================================
   js/space-core.js — نواة الحلقات (المرحلة الأولى، الخطوة 1أ)
   ------------------------------------------------------------
   المسؤوليات:
   - إنشاء الحلقة، وتعديل هويتها وإعداداتها
   - الانضمام (عامة / بكود دعوة / بدعوة باسم العضو)
   - طلب الانتساب، وقبوله أو رفضه، وإعادة الطلب بعد أسبوع
   - الدعوة بالرابط (استخدام واحد / عدد محدد / بلا حد + صلاحية)
   - الدعوة بالاسم (@username) إلى صندوق دعوات العضو
   - البحث عن الحلقات، وقائمة حلقاتي، والمعاينة
   - المغادرة، وأرشفة الحلقة إذا فرغت

   لا يمس هذا الملف المحادثات الفردية (chats / chat-core.js) إطلاقاً؛
   الحلقات لها نموذجها الخاص: halqat + عضويات + طلبات + دعوات.

   عقد الأحداث on(evt, fn):
   - 'auth'        → user | null
   - 'ready'       → null
   - 'mine'        → Array<HalqaView>          حلقاتي
   - 'found'       → { query, items[] }        نتائج البحث/الاستكشاف
   - 'invitations' → Array<Invitation>         دعواتي بالاسم
   - 'halqa'       → HalqaView | null          الحلقة المفتوحة (مع عضويتي وطلبي)
   - 'members'     → Array<Member>
   - 'requests'    → Array<JoinRequest>        للمؤسِّس والوكيل
   - 'toast'       → { type, text }
   - 'error'       → SpaceError

   ملاحظة الحقول المتوقعة في users: displayName|name|fullName|username
   و photoURL|avatarUrl|avatar — تُقرأ بأمان ولا تُكتب.
   ============================================================ */

import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import {
  collection, doc, getDoc, getDocs, setDoc, updateDoc,
  query, where, orderBy, limit, onSnapshot, serverTimestamp,
  writeBatch, arrayUnion, arrayRemove, Timestamp,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';

/* ------------------------------------------------------------
   1) الثوابت
   ------------------------------------------------------------ */

export const SPACE_LIMITS = Object.freeze({
  NAME_MIN: 2,
  NAME_MAX: 80,
  DESC_MAX: 1000,
  MEMBERS_MAX: 200,
  REASON_MAX: 500,
  SEARCH_MIN: 2,
  SEARCH_MAX: 24,
  REQUEST_COOLDOWN_MS: 7 * 24 * 60 * 60 * 1000,
  INVITE_CODE_LEN: 12,
  INVITE_UNLIMITED: 1000000,
});

/** حدود رسائل الحلقة (الخطوة 1ب) */
export const HALQA_MSG_LIMITS = Object.freeze({
  TEXT_MAX: 4000,
  VIDEO_MAX: 104857600,      // 100 MB
  OTHER_MAX: 52428800,       // 50 MB
  VOICE_MAX_MS: 180000,      // 3 دقائق
  EDIT_WINDOW_MS: 15 * 60 * 1000,
  PAGE: 30,
  MENTIONS_MAX: 20,
  EMOJI_MAX_LEN: 16,
});

/** أنواع الحلقة: عامة، خاصة بالدعوة، بطلب انتساب */
export const HALQA_VIS = Object.freeze({
  PUBLIC: 'public',
  INVITE: 'invite',
  REQUEST: 'request',
});

export const HALQA_STATUS = Object.freeze({
  ACTIVE: 'active',
  ARCHIVED: 'archived',
});

export const MEMBER_ROLE = Object.freeze({
  OWNER: 'owner',
  ADMIN: 'admin',
  MEMBER: 'member',
});

/** أوضاع رابط الدعوة */
export const INVITE_MODE = Object.freeze({
  ONCE: 'once',
  LIMITED: 'limited',
  UNLIMITED: 'unlimited',
});

const DATA_OPTS = Object.freeze({ serverTimestamps: 'estimate' });

/* ------------------------------------------------------------
   2) الأخطاء
   ------------------------------------------------------------ */

export class SpaceError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'SpaceError';
    this.code = code;
  }
}

const ERROR_MESSAGES = {
  'permission-denied': 'لا تملك صلاحية تنفيذ هذا الإجراء',
  'not-found': 'الحلقة غير موجودة',
  'unavailable': 'لا يوجد اتصال بالإنترنت، حاول بعد قليل',
  'resource-exhausted': 'تم تجاوز الحد المسموح، حاول بعد قليل',
  'unauthenticated': 'يجب تسجيل الدخول أولاً',
  'already-exists': 'أنت عضو في هذه الحلقة بالفعل',
  'failed-precondition': 'الطلب غير مكتمل، أعد المحاولة',
  'aborted': 'تغيّرت البيانات في اللحظة نفسها، أعد المحاولة',
};

export function toSpaceError(err, fallback = 'حدث خطأ غير متوقع') {
  if (err instanceof SpaceError) return err;
  const code = String(err?.code || 'unknown').replace('firestore/', '');
  return new SpaceError(code, ERROR_MESSAGES[code] || fallback);
}

const run = async (fn, fallback) => {
  try {
    return await fn();
  } catch (err) {
    throw toSpaceError(err, fallback);
  }
};

/* ------------------------------------------------------------
   3) ناقل الأحداث
   ------------------------------------------------------------ */

const bus = new Map();

function on(evt, fn) {
  if (!bus.has(evt)) bus.set(evt, new Set());
  bus.get(evt).add(fn);
  return () => bus.get(evt)?.delete(fn);
}

function emit(evt, payload) {
  const set = bus.get(evt);
  if (!set) return;
  for (const fn of [...set]) {
    try {
      fn(payload);
    } catch (e) {
      console.error(`[SpaceCore] خطأ في مستمع الحدث "${evt}"`, e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e);
    }
  }
}

const toast = (type, text) => emit('toast', { type, text });

/* ------------------------------------------------------------
   4) أدوات مساعدة
   ------------------------------------------------------------ */

const toMs = (v) => {
  if (!v) return null;
  if (typeof v === 'number') return v;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (v instanceof Date) return v.getTime();
  return null;
};

const cleanText = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

const cleanName = (name) => {
  const t = cleanText(name);
  if (t.length < SPACE_LIMITS.NAME_MIN) {
    throw new SpaceError('invalid', `اسم الحلقة قصير جداً (${SPACE_LIMITS.NAME_MIN} حروف على الأقل)`);
  }
  if (t.length > SPACE_LIMITS.NAME_MAX) {
    throw new SpaceError('invalid', `اسم الحلقة طويل (${SPACE_LIMITS.NAME_MAX} حرفاً كحد أقصى)`);
  }
  return t;
};

const nameOfUser = (d = {}) => d.displayName || d.name || d.fullName || d.username || 'مستخدم';
const photoOfUser = (d = {}) => d.photoURL || d.avatarUrl || d.avatar || '';

function requireUid() {
  if (!S.uid) throw new SpaceError('unauthenticated', ERROR_MESSAGES.unauthenticated);
  return S.uid;
}

const halqaRef = (id) => doc(S.db, 'halqat', id);
const membersCol = (id) => collection(S.db, 'halqat', id, 'members');
const memberRef = (id, uid) => doc(S.db, 'halqat', id, 'members', uid);
const requestRef = (id, uid) => doc(S.db, 'halqat', id, 'requests', uid);
const msgsCol = (id) => collection(S.db, 'halqat', id, 'messages');
const msgRef = (id, msgId) => doc(S.db, 'halqat', id, 'messages', msgId);
const logCol = (id) => collection(S.db, 'halqat', id, 'log');
const inviteRef = (code) => doc(S.db, 'halqa_invites', code);
const myInvitesCol = (uid) => collection(S.db, 'users', uid, 'halqaInvites');
const myInviteRef = (uid, halqaId) => doc(S.db, 'users', uid, 'halqaInvites', halqaId);

/** كود دعوة قصير وآمن للرابط: حروف وأرقام بلا التباس (بلا 0/O و1/I) */
function makeInviteCode() {
  const alphabet = '23456789abcdefghjkmnpqrstuvwxyz';
  let out = '';
  const bytes = new Uint8Array(SPACE_LIMITS.INVITE_CODE_LEN);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  for (let i = 0; i < bytes.length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

/* ------------------------------------------------------------
   5) الحالة الداخلية
   ------------------------------------------------------------ */

const S = {
  db: null,
  auth: null,
  uid: null,
  user: null,
  profile: null,          // { name, photo } للمستخدم الحالي
  started: false,
  ready: null,
  authUnsub: null,
  unsubs: [],             // مستمعات القوائم العامة (حلقاتي، الدعوات)
  token: 0,               // رقم جيل لكل فتح حلقة
  current: null,          // { id, token }
  halqa: null,            // بيانات الحلقة الخام
  me: null,               // { role } أو null
  myRequest: null,        // طلب الانتخاب الخاص بي في الحلقة المفتوحة
  members: [],
  requests: [],
  mine: [],
  invitations: [],
  light: false,           // تهيئة خفيفة (بحث فقط) بلا مستمعات قوائم
  msgs: [],               // رسائل الحلقة المفتوحة (الأقدم أولاً)
  msgsReady: false,
};

function stopAll(list) {
  list.splice(0).forEach((fn) => {
    try { fn(); } catch (e) { /* تجاهل */ }
  });
}

/* ------------------------------------------------------------
   6) تهيئة
   ------------------------------------------------------------ */

export function init({ db, auth, light = false } = {}) {
  if (S.started) return S.ready;
  if (!db || !auth) throw new SpaceError('invalid', 'تهيئة الحلقات ناقصة: db و auth مطلوبان');
  S.db = db;
  S.auth = auth;
  S.light = light === true;
  S.started = true;
  S.ready = new Promise((resolve) => {
    let settled = false;
    S.authUnsub = onAuthStateChanged(auth, (user) => {
      if (!user) {
        resetSession();
        emit('auth', null);
        emit('mine', []);
        emit('invitations', []);
        emit('halqa', null);
      } else if (S.uid !== user.uid) {
        resetSession();
        S.uid = user.uid;
        S.user = user;
        loadProfile(user.uid).then(() => {
          emit('auth', user);
          if (S.light) return;
          subscribeMine();
          subscribeInvitations();
        });
      } else {
        S.user = user;
      }
      if (!settled) {
        settled = true;
        resolve(user || null);
      }
    });
  });
  return S.ready;
}

function resetSession() {
  stopAll(S.unsubs);
  S.uid = null;
  S.user = null;
  S.profile = null;
  S.current = null;
  S.halqa = null;
  S.me = null;
  S.myRequest = null;
  S.members = [];
  S.requests = [];
  S.mine = [];
  S.invitations = [];
}

async function loadProfile(uid) {
  try {
    const snap = await getDoc(doc(S.db, 'users', uid));
    const d = snap.exists() ? snap.data() : {};
    S.profile = { name: nameOfUser(d), photo: photoOfUser(d) };
  } catch (err) {
    console.warn('[SpaceCore] تعذّر تحميل الملف الشخصي', err);
    S.profile = { name: 'مستخدم', photo: '' };
  }
  return S.profile;
}

/* ------------------------------------------------------------
   7) بناء العرض (HalqaView)
   ------------------------------------------------------------ */

export function visibilityLabel(vis) {
  if (vis === HALQA_VIS.INVITE) return 'بالدعوة';
  if (vis === HALQA_VIS.REQUEST) return 'بطلب انتساب';
  return 'عامة';
}

export function roleLabel(role) {
  if (role === MEMBER_ROLE.OWNER) return 'المؤسِّس';
  if (role === MEMBER_ROLE.ADMIN) return 'وكيل';
  return 'عضو';
}

function buildView(id, d) {
  if (!d) return null;
  const uid = S.uid;
  const memberUids = Array.isArray(d.memberUids) ? d.memberUids : [];
  const isMember = !!uid && memberUids.includes(uid);
  const role = isMember ? (S.me?.role || (d.ownerUid === uid ? MEMBER_ROLE.OWNER : MEMBER_ROLE.MEMBER)) : '';
  return {
    id,
    name: d.name || 'حلقة',
    desc: d.desc || '',
    photo: d.photo || '',
    visibility: d.visibility || HALQA_VIS.PUBLIC,
    ownerUid: d.ownerUid || '',
    ownerName: d.ownerName || 'مستخدم',
    memberCount: Number(d.memberCount) || memberUids.length,
    status: d.status || HALQA_STATUS.ACTIVE,
    archived: d.status === HALQA_STATUS.ARCHIVED,
    createdAt: toMs(d.createdAt) || 0,
    updatedAt: toMs(d.updatedAt) || 0,
    inviteCodes: Array.isArray(d.inviteCodes) ? d.inviteCodes : [],
    pendingUids: Array.isArray(d.pendingUids) ? d.pendingUids : [],
    isMember,
    isOwner: !!uid && d.ownerUid === uid,
    isManager: !!uid && (d.ownerUid === uid || role === MEMBER_ROLE.ADMIN),
    role,
    myRequest: S.myRequest && S.myRequest.halqaId === id ? S.myRequest : null,
    lastJoin: d.lastJoin || null,
  };
}

const viewOf = (id) => buildView(id, S.halqa);

function emitHalqa() {
  if (!S.current) return;
  emit('halqa', viewOf(S.current.id));
}

/* ------------------------------------------------------------
   8) حلقاتي ودعواتي (مستمعات عامة)
   ------------------------------------------------------------ */

function subscribeMine() {
  const uid = S.uid;
  if (!uid) return;
  const q = query(collection(S.db, 'halqat'), where('memberUids', 'array-contains', uid), limit(200));
  const unsub = onSnapshot(q, (snap) => {
    S.mine = snap.docs
      .map((d) => {
        const data = d.data(DATA_OPTS);
        return {
          id: d.id,
          name: data.name || 'حلقة',
          desc: data.desc || '',
          photo: data.photo || '',
          visibility: data.visibility || HALQA_VIS.PUBLIC,
          ownerUid: data.ownerUid || '',
          memberCount: Number(data.memberCount) || 0,
          status: data.status || HALQA_STATUS.ACTIVE,
          archived: data.status === HALQA_STATUS.ARCHIVED,
          updatedAt: toMs(data.updatedAt) || toMs(data.createdAt) || 0,
        };
      })
      .filter((h) => !h.archived)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    emit('mine', S.mine);
  }, (err) => emit('error', toSpaceError(err, 'تعذّر تحميل حلقاتك')));
  S.unsubs.push(unsub);
}

function subscribeInvitations() {
  const uid = S.uid;
  if (!uid) return;
  const unsub = onSnapshot(myInvitesCol(uid), (snap) => {
    S.invitations = snap.docs
      .map((d) => {
        const data = d.data(DATA_OPTS);
        return {
          halqaId: d.id,
          halqaName: data.halqaName || 'حلقة',
          fromUid: data.fromUid || '',
          fromName: data.fromName || 'عضو',
          status: data.status || 'pending',
          createdAt: toMs(data.createdAt) || 0,
        };
      })
      .filter((i) => i.status === 'pending')
      .sort((a, b) => b.createdAt - a.createdAt);
    emit('invitations', S.invitations);
  }, (err) => {
    console.warn('[SpaceCore] تعذّر تحميل الدعوات', err);
    emit('invitations', []);
  });
  S.unsubs.push(unsub);
}

export function getMine() {
  return S.mine.slice();
}

export function getInvitations() {
  return S.invitations.slice();
}

/* ------------------------------------------------------------
   9) الإنشاء والتعديل
   ------------------------------------------------------------ */

export async function createHalqa({ name, desc = '', photo = '', visibility = HALQA_VIS.PUBLIC } = {}) {
  const uid = requireUid();
  const finalName = cleanName(name);
  const finalDesc = cleanText(desc).slice(0, SPACE_LIMITS.DESC_MAX);
  const vis = Object.values(HALQA_VIS).includes(visibility) ? visibility : HALQA_VIS.PUBLIC;
  if (!S.profile) await loadProfile(uid);

  const id = doc(collection(S.db, 'halqat')).id;
  const batch = writeBatch(S.db);
  batch.set(halqaRef(id), {
    name: finalName,
    searchName: finalName.toLowerCase(),
    desc: finalDesc,
    photo: photo || '',
    visibility: vis,
    ownerUid: uid,
    ownerName: S.profile?.name || 'مستخدم',
    memberUids: [uid],
    memberCount: 1,
    admins: [],
    inviteCodes: [],
    pendingUids: [],
    whoCanWrite: 'all',
    status: HALQA_STATUS.ACTIVE,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(memberRef(id, uid), {
    uid,
    name: S.profile?.name || 'مستخدم',
    photo: S.profile?.photo || '',
    role: MEMBER_ROLE.OWNER,
    joinedAt: serverTimestamp(),
    via: 'owner',
  });
  await run(() => batch.commit(), 'تعذّر إنشاء الحلقة');
  toast('success', 'تم إنشاء الحلقة');
  return { id };
}

export async function updateHalqa(id, patch = {}) {
  requireUid();
  const data = {};
  if (patch.name !== undefined) {
    const n = cleanName(patch.name);
    data.name = n;
    data.searchName = n.toLowerCase();
  }
  if (patch.desc !== undefined) data.desc = cleanText(patch.desc).slice(0, SPACE_LIMITS.DESC_MAX);
  if (patch.photo !== undefined) data.photo = patch.photo || '';
  if (patch.visibility !== undefined && Object.values(HALQA_VIS).includes(patch.visibility)) {
    data.visibility = patch.visibility;
  }
  if (!Object.keys(data).length) return;
  data.updatedAt = serverTimestamp();
  await run(() => updateDoc(halqaRef(id), data), 'تعذّر حفظ التعديلات');
  toast('success', 'تم الحفظ');
}

/* ------------------------------------------------------------
   10) القراءة والبحث
   ------------------------------------------------------------ */

export async function getHalqa(id) {
  const snap = await run(() => getDoc(halqaRef(id)), 'تعذّر فتح الحلقة');
  if (!snap.exists()) throw new SpaceError('not-found', ERROR_MESSAGES['not-found']);
  const d = snap.data(DATA_OPTS);
  if (!S.current || S.current.id !== id) S.halqa = d;
  return buildView(id, d);
}

/** بحث بالاسم (بداية الاسم، لأن Firestore لا يدعم البحث داخل النص) */
export async function searchHalqat(text, max = SPACE_LIMITS.SEARCH_MAX) {
  requireUid();
  const raw = cleanText(text);
  if (raw.length < SPACE_LIMITS.SEARCH_MIN) return [];
  const lower = raw.toLowerCase();
  const q = query(
    collection(S.db, 'halqat'),
    where('searchName', '>=', lower),
    where('searchName', '<=', lower + '\uf8ff'),
    limit(max * 2),
  );
  const snap = await run(() => getDocs(q), 'تعذّر البحث في الحلقات');
  const items = snap.docs
    .map((d) => {
      const data = d.data(DATA_OPTS);
      return {
        id: d.id,
        name: data.name || 'حلقة',
        desc: data.desc || '',
        photo: data.photo || '',
        visibility: data.visibility || HALQA_VIS.PUBLIC,
        memberCount: Number(data.memberCount) || 0,
        ownerName: data.ownerName || 'مستخدم',
        status: data.status || HALQA_STATUS.ACTIVE,
        isMember: (data.memberUids || []).includes(S.uid),
        startsWith: String(data.searchName || '').startsWith(lower),
      };
    })
    // الخاصة بالدعوة لا تظهر في البحث، والمؤرشفة لا تظهر
    .filter((h) => h.status === HALQA_STATUS.ACTIVE && h.visibility !== HALQA_VIS.INVITE)
    .sort((a, b) => (b.startsWith - a.startsWith) || (b.memberCount - a.memberCount) || a.name.localeCompare(b.name, 'ar'))
    .slice(0, max);
  emit('found', { query: raw, items });
  return items;
}

/** استكشاف: الحلقات المتاحة للانضمام بدون كلمة بحث */
export async function browseHalqat(max = SPACE_LIMITS.SEARCH_MAX) {
  requireUid();
  const q = query(collection(S.db, 'halqat'), where('status', '==', HALQA_STATUS.ACTIVE), limit(max * 3));
  const snap = await run(() => getDocs(q), 'تعذّر تحميل الحلقات');
  const items = snap.docs
    .map((d) => {
      const data = d.data(DATA_OPTS);
      return {
        id: d.id,
        name: data.name || 'حلقة',
        desc: data.desc || '',
        photo: data.photo || '',
        visibility: data.visibility || HALQA_VIS.PUBLIC,
        memberCount: Number(data.memberCount) || 0,
        ownerName: data.ownerName || 'مستخدم',
        status: data.status || HALQA_STATUS.ACTIVE,
        isMember: (data.memberUids || []).includes(S.uid),
      };
    })
    .filter((h) => h.visibility !== HALQA_VIS.INVITE)
    .sort((a, b) => b.memberCount - a.memberCount)
    .slice(0, max);
  emit('found', { query: '', items });
  return items;
}

/* ------------------------------------------------------------
   11) فتح حلقة: وثيقة + عضويتي + طلبي + الأعضاء
   ------------------------------------------------------------ */

export function openHalqa(id) {
  requireUid();
  closeHalqa();
  const token = ++S.token;
  S.current = { id, token };
  S.halqa = null;
  S.me = null;
  S.myRequest = null;
  S.members = [];
  S.requests = [];

  const mine = [];

  const alive = () => S.current && S.current.token === token;

  const unsubDoc = onSnapshot(halqaRef(id), (snap) => {
    if (!alive()) return;
    if (!snap.exists()) {
      emit('halqa', null);
      return;
    }
    S.halqa = snap.data(DATA_OPTS);
    emitHalqa();
    syncMembership(id, token);
    syncManagers(id, token);
  }, (err) => {
    if (!alive()) return;
    emit('error', toSpaceError(err, 'تعذّر فتح الحلقة'));
  });
  mine.push(unsubDoc);

  const unsubMe = onSnapshot(memberRef(id, S.uid), (snap) => {
    if (!alive()) return;
    S.me = snap.exists() ? { ...snap.data(DATA_OPTS) } : null;
    emitHalqa();
    syncMemberList(id, token);
  }, (err) => {
    console.warn('[SpaceCore] تعذّر قراءة العضوية', err);
    if (!alive()) return;
    S.me = null;
    emitHalqa();
  });
  mine.push(unsubMe);

  const unsubReq = onSnapshot(requestRef(id, S.uid), (snap) => {
    if (!alive()) return;
    S.myRequest = snap.exists() ? { halqaId: id, ...snap.data(DATA_OPTS) } : null;
    emitHalqa();
  }, (err) => {
    console.warn('[SpaceCore] تعذّر قراءة الطلب', err);
  });
  mine.push(unsubReq);

  S.current.unsubs = mine;
  return { id };
}

function syncMembership(id, token) {
  if (!S.current || S.current.token !== token) return;
  // عند تغيّر الحلقة (عدد الأعضاء) نعيد بناء العرض
  emitHalqa();
}

function syncMemberList(id, token) {
  if (!S.current || S.current.token !== token) return;
  if (S.current.membersUnsub) {
    if (S.me) return; // المستمع يعمل بالفعل
    S.current.membersUnsub();
    S.current.membersUnsub = null;
  }
  if (!S.me) {
    S.members = [];
    emit('members', []);
    return;
  }
  const q = query(membersCol(id), orderBy('joinedAt', 'asc'), limit(SPACE_LIMITS.MEMBERS_MAX));
  S.current.membersUnsub = onSnapshot(q, (snap) => {
    if (!S.current || S.current.token !== token) return;
    S.members = snap.docs.map((d) => {
      const data = d.data(DATA_OPTS);
      return {
        uid: d.id,
        name: data.name || 'عضو',
        photo: data.photo || '',
        role: data.role || MEMBER_ROLE.MEMBER,
        joinedAt: toMs(data.joinedAt) || 0,
      };
    });
    emit('members', S.members.slice());
  }, (err) => {
    console.warn('[SpaceCore] تعذّر تحميل الأعضاء', err);
    emit('members', []);
  });
}

/** قائمة طلبات الانتساب: للمؤسِّس والوكيل فقط، تُقرأ بالوثيقة لا بالقائمة */
function syncManagers(id, token) {
  if (!S.current || S.current.token !== token) return;
  const isManager = S.halqa && (S.halqa.ownerUid === S.uid || S.me?.role === MEMBER_ROLE.ADMIN);
  if (!isManager) {
    S.requests = [];
    emit('requests', []);
    return;
  }
  const uids = (Array.isArray(S.halqa?.pendingUids) ? S.halqa.pendingUids : []).slice(0, 50);
  const sig = uids.join(',');
  if (S.current.requestsSig === sig && S.requests.length) return;
  S.current.requestsSig = sig;
  if (!uids.length) {
    S.requests = [];
    emit('requests', []);
    return;
  }
  Promise.all(uids.map(async (uid) => {
    try {
      const snap = await getDoc(requestRef(id, uid));
      if (!snap.exists()) return null;
      const data = snap.data(DATA_OPTS);
      return {
        uid,
        name: data.name || 'طالب',
        photo: data.photo || '',
        reason: data.reason || '',
        status: data.status || 'pending',
        createdAt: toMs(data.createdAt) || 0,
        cooldownUntil: toMs(data.cooldownUntil) || 0,
      };
    } catch (err) {
      console.warn('[SpaceCore] تعذّر قراءة طلب', err);
      return null;
    }
  })).then((list) => {
    if (!S.current || S.current.token !== token) return;
    S.requests = list.filter(Boolean).sort((a, b) => b.createdAt - a.createdAt);
    emit('requests', S.requests.slice());
  });
}

export function closeHalqa() {
  const cur = S.current;
  if (cur) {
    if (cur.unsubs) stopAll(cur.unsubs);
    if (cur.membersUnsub) { try { cur.membersUnsub(); } catch (e) { /* تجاهل */ } }
    if (cur.msgsUnsub) { try { cur.msgsUnsub(); } catch (e) { /* تجاهل */ } }
  }
  S.current = null;
  S.halqa = null;
  S.me = null;
  S.myRequest = null;
  S.members = [];
  S.requests = [];
  S.msgs = [];
  S.msgsReady = false;
}

export function getHalqaView() {
  return S.current ? viewOf(S.current.id) : null;
}

export function getMembers() {
  return S.members.slice();
}

export function getRequests() {
  return S.requests.slice();
}

/* ------------------------------------------------------------
   12) الانضمام
   ------------------------------------------------------------ */

/**
 * الانضمام: قراءة الحالة ثم كتابة واحدة ذرّية (batch).
 * القواعد نفسها هي الحارس الأخير: هي التي تتحقق من صلاحية الكود،
 * ومن أن العدد يزيد واحداً فقط، ومن أن العضو يضيف نفسه هو.
 */
async function joinBatch(id, { code = '', via = 'public' } = {}) {
  const uid = requireUid();
  if (!S.profile) await loadProfile(uid);

  const hSnap = await run(() => getDoc(halqaRef(id)), 'تعذّر فتح الحلقة');
  if (!hSnap.exists()) throw new SpaceError('not-found', ERROR_MESSAGES['not-found']);
  const h = hSnap.data(DATA_OPTS);
  if (h.status !== HALQA_STATUS.ACTIVE) {
    throw new SpaceError('invalid', 'هذه الحلقة مؤرشفة ولا تقبل الانضمام');
  }
  const uids = Array.isArray(h.memberUids) ? h.memberUids : [];
  if (uids.includes(uid)) throw new SpaceError('already-exists', ERROR_MESSAGES['already-exists']);
  if (uids.length >= SPACE_LIMITS.MEMBERS_MAX) {
    throw new SpaceError('invalid', `الحلقة وصلت الحد الأقصى (${SPACE_LIMITS.MEMBERS_MAX} عضواً)`);
  }
  if (h.visibility === HALQA_VIS.INVITE && !code) {
    throw new SpaceError('permission-denied', 'هذه الحلقة بالدعوة فقط، تحتاج رابط دعوة');
  }

  let invite = null;
  if (code) {
    invite = await readInvite(code);
    if (!invite) throw new SpaceError('not-found', 'رابط الدعوة غير صحيح');
    if (invite.halqaId !== id) throw new SpaceError('invalid', 'رابط الدعوة لا يخص هذه الحلقة');
    if (invite.revoked) throw new SpaceError('permission-denied', 'تم إلغاء رابط الدعوة');
    if (invite.uses >= invite.maxUses) {
      throw new SpaceError('permission-denied', 'انتهت استخدامات رابط الدعوة');
    }
    if (invite.expiresAt && Date.now() > invite.expiresAt) {
      throw new SpaceError('permission-denied', 'انتهت صلاحية رابط الدعوة');
    }
  }

  const nextUids = [...uids, uid];
  const batch = writeBatch(S.db);
  batch.update(halqaRef(id), {
    memberUids: nextUids,
    memberCount: nextUids.length,
    lastJoin: { uid, code: code || '', at: Timestamp.now() },
    updatedAt: serverTimestamp(),
  });
  batch.set(memberRef(id, uid), {
    uid,
    name: S.profile?.name || 'مستخدم',
    photo: S.profile?.photo || '',
    role: MEMBER_ROLE.MEMBER,
    joinedAt: serverTimestamp(),
    via,
    inviteCode: code || '',
  });
  if (code && invite) {
    batch.update(inviteRef(code), { uses: invite.uses + 1 });
  }
  await run(() => batch.commit(), 'تعذّر الانضمام إلى الحلقة');
}

export async function joinPublic(id) {
  await joinBatch(id, { via: 'public' });
  toast('success', 'انضممت إلى الحلقة');
}

export async function joinWithCode(code) {
  const clean = String(code || '').trim();
  if (!clean) throw new SpaceError('invalid', 'كود الدعوة ناقص');
  const inv = await readInvite(clean);
  if (!inv) throw new SpaceError('not-found', 'رابط الدعوة غير صحيح');
  await joinBatch(inv.halqaId, { code: clean, via: 'link' });
  toast('success', 'انضممت إلى الحلقة');
  return inv.halqaId;
}

export async function readInvite(code) {
  requireUid();
  const clean = String(code || '').trim();
  if (!clean) return null;
  const snap = await run(() => getDoc(inviteRef(clean)), 'تعذّر قراءة الدعوة');
  if (!snap.exists()) return null;
  const d = snap.data(DATA_OPTS);
  return {
    code: clean,
    halqaId: d.halqaId || '',
    mode: d.mode || INVITE_MODE.ONCE,
    uses: Number(d.uses) || 0,
    maxUses: Number(d.maxUses) || 1,
    expiresAt: toMs(d.expiresAt) || 0,
    revoked: d.revoked === true,
    createdBy: d.createdBy || '',
  };
}

/* ------------------------------------------------------------
   13) طلب الانتساب
   ------------------------------------------------------------ */

export async function requestJoin(id, reason = '') {
  const uid = requireUid();
  if (!S.profile) await loadProfile(uid);
  const text = cleanText(reason).slice(0, SPACE_LIMITS.REASON_MAX);

  const existing = await run(() => getDoc(requestRef(id, uid)), 'تعذّر قراءة الطلب');
  if (existing.exists()) {
    const d = existing.data();
    if (d.status === 'pending') throw new SpaceError('already-exists', 'طلبك مرسل بالفعل، في انتظار القرار');
    if (d.status === 'approved') throw new SpaceError('already-exists', 'تم قبول طلبك');
    const until = toMs(d.cooldownUntil) || 0;
    if (until > Date.now()) {
      const days = Math.ceil((until - Date.now()) / 86400000);
      throw new SpaceError('permission-denied', `لا يمكن إعادة الطلب قبل ${days} يوم`);
    }
  }

  const batch = writeBatch(S.db);
  batch.set(requestRef(id, uid), {
    uid,
    name: S.profile?.name || 'مستخدم',
    photo: S.profile?.photo || '',
    reason: text,
    status: 'pending',
    createdAt: serverTimestamp(),
  });
  batch.update(halqaRef(id), {
    pendingUids: arrayUnion(uid),
    updatedAt: serverTimestamp(),
  });
  await run(() => batch.commit(), 'تعذّر إرسال الطلب');
  toast('success', 'تم إرسال طلب الانتساب');
}

export async function cancelRequest(id) {
  const uid = requireUid();
  const batch = writeBatch(S.db);
  batch.delete(requestRef(id, uid));
  batch.update(halqaRef(id), {
    pendingUids: arrayRemove(uid),
    updatedAt: serverTimestamp(),
  });
  await run(() => batch.commit(), 'تعذّر إلغاء الطلب');
  toast('info', 'تم إلغاء الطلب');
}

export async function approveRequest(id, memberUid) {
  const uid = requireUid();
  if (!S.profile) await loadProfile(uid);
  const [reqSnap, hSnap] = await Promise.all([
    run(() => getDoc(requestRef(id, memberUid)), 'تعذّر قراءة الطلب'),
    run(() => getDoc(halqaRef(id)), 'تعذّر فتح الحلقة'),
  ]);
  if (!reqSnap.exists()) throw new SpaceError('not-found', 'الطلب غير موجود');
  if (!hSnap.exists()) throw new SpaceError('not-found', ERROR_MESSAGES['not-found']);
  const req = reqSnap.data(DATA_OPTS);
  const h = hSnap.data(DATA_OPTS);
  const uids = Array.isArray(h.memberUids) ? h.memberUids : [];

  if (uids.includes(memberUid)) {
    await run(() => updateDoc(requestRef(id, memberUid), {
      status: 'approved',
      decidedAt: serverTimestamp(),
      decidedBy: uid,
    }), 'تعذّر قبول الطلب');
    toast('success', 'تم قبول العضو');
    return;
  }
  if (uids.length >= SPACE_LIMITS.MEMBERS_MAX) {
    throw new SpaceError('invalid', `الحلقة وصلت الحد الأقصى (${SPACE_LIMITS.MEMBERS_MAX} عضواً)`);
  }

  const nextUids = [...uids, memberUid];
  const batch = writeBatch(S.db);
  batch.update(halqaRef(id), {
    memberUids: nextUids,
    memberCount: nextUids.length,
    pendingUids: (Array.isArray(h.pendingUids) ? h.pendingUids : []).filter((u) => u !== memberUid),
    updatedAt: serverTimestamp(),
  });
  batch.set(memberRef(id, memberUid), {
    uid: memberUid,
    name: req.name || 'عضو',
    photo: req.photo || '',
    role: MEMBER_ROLE.MEMBER,
    joinedAt: serverTimestamp(),
    via: 'request',
  });
  batch.update(requestRef(id, memberUid), {
    status: 'approved',
    decidedAt: serverTimestamp(),
    decidedBy: uid,
  });
  await run(() => batch.commit(), 'تعذّر قبول الطلب');
  toast('success', 'تم قبول العضو');
}

export async function rejectRequest(id, memberUid) {
  const uid = requireUid();
  // هامش دقيقتين حتى لا يسبق ساعة الجهاز ساعة الخادم فيرفض الحفظ
  const cooldown = Timestamp.fromMillis(Date.now() + SPACE_LIMITS.REQUEST_COOLDOWN_MS + 120000);
  const batch = writeBatch(S.db);
  batch.update(requestRef(id, memberUid), {
    status: 'rejected',
    decidedAt: serverTimestamp(),
    decidedBy: uid,
    cooldownUntil: cooldown,
  });
  batch.update(halqaRef(id), {
    pendingUids: arrayRemove(memberUid),
    updatedAt: serverTimestamp(),
  });
  await run(() => batch.commit(), 'تعذّر رفض الطلب');
  toast('info', 'تم رفض الطلب');
}

/* ------------------------------------------------------------
   14) المغادرة
   ------------------------------------------------------------ */

export async function leaveHalqa(id) {
  const uid = requireUid();
  const hSnap = await run(() => getDoc(halqaRef(id)), 'تعذّر فتح الحلقة');
  if (!hSnap.exists()) throw new SpaceError('not-found', ERROR_MESSAGES['not-found']);
  const h = hSnap.data(DATA_OPTS);
  if (h.ownerUid === uid) {
    throw new SpaceError('invalid', 'المؤسِّس لا يغادر قبل نقل الملكية');
  }
  const uids = Array.isArray(h.memberUids) ? h.memberUids : [];
  if (!uids.includes(uid)) throw new SpaceError('invalid', 'أنت لست عضواً في هذه الحلقة');

  const nextUids = uids.filter((u) => u !== uid);
  const patch = {
    memberUids: nextUids,
    memberCount: nextUids.length,
    updatedAt: serverTimestamp(),
  };
  if (!nextUids.length) {
    patch.status = HALQA_STATUS.ARCHIVED;
    patch.archivedAt = serverTimestamp();
  }
  const batch = writeBatch(S.db);
  batch.update(halqaRef(id), patch);
  batch.delete(memberRef(id, uid));
  await run(() => batch.commit(), 'تعذّرت المغادرة');
  toast('info', 'غادرت الحلقة');
}

/* ------------------------------------------------------------
   15) الدعوات بالرابط
   ------------------------------------------------------------ */

/**
 * ينشئ رابط دعوة.
 * @param {string} id معرّف الحلقة
 * @param {{mode?: 'once'|'limited'|'unlimited', maxUses?: number, days?: number}} opts
 *        days = 0 تعني بلا انتهاء
 */
export async function createInviteLink(id, { mode = INVITE_MODE.ONCE, maxUses = 1, days = 0 } = {}) {
  requireUid();
  const code = makeInviteCode();
  let max = 1;
  if (mode === INVITE_MODE.UNLIMITED) max = SPACE_LIMITS.INVITE_UNLIMITED;
  else if (mode === INVITE_MODE.LIMITED) max = Math.min(Math.max(Number(maxUses) || 1, 1), 9999);
  const expiresAt = Number(days) > 0
    ? Timestamp.fromMillis(Date.now() + Number(days) * 86400000)
    : null;

  const batch = writeBatch(S.db);
  batch.set(inviteRef(code), {
    code,
    halqaId: id,
    createdBy: S.uid,
    mode: mode === INVITE_MODE.UNLIMITED ? INVITE_MODE.UNLIMITED
      : mode === INVITE_MODE.LIMITED ? INVITE_MODE.LIMITED : INVITE_MODE.ONCE,
    maxUses: max,
    uses: 0,
    expiresAt,
    revoked: false,
    createdAt: serverTimestamp(),
  });
  batch.update(halqaRef(id), { inviteCodes: arrayUnion(code), updatedAt: serverTimestamp() });
  await run(() => batch.commit(), 'تعذّر إنشاء رابط الدعوة');
  toast('success', 'تم إنشاء رابط الدعوة');
  return { code, url: inviteUrl(code), maxUses: max, expiresAt: toMs(expiresAt) || 0 };
}

export function inviteUrl(code) {
  const origin = typeof location !== 'undefined'
    ? `${location.origin}${location.pathname.replace(/[^/]*$/, '')}`
    : '';
  return `${origin}join.html?c=${encodeURIComponent(code)}`;
}

export async function revokeInviteLink(id, code) {
  requireUid();
  const batch = writeBatch(S.db);
  batch.update(inviteRef(code), { revoked: true });
  batch.update(halqaRef(id), { inviteCodes: arrayRemove(code), updatedAt: serverTimestamp() });
  await run(() => batch.commit(), 'تعذّر إلغاء الرابط');
  toast('info', 'تم إلغاء الرابط');
}

/** يقرأ حالة روابط الدعوة المسجلة في الحلقة */
export async function listInviteLinks(id, codes = []) {
  requireUid();
  const list = Array.isArray(codes) ? codes.slice(0, 20) : [];
  const out = await Promise.all(list.map(async (code) => {
    try {
      const inv = await readInvite(code);
      return inv ? { ...inv, url: inviteUrl(code) } : null;
    } catch (err) {
      return null;
    }
  }));
  return out.filter(Boolean);
}

/* ------------------------------------------------------------
   16) الدعوة بالاسم (@username)
   ------------------------------------------------------------ */

/** يبحث عن مستخدم باسم المستخدم بالضبط أو ببدايته */
export async function findUsersByHandle(text, max = 6) {
  requireUid();
  const handle = cleanText(text).replace(/^@/, '');
  if (handle.length < 2) return [];
  const lower = handle.toLowerCase();
  const tries = [
    query(collection(S.db, 'users'), where('usernameLower', '>=', lower), where('usernameLower', '<=', lower + '\uf8ff'), limit(max)),
    query(collection(S.db, 'users'), where('username', '>=', handle), where('username', '<=', handle + '\uf8ff'), limit(max)),
  ];
  const settled = await Promise.allSettled(tries.map((q) => getDocs(q)));
  const found = new Map();
  settled.forEach((r) => {
    if (r.status !== 'fulfilled') return;
    r.value.docs.forEach((d) => {
      if (d.id === S.uid || found.has(d.id)) return;
      const data = d.data();
      const un = String(data.username || data.usernameLower || '').replace(/^@/, '').toLowerCase();
      if (!un.startsWith(lower)) return;
      found.set(d.id, {
        uid: d.id,
        name: nameOfUser(data),
        photo: photoOfUser(data),
        username: data.username ? `@${String(data.username).replace(/^@/, '')}` : '',
        exact: un === lower,
      });
    });
  });
  return [...found.values()]
    .sort((a, b) => (b.exact - a.exact) || a.name.localeCompare(b.name, 'ar'))
    .slice(0, max);
}

export async function inviteByHandle(id, targetUid) {
  const uid = requireUid();
  if (!targetUid || targetUid === uid) throw new SpaceError('invalid', 'لا يمكن دعوة هذا الحساب');
  if (!S.halqa) throw new SpaceError('invalid', 'افتح الحلقة أولاً');
  const memberUids = Array.isArray(S.halqa.memberUids) ? S.halqa.memberUids : [];
  if (memberUids.includes(targetUid)) throw new SpaceError('already-exists', 'هذا الحساب عضو بالفعل');
  await run(() => setDoc(myInviteRef(targetUid, id), {
    halqaId: id,
    halqaName: S.halqa.name || 'حلقة',
    fromUid: uid,
    fromName: S.profile?.name || 'مستخدم',
    status: 'pending',
    createdAt: serverTimestamp(),
  }), 'تعذّر إرسال الدعوة');
  toast('success', 'تم إرسال الدعوة');
}

export async function acceptInvitation(halqaId) {
  const uid = requireUid();
  if (!S.profile) await loadProfile(uid);
  const [invSnap, hSnap] = await Promise.all([
    run(() => getDoc(myInviteRef(uid, halqaId)), 'تعذّر قراءة الدعوة'),
    run(() => getDoc(halqaRef(halqaId)), 'تعذّر فتح الحلقة'),
  ]);
  if (!invSnap.exists() || invSnap.data().status !== 'pending') {
    throw new SpaceError('invalid', 'الدعوة لم تعد صالحة');
  }
  if (!hSnap.exists()) throw new SpaceError('not-found', ERROR_MESSAGES['not-found']);
  const h = hSnap.data(DATA_OPTS);
  const uids = Array.isArray(h.memberUids) ? h.memberUids : [];

  if (uids.includes(uid)) {
    await run(() => updateDoc(myInviteRef(uid, halqaId), {
      status: 'accepted',
      answeredAt: serverTimestamp(),
    }), 'تعذّر قبول الدعوة');
    toast('success', 'أنت عضو في هذه الحلقة');
    return;
  }
  if (uids.length >= SPACE_LIMITS.MEMBERS_MAX) {
    throw new SpaceError('invalid', `الحلقة وصلت الحد الأقصى (${SPACE_LIMITS.MEMBERS_MAX} عضواً)`);
  }

  const nextUids = [...uids, uid];
  const batch = writeBatch(S.db);
  batch.update(halqaRef(halqaId), {
    memberUids: nextUids,
    memberCount: nextUids.length,
    lastJoin: { uid, code: '', at: Timestamp.now() },
    updatedAt: serverTimestamp(),
  });
  batch.set(memberRef(halqaId, uid), {
    uid,
    name: S.profile?.name || 'مستخدم',
    photo: S.profile?.photo || '',
    role: MEMBER_ROLE.MEMBER,
    joinedAt: serverTimestamp(),
    via: 'invite',
  });
  batch.update(myInviteRef(uid, halqaId), { status: 'accepted', answeredAt: serverTimestamp() });
  await run(() => batch.commit(), 'تعذّر قبول الدعوة');
  toast('success', 'انضممت إلى الحلقة');
}

export async function declineInvitation(halqaId) {
  const uid = requireUid();
  await run(() => updateDoc(myInviteRef(uid, halqaId), {
    status: 'declined',
    answeredAt: serverTimestamp(),
  }), 'تعذّر رفض الدعوة');
  toast('info', 'تم رفض الدعوة');
}

/* ------------------------------------------------------------
   17) رسائل الحلقة (الخطوة 1ب)
   ------------------------------------------------------------ */

function requireHalqa(id) {
  requireUid();
  if (!S.current || S.current.id !== id) {
    throw new SpaceError('invalid', 'افتح الحلقة أولاً');
  }
}

/** يفتح مستمع رسائل الحلقة (الأحدث أولاً في الاستعلام، والأقدم أولاً في الذاكرة) */
export function openMessages(id) {
  requireHalqa(id);
  if (S.current.msgsUnsub) return;
  const token = S.current.token;
  const q = query(msgsCol(id), orderBy('createdAt', 'desc'), limit(HALQA_MSG_LIMITS.PAGE));
  S.current.msgsUnsub = onSnapshot(q, (snap) => {
    if (!S.current || S.current.token !== token) return;
    S.msgs = snap.docs
      .map((d) => normalizeHalqaMessage(d.id, d.data(DATA_OPTS)))
      .sort((a, b) => a.createdAt - b.createdAt);
    S.msgsReady = true;
    emit('messages', { halqaId: id, messages: S.msgs.slice() });
  }, (err) => emit('error', toSpaceError(err, 'تعذّر تحميل الرسائل')));
}

function normalizeHalqaMessage(id, d = {}) {
  const reactions = d.reactions && typeof d.reactions === 'object' ? d.reactions : {};
  return {
    id,
    senderUid: d.senderUid || '',
    senderName: d.senderName || 'عضو',
    senderPhoto: d.senderPhoto || '',
    text: d.text || '',
    attachment: d.attachment || null,
    voice: d.voice || null,
    replyToId: d.replyToId || '',
    mentions: Array.isArray(d.mentions) ? d.mentions : [],
    reactions,
    reactionList: Object.entries(reactions).map(([uid, emoji]) => ({ uid, emoji })),
    isEdited: d.isEdited === true,
    editedAt: toMs(d.editedAt) || 0,
    forwardedFrom: d.forwardedFrom || null,
    createdAt: toMs(d.createdAt) || 0,
    mine: d.senderUid === S.uid,
  };
}

/** يحوّل @اسم إلى معرّفات أعضاء (يطابق الاسم الأول أو الاسم الكامل) */
export function resolveMentions(text, members = []) {
  const found = new Set();
  const tokens = String(text || '').match(/@[^\s@]{2,40}/g) || [];
  for (const raw of tokens) {
    // نشيل علامات الترقيم الملتصقة بنهاية الاسم (@منى، أو @منى.)
    const handle = raw.slice(1).replace(/[\u060C.,!?؟؛:;\u061B]+$/g, '').toLowerCase();
    if (!handle) continue;
    for (const m of members) {
      const name = String(m.name || '').toLowerCase();
      if (!name) continue;
      if (name.split(' ')[0] === handle || name.replace(/\s+/g, '') === handle) found.add(m.uid);
    }
  }
  return [...found].slice(0, HALQA_MSG_LIMITS.MENTIONS_MAX);
}

/** يضمن تحميل قائمة الأعضاء (للإشارة) حتى لو لم يصل المستمع بعد */
async function ensureMembers(id) {
  if (S.members.length) return S.members;
  try {
    const snap = await getDocs(query(membersCol(id), limit(SPACE_LIMITS.MEMBERS_MAX)));
    S.members = snap.docs.map((d) => {
      const data = d.data(DATA_OPTS);
      return { uid: d.id, name: data.name || 'عضو', photo: data.photo || '', role: data.role || 'member' };
    });
  } catch (err) {
    console.warn('[SpaceCore] تعذّر تحميل الأعضاء للإشارة', err);
  }
  return S.members;
}

function notifyMentions(halqaId, halqaName, messageId, uids, text) {
  if (!uids.length) return;
  const batch = writeBatch(S.db);
  for (const uid of uids) {
    if (uid === S.uid) continue;
    const ref = doc(collection(S.db, 'notifications', uid, 'items'));
    batch.set(ref, {
      id: ref.id,
      type: 'mention',
      title: `إشارة إليك في ${halqaName || 'حلقة'}`,
      message: String(text || '').slice(0, 140),
      link: `halqa.html?c=${encodeURIComponent(halqaId)}`,
      meta: { halqaId, messageId, fromUid: S.uid },
      read: false,
      createdAt: serverTimestamp(),
    });
  }
  batch.commit().catch((err) => console.warn('[SpaceCore] تعذّر إرسال تنبيه الإشارة', err));
}

async function commitMessage(id, payload, { mentions = [], text = '' } = {}) {
  const halqaName = S.halqa?.name || '';
  const msgDoc = doc(msgsCol(id));
  const batch = writeBatch(S.db);
  batch.set(msgDoc, {
    senderUid: S.uid,
    senderName: S.profile?.name || 'مستخدم',
    senderPhoto: S.profile?.photo || '',
    mentions,
    reactions: {},
    isEdited: false,
    createdAt: serverTimestamp(),
    ...payload,
  });
  batch.update(halqaRef(id), { updatedAt: serverTimestamp() });
  await run(() => batch.commit(), 'تعذّر إرسال الرسالة');
  if (mentions.length) notifyMentions(id, halqaName, msgDoc.id, mentions, text || payload.text || '');
  return msgDoc.id;
}

/** هل أستطيع الكتابة الآن؟ يرجع رسالة سبب المنع أو '' */
export function writeBlockReason(rawView) {
  const view = rawView || (S.current ? viewOf(S.current.id) : null);
  if (!view) return '';
  const me = S.me || {};
  if (me.mutedUntil) {
    const until = toMs(me.mutedUntil) || 0;
    if (until > Date.now()) {
      const mins = Math.max(1, Math.round((until - Date.now()) / 60000));
      const label = mins >= 60 ? `${Math.round(mins / 60)} ساعة` : `${mins} دقيقة`;
      return `أنت مكتوم في هذه الحلقة، تقدر تقرأ وتتفاعل، والكتابة تُفتح بعد ${label}.`;
    }
  }
  const who = view.whoCanWrite || 'all';
  if (who === 'admins' && !view.isManager) {
    return 'الكتابة في هذه الحلقة للوكلاء فقط حسب إعداد المؤسِّس.';
  }
  return '';
}

export async function sendHalqaText(id, rawText, { replyToId = '', mentions } = {}) {
  requireHalqa(id);
  const text = String(rawText || '').trim();
  if (!text) return '';
  if (text.length > HALQA_MSG_LIMITS.TEXT_MAX) {
    throw new SpaceError('invalid', `الرسالة طويلة (${HALQA_MSG_LIMITS.TEXT_MAX} حرفاً كحد أقصى)`);
  }
  const reason = writeBlockReason();
  if (reason) throw new SpaceError('permission-denied', reason);
  const members = await ensureMembers(id);
  const mentioned = mentions || resolveMentions(text, members);
  return commitMessage(id, { text, replyToId: replyToId || '' }, { mentions: mentioned, text });
}

/** مرفق جاهز مرفوع مسبقاً: { kind, url, name, size, mime } */
export async function sendHalqaAttachment(id, attachment, { text = '', replyToId = '', mentions } = {}) {
  requireHalqa(id);
  if (!attachment || !attachment.url) throw new SpaceError('invalid', 'الملف غير صالح');
  const limit = attachment.kind === 'video' ? HALQA_MSG_LIMITS.VIDEO_MAX : HALQA_MSG_LIMITS.OTHER_MAX;
  if (Number(attachment.size) > limit) {
    throw new SpaceError('invalid', `حجم الملف أكبر من الحد (${Math.round(limit / 1048576)} ميجا)`);
  }
  const reason = writeBlockReason();
  if (reason) throw new SpaceError('permission-denied', reason);
  const caption = String(text || '').trim().slice(0, HALQA_MSG_LIMITS.TEXT_MAX);
  const mentioned = mentions || resolveMentions(caption, S.members);
  return commitMessage(id, { text: caption, attachment, replyToId: replyToId || '' }, { mentions: mentioned, text: caption });
}

/** تسجيل صوتي: { url, durationMs, size, mime } */
export async function sendHalqaVoice(id, voice, { replyToId = '' } = {}) {
  requireHalqa(id);
  if (!voice || !voice.url) throw new SpaceError('invalid', 'التسجيل غير صالح');
  if (Number(voice.durationMs) > HALQA_MSG_LIMITS.VOICE_MAX_MS + 2000) {
    throw new SpaceError('invalid', 'التسجيل أطول من ٣ دقائق');
  }
  if (Number(voice.size) > HALQA_MSG_LIMITS.OTHER_MAX) {
    throw new SpaceError('invalid', 'حجم التسجيل أكبر من الحد');
  }
  const reason = writeBlockReason();
  if (reason) throw new SpaceError('permission-denied', reason);
  return commitMessage(id, {
    text: '',
    voice: {
      url: voice.url,
      durationMs: Number(voice.durationMs) || 0,
      size: Number(voice.size) || 0,
      mime: voice.mime || 'audio/webm',
    },
    replyToId: replyToId || '',
  });
}

export async function editHalqaMessage(id, msgId, rawText) {
  requireHalqa(id);
  const text = String(rawText || '').trim();
  if (!text) throw new SpaceError('invalid', 'النص فارغ');
  if (text.length > HALQA_MSG_LIMITS.TEXT_MAX) throw new SpaceError('invalid', 'الرسالة طويلة');
  await run(() => updateDoc(msgRef(id, msgId), {
    text,
    isEdited: true,
    editedAt: serverTimestamp(),
  }), 'تعذّر تعديل الرسالة');
}

/** الحذف النهائي: تُحذف الرسالة نفسها، ويُسجَّل القرار بلا نص */
export async function deleteHalqaMessage(id, msgId) {
  requireHalqa(id);
  const target = S.msgs.find((m) => m.id === msgId);
  const batch = writeBatch(S.db);
  batch.delete(msgRef(id, msgId));
  const entry = doc(logCol(id));
  batch.set(entry, {
    action: 'delete',
    byUid: S.uid,
    byName: S.profile?.name || 'مستخدم',
    targetUid: target?.senderUid || '',
    at: serverTimestamp(),
    messageId: msgId,
  });
  await run(() => batch.commit(), 'تعذّر حذف الرسالة');
}

export async function reactHalqaMessage(id, msgId, emoji) {
  requireHalqa(id);
  const clean = String(emoji || '').slice(0, HALQA_MSG_LIMITS.EMOJI_MAX_LEN);
  const msg = S.msgs.find((m) => m.id === msgId);
  const current = msg?.reactions?.[S.uid] || '';
  const next = current === clean || !clean ? '' : clean;
  await run(() => updateDoc(msgRef(id, msgId), { [`reactions.${S.uid}`]: next }), 'تعذّر تسجيل التفاعل');
}

/** إعادة التوجيه: نسخة جديدة عند الحلقة الهدف، بلا تعديل الأصل */
export async function forwardHalqaMessage(id, msgId, targetIds = []) {
  requireHalqa(id);
  const msg = S.msgs.find((m) => m.id === msgId);
  if (!msg) throw new SpaceError('not-found', 'الرسالة غير موجودة');
  const targets = [...new Set(targetIds)].filter((t) => t && t !== '');
  if (!targets.length) throw new SpaceError('invalid', 'اختر حلقة واحدة على الأقل');
  for (const target of targets) {
    const batch = writeBatch(S.db);
    const ref = doc(msgsCol(target));
    batch.set(ref, {
      senderUid: S.uid,
      senderName: S.profile?.name || 'مستخدم',
      senderPhoto: S.profile?.photo || '',
      text: msg.text || '',
      attachment: msg.attachment || null,
      voice: msg.voice || null,
      replyToId: '',
      mentions: [],
      reactions: {},
      isEdited: false,
      forwardedFrom: { halqaName: S.halqa?.name || '', senderName: msg.senderName },
      createdAt: serverTimestamp(),
    });
    batch.update(halqaRef(target), { updatedAt: serverTimestamp() });
    await run(() => batch.commit(), 'تعذّرت إعادة التوجيه');
  }
  toast('success', 'تمت إعادة التوجيه');
}

/** الكتم: '1h' أو '24h' أو 'forever' أو null للرفع */
export async function muteHalqaMember(id, memberUid, mode) {
  requireHalqa(id);
  let until = null;
  if (mode === '1h') until = Timestamp.fromMillis(Date.now() + 3600000);
  else if (mode === '24h') until = Timestamp.fromMillis(Date.now() + 86400000);
  else if (mode === 'forever') until = Timestamp.fromMillis(Date.now() + 100 * 365 * 86400000);
  const batch = writeBatch(S.db);
  batch.update(memberRef(id, memberUid), { mutedUntil: until, mutedBy: S.uid });
  const entry = doc(logCol(id));
  batch.set(entry, {
    action: until ? 'mute' : 'unmute',
    byUid: S.uid,
    byName: S.profile?.name || 'مستخدم',
    targetUid: memberUid,
    at: serverTimestamp(),
    messageId: '',
  });
  await run(() => batch.commit(), 'تعذّر ضبط الكتم');
  toast('info', until ? 'تم كتم العضو' : 'تم رفع الكتم');
}

/** من يكتب: 'all' أو 'admins' (المؤسِّس فقط) */
export async function setWhoCanWrite(id, mode) {
  requireHalqa(id);
  const value = mode === 'admins' ? 'admins' : 'all';
  await run(() => updateDoc(halqaRef(id), { whoCanWrite: value, updatedAt: serverTimestamp() }), 'تعذّر حفظ الإعداد');
  toast('success', value === 'admins' ? 'الكتابة للوكلاء فقط' : 'الكتابة لكل الأعضاء');
}

export function getMessages() {
  return S.msgs.slice();
}

/** معرّف المستخدم الحالي (للواجهة) */
export function currentUid() {
  return S.uid;
}

/* ------------------------------------------------------------
   18) الواجهة العامة
   ------------------------------------------------------------ */

export { on };

export const SpaceCore = Object.freeze({
  init,
  on,
  constants: Object.freeze({
    SPACE_LIMITS, HALQA_VIS, HALQA_STATUS, MEMBER_ROLE, INVITE_MODE, HALQA_MSG_LIMITS,
  }),

  // قراءة
  getHalqa,
  searchHalqat,
  browseHalqat,
  getMine,
  getInvitations,
  readInvite,
  listInviteLinks,
  findUsersByHandle,

  // الحلقة المفتوحة
  openHalqa,
  closeHalqa,
  getHalqaView,
  getMembers,
  getRequests,

  // إنشاء وتعديل
  createHalqa,
  updateHalqa,

  // انضمام
  joinPublic,
  joinWithCode,
  requestJoin,
  cancelRequest,
  approveRequest,
  rejectRequest,
  leaveHalqa,

  // رسائل (1ب)
  openMessages,
  getMessages,
  currentUid,
  resolveMentions,
  writeBlockReason,
  sendHalqaText,
  sendHalqaAttachment,
  sendHalqaVoice,
  editHalqaMessage,
  deleteHalqaMessage,
  reactHalqaMessage,
  forwardHalqaMessage,
  muteHalqaMember,
  setWhoCanWrite,

  // دعوات
  createInviteLink,
  revokeInviteLink,
  inviteUrl,
  inviteByHandle,
  acceptInvitation,
  declineInvitation,
});
