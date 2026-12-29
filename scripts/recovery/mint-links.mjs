#!/usr/bin/env node
/**
 * scripts/recovery/mint-links.mjs
 * ------------------------------------------------------------------
 * بياخد طلبات الاستعادة اللي حالتها pending، بيدوّر على الحساب عن
 * طريق رقم الهاتف المخزّن في users/{uid}/contact/phone، وبيولّد
 * لينك استعادة كلمة السر بـ Firebase Auth Admin SDK.
 *
 * - بيشتغل من GitHub Actions كل 5 دقايق (أو يدوي بـ workflow_dispatch).
 * - السر FIREBASE_SERVICE_ACCOUNT هو اللي بيتم بيه الدخول.
 * - ممنوع تماماً طباعة اللينك أو مفتاح الخدمة في أي output.
 *
 * أوضاع التشغيل:
 *   node mint-links.mjs                      # الطلبات المعلقة (10 كحد أقصى)
 *   node mint-links.mjs --email a@b.com      # لينك يدوي لحساب واحد
 *   node mint-links.mjs --dry-run --fixture ./fixtures/ok.json
 *                                            # تجربة محلية على بيانات وهمية
 */

import { appendFileSync } from 'node:fs';

// الموقع الحقيقي اللي الطلبة بتستخدمه: ريبو الطلاب، مش نسخة الشغل.
// الصفحة دي فيها نفس معالج reset=1، فبتطلّع للطالب «كلمة المرور اتغيرت»
// وفوقيها فورم الدخول بتاعه.
// لتغييره من غير كود: حط متغيّر RECOVERY_RESET_URL في
// Settings → Secrets and variables → Actions → Variables.
const DEFAULT_RESET_URL = 'https://kh0102442-bit.github.io/clearnote-app/index.html?reset=1';
const RESET_URL = (process.env.RECOVERY_RESET_URL || '').trim() || DEFAULT_RESET_URL;
const LINK_TTL_MS = 60 * 60 * 1000; // ساعة
const MAX_PER_RUN = 10;
const PHONE_RE = /^01[0-9]{9}$/;

const summaryLines = [];
const say = (line = '') => console.log(line);
const summary = (line) => summaryLines.push(line);

function flushSummary() {
  const path = process.env.GITHUB_STEP_SUMMARY;
  if (!path || summaryLines.length === 0) return;
  appendFileSync(path, summaryLines.join('\n') + '\n');
}

// الترتيب بقى هنا بدل orderBy في Firestore، عشان الاستعلام ميحتجش فهرس مركّب.
function toMillis(value) {
  if (!value) return Number.MAX_SAFE_INTEGER; // اللي من غير تاريخ يروح الآخر
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (value instanceof Date) return value.getTime();
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
}

function maskPhone(phone) {
  const p = String(phone || '');
  return p.length >= 6 ? p.slice(0, 3) + '••••••' + p.slice(-2) : '•••';
}

/* ============================================================
   القلب: منطق الشغل، مفصول عن Firebase عشان يتجرب محلياً
   ============================================================ */

