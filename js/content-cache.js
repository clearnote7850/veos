/* ============================================================
   js/content-cache.js — كاش شجرة المحتوى
   ------------------------------------------------------------
   المشكلة: app.html و profile.html كانوا بيعملوا onSnapshot على
   content_tree كلها، يعني كل فتحة صفحة بتنزّل الشجرة كلها من
   فايرستور (قراءة لكل عقدة) من غير أي كاش.

   الحل: وثيقة نسخة واحدة content_tree/_meta فيها رقم النسخة.
   الطالب بيقرا النسخة (قراءة واحدة)، ولو مطابقة للنسخة المخزنة
   على جهازه بيستخدم الكاش، ولو مختلفة (الأدمن عدّل المحتوى)
   بيقرا الشجرة مرة واحدة ويخزنها من جديد.
   ============================================================ */
import { doc, getDoc, collection, getDocs } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const DB_NAME = 'clearnote_cache';
const STORE = 'kv';
const KEY = 'content_tree';
const META_ID = '_meta';

function openDb() {
  return new Promise((resolve, reject) => {
    let req;
    try { req = indexedDB.open(DB_NAME, 1); } catch (e) { reject(e); return; }
    req.onupgradeneeded = () => { try { req.result.createObjectStore(STORE); } catch (e) { /* موجود */ } };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function cacheGet() {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readonly');
      const r = tx.objectStore(STORE).get(KEY);
      r.onsuccess = () => resolve(r.result || null);
      r.onerror = () => resolve(null);
    });
  } catch (e) { return null; }
}

async function cachePut(version, nodes) {
  try {
    const db = await openDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      try { tx.objectStore(STORE).put({ version, at: Date.now(), nodes }, KEY); } catch (e) { resolve(); return; }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch (e) { /* الكاش مش حرج: لو فشل بنقرا كل مرة زي الأول */ }
}

/** رقم نسخة المحتوى. null معناه ما قدرناش نقراه، وساعتها منستخدمش الكاش. */
export async function readContentVersion(db) {
  try {
    const s = await getDoc(doc(db, 'content_tree', META_ID));
    return s.exists() ? String(s.data().version || '') : '';
  } catch (e) {
    return null;
  }
}

/** هل المحتوى اتغير بعد آخر كاش؟ (قراءة واحدة) */
export async function contentTreeChanged(db) {
  const version = await readContentVersion(db);
  if (version === null) return false;
  const cached = await cacheGet();
  return !cached || cached.version !== version || !Array.isArray(cached.nodes) || !cached.nodes.length;
}

/** شجرة المحتوى: من الكاش لو النسخة مطابقة، وإلا قراءة واحدة كاملة وتخزين. */
export async function loadContentTree(db) {
  const cached = await cacheGet();
  const version = await readContentVersion(db);
  if (version !== null && cached && cached.version === version && Array.isArray(cached.nodes) && cached.nodes.length) {
    return cached.nodes;
  }
  const snap = await getDocs(collection(db, 'content_tree'));
  const nodes = snap.docs.filter((d) => d.id !== META_ID).map((d) => ({ id: d.id, ...d.data() }));
  if (version !== null) await cachePut(version, nodes);
  return nodes;
}
