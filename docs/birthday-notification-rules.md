# إشعار عيد الميلاد — السطر المطلوب في firestore.rules

الملف `js/birthday.js` بيبعت التهنئة من نفس مسار إشعارات المنصة
(`createNotification` → `notifications/{uid}/items`)، مرة واحدة في اليوم
لكل حساب.

## الوضع الحالي

قواعد `firestore.rules` بتسمح للطالب العادي بإنشاء إشعارات من أنواع محددة بس:

```
function userNotifTypes() {
  return ['chat_added', 'message_request', 'message_request_accepted', 'mention'];
}
```

ونوع `birthday` مش منهم، فالمحاولة بترجع `permission-denied`. الكود بيتعامل
مع ده بهدوء: مظاهر الاحتفال بتظهر عادي، والتهنئة بتظهر كتوست، وبس الإشعار
الثابت في الجرس هو اللي مش بيتكتب.

## التغيير المقترح (سطر واحد، محتاج موافقة محمد)

أضف النوع للقائمة:

```
function userNotifTypes() {
  return ['chat_added', 'message_request', 'message_request_accepted', 'mention', 'birthday'];
}
```

## الأفضل: مقيّد بصاحب الحساب

قاعدة الإنشاء الحالية مش بتشترط إن اللي بيكتب هو صاحب الإشعار، فأي طالب
هيقدر يكتب تهنئة في حساب طالب تاني. الأضيق والأسلم إن النوع الجديد يبقى
لصاحب الحساب بس:

```
allow create: if isSignedIn()
  && request.resource.data.keys().hasOnly(notifKeys())
  && request.resource.data.read == false
  && request.resource.data.createdAt == request.time
  && request.resource.data.get('title', '') is string
  && request.resource.data.get('message', '') is string
  && request.resource.data.get('title', '').size() <= 200
  && request.resource.data.get('message', '').size() <= 1000
  && (isAdmin()
      || request.resource.data.type in userNotifTypes()
      || (request.resource.data.type == 'birthday' && isOwnerOf(uid)));
```

## بعد الموافقة

1. القواعد تتنشر على مشروع `clearnote-aefcb`.
2. مفيش كود يتغير. `js/birthday.js` هيقدر يكتب الإشعار من أول يوم ميلاد
   جاي، والكود اللي بيقرأ الإشعارات (js/notify.js) هيعرضه عادي.

## ملاحظة عن التكرار

- على نفس الجهاز: مفتاح في `localStorage` باسم
  `cn-bday:notif:<uid>:<YYYY-MM-DD>` بيتحط بعد نجاح الكتابة بس، فمفيش تكرار.
- على أجهزة مختلفة: الكود بيقرأ آخر ٣٠ إشعار قبل ما يكتب، ولو لقى إشعار
  `birthday` بتاريخ النهاردة (بتوقيت القاهرة) مش بيكتب تاني.
- طالما القواعد بترفض الكتابة، الكود بيحاول تاني في كل فتحة (من غير أي أثر
  على الشاشة)، وبيعرض التهنئة كتوست مرة واحدة في اليوم بس. يعني بعد ما
  القواعد تتعتمد، أي فتحة جديدة في نفس اليوم هتوصّل الإشعار عادي.
- مظاهر الاحتفال نفسها مش بتتخزن في أي مكان: بتتحسب من تاريخ الميلاد كل
  مرة الصفحة تفتح، فبتفضل ظاهرة طول اليوم.
