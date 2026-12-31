# Registry Scalability — React 19 + TypeScript

نسخه نهایی و اصلاح‌شده تمرین معماری Plugin Registry، براساس تصاویر سه فایل آزمون. فقط یک نسخه قابل اجرا وجود دارد.

## اجرا

Node.js نسخه 22.18 یا جدیدتر و npm:

```bash
npm ci
npm run dev
```

آدرس Vite (معمولاً http://localhost:5173) را باز کنید. با Mount plugin یک کامپوننت جدید mount می‌شود، Unmount همان کامپوننت را حذف می‌کند و Unmount all همه را از صفحه و Registry خارج می‌کند.

## ساختار پروژه

```text
src/
├── registry/
│   └── ComponentRegistry.ts
├── components/
│   ├── Plugin.tsx
│   └── PluginList.tsx
├── App.tsx
├── App.css
└── main.tsx
tests/
├── registry.test.ts
└── react.test.tsx
```

### ۱. ComponentRegistry.ts

- **Map:** جست‌وجو، ثبت و حذف براساس ID به جای find، findIndex و splice در آرایه؛ عملیات کلیدی در یک Map معمولاً نزدیک O(1) هستند.
- **Set:** مدیریت Subscriberها با تابع Unsubscribe که React هنگام پایان اشتراک فراخوانی می‌کند.
- **Immutable Snapshot:** Snapshot در زمان تغییر بی‌اعتبار و در اولین خواندن بعد از تغییر یک‌بار ساخته می‌شود. تا تغییر بعدی Reference یکسان می‌ماند. آرایه و آیتم‌ها freeze شده‌اند تا مصرف‌کننده نتواند داده داخلی را بی‌اطلاع تغییر دهد.
- **Ownership:** register تابع Cleanup برمی‌گرداند؛ ثبت تکراری نادیده گرفته می‌شود و Cleanup تکراری یا قدیمی نمی‌تواند ثبت متعلق به نمونه دیگر را پاک کند.
- **Batch:** برای ثبت یا حذف انبوه، `registry.batch(() => { ... })` یک notification صادر می‌کند. Callback باید هم‌زمان (synchronous) باشد، نه async.

نکته: ساخت Snapshot کامل و نمایش تمام ردیف‌ها همچنان O(n) است. برای چند هزار عملیات گروهی از batch استفاده کنید تا Registry برای هر عملیات جداگانه Subscriberها را صدا نزند. برای لیست‌های بسیار بزرگ، Virtualization می‌تواند یک بهینه‌سازی مستقل باشد.

### ۲. Plugin.tsx

در نسخه اولیه ID به شکل hardcoded بود و Cleanup وجود نداشت. اکنون ID از Props دریافت می‌شود یا در نبود آن با useId برای نمونه فعلی ساخته می‌شود. useId جایگزین ID تجاری یا key داده‌های فهرست نیست. Effect در زمان Mount ثبت می‌کند و در Unmount یا تغییر dependency ثبت قبلی را پاک می‌کند:

```tsx
useEffect(() => {
  const unregister = registry.register({ id: pluginId, name })
  return unregister
}, [pluginId, name])
```

StrictMode روشن است و چرخه اضافی setup/cleanup در محیط توسعه نباید پلاگین ثبت‌شده اضافی باقی بگذارد.

### ۳. PluginList.tsx

داده‌ها را با API استاندارد External Store دریافت می‌کند:

```tsx
const items = useSyncExternalStore(
  registry.subscribe,
  registry.getSnapshot
)
```

نه subscription دستی، نه یک State تکراری که ممکن است با Registry ناسازگار بماند. Snapshot در تغییر واقعی عوض می‌شود و Subscriber خودش پاک می‌شود. PluginRow با React.memo بهینه شده است؛ آیتم‌های بدون تغییر همان reference را حفظ می‌کنند.

## تست

```bash
npm test
npm run build
```

تست‌های واحد Registry شامل immutable snapshot، ID تکراری، مالکیت cleanup، subscription و unsubscribe، حذف و ثبت و ثبت گروهی ۱۰٬۰۰۰ پلاگین هستند. تست‌های React DOM در JSDOM چرخه StrictMode، useId، unmount، تغییر props و دکمه‌های اصلی را بررسی می‌کنند.

## محدودیت و تصمیم‌ها

کد App.tsx آزمون در تصاویر نبود؛ این App فقط برای نمایش فرایند Mount/Unmount بازسازی شده است. هیچ نسخه معیوب یا پروژه مقایسه‌ای داخل مخزن نیست. برنامه یک SPA کلاینتی است؛ Registry یک singleton سراسری در همین session است. در SSR یا اپ چندریشه‌ای باید جداسازی store در هر درخواست/ریشه و قرارداد شناسه‌ها را در نظر گرفت. داده‌ها با Refresh دوباره از حالت اولیه آغاز می‌شوند.
