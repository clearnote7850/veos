# تشغيل استعادة كلمة السر

الملف ده فيه الخطوات اللي لازم تتعمل مرة واحدة بس. بعد كده كل حاجة بتمشي لوحدها.

## 1) حساب الخدمة (service account)

1. افتح [Firebase Console](https://console.firebase.google.com) → المشروع بتاع ClearNote.
2. ⚙️ Project settings → تبويب **Service accounts** → **Generate new private key**.
3. هينزل ملف JSON. متبعتوش لأي حد ومتحطّوش في المستودع.

## 2) السر في GitHub

1. افتح المستودع `clearnote7850/veos` → **Settings** → **Secrets and variables** → **Actions**.
2. **New repository secret**:
   - الاسم: `FIREBASE_SERVICE_ACCOUNT`
   - القيمة: محتوى ملف الـ JSON كامل (من `{` لأخر `}`).
3. احفظ.

من غير السر ده الـ workflow بيفشل برسالة واضحة: «السر FIREBASE_SERVICE_ACCOUNT مش موجود».

## 3) نشر القواعد

`firestore.rules` على الفرع `recovery-server` فيه بلوك `recovery_requests` و `recovery_meta`.

- Firebase Console → **Firestore Database** → **Rules** → الصق محتوى الملف كامل → **Publish**.
- أو من الـ CLI لو عندك `firebase.json`: `firebase deploy --only firestore:rules`.

القواعد دي هي اللي بتسمح للطالب اللي مش مسجل يعمل الطلب، وبتمنع أي حد غير المدير يقرأ الطلبات أو يعدّلها.

## 4) الفهرس (Index) اللي البحث بالرقم محتاجه

الـ workflow بيدوّر على الحساب بالرقم في `users/{uid}/contact/phone`، وده **collection group query** ومحتاج فهرسين:

**أ) فهرس مركّب على الطلبات** (عشان يجيب الأقدم الأول):

- Firestore → **Indexes** → **Composite** → Create:
  - Collection ID: `recovery_requests`
  - الحقول: `status` (Ascending)، `createdAt` (Ascending)
  - Query scope: Collection

**ب) فهرس على مجموعة `contact`** (عشان البحث بالرقم):

- Firestore → **Indexes** → **Single field** → اختار `contact` → `value` → **Collection group scope: Enabled**.
- أو ضيف ده في `firestore.indexes.json` لو بتستخدم الـ CLI:

```json
{
  "indexes": [],
  "fieldOverrides": [
    {
      "collectionGroup": "contact",
      "fieldPath": "value",
      "indexes": [{ "queryScope": "COLLECTION_GROUP", "order": "ASCENDING" }]
    }
  ]
}
```

من غير الفهرس ده الـ workflow هيقف بخطأ `FAILED_PRECONDITION` وبيطلع لينك بيعمل الفهرس في ثانية.

## 5) لو الطلب طلع «مفيش حساب مطابق»

ده معناه إن مفيش حساب مسجل بنفس رقم الهاتف اللي الطالب كتبه. الـ workflow **مش بيخمّن** ويسيبه pending.

1. افتح تبويب **الاستعادة** في لوحة التحكم.
2. كلّم الطالب وتأكد من الرقم اللي مسجل في حسابه.
3. لو الرقم غلط في الطلب: اطلب منه يعمل طلب جديد بالرقم الصح.
4. لو مفيش حساب خالص أو الرقم مش متسجل: اعمل لينك يدوي:

   Actions → **Recovery links** → **Run workflow** → اكتب إيميل الحساب في خانة `email` → Run.

   اللينك مش بيطلع في لوج الـ workflow بالقصد. بيروح لتبويب **الاستعادة** تحت «لينكات يدوية» وتنسخه من هناك.

## حاجات مهمة

- **ممنوع** أي لينك يظهر في لوج الـ Actions. الـ script مش بيطبع أي لينك ولا مفتاح الخدمة.
- اللينك صالح **ساعة** وبيدخل **مرة واحدة**. ابعته للطالب نفسه بس.
- لو الرقم اللي في الطلب مش هو الرقم المسجل على الحساب، التبويب بيحذّرك بخط أحمر — دي حالة استيلاء على حساب محتملة، اتأكد من الطالب قبل أي لينك.
- الجدولة كل 5 دقايق، بس GitHub بيأخر الـ scheduled runs وقت الزحمة (ممكن توصل 15 دقيقة). لو محتاج لينك بسرعة استخدم التشغيل اليدوي.
- الـ workflow بيشتغل على 10 طلبات في الدورة الواحدة، الأقدم الأول.