export async function run({ deps, mode = 'pending', email = '', now = Date.now() }) {
  const result = { mode, scanned: 0, minted: 0, needsHuman: 0, failed: 0, manualId: '' };

  if (mode === 'manual') {
    if (!email) throw new Error('مفيش إيميل للّينك اليدوي');
    const account = await deps.findAccountByEmail(email);
    if (!account || !account.uid) throw new Error('مفيش حساب Firebase بالإيميل ده');
    if (!account.email) throw new Error('الحساب ملوش إيميل دخول');
    const link = await deps.mintLink(account.email);
    const id = await deps.saveManual({
      uid: account.uid,
      email: account.email,
      link,
      linkExpiresAt: new Date(now + LINK_TTL_MS),
      createdAt: new Date(now),
    });
    result.manualId = id;
    result.minted = 1;
    summary(`- لينك يدوي اتولد للحساب ${account.email} — موجود في تبويب الاستعادة (id: ${id})`);
    summary('');
    summary('اللينك مش مطبوع هنا بالقصد. افتح تبويب «الاستعادة» في لوحة التحكم وانسخه من هناك.');
    return result;
  }

  const pending = (await deps.listPending(MAX_PER_RUN))
    .slice()
    .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
  result.scanned = pending.length;

  if (pending.length === 0) {
    say('مفيش طلبات معلقة.');
    summary('### طلبات الاستعادة');
    summary('');
    summary('مفيش طلبات معلقة في الدورة دي.');
    return result;
  }

  const human = [];

  for (const req of pending) {
    const label = `${req.name || 'بدون اسم'} (${req.id})`;

    if (!PHONE_RE.test(String(req.phone || ''))) {
      result.needsHuman += 1;
      human.push(`- ${label}: رقم الهاتف في الطلب مش بصيغة صحيحة (${maskPhone(req.phone)})`);
      await deps.saveMeta(req.id, {
        matchCount: 0,
        reason: 'bad_phone',
        checkedAt: new Date(now),
      }).catch(() => {});
      continue;
    }

    let accounts = [];
    try {
      accounts = await deps.findAccountsByPhone(req.phone);
    } catch (e) {
      result.failed += 1;
      human.push(`- ${label}: فشل البحث بالرقم (${e.message})`);
      continue;
    }

    if (accounts.length !== 1) {
      // صفر أو أكتر من واحد: ممنوع التخمين
      result.needsHuman += 1;
      const reason = accounts.length === 0 ? 'no_match' : 'multi_match';
      human.push(
        accounts.length === 0
          ? `- ${label}: مفيش حساب بالرقم ${maskPhone(req.phone)}`
          : `- ${label}: فيه ${accounts.length} حسابات بالرقم ${maskPhone(req.phone)} — محتاج تحديد يدوي`
      );
      await deps.saveMeta(req.id, {
        matchCount: accounts.length,
        reason,
        checkedAt: new Date(now),
      }).catch(() => {});
      continue;
    }

    const uid = accounts[0].uid;
    let account;
    try {
      account = await deps.getAccount(uid);
    } catch (e) {
      result.failed += 1;
      human.push(`- ${label}: الحساب ${uid} مش مقروء من Auth (${e.message})`);
      continue;
    }

    if (!account.email) {
      result.needsHuman += 1;
      human.push(`- ${label}: الحساب ${uid} ملوش إيميل دخول`);
      await deps.saveMeta(req.id, {
        uid,
        matchCount: 1,
        email: '',
        reason: 'no_email',
        checkedAt: new Date(now),
      }).catch(() => {});
      continue;
    }

    let link;
    try {
      link = await deps.mintLink(account.email);
    } catch (e) {
      result.failed += 1;
      human.push(`- ${label}: توليد اللينك فشل (${e.message})`);
      continue;
    }

    const linkExpiresAt = new Date(now + LINK_TTL_MS);
    await deps.saveReady(req.id, { link, linkExpiresAt });
    await deps.saveMeta(req.id, {
      uid,
      matchCount: 1,
      email: account.email,
      emailVerified: !!account.emailVerified,
      lastSignInAt: account.lastSignIn ? new Date(account.lastSignIn) : null,
      checkedAt: new Date(now),
    }).catch(() => {});

    result.minted += 1;
    say(`✔ اتولد لينك لـ ${label}`);
  }

  summary('### طلبات الاستعادة');
  summary('');
  summary(`- اتقرأ: ${result.scanned}`);
  summary(`- اتولد له لينك: ${result.minted}`);
  summary(`- محتاج تدخل بشري: ${result.needsHuman}`);
  summary(`- فشل: ${result.failed}`);
  if (human.length) {
    summary('');
    summary('#### محتاجة تدخل بشري (فضلت pending)');
    summary('');
    human.forEach((line) => summary(line));
    summary('');
    summary('افتح تبويب «الاستعادة» في لوحة التحكم، راجع الطلب، وقرر: تظبط الرقم مع الطالب، أو تعمل لينك يدوي.');
  }
  return result;
}

