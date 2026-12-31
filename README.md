# Alpha Med · الفا ميد

A medical course marketplace: teachers publish their own courses, an admin reviews
them, students watch, download offline, sit quizzes and track progress.
Arabic and English, RTL, light and dark themes, phone-first.

---

## العربية

### التشغيل في دقيقة

```bash
npm install
npm start
```

افتح `http://localhost:3000`. أول تشغيل بيعمل قاعدة البيانات ويحطّ المحتوى
التجريبي لوحده (بايو، أناتومي، مايكرو) — مفيش أي خدمة خارجية ومفيش مفاتيح.

**حسابات جاهزة للتجربة**

| الحساب | الإيميل | الباسورد |
|---|---|---|
| صاحب المنصة (إدارة) | `admin@alphamed.app` | `admin1234` |
| دكتور | `teacher@alphamed.app` | `teacher1234` |
| طالب | `student@alphamed.app` | `student1234` |

أوامر مفيدة:

```bash
npm run reset   # يمسح كل حاجة ويعيد المحتوى التجريبي
npm run seed    # يحط المحتوى التجريبي لو القاعدة فاضية
npm run media   # يعيد توليد الفيديوهات والملازم والأيقونات التجريبية
```

### إضافة محتوى

من داخل التطبيق، مش من الكود:

- **دكتور جديد**: يعمل حساب من `/signup` ويختار "دكتور"، وبعدها من
  "استوديو الدكتور" يعمل كورس، يضيف أقسام، محاضرات (رفع فيديو أو لينك
  يوتيوب/فيميو/MP4)، ملازم PDF، وكويزات بشرح لكل إجابة.
- **الموافقة**: الكورس بيتبعت للمراجعة، وصاحب المنصة بيوافق أو يطلب تعديل من
  `/admin/review`. الكورس مش بينزل للطلبة غير بعد الموافقة.
- **الفلوس**: من `/admin/settings` تختار طريقة الكسب — نسبة من كل بيعة
  (افتراضي ٢٠٪) أو اشتراك شهري ثابت على كل دكتور. الاتنين شغالين، ومحسوبين
  في `/admin/revenue` و`/admin/teachers`.

### تغيير الاسم أو الألوان

كل حاجة في ملف واحد: `src/brand.js` (الاسم بالإنجليزي والعربي، الشعار،
الألوان). الألوان بتتحوّل لمتغيّرات CSS وقت التشغيل، فمش محتاج تلمس الـ CSS.
بعد تغيير الشعار شغّل `npm run media` عشان أيقونات التطبيق تتحدث.

### النشر

أي استضافة بتشغّل Node.js (Railway، Render، Fly.io، أو سيرفر VPS):

1. ارفع المشروع، وشغّل `npm install --omit=dev` بعدها `npm start`.
2. حدّد `PORT` و`COOKIE_SECURE=1` لو عندك HTTPS (استخدمه دايماً في الإنتاج).
3. خزّن مجلد `data/` على قرص دائم، وإلا قاعدة البيانات والملفات المرفوعة
   هتضيع مع كل إعادة نشر.
4. `npm start` بيشغّل المحتوى التجريبي أول مرة بس. لو مش عايزه، امسح
   `src/seed.js` من الاستدعاء في `src/server.js`.

### اللي محتاج حسابات باسمك (مش كود)

| الحاجة | ليه |
|---|---|
| استضافة + دومين | التطبيق لازم يبقى على سيرفر، مش ملف على الموبايل |
| حساب بوابة دفع (Paymob / Fawry / Stripe) | المفاتيح والتوقيع بتوعهم؛ الكود جاهز في `src/payments.js` |
| استضافة فيديو (Bunny، Cloudflare Stream، Vimeo) | الفيديوهات الحقيقية مش بتتخزن على سيرفر التطبيق |
| حساب مطور Google Play / Apple | نشر التطبيق على المتاجر (٩٩$ سنوي لأبل، ٢٥$ مرة لجوجل) |
| بوت تيليجرام (اختياري) | إشعارات الكورسات |

