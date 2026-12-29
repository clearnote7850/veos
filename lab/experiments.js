/* ========== سجل المختبر ==========
   إضافة تجربة = سطر واحد هنا + فولدر lab/<slug>/ بتاعها.
   الحقول: slug · name · en · desc · status (ready | wip) · date · href · where
   - status:  ready = جاهز، wip = قيد الشغل.
   - date:    يوم ما التجربة وصلت الحالة دي (YYYY-MM-DD).
   - href:    الصفحة اللي الكارت بيفتحها. لو سايبها فاضية بيفتح ./<slug>/.
              التجربة اللي بتعيش برّه المختبر بتاخد مسارها الحقيقي هنا،
              ومش بننسخ كودها جوه المختبر.
   - where:   مكان الكود الحقيقي، وبيتعرض على الكارت.
   الترتيب في الصفحة بيتحسب لوحده: جاهز الأول، وبعدين قيد الشغل، الأحدث فوق. */
window.LAB_EXPERIMENTS = [
  { slug: 'chat-ink',         name: 'الدردشات — لغة تصميم جديدة', en: 'Chat redesign',      desc: 'قائمة المحادثات والغرفة والورقة السفلية بلغة مطبوعة: إطار بخط شعرة، أرقام كعناصر جرافيك، ذهبي واحد، وحركة هادية.', status: 'wip', date: '2026-12-29', href: '', where: 'veos/lab/chat/' },
  { slug: 'login-intro',      name: 'حركة فتح صفحة الدخول',   en: 'Login intro',         desc: 'نقط ذهبية بتتجمع وتكوّن اللوجو، والساعة بتتبني مربّع مربّع، والصفحة بتفتح على المية.',        status: 'ready', date: '2026-12-20', href: '../index.html',                       where: 'veos/index.html' },
  { slug: 'madar-loader',     name: 'مؤشر التحميل «المدار»',   en: 'Orbit loader',        desc: 'شرر بتلف على مدار واحد وتنط على قلب نابض، وبتلف دورة كاملة قبل ما تسيب الصفحة.',              status: 'ready', date: '2026-12-21', href: '../index.html',                       where: 'js/ui.js · css/ui.css' },
  { slug: 'genetics-explanation', name: 'معاينة الشرح — الوراثة', en: 'Genetics explanation', desc: 'صفحة شرح كاملة بجداول وصور ونُطق للكلمات الإنجليزية، على قارئ المعاينة الجديد.',            status: 'wip',   date: '2026-12-27', href: '../trial/genetics-explanation.html',  where: 'veos/trial/' },
  { slug: 'genetics-exams',   name: 'معاينة الامتحانات — الوراثة', en: 'Genetics exams',   desc: 'خمس أوراق امتحان بتصحيح وشرح لكل سؤال، بنفس قارئ المعاينة.',                                  status: 'wip',   date: '2026-12-27', href: '../trial/genetics-exams.html',        where: 'veos/trial/' },
  { slug: 'pwa-preview',      name: 'نسخة PWA — تجربة أوفلاين', en: 'PWA preview',        desc: 'نسخة كاملة من المنصة بمانيفست وسيرفس ووركر وصفحة أوفلاين، بتتفتح كتطبيق على الموبايل.',      status: 'wip',   date: '2026-12-24', href: '../preview/pwa/index.html',           where: 'veos/preview/pwa/' }
];