/* ============================================================
   التوصيل الحقيقي بـ Firebase
   ============================================================ */

async function buildRealDeps(env) {
  const raw = env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw || !raw.trim()) {
    throw new Error(
      'السر FIREBASE_SERVICE_ACCOUNT مش موجود. ضيفه من Settings → Secrets and variables → Actions، ' +
      'وقيمته هي محتوى ملف الـ service account JSON كامل. الخطوات في docs/recovery-setup.md'
    );
  }

  let creds;
  try {
    creds = JSON.parse(raw);
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT مش JSON صالح. انسخ محتوى الملف كامل من غير أي تعديل.');
  }
  if (typeof creds.private_key === 'string' && creds.private_key.includes('\\n')) {
    creds.private_key = creds.private_key.replace(/\\n/g, '\n');
  }

  const { initializeApp, cert, getApps } = await import('firebase-admin/app');
  const { getFirestore, Timestamp } = await import('firebase-admin/firestore');
  const { getAuth } = await import('firebase-admin/auth');

  const app = getApps().length ? getApps()[0] : initializeApp({ credential: cert(creds) });
  const db = getFirestore(app);
  const auth = getAuth(app);

  const toTs = (value) => (value ? Timestamp.fromDate(value instanceof Date ? value : new Date(value)) : null);

  return {
    async listPending(limit) {
      // من غير orderBy: الترتيب على createdAt كان محتاج فهرس مركّب
      // (status + createdAt) ومكانش متعمل، فكان بيرجع FAILED_PRECONDITION
      // وكل دورة تفشل. بنجيب المعلّق بس ونرتّب هنا.
      const snap = await db
        .collection('recovery_requests')
        .where('status', '==', 'pending')
        .limit(limit)
        .get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },

    async findAccountsByPhone(phone) {
      const snap = await db.collectionGroup('contact').where('value', '==', phone).get();
      return snap.docs
        .filter((d) => d.id === 'phone' && d.ref.parent && d.ref.parent.parent)
        .map((d) => ({ uid: d.ref.parent.parent.id }));
    },

    async getAccount(uid) {
      const user = await auth.getUser(uid);
      return {
        uid,
        email: user.email || '',
        emailVerified: !!user.emailVerified,
        lastSignIn: (user.metadata && user.metadata.lastSignInTime) || null,
      };
    },

    async findAccountByEmail(email) {
      const user = await auth.getUserByEmail(email);
      return {
        uid: user.uid,
        email: user.email || '',
        emailVerified: !!user.emailVerified,
        lastSignIn: (user.metadata && user.metadata.lastSignInTime) || null,
      };
    },

    async mintLink(email) {
      return auth.generatePasswordResetLink(email, { url: RESET_URL, handleCodeInApp: false });
    },

    async saveReady(id, { link, linkExpiresAt }) {
      await db.collection('recovery_requests').doc(id).update({
        link,
        linkExpiresAt: toTs(linkExpiresAt),
        status: 'ready',
      });
    },

    async saveMeta(id, data) {
      const payload = { ...data, checkedAt: toTs(data.checkedAt || new Date()) };
      if ('lastSignInAt' in payload) payload.lastSignInAt = toTs(payload.lastSignInAt);
      await db.collection('recovery_meta').doc(id).set(payload, { merge: true });
    },

    async saveManual(data) {
      const ref = db.collection('recovery_meta').doc();
      await ref.set({
        kind: 'manual',
        uid: data.uid,
        email: data.email,
        link: data.link,
        linkExpiresAt: toTs(data.linkExpiresAt),
        createdAt: toTs(data.createdAt),
      });
      return ref.id;
    },
  };
}

/* ============================================================
   التوصيل الوهمي: نفس الواجهة، بيانات من ملف JSON
   ============================================================ */