---

## English

### Run it

```bash
npm install
npm start        # → http://localhost:3000
```

The first boot creates the SQLite database and seeds demo content (Bio, Anatomy,
Microbiology) so the app is useful immediately. No external service, no API keys.

Demo accounts: `admin@alphamed.app / admin1234`, `teacher@alphamed.app / teacher1234`,
`student@alphamed.app / student1234`.

Other commands: `npm run reset` (wipe and re-seed), `npm run seed`, `npm run media`
(regenerate the sample clips, handouts and icons).

### How it is put together

```
src/
  server.js      Express app: middleware, i18n, routes, PWA manifest
  db.js          SQLite (node:sqlite, built into Node 22 — no native build)
  schema.sql     Tables and indexes
  seed.js        Demo content, safe to delete or replace
  brand.js       ← name, logo and palette live here
  i18n.js        Every string, English + Arabic
  auth.js        scrypt passwords, sessions, CSRF
  payments.js    Provider interface + stub (Paymob/Fawry/Stripe plug in here)
  notify.js      Telegram announcements, off by default
  queries.js     Read queries used by the pages
  routes/        auth · catalog · learn · studio · teacher · admin
  views/         EJS templates (server-rendered, no client framework)
public/          CSS, small vanilla JS, service worker, icons, fonts
media/           Sample lecture videos and PDF handouts
data/            SQLite database + uploaded files (keep this on a persistent disk)
```

Roles: **student** (browse, enrol, watch, quiz, progress), **teacher** (studio,
own courses, own students, own earnings), **admin** (review queue, all courses,
teachers, students, revenue, settings).

### Adding content

Everything is done in the UI, not in code:

1. A teacher signs up at `/signup` and picks *Teacher*.
2. In the teacher studio they create a course, add sections, add lectures
   (upload an MP4/PDF or paste a YouTube/Vimeo/MP4 URL), and build quizzes with
   an explanation per answer.
3. They submit it for review. The admin approves or requests changes at
   `/admin/review`; nothing is public until it is approved.

### Money

`/admin/settings` switches the revenue model between:

- **Commission** — the platform takes a percentage of every paid enrolment
  (default 20%), the teacher keeps the rest.
- **Flat monthly subscription** — teachers keep 100% of sales and pay a fixed
  monthly fee; invoices are generated per month and marked paid in `/admin/revenue`.

Both are implemented; neither is hard-coded. Payments themselves go through
`src/payments.js`: implement `createCheckout`, `confirm`, `refund` and
`verifyWebhook`, register the class, set `PAYMENT_PROVIDER` in `.env`. The stub
provider approves every checkout and is labelled "test payments" in the UI.

### Deploy

Any Node host (Railway, Render, Fly.io, a VPS):

1. `npm install --omit=dev && npm start`, set `PORT`.
2. Set `COOKIE_SECURE=1` behind HTTPS.
3. Mount a persistent disk on `data/` — the database and uploads live there.
4. Seeding only runs when the database is empty; remove the call in `server.js`
   if you want a clean start.

For the mobile app feel: open the site on a phone and "Add to Home Screen". The
manifest and service worker make it run full-screen and keep saved lectures
available offline. Publishing to the stores needs a wrapper (Capacitor) and your
own developer accounts.

### What still needs your own accounts

| Thing | Why |
|---|---|
| Hosting + domain | the app has to run on a server, it is not a file you download |
| Payment provider (Paymob / Fawry / Stripe) | their keys and webhook secret |
| Video hosting (Bunny, Cloudflare Stream, Vimeo) | real lectures do not belong on the app server |
| Google Play / Apple developer accounts | store publishing ($25 once / $99 per year) |
| Telegram bot (optional) | course announcements |

---

Built with Express, EJS and SQLite. No build step, no framework, no tracking.
