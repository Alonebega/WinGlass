# WinGlass — Windows Care & Gaming Utility

**نسخهٔ فعال توسعه:** WinGlass 2.0 Beta  
**نسخهٔ قدیمی:** WinGlass 0.1.0 در شاخهٔ `main` (C# / WPF)  
**نسخهٔ بازسازی‌شده:** شاخهٔ `v2-clean-rebuild` (Rust + Tauri 2 + Svelte 5)

WinGlass یک برنامهٔ دسکتاپ برای مشاهدهٔ وضعیت سیستم، مدیریت چند تنظیم قابل‌بازگشت Windows، بررسی درایورها و برنامه‌ها، نگهداری فایل‌های موقت و ابزارهای کمکی گیمینگ است.

## دانلود و نسخه‌ها

- **[دریافت WinGlass از GitHub Releases](https://github.com/Alonebega/WinGlass/releases)**
- [مشاهدهٔ کد نسخهٔ بازسازی‌شده](https://github.com/Alonebega/WinGlass/tree/v2-clean-rebuild/v2)
- [README کامل نسخهٔ ۲](https://github.com/Alonebega/WinGlass/blob/v2-clean-rebuild/v2/README.md)
- [گزارش ساخت و تست‌های Windows CI](https://github.com/Alonebega/WinGlass/actions/workflows/winglass-v2.yml)

نسخهٔ ۲ در وضعیت **Beta** است. ساخت و بسته‌بندی Windows، نصب بی‌صدا و Smoke Test اولیه روی Windows-hosted runner موفق شده‌اند. این تست‌ها به معنی تأیید کامل همهٔ عملیات روی تمام کامپیوترها نیستند.

## قابلیت‌های نسخهٔ ۲

- داشبورد مشخصات Windows، CPU، GPU، RAM و درایوها
- مشاهده و مدیریت انتخابی ورودی‌های Startup پشتیبانی‌شده در رجیستری کاربر، همراه با Backup و Restore
- انتخاب طرح انرژی Windows و بازگردانی طرح قبلی
- Game Mode و تنظیمات Dark Mode / Transparency با قابلیت بازگردانی
- فهرست درایورهای نصب‌شده و جست‌وجوی آپدیت‌های پیشنهادی Windows Update
- پیوند ابزارهای رسمی AMD، NVIDIA و Intel برای درایور GPU
- نمایش آپدیت‌های قابل‌اعمال WinGet و به‌روزرسانی انتخابی برنامه‌ها
- اجرای Quick Scan و Custom Scan با Microsoft Defender و نمایش تاریخچهٔ تشخیص‌ها
- پیش‌نمایش و پاک‌سازی محدود فایل‌های موقت و CrashDumps
- بررسی فقط‌خواندنی پوشهٔ بازی برای نام فایل‌های شناخته‌شده DLSS / FSR / XeSS
- رابط فارسی/انگلیسی، RTL/LTR، پنج تم شیشه‌ای
- رابط جدید مبتنی بر Svelte 5 و Vite؛ مهاجرت صفحه‌ها به کامپوننت‌ها به‌صورت مرحله‌ای انجام می‌شود
- تصویر طبیعی منظره به‌صورت فایل محلی در بستهٔ برنامه؛ بدون بارگیری تصویر از اینترنت
- کاهش لگ رابط با حذف blur سنگین ۲۸ پیکسلی و متوقف‌کردن انیمیشن‌های تزئینی غیرضروری و موسیقی محلی اختیاری

## محدودیت‌های امنیتی و عملیاتی

- WinGlass 2 موتور آنتی‌ویروس مستقل نیست؛ اسکن را به Microsoft Defender می‌سپارد و قرنطینهٔ اختصاصی ندارد.
- جست‌وجوی درایور از Windows Update تضمین نمی‌کند جدیدترین درایور مستقیم سازنده را ارائه کند.
- فایل‌های DLL بازی به‌صورت خودکار تغییر یا جایگزین نمی‌شوند؛ شناسایی DLSS / FSR / XeSS فقط بر پایهٔ نام فایل است.
- عملیات تغییر‌دهنده نیازمند تأیید کاربرند و در موارد پشتیبانی‌شده نسخهٔ پشتیبان می‌سازند.
- همهٔ عملیات وابسته به وضعیت واقعی دستگاه هنوز در ماتریس آزمون انتها‌به‌انتها روی چند نسخهٔ Windows پوشش داده نشده‌اند.

برای جزئیات کامل قابلیت‌ها، مرزهای ایمنی، روش ساخت و وضعیت تست‌ها، [README نسخهٔ ۲](https://github.com/Alonebega/WinGlass/blob/v2-clean-rebuild/v2/README.md) را ببینید.

## آزمون خودکار Windows

Workflow نسخهٔ ۲ روی Windows-hosted GitHub Actions runner اجرا می‌شود:
1. نصب وابستگی‌های Node.js و Rust
2. اجرای تست‌های واحد Rust
3. ساخت نصب‌کنندهٔ Windows x64 با WebView2 آفلاین
4. بررسی وجود دقیقاً یک Setup
5. نصب بی‌صدا و اجرای برنامه
6. بازکردن داشبورد در حالت Smoke Test و خواندن مشخصات واقعی Windows، CPU و درایوها

برای اجرای محلی و توضیحات فنی، به `v2/README.md` مراجعه کنید.

## توسعه

- شاخهٔ `main`: نسخهٔ قدیمی C# / WPF
- شاخهٔ `v2-clean-rebuild`: نسخهٔ جدید Rust / Tauri 2
- مسیر سورس نسخهٔ ۲: `v2/`
- Workflow ساخت نسخهٔ ۲: `.github/workflows/winglass-v2.yml`

گزارش خطاها را با نسخهٔ برنامه، نسخهٔ Windows، نام قابلیت و متن خطا در GitHub Issues ثبت کنید.