async function buildDryRunDeps(fixturePath) {
  const { readFileSync } = await import('node:fs');
  const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'));
  const requests = fixture.requests || [];
  const phones = fixture.phones || {};
  const accounts = fixture.accounts || {};
  let counter = 0;

  return {
    async listPending(limit) {
      return requests.filter((r) => (r.status || 'pending') === 'pending').slice(0, limit);
    },
    async findAccountsByPhone(phone) {
      return (phones[phone] || []).map((uid) => ({ uid }));
    },
    async getAccount(uid) {
      const a = accounts[uid];
      if (!a) throw new Error('الحساب مش موجود');
      return { uid, email: a.email || '', emailVerified: !!a.emailVerified, lastSignIn: a.lastSignIn || null };
    },
    async findAccountByEmail(email) {
      const entry = Object.entries(accounts).find(([, a]) => a.email === email);
      if (!entry) return null;
      return { uid: entry[0], email: entry[1].email, emailVerified: !!entry[1].emailVerified, lastSignIn: entry[1].lastSignIn || null };
    },
    async mintLink(email) {
      if (fixture.failMint) throw new Error('محاكاة فشل التوليد');
      counter += 1;
      return `https://dry-run.invalid/reset?oob=FAKE-${counter}&email=${encodeURIComponent(email)}`;
    },
    async saveReady(id, data) {
      const req = requests.find((r) => r.id === id);
      if (req) Object.assign(req, { status: 'ready', link: data.link, linkExpiresAt: data.linkExpiresAt });
    },
    async saveMeta(id, data) {
      fixture.meta = fixture.meta || {};
      fixture.meta[id] = data;
    },
    async saveManual(data) {
      fixture.meta = fixture.meta || {};
      const id = `manual-${Object.keys(fixture.meta).length + 1}`;
      fixture.meta[id] = { kind: 'manual', ...data };
      return id;
    },
  };
}

/* ============================================================
   التشغيل
   ============================================================ */

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i += 1;
    } else {
      args[key] = true;
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dryRun = Boolean(args['dry-run']) || process.env.RECOVERY_DRY_RUN === '1';
  const email = String(args.email || process.env.RECOVERY_EMAIL || '').trim();
  const mode = email ? 'manual' : 'pending';

  let deps;
  if (dryRun) {
    const fixturePath = args.fixture || process.env.RECOVERY_FIXTURE;
    if (!fixturePath) throw new Error('الوضع التجريبي محتاج --fixture <file>');
    deps = await buildDryRunDeps(fixturePath);
    say(`[dry-run] الملف: ${fixturePath}`);
  } else {
    deps = await buildRealDeps(process.env);
  }

  const result = await run({ deps, mode, email });
  flushSummary();

  if (result.failed > 0) {
    throw new Error(`فيه ${result.failed} طلب فشل في الدورة دي — راجع الـ summary`);
  }
  say(
    `تم. اتقرأ ${result.scanned}، اتولد ${result.minted}، محتاج تدخل ${result.needsHuman}، فشل ${result.failed}`
  );
}

const isMain = process.argv[1] && process.argv[1].endsWith('mint-links.mjs');
function explainError(e) {
  const msg = String((e && e.message) || e || '');
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('Quota exceeded')) {
    return `Firestore رفض القراءة — كوتة المشروع اليومية خلصت (${msg}). المشروع على الخطة المجانية: ` +
      'فعّل Blaze من Firebase Console → Usage and billing، أو استنى إعادة الضبط ١٠ صباحاً بتوقيت مصر.';
  }
  if (msg.includes('FAILED_PRECONDITION') && /index/i.test(msg)) {
    return `الاستعلام محتاج فهرس ناقص (${msg}). افتح اللينك اللي في الرسالة واعمل الفهرس.`;
  }
  return msg;
}

if (isMain) {
  main().catch((e) => {
    flushSummary();
    console.error(`::error::${explainError(e)}`);
    process.exit(1);
  });
}
