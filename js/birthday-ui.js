/* =========================================================
   ClearNote — js/birthday-ui.js
   ---------------------------------------------------------
   الجزء البصري من عيد الميلاد بس، من غير أي Firebase.
   بيستخدمه التطبيق (js/birthday.js) وصفحة المعاينة
   (preview/birthday/index.html) عشان الاتنين يبقوا نفس الشكل
   بالحرف.

   كل العناصر بتتبني بـ createElement/textContent، فاسم الطالب
   ما بيتحولش لـ HTML في أي حالة.
   ========================================================= */

function reduced() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch (e) { return false; }
}

export function firstName(full) {
  return String(full || '').trim().split(/\s+/).filter(Boolean)[0] || '';
}

export function isActive() {
  return document.documentElement.classList.contains('cn-bday');
}

/* مظاهر الاحتفال: خط ذهبي فوق + شارة في كارت الترحيب + حلقة على الصورة.
   الحلقة والخط من الـ CSS، والشارة بتتبني هنا. */
export function celebrate(fullName) {
  const html = document.documentElement;
  html.classList.add('cn-bday');

  const name = firstName(fullName);
  const card = document.querySelector('.greeting-card');
  if (!card || card.querySelector('.cn-bday-chip')) return true;

  const chip = document.createElement('div');
  chip.className = 'cn-bday-chip';

  const cake = document.createElement('i');
  cake.className = 'fas fa-birthday-cake cn-bday-cake';
  cake.setAttribute('aria-hidden', 'true');

  const txt = document.createElement('span');
  txt.textContent = name ? ('عيد ميلاد سعيد يا ' + name) : 'عيد ميلاد سعيد';

  chip.appendChild(cake);
  chip.appendChild(txt);

  const anchor = card.querySelector('.greet-small');
  card.insertBefore(chip, anchor || card.firstChild);
  return true;
}

/* رشّة ذهبية واحدة، بتختفي لوحدها. مش بتتنفذ لو الجهاز طالب تقليل الحركة. */
export function sprinkle(count = 18) {
  if (reduced()) return null;
  const layer = document.createElement('div');
  layer.className = 'cn-bday-confetti';
  layer.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < count; i++) {
    const dot = document.createElement('span');
    const start = (i * (100 / count)) + (Math.random() * 4);
    dot.style.insetInlineStart = Math.min(97, start).toFixed(2) + '%';
    dot.style.animationDelay = (Math.random() * 1.4).toFixed(2) + 's';
    dot.style.animationDuration = (3.4 + Math.random() * 1.6).toFixed(2) + 's';
    layer.appendChild(dot);
  }
  document.body.appendChild(layer);
  setTimeout(() => { if (layer.parentNode) layer.parentNode.removeChild(layer); }, 7000);
  return layer;
}

/* شيل الاحتفال (للمعاينة والاختبار بس) */
export function reset() {
  document.documentElement.classList.remove('cn-bday');
  const chip = document.querySelector('.cn-bday-chip');
  if (chip && chip.parentNode) chip.parentNode.removeChild(chip);
  const fx = document.querySelector('.cn-bday-confetti');
  if (fx && fx.parentNode) fx.parentNode.removeChild(fx);
}
