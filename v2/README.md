# WinGlass 2.0 — Rust + Tauri

نسخهٔ دوم در شاخهٔ مستقل ساخته می‌شود تا نسخهٔ ۰٫۱ C# بدون تغییر باقی بماند.

## معماری
- Backend: Rust + Tauri 2
- Frontend: TypeScript + Vite
- Installer: Windows x64 NSIS setup executable
- UI: Persian/English, RTL/LTR, five glass themes
- Intro: language selection and optional user-provided local soundtrack

## شروع توسعه
پیش‌نیازهای ساخت ویندوز شامل Rust با MSVC toolchain، Microsoft C++ Build Tools، Node.js LTS و WebView2 است. روی Windows در پوشهٔ v2 اجرا کنید:

npm install
npm run tauri dev

برای ساخت installer:
npm run tauri build

خروجی NSIS در مسیر src-tauri/target/release/bundle/nsis قرار می‌گیرد.

## وضعیت این milestone
- صفحهٔ شروع و انتخاب زبان: پیاده‌سازی شده
- انتخاب و پخش موسیقی محلی توسط کاربر: پیاده‌سازی شده
- پنج تم شیشه‌ای: پیاده‌سازی شده
- داشبورد و خواندن مشخصات سیستم / startup entries: پیاده‌سازی پایه شده
- بهینه‌سازی‌ها، پاک‌سازی، امنیت، مدیریت بازی و درایورها: هنوز تکمیل نشده‌اند و در این milestone کنترل اجرایی جعلی ندارند.

## خط‌مشی ایمنی
- هیچ tweak سیستمی بدون نمایش جزئیات، رضایت کاربر، ثبت مقدار قبلی و مسیر بازگشت اعمال نخواهد شد.
- Windows Defender، Windows Update، سرویس‌های حیاتی و پوشه‌های بازی محافظت می‌شوند.
- اسکن سفارشی جایگزین ضدویروس معتبر نیست.
- هیچ DLL بازی یا درایوری به‌صورت خودکار و بدون بررسی سازگاری جایگزین نخواهد شد.
- موسیقی دارای حق نشر همراه برنامه توزیع نمی‌شود؛ کاربر می‌تواند فایل صوتی‌ای را که مجاز به استفاده از آن است از دستگاه خودش انتخاب کند.

این پروژه در حال توسعه است و تا گذراندن آزمون‌های واقعی Windows، نسخهٔ نهایی محسوب نمی‌شود.
