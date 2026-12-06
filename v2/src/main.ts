import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { mount, unmount } from "svelte";
import HomeHero from "./components/HomeHero.svelte";
import "./style.css";

type Lang = "en" | "fa";
type Theme = "algae" | "void" | "obsidian" | "emerald" | "blood" | "fantasy";
type Snapshot = {
  computer?: string; os?: string; version?: string; build?: string; cpu?: string;
  gpu?: string[] | string; ramTotalBytes?: number; ramFreeBytes?: number;
  drives?: Array<{ name: string; totalBytes: number; freeBytes: number }>;
};
type StartupItem = { Name?: string; Command?: string; Location?: string; User?: string };

const app = document.querySelector<HTMLDivElement>("#app")!;
let lang: Lang = (localStorage.getItem("wg-lang") as Lang) || "en";
let theme: Theme = (localStorage.getItem("wg-theme") as Theme) || "obsidian";
let page = "home";
let snapshot: Snapshot | null = null;
let audioUrl = "";
let audioName = "";
let player: HTMLAudioElement | null = null;
let homeHeroInstance: object | null = null;

const words = {
  en: {
    tagline: "A calmer, cleaner Windows.", chooseLanguage: "Choose your language",
    hint: "You can change this anytime in Settings.", english: "English", persian: "فارسی",
    next: "Continue", atmosphere: "Set the atmosphere",
    musicHint: "Choose an audio file from your device, or continue in silence.",
    chooseTrack: "Choose local audio", noTrack: "No soundtrack selected",
    skip: "Skip for now", play: "Play preview", enter: "Open WinGlass",
    home: "Overview", system: "My system", startup: "Startup apps", optimize: "Optimize",
    gaming: "Gaming", cleaner: "Cleanup", security: "Security", settings: "Appearance",
    welcome: "Welcome back", subtitle: "Your Windows, at a glance.",
    refresh: "Refresh report", overview: "System overview", resources: "System status", quickActions: "Quick performance", quickTools: "Tools and shortcuts", nowPlaying: "Now playing", processor: "Processor",
    graphics: "Graphics", memory: "Memory", storage: "Storage", drives: "Drives",
    free: "free", loading: "Reading system information…", updated: "Inventory updated",
    notAvailable: "Not available", startupTitle: "Startup applications",
    startupHint: "Disable and restore supported current-user startup entries. System-wide entries stay read-only.", disableStartup: "Disable", restoreStartup: "Restore", disabledStartup: "Disabled by WinGlass", noDisabledStartup: "No startup entries have been disabled by WinGlass.", confirmDisableStartup: "Disable this startup entry for the current Windows user? Its exact registry value will be backed up for restore.", confirmRestoreStartup: "Restore this startup entry to the current user's Run list?",
    loadStartup: "Load startup list", noStartup: "No startup entries were returned.",
    themes: "App themes", themesHint: "Choose a visual style for every screen in WinGlass.",
    algae: "Algae", void: "Void", obsidian: "Obsidian", emerald: "Emerald",
    blood: "Blood Red", fantasy: "Fantasy", fantasyHint: "Dark gothic pixel art", language: "Language", resetIntro: "Show welcome screen again",
    reset: "Show intro", notReady: "This feature is being built for the next milestone.",
    drivers: "Drivers", vendorDriverTools: "Official graphics driver tools", openVendorDriverPage: "Open official page", vendorDriverHint: "For the newest GPU-specific package, use the hardware maker’s official updater. WinGlass never downloads drivers from third-party mirrors.", amdSupport: "AMD Software / Adrenalin", nvidiaSupport: "NVIDIA App", intelSupport: "Intel Driver & Support Assistant", noVendorGpu: "No supported GPU vendor was detected.", apps: "App updates", defender: "Microsoft Defender",
    volume: "Music volume", browseFile: "Browse file", browseFolder: "Browse folder", chooseGameFolder: "Choose game folder",
    windowsAppearance: "Windows appearance", windowsAppearanceHint: "Apply Windows dark mode and transparency for the current user. Previous values are saved for undo.",
    applyAppearance: "Apply dark mode + transparency", restoreAppearance: "Restore previous appearance",
    confirmAppearance: "Apply dark mode and transparency to Windows? The current values will be saved first.",
    confirmRestoreAppearance: "Restore the Windows appearance values saved before this change?", darkMode: "Dark mode", transparency: "Transparency",
    gameMode: "Windows Game Mode", gameModeHint: "Turns on the Windows Game Mode preference for this user. It does not guarantee a higher frame rate.",
    powerPlan: "Windows power plan", powerPlanHint: "Choose an installed Windows power scheme. WinGlass saves the previous scheme and can restore it. High performance can increase power use and heat.", powerPlanSelect: "Power profile", applyPowerPlan: "Apply power profile", restorePowerPlan: "Restore previous profile", confirmPowerPlan: "Apply this Windows power profile? The previous active scheme will be saved first.", confirmRestorePowerPlan: "Restore the Windows power scheme that was active before WinGlass changed it?", powerPlanUnavailable: "This profile is not installed on this PC.", activePowerPlan: "Active power scheme",
    enableGameMode: "Enable Game Mode", restoreGameMode: "Undo / restore previous value", gameModeStatus: "Current Game Mode setting",
    confirmEnableGameMode: "Enable Windows Game Mode? WinGlass will save the previous value so you can undo it.",
    confirmRestoreGameMode: "Restore the Game Mode value saved before WinGlass changed it?",
    defenderHint: "WinGlass requests scans from Microsoft Defender and displays its recent detection history. Defender remains responsible for blocking and quarantining threats; WinGlass is not a separate antivirus engine.", defenderHistory: "Recent Defender detection history", refreshDetections: "Refresh history", noDetections: "Defender returned no recent detection records.", detectionAction: "Defender action succeeded", detectionTime: "Detection time", threatId: "Threat ID", detectionResources: "Affected resources", historyUnavailable: "Detection history is unavailable on this Windows installation.",
    antivirus: "Antivirus protection", realtime: "Real-time protection", quickScan: "Start quick scan",
    scanFolder: "Scan a file or folder", pathPlaceholder: "Enter a full file or folder path",
    scanNow: "Scan with Defender", confirmScan: "Start a Microsoft Defender scan now?",
    cleanup: "Temporary files", cleanupHint: "Preview first. Only files older than one hour in the selected built-in temp folders can be deleted.",
    cleanNow: "Clean selected folder", confirmClean: "Delete eligible old temporary files from this location?",
    cleanupUnavailable: "Folder is not available", files: "Files", size: "Size",
    cleanupResult: "Cleanup finished", driversHint: "Signed Plug and Play driver inventory. WinGlass never installs drivers silently.",
    refreshDrivers: "Refresh installed list", checkDriverUpdates: "Check for driver updates", availableDriverUpdates: "Windows Update driver updates", driverUpdatesHint: "Find driver packages matched to this PC through Microsoft Windows Update. Review each package before installing.", installDriver: "Install this driver", confirmInstallDriver: "Install this driver using Windows Update? Administrator permission may be required and Windows may ask for a restart.", noDriverUpdates: "Windows Update found no applicable driver updates.", installedDrivers: "Installed driver inventory", manufacturer: "Manufacturer", driverVersion: "Driver version", rebootRequired: "Restart required to finish the driver update.",
    driverDate: "Driver date", appsHint: "Check updates through WinGet. Review package IDs and confirm each update individually.",
    checkUpdates: "Check for updates", updatesFound: "Available app updates", noAppUpdates: "WinGet found no applicable app updates.", installUpdate: "Update", currentVersion: "Installed", availableVersion: "Available", packageId: "WinGet package ID", updateApp: "Update this app",
    confirmUpdate: "Run the selected WinGet update?", updateOutput: "WinGet output",
    gameFolder: "Game folder", inspectFolder: "Inspect game folder", folderPlaceholder: "Enter the game's full folder path",
    upscalersFound: "Upscaler files found", noUpscalers: "No recognized DLSS, FSR or XeSS files were found in the inspected depth.",
    inspected: "Files inspected", readOnlyNote: "Read-only inspection. No game files will be changed.",
    active: "On", inactive: "Off", defenderUnavailable: "Defender status is not available on this PC.",
    statusUnknown: "Status unavailable", running: "Working…", result: "Result",
    noItems: "No items to show", driverLimit: "Showing up to 150 signed driver entries.",
    safety: "Safety first", safetyHint: "No system changes are applied in this preview. Future tweaks will show their impact, save the previous value, and offer undo.",
    optimizeTitle: "Windows optimization", optimizeHint: "Understand and tune Windows with reversible actions.",
    gamingTitle: "Gaming toolkit", gamingHint: "Inspect game libraries and graphics upscalers safely.",
    cleanerTitle: "Smart cleanup", cleanerHint: "Review reclaimable space before anything is removed.",
    securityTitle: "Security center", securityHint: "Run scans and review the detection history reported by Microsoft Defender.",
    readOnly: "READ ONLY", computer: "Computer", windows: "Windows", used: "used",
    noData: "No data returned", failed: "Could not read system information",
    nav: "NAVIGATION", inventory: "LIVE SYSTEM INVENTORY", pageSettings: "PERSONALIZE",
    local: "LOCAL • PRIVATE • REVERSIBLE", version: "V2.0.0 DEV"
  },
  fa: {
    tagline: "ویندوزی آرام‌تر، مرتب‌تر و شفاف‌تر.", chooseLanguage: "زبان برنامه را انتخاب کن",
    hint: "بعداً هم از تنظیمات می‌توانی تغییرش بدهی.", english: "English", persian: "فارسی",
    next: "ادامه", atmosphere: "حال‌وهوای برنامه را انتخاب کن",
    musicHint: "یک فایل موسیقی از دستگاه خودت انتخاب کن یا بی‌موسیقی ادامه بده.",
    chooseTrack: "انتخاب موسیقی از دستگاه", noTrack: "هنوز موسیقی انتخاب نشده",
    skip: "فعلاً رد شو", play: "پخش نمونه", enter: "ورود به WinGlass",
    home: "نمای کلی", system: "مشخصات سیستم", startup: "برنامه‌های شروع ویندوز",
    optimize: "بهینه‌سازی", gaming: "گیمینگ", cleaner: "پاک‌سازی", security: "امنیت",
    settings: "ظاهر برنامه", welcome: "خوش آمدی", subtitle: "نگاهی سریع به وضعیت ویندوزت.",
    refresh: "به‌روزرسانی گزارش", overview: "نمای کلی سیستم", resources: "وضعیت منابع سیستم", quickActions: "عملکرد سریع", quickTools: "ابزارها و میان‌برها", nowPlaying: "در حال پخش", processor: "پردازنده",
    graphics: "کارت گرافیک", memory: "حافظه RAM", storage: "فضای ذخیره‌سازی", drives: "درایوها",
    free: "خالی", loading: "در حال خواندن اطلاعات سیستم…", updated: "اطلاعات سیستم به‌روز شد",
    notAvailable: "در دسترس نیست", startupTitle: "برنامه‌های شروع ویندوز",
    startupHint: "ورودی‌های پشتیبانی‌شدهٔ حساب کاربر را می‌توانی غیرفعال و بعداً بازگردانی کنی؛ ورودی‌های سیستمی فقط نمایش داده می‌شوند.", disableStartup: "غیرفعال‌کردن", restoreStartup: "بازگردانی", disabledStartup: "غیرفعال‌شده توسط WinGlass", noDisabledStartup: "موردی توسط WinGlass غیرفعال نشده است.", confirmDisableStartup: "این ورودی شروع برای حساب فعلی ویندوز غیرفعال شود؟ مقدار دقیق رجیستری برای بازگردانی پشتیبان‌گیری می‌شود.", confirmRestoreStartup: "این ورودی دوباره به فهرست شروع حساب فعلی اضافه شود؟",
    loadStartup: "دریافت فهرست برنامه‌ها", noStartup: "موردی از برنامه‌های شروع دریافت نشد.",
    themes: "تم‌های برنامه", themesHint: "حال‌وهوای دلخواهت را برای تمام بخش‌های WinGlass انتخاب کن.",
    algae: "جلبک", void: "وید", obsidian: "آبسیدین", emerald: "زمردی",
    blood: "قرمز خونین", fantasy: "فانتزی", fantasyHint: "گوتیک پیکسلی تاریک", language: "زبان", resetIntro: "نمایش دوباره صفحه شروع",
    reset: "بازگشت به شروع", notReady: "این بخش در مرحله بعدی توسعه فعال می‌شود.",
    drivers: "درایورها", vendorDriverTools: "ابزارهای رسمی درایور کارت گرافیک", openVendorDriverPage: "بازکردن صفحه رسمی", vendorDriverHint: "برای دریافت جدیدترین بسته مخصوص GPU از ابزار رسمی سازنده استفاده کن. WinGlass درایورها را از سایت‌های واسطه نمی‌گیرد.", amdSupport: "AMD Software / Adrenalin", nvidiaSupport: "NVIDIA App", intelSupport: "Intel Driver & Support Assistant", noVendorGpu: "سازندهٔ کارت گرافیک پشتیبانی‌شده تشخیص داده نشد.", apps: "به‌روزرسانی برنامه‌ها", defender: "مایکروسافت دیفندر",
    volume: "صدای موسیقی", browseFile: "انتخاب فایل", browseFolder: "انتخاب پوشه", chooseGameFolder: "انتخاب پوشه بازی",
    windowsAppearance: "ظاهر ویندوز", windowsAppearanceHint: "حالت تاریک و جلوه‌های شفافیت ویندوز را برای همین کاربر فعال می‌کند؛ مقادیر قبلی برای بازگشت ذخیره می‌شوند.",
    applyAppearance: "اعمال حالت تاریک و شفافیت", restoreAppearance: "بازگردانی ظاهر قبلی",
    confirmAppearance: "حالت تاریک و شفافیت ویندوز اعمال شود؟ اول مقادیر فعلی ذخیره می‌شوند.",
    confirmRestoreAppearance: "مقادیر ظاهری ویندوز که قبل از این تغییر ذخیره شدند، بازگردانده شوند؟", darkMode: "حالت تاریک", transparency: "شفافیت",
    gameMode: "حالت بازی ویندوز", gameModeHint: "تنظیم رسمی Game Mode ویندوز را برای همین کاربر فعال می‌کند؛ افزایش FPS را تضمین نمی‌کند.",
    powerPlan: "حالت مصرف انرژی ویندوز", powerPlanHint: "یکی از طرح‌های نصب‌شده ویندوز را انتخاب کن. طرح قبلی ذخیره می‌شود تا قابل بازگشت باشد. High performance ممکن است مصرف برق و دما را افزایش دهد.", powerPlanSelect: "پروفایل انرژی", applyPowerPlan: "اعمال پروفایل انرژی", restorePowerPlan: "بازگردانی پروفایل قبلی", confirmPowerPlan: "این طرح مصرف انرژی ویندوز اعمال شود؟ طرح فعال قبلی ابتدا ذخیره می‌شود.", confirmRestorePowerPlan: "طرح مصرف انرژی که پیش از تغییر WinGlass فعال بود بازگردانده شود؟", powerPlanUnavailable: "این پروفایل روی این رایانه نصب نیست.", activePowerPlan: "طرح فعال انرژی",
    enableGameMode: "فعال‌کردن Game Mode", restoreGameMode: "لغو و بازگرداندن مقدار قبلی", gameModeStatus: "وضعیت فعلی Game Mode",
    confirmEnableGameMode: "حالت بازی ویندوز فعال شود؟ مقدار قبلی ذخیره می‌شود تا بتوانی برگردانی.",
    confirmRestoreGameMode: "مقدار Game Mode که قبل از تغییر ذخیره شده بود بازگردانده شود؟",
    defenderHint: "WinGlass اسکن را به Microsoft Defender می‌سپارد و سوابق شناسایی اخیر آن را نمایش می‌دهد. مسدودسازی و قرنطینه تهدیدها وظیفه Defender است؛ WinGlass موتور آنتی‌ویروس مستقل نیست.", defenderHistory: "سوابق شناسایی اخیر Defender", refreshDetections: "نوسازی سوابق", noDetections: "Defender سابقه شناسایی تازه‌ای برنگرداند.", detectionAction: "اقدام Defender موفق بود", detectionTime: "زمان شناسایی", threatId: "شناسه تهدید", detectionResources: "منابع تحت تأثیر", historyUnavailable: "سوابق شناسایی در این نسخه ویندوز در دسترس نیست.",
    antivirus: "محافظت آنتی‌ویروس", realtime: "محافظت بلادرنگ", quickScan: "شروع اسکن سریع",
    scanFolder: "اسکن فایل یا پوشه", pathPlaceholder: "مسیر کامل فایل یا پوشه را وارد کن",
    scanNow: "اسکن با Defender", confirmScan: "اسکن Microsoft Defender همین حالا شروع شود؟",
    cleanup: "فایل‌های موقت", cleanupHint: "اول پیش‌نمایش بگیر. فقط فایل‌های قدیمی‌تر از یک ساعت در پوشه‌های موقت مشخص‌شده حذف می‌شوند.",
    cleanNow: "پاک‌سازی پوشه انتخاب‌شده", confirmClean: "فایل‌های موقت قدیمی این مسیر حذف شوند؟",
    cleanupUnavailable: "پوشه در دسترس نیست", files: "تعداد فایل", size: "حجم",
    cleanupResult: "پاک‌سازی تمام شد", driversHint: "فهرست درایورهای امضاشدهٔ Plug and Play؛ WinGlass هیچ درایوری را بی‌اجازه نصب نمی‌کند.",
    refreshDrivers: "نوسازی فهرست نصب‌شده", checkDriverUpdates: "جست‌وجوی به‌روزرسانی درایورها", availableDriverUpdates: "درایورهای پیشنهادی Windows Update", driverUpdatesHint: "درایورهای سازگار با همین رایانه از مسیر رسمی Windows Update پیدا می‌شوند؛ هر مورد را پیش از نصب بررسی کن.", installDriver: "نصب این درایور", confirmInstallDriver: "این درایور از طریق Windows Update نصب شود؟ ممکن است اجرای برنامه با دسترسی Administrator و راه‌اندازی مجدد ویندوز لازم باشد.", noDriverUpdates: "Windows Update درایور جدیدی برای این دستگاه پیدا نکرد.", installedDrivers: "فهرست درایورهای نصب‌شده", manufacturer: "سازنده", driverVersion: "نسخه درایور", rebootRequired: "برای تکمیل نصب درایور باید ویندوز را راه‌اندازی مجدد کنی.",
    driverDate: "تاریخ درایور", appsHint: "به‌روزرسانی‌ها را با WinGet بررسی کن؛ شناسه برنامه‌ها را ببین و هر مورد را جداگانه تأیید کن.",
    checkUpdates: "بررسی به‌روزرسانی‌ها", updatesFound: "به‌روزرسانی‌های موجود برنامه‌ها", noAppUpdates: "WinGet به‌روزرسانی قابل‌اعمالی پیدا نکرد.", installUpdate: "به‌روزرسانی", currentVersion: "نسخه نصب‌شده", availableVersion: "نسخه جدید", packageId: "شناسه بسته WinGet", updateApp: "به‌روزرسانی این برنامه",
    confirmUpdate: "به‌روزرسانی انتخاب‌شده با WinGet اجرا شود؟", updateOutput: "خروجی WinGet",
    gameFolder: "پوشه بازی", inspectFolder: "بررسی پوشه بازی", folderPlaceholder: "مسیر کامل پوشه بازی را وارد کن",
    upscalersFound: "فایل‌های ارتقای تصویر پیدا شده", noUpscalers: "در محدوده بررسی‌شده فایل شناخته‌شده DLSS، FSR یا XeSS پیدا نشد.",
    inspected: "تعداد فایل‌های بررسی‌شده", readOnlyNote: "این بررسی فقط خواندنی است و هیچ فایل بازی تغییر نمی‌کند.",
    active: "روشن", inactive: "خاموش", defenderUnavailable: "وضعیت Defender در این سیستم در دسترس نیست.",
    statusUnknown: "وضعیت نامشخص", running: "در حال اجرا…", result: "نتیجه",
    noItems: "موردی برای نمایش وجود ندارد", driverLimit: "حداکثر ۱۵۰ درایور امضاشده نمایش داده می‌شود.",
    safety: "امنیت در اولویت", safetyHint: "در این پیش‌نمایش هیچ تغییری در ویندوز اعمال نمی‌شود. هر تنظیم آینده قبل از اجرا اثرش را نشان می‌دهد، مقدار قبلی را ذخیره می‌کند و راه بازگشت خواهد داشت.",
    optimizeTitle: "بهینه‌سازی ویندوز", optimizeHint: "ویندوز را با تغییرات قابل‌بازگشت بررسی و تنظیم کن.",
    gamingTitle: "ابزارهای گیمینگ", gamingHint: "کتابخانه بازی و فناوری‌های ارتقای تصویر را امن بررسی کن.",
    cleanerTitle: "پاک‌سازی هوشمند", cleanerHint: "قبل از حذف هر چیزی، فضای قابل آزادسازی را ببین.",
    securityTitle: "مرکز امنیت", securityHint: "اسکن را اجرا کن و سوابق شناسایی Microsoft Defender را بررسی کن.",
    readOnly: "فقط خواندنی", computer: "رایانه", windows: "ویندوز",
    used: "استفاده‌شده", noData: "اطلاعاتی دریافت نشد",
    failed: "خواندن اطلاعات سیستم ممکن نشد", nav: "ناوبری",
    inventory: "گزارش زنده سیستم", pageSettings: "شخصی‌سازی",
    local: "محلی • خصوصی • قابل‌بازگشت", version: "نسخهٔ توسعه ۲"
  }
};

function tr(key: keyof typeof words.en): string {
  return words[lang][key] || words.en[key];
}
function setLang(value: Lang) {
  lang = value;
  localStorage.setItem("wg-lang", value);
  document.documentElement.lang = value;
  document.documentElement.dir = value === "fa" ? "rtl" : "ltr";
}
function setTheme(value: Theme) {
  theme = value;
  localStorage.setItem("wg-theme", value);
  document.documentElement.dataset.theme = value;
  document.querySelectorAll<HTMLButtonElement>("[data-theme]").forEach((el) => {
    el.classList.toggle("selected", el.dataset.theme === value);
  });
}
function htmlEscape(value: string): string {
  return value.replace(/[&<>"']/g, (c) => {
    const map: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return map[c] || c;
  });
}
function bytes(value?: number): string {
  if (!value || !Number.isFinite(value)) return "—";
  if (value < 1024) return value + " B";
  const gb = value / 1024 ** 3;
  return gb > 1024 ? (gb / 1024).toFixed(1) + " TB" : gb.toFixed(1) + " GB";
}

function stopMusicPlayer() {
  if (!player) return;
  player.pause();
  player.removeAttribute("src");
  player.load();
  player = null;
}
function showLanguage() {
  stopMusicPlayer();
  setLang(lang);
  app.innerHTML =
    '<main class="welcome-shell"><div class="orb orb-a"></div><div class="orb orb-b"></div>' +
    '<section class="welcome-card glass"><div class="brand"><div class="mark">W</div><span>WINGLASS <small>2.0</small></span></div>' +
    '<div class="welcome-copy"><div class="eyebrow">WINDOWS, REIMAGINED</div><h1>' + tr("tagline") +
    '</h1><p>' + tr("chooseLanguage") + '</p><div class="language-grid">' +
    '<button class="language-choice ' + (lang === "en" ? "selected" : "") + '" data-lang="en"><span class="flag">EN</span><strong>English</strong><small>Left to right</small></button>' +
    '<button class="language-choice ' + (lang === "fa" ? "selected" : "") + '" data-lang="fa"><span class="flag">فا</span><strong>فارسی</strong><small>راست‌چین</small></button></div>' +
    '<p class="muted">' + tr("hint") + '</p><button class="primary wide" id="lang-next">' + tr("next") + ' <span>→</span></button></div>' +
    '<footer>BUILT WITH RUST + TAURI <span>01 / 02</span></footer></section></main>';
  app.querySelectorAll<HTMLButtonElement>("[data-lang]").forEach((button) => {
    button.addEventListener("click", () => { setLang(button.dataset.lang as Lang); showLanguage(); });
  });
  document.querySelector("#lang-next")?.addEventListener("click", showSoundtrack);
}
function showSoundtrack() {
  stopMusicPlayer();
  app.innerHTML =
    '<main class="welcome-shell"><div class="orb orb-a"></div><div class="orb orb-b"></div>' +
    '<section class="welcome-card glass"><div class="brand"><div class="mark">W</div><span>WINGLASS <small>2.0</small></span></div>' +
    '<div class="welcome-copy"><div class="eyebrow">A PERSONAL TOUCH</div><h1>' + tr("atmosphere") +
    '</h1><p>' + tr("musicHint") + '</p><label class="file-drop" for="audio-file"><span class="music-icon">♫</span><strong>' +
    tr("chooseTrack") + '</strong><small id="audio-name">' + htmlEscape(audioName || tr("noTrack")) + '</small></label>' +
    '<input id="audio-file" class="hidden" type="file" accept="audio/*" /><div id="audio-status" class="audio-status">' + tr("noTrack") + '</div>' +
    '<div class="volume-row"><label for="music-volume">' + tr("volume") + '</label><input id="music-volume" type="range" min="0" max="1" step="0.01" value="0.48"></div>' +
    '<div class="sound-actions"><button class="secondary" id="music-preview">' + tr("play") + '</button><button class="text-button" id="skip">' +
    tr("skip") + '</button></div><button class="primary wide" id="enter">' + tr("enter") + ' <span>→</span></button></div>' +
    '<footer>YOUR DEVICE. YOUR MUSIC. <span>02 / 02</span></footer></section></main>';
  player = new Audio();
  player.loop = true;
  player.volume = Number(localStorage.getItem("wg-volume") || "0.48");
  const volumeControl = document.querySelector<HTMLInputElement>("#music-volume");
  if (volumeControl) volumeControl.value = String(player.volume);
  volumeControl?.addEventListener("input", () => {
    if (!player || !volumeControl) return;
    player.volume = Number(volumeControl.value);
    localStorage.setItem("wg-volume", String(player.volume));
  });
  if (audioUrl) player.src = audioUrl;
  document.querySelector<HTMLInputElement>("#audio-file")?.addEventListener("change", (event) => {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = URL.createObjectURL(file);
    audioName = file.name;
    const label = document.querySelector<HTMLElement>("#audio-name");
    if (label) label.textContent = audioName;
    if (player) { player.src = audioUrl; player.play().catch(() => undefined); }
  });
  document.querySelector("#music-preview")?.addEventListener("click", () => {
    if (!player || !player.src) { document.querySelector<HTMLInputElement>("#audio-file")?.click(); return; }
    if (player.paused) player.play().catch(() => undefined); else player.pause();
  });
  document.querySelector("#skip")?.addEventListener("click", enterDashboard);
  document.querySelector("#enter")?.addEventListener("click", enterDashboard);
}
function enterDashboard() {
  localStorage.setItem("wg-intro-complete", "yes");
  renderDashboard();
}
function nav(id: string, label: string, icon: string) {
  return '<button class="nav-item ' + (page === id ? "active" : "") + '" data-page="' + id + '"><span>' + icon + '</span>' + label + '</button>';
}
function renderDashboard() {
  if (homeHeroInstance) {
    unmount(homeHeroInstance as Parameters<typeof unmount>[0]);
    homeHeroInstance = null;
  }
  setLang(lang);
  setTheme(theme);
  app.innerHTML =
    '<div class="app-shell"><aside class="sidebar glass"><div class="brand side-brand"><div class="mark">W</div><span>WINGLASS <small>2.0</small></span></div>' +
    '<div class="nav-caption">' + tr("nav") + '</div><nav>' +
    nav("home", tr("home"), "◫") + nav("system", tr("system"), "⌘") + nav("startup", tr("startup"), "◴") +
    nav("drivers", tr("drivers"), "⚙") + nav("apps", tr("apps"), "⬇") +
    '<div class="nav-separator"></div>' + nav("optimize", tr("optimize"), "✧") + nav("gaming", tr("gaming"), "⌁") +
    nav("cleaner", tr("cleaner"), "◌") + nav("security", tr("security"), "⬡") + '<div class="nav-separator"></div>' +
    nav("settings", tr("settings"), "⚙") + '</nav><div class="sidebar-bottom"><i></i><div><strong>' + tr("safety") +
    '</strong><small>' + tr("local") + '</small></div></div></aside><main class="main"><header class="topbar">' +
    '<div class="crumb">WINGLASS <span>/</span> <b id="crumb"></b></div><div class="top-actions"><span class="version">' +
    tr("version") + '</span>' + (audioUrl ? '<button class="lang-toggle" id="music-toggle" title="Toggle soundtrack">♫</button>' : "") + '<button class="lang-toggle" id="lang-toggle">' + (lang === "fa" ? "EN" : "فا") +
    '</button><div class="avatar">W</div></div></header><section id="content" class="content"></section></main></div>';
  app.querySelectorAll<HTMLButtonElement>("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
      page = button.dataset.page || "home";
      renderDashboard();
    });
  });
  document.querySelector("#lang-toggle")?.addEventListener("click", () => {
    setLang(lang === "en" ? "fa" : "en"); renderDashboard();
  });
  document.querySelector("#music-toggle")?.addEventListener("click", () => {
    if (!player) return;
    if (player.paused) player.play().catch(() => undefined); else player.pause();
  });
  renderPage();
}
function stat(label: string, value: string, glyph: string) {
  return '<article class="glass stat"><div class="stat-top"><span>' + htmlEscape(label) + '</span><b>' + glyph +
    '</b></div><strong>' + htmlEscape(value) + '</strong><small>' + tr("inventory") + '</small></article>';
}
function themeCard(key: Theme, label: string, hint: string) {
  return '<button class="glass theme-card ' + (theme === key ? "selected" : "") + '" data-theme="' + key +
    '"><span class="theme-swatch ' + key + '"></span><strong>' + label + '</strong><small>' + hint + '</small></button>';
}
function themeMini(key: Theme, label: string) {
  return '<button class="theme-mini ' + (theme === key ? "selected" : "") + '" data-theme="' + key +
    '"><span class="theme-dot ' + key + '"></span><span>' + htmlEscape(label) + '</span></button>';
}

function homeAction(pageKey: string, label: string, hint: string, glyph: string) {
  return '<button type="button" class="home-action" data-home-page="' + pageKey +
    '"><span class="home-action-icon">' + glyph + '</span><span class="home-action-copy"><b>' + htmlEscape(label) +
    '</b><small>' + htmlEscape(hint) + '</small></span><i>›</i></button>';
}
function homeSideCard(pageKey: string, label: string, hint: string, glyph: string) {
  return '<button type="button" class="glass home-side-card" data-home-page="' + pageKey +
    '"><span class="home-side-icon">' + glyph + '</span><span class="home-side-copy"><b>' + htmlEscape(label) +
    '</b><small>' + htmlEscape(hint) + '</small></span><i>↗</i></button>';
}
function homeRing(label: string, percent: number, detail: string) {
  const safe = Math.min(100, Math.max(0, Math.round(percent)));
  return '<article class="home-resource-card"><div class="home-ring" style="--value:' + safe + '%"><span>' + safe +
    '%</span></div><b>' + htmlEscape(label) + '</b><small>' + htmlEscape(detail) + '</small></article>';
}
function homeResourceInfo(label: string, value: string, glyph: string) {
  return '<article class="home-resource-card model"><span class="home-resource-model-icon">' + glyph + '</span><b>' +
    htmlEscape(label) + '</b><small title="' + htmlEscape(value) + '">' + htmlEscape(value) + '</small></article>';
}
function renderPage() {
  const host = document.querySelector<HTMLElement>("#content");
  if (!host) return;
  const titles: Record<string, [string, string]> = {
    home: [tr("welcome"), tr("subtitle")],
    system: [tr("system"), tr("overview")],
    startup: [tr("startupTitle"), tr("startupHint")],
    drivers: [tr("drivers"), tr("driversHint")],
    apps: [tr("apps"), tr("appsHint")],
    optimize: [tr("optimizeTitle"), tr("optimizeHint")],
    gaming: [tr("gamingTitle"), tr("gamingHint")],
    cleaner: [tr("cleaner"), tr("cleanupHint")],
    security: [tr("securityTitle"), tr("defenderHint")],
    settings: [tr("themes"), tr("themesHint")]
  };
  const title = titles[page] || titles.home;
  const crumb = document.querySelector<HTMLElement>("#crumb");
  if (crumb) crumb.textContent = title[0];
  const heading = '<div class="heading"><div><div class="eyebrow">WIN + FLOW</div><h1>' + title[0] +
    '</h1><p>' + title[1] + '</p></div>';
  if (page === "home") {
    host.innerHTML = heading + '</div><div class="home-theme-strip"><div class="theme-strip-heading"><strong>' + tr("themes") + '</strong><span>' + tr("themesHint") + '</span></div><div class="theme-strip-options">' +
      themeMini("algae", tr("algae")) + themeMini("void", tr("void")) + themeMini("obsidian", tr("obsidian")) +
      themeMini("emerald", tr("emerald")) + themeMini("blood", tr("blood")) + themeMini("fantasy", tr("fantasy")) +
      '</div></div><div id="home-hero"></div>' +
      '<div class="section-title home-section-title"><h2>' + tr("overview") + '</h2><span id="report-status">' + tr("loading") + '</span></div>' +
      '<div class="stats home-hardware-strip" id="stats">' + stat(tr("windows"), "—", "▦") + stat(tr("processor"), "—", "◈") +
      stat(tr("graphics"), "—", "▱") + stat(tr("memory"), "—", "▤") + stat(tr("storage"), "—", "▣") + '</div>' +
      '<div class="home-dashboard-grid"><div class="home-main-column"><div class="home-workspace-row">' +
      '<section class="glass panel home-resources-panel"><div class="section-title"><h3>' + tr("resources") + '</h3><span>' + tr("updated") + '</span></div><div id="system-resources" class="home-resources-grid">' + tr("loading") + '</div></section>' +
      '<section class="glass panel home-quick-panel"><div class="section-title"><h3>' + tr("quickActions") + '</h3></div><div class="home-action-grid">' +
      homeAction("optimize", tr("gameMode"), tr("gameModeHint"), "◈") + homeAction("gaming", tr("gaming"), tr("gamingHint"), "♙") +
      homeAction("cleaner", tr("cleaner"), tr("cleanupHint"), "▥") + homeAction("startup", tr("startup"), tr("startupHint"), "↗") + '</div></section></div>' +
      '<section class="glass panel home-feature-panel"><div class="section-title"><h3>' + tr("quickTools") + '</h3></div><div class="home-feature-grid">' +
      homeAction("drivers", tr("drivers"), tr("driversHint"), "⇩") + homeAction("apps", tr("apps"), tr("appsHint"), "▣") +
      homeAction("security", tr("security"), tr("defenderHint"), "⬡") + homeAction("settings", tr("settings"), tr("themesHint"), "⚙") +
      homeAction("system", tr("system"), tr("overview"), "⌘") + homeAction("startup", tr("startup"), tr("startupHint"), "↗") + '</div></section></div>' +
      '<aside class="home-side-column">' + homeSideCard("security", tr("security"), tr("defenderHint"), "⬡") +
      homeSideCard("drivers", tr("drivers"), tr("driversHint"), "⇩") + homeSideCard("apps", tr("apps"), tr("appsHint"), "▣") +
      '<section class="glass panel home-storage-panel"><h3>' + tr("drives") + '</h3><div id="drives">' + tr("loading") + '</div></section></aside></div>' +
      '<div class="glass home-music-bar"><div class="home-music-info"><span>♫</span><div><small>' + tr("nowPlaying") + '</small><strong id="home-track-name">' + htmlEscape(audioName || tr("noTrack")) + '</strong></div></div>' +
      (audioUrl ? '<button type="button" class="secondary" id="home-music-toggle">Ⅱ / ▶</button>' : '<span class="read-tag">' + tr("chooseTrack") + '</span>') + '</div>';
  } else if (page === "system") {
    host.innerHTML = heading + '<button class="primary" id="refresh">' + tr("refresh") + ' ↻</button></div><div id="system-detail" class="glass panel detail">' + tr("loading") + '</div>';
  } else if (page === "startup") {
    host.innerHTML = heading + '<button class="primary" id="startup-refresh">' + tr("loadStartup") + ' ↻</button></div><div class="glass panel" id="startup-list">' +
      tr("loading") + '</div><pre id="startup-result" class="output-block"></pre>';
  } else if (page === "optimize") {
    host.innerHTML = heading + '</div><div class="glass panel feature-panel"><h2>' + tr("powerPlan") +
      '</h2><p>' + tr("powerPlanHint") + '</p><div id="power-plan-status" class="status-block">' +
      tr("loading") + '</div><label class="field-label" for="power-plan-select">' + tr("powerPlanSelect") + '</label>' +
      '<select class="text-field" id="power-plan-select"><option value="381b4222-f694-41f0-9685-ff5bb260df2e">Balanced</option>' +
      '<option value="8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c">High performance</option>' +
      '<option value="a1841308-3541-4fab-bc81-f71556f20b4a">Power saver</option></select>' +
      '<div class="action-row"><button class="primary" id="apply-power-plan">' + tr("applyPowerPlan") +
      '</button><button class="secondary" id="restore-power-plan">' + tr("restorePowerPlan") +
      '</button></div><pre id="power-plan-result" class="output-block"></pre></div>' +
      '<div class="glass panel feature-panel"><h2>' + tr("gameMode") + '</h2><p>' + tr("gameModeHint") +
      '</p><div id="game-mode-status" class="status-block">' + tr("loading") +
      '</div><div class="action-row"><button class="primary" id="enable-game-mode">' +
      tr("enableGameMode") + '</button><button class="secondary" id="restore-game-mode">' +
      tr("restoreGameMode") + '</button></div><pre id="game-mode-result" class="output-block"></pre></div>';
  } else if (page === "security") {
    host.innerHTML = heading + '</div><div class="glass panel feature-panel"><h2>' + tr("defender") +
      '</h2><p>' + tr("defenderHint") + '</p><div id="defender-status" class="status-block">' +
      tr("loading") + '</div><div class="action-row"><button class="primary" id="quick-scan">' +
      tr("quickScan") + '</button></div><div class="settings-divider"></div><label class="field-label">' +
      tr("scanFolder") + '</label><input id="scan-path" class="text-field" placeholder="' +
      tr("pathPlaceholder") + '"><div class="field-actions"><button class="secondary" id="browse-scan-file">' +
      tr("browseFile") + '</button><button class="secondary" id="browse-scan-folder">' + tr("browseFolder") +
      '</button></div><button class="secondary" id="custom-scan">' + tr("scanNow") +
      '</button><pre id="security-result" class="output-block"></pre></div>' +
      '<div class="glass panel feature-panel"><div class="section-title"><h3>' + tr("defenderHistory") +
      '</h3><button class="secondary" id="refresh-detections">' + tr("refreshDetections") +
      ' ↻</button></div><div id="defender-detections" class="results-block">' + tr("loading") + '</div></div>';
  } else if (page === "cleaner") {
    host.innerHTML = heading + '</div><div id="cleanup-list" class="cleanup-grid"><div class="glass panel">' +
      tr("loading") + '</div></div><pre id="cleanup-result" class="output-block"></pre>';
  } else if (page === "drivers") {
    host.innerHTML = heading + '<div class="action-row"><button class="secondary" id="refresh-drivers">' + tr("refreshDrivers") +
      ' ↻</button><button class="primary" id="check-driver-updates">' + tr("checkDriverUpdates") + ' ↓</button></div></div>' +
      '<div class="glass panel feature-panel"><h3>' + tr("availableDriverUpdates") + '</h3><p>' + tr("driverUpdatesHint") +
      '</p><div id="driver-updates" class="results-block">' + tr("loading") + '</div><pre id="driver-update-result" class="output-block"></pre></div>' +
      '<div class="glass panel feature-panel"><h3>' + tr("vendorDriverTools") + '</h3><p>' + tr("vendorDriverHint") +
      '</p><div id="vendor-driver-tools" class="action-row">' + tr("loading") + '</div></div>' +
      '<div class="section-title"><h3>' + tr("installedDrivers") + '</h3><span>' + tr("driverLimit") + '</span></div>' +
      '<div id="driver-list" class="glass panel list-panel">' + tr("loading") + '</div>';
  } else if (page === "apps") {
    host.innerHTML = heading + '<button class="primary" id="check-app-updates">' + tr("checkUpdates") +
      ' ↻</button></div><div class="glass panel feature-panel"><h3>' + tr("updatesFound") +
      '</h3><div id="app-update-list" class="results-block">' + tr("loading") + '</div>' +
      '<div class="settings-divider"></div><h3>' + tr("updateOutput") +
      '</h3><pre id="app-update-output" class="output-block">' + tr("loading") + '</pre><div class="settings-divider"></div>' +
      '<label class="field-label">' + tr("packageId") + '</label><input id="package-id" class="text-field" placeholder="Vendor.AppName">' +
      '<button class="secondary" id="upgrade-app">' + tr("updateApp") + '</button><pre id="upgrade-result" class="output-block"></pre></div>';
  } else if (page === "gaming") {
    host.innerHTML = heading + '</div><div class="glass panel feature-panel"><label class="field-label">' +
      tr("gameFolder") + '</label><input id="game-folder" class="text-field" placeholder="' +
      tr("folderPlaceholder") + '"><button class="secondary" id="browse-game-folder">' +
      tr("chooseGameFolder") + '</button><button class="primary" id="inspect-game">' +
      tr("inspectFolder") + '</button><div id="game-results" class="results-block">' +
      tr("readOnlyNote") + '</div></div>';
  } else if (page === "settings") {
    host.innerHTML = heading + '</div><div class="theme-grid">' +
      themeCard("algae", tr("algae"), "Seaweed green") + themeCard("void", tr("void"), "Deep violet") +
      themeCard("obsidian", tr("obsidian"), "Glass charcoal") + themeCard("emerald", tr("emerald"), "Forest green") +
      themeCard("blood", tr("blood"), "Crimson red") + themeCard("fantasy", tr("fantasy"), tr("fantasyHint")) + '</div><div class="glass panel feature-panel windows-appearance"><h2>' +
      tr("windowsAppearance") + '</h2><p>' + tr("windowsAppearanceHint") + '</p><div id="windows-appearance-status" class="status-block">' +
      tr("loading") + '</div><div class="action-row"><button class="primary" id="apply-windows-appearance">' +
      tr("applyAppearance") + '</button><button class="secondary" id="restore-windows-appearance">' +
      tr("restoreAppearance") + '</button></div><pre id="windows-appearance-result" class="output-block"></pre></div>' +
      '<div class="glass panel settings-panel"><div><h3>' +
      tr("language") + '</h3><p>' + tr("hint") + '</p></div><button class="secondary" id="language-setting">' +
      (lang === "fa" ? "English" : "فارسی") + '</button><div class="settings-divider"></div><div><h3>' +
      tr("resetIntro") + '</h3><p>First-run welcome experience</p></div><button class="secondary" id="reset-intro">' +
      tr("reset") + '</button></div>';
    host.querySelectorAll<HTMLButtonElement>("[data-theme]").forEach((button) => {
      button.addEventListener("click", () => setTheme(button.dataset.theme as Theme));
    });
    host.querySelectorAll<HTMLButtonElement>("[data-home-page]").forEach((button) => {
      button.addEventListener("click", () => {
        const targetPage = Array.from(app.querySelectorAll<HTMLButtonElement>("[data-page]")).find((item) => item.dataset.page === button.dataset.homePage);
        targetPage?.click();
      });
    });
    host.querySelector("#home-music-toggle")?.addEventListener("click", () => {
      if (!player) return;
      if (player.paused) player.play().catch(() => undefined); else player.pause();
    });
    document.querySelector("#language-setting")?.addEventListener("click", () => {
      setLang(lang === "en" ? "fa" : "en"); renderDashboard();
    });
    document.querySelector("#reset-intro")?.addEventListener("click", showLanguage);
  } else {
    host.innerHTML = heading + '</div><div class="glass placeholder"><div class="placeholder-icon">✧</div><h2>' +
      tr("notReady") + '</h2><p>' + tr("safetyHint") + '</p><span>NEXT DEVELOPMENT MILESTONE</span></div>';
  }
  if (page === "home") {
    const target = host.querySelector<HTMLElement>("#home-hero");
    if (target) homeHeroInstance = mount(HomeHero, { target, props: { lang } });
    host.querySelectorAll<HTMLButtonElement>("[data-theme]").forEach((button) => {
      button.addEventListener("click", () => setTheme(button.dataset.theme as Theme));
    });
  }
  document.querySelector("#refresh")?.addEventListener("click", () => void loadSystem());
  document.querySelector("#startup-refresh")?.addEventListener("click", () => void loadStartup());
  document.querySelector("#refresh-drivers")?.addEventListener("click", () => void loadDrivers());
  document.querySelector("#check-driver-updates")?.addEventListener("click", () => void loadDriverUpdates());
  document.querySelector("#check-app-updates")?.addEventListener("click", () => void loadAppUpdates());
  document.querySelector("#apply-power-plan")?.addEventListener("click", () => void applyPowerPlan());
  document.querySelector("#restore-power-plan")?.addEventListener("click", () => void restorePowerPlan());
  document.querySelector("#enable-game-mode")?.addEventListener("click", () => void enableGameMode());
  document.querySelector("#restore-game-mode")?.addEventListener("click", () => void restoreGameMode());
  document.querySelector("#quick-scan")?.addEventListener("click", () => void startQuickScan());
  document.querySelector("#refresh-detections")?.addEventListener("click", () => void loadDefenderDetections());
  document.querySelector("#browse-scan-file")?.addEventListener("click", () => void chooseScanPath(false));
  document.querySelector("#browse-scan-folder")?.addEventListener("click", () => void chooseScanPath(true));
  document.querySelector("#browse-game-folder")?.addEventListener("click", () => void chooseGameFolder());
  document.querySelector("#custom-scan")?.addEventListener("click", () => void startCustomScan());
  document.querySelector("#inspect-game")?.addEventListener("click", () => void inspectGame());
  document.querySelector("#upgrade-app")?.addEventListener("click", () => void upgradeSelectedApp());
  document.querySelector("#apply-windows-appearance")?.addEventListener("click", () => void applyWindowsAppearance());
  document.querySelector("#restore-windows-appearance")?.addEventListener("click", () => void restoreWindowsAppearance());
  if (page === "home" || page === "system") void loadSystem();
  if (page === "startup") void loadStartup();
  if (page === "drivers") { void loadDrivers(); void loadVendorDriverTools(); }
  if (page === "apps") void loadAppUpdates();
  if (page === "optimize") { void loadGameMode(); void loadPowerPlan(); }
  if (page === "security") void loadSecurity();
  if (page === "cleaner") void loadCleanup();
  if (page === "settings") void loadWindowsAppearance();
}
async function loadSystem() {
  const status = document.querySelector<HTMLElement>("#report-status");
  if (status) status.textContent = tr("loading");
  try {
    snapshot = await invoke<Snapshot>("get_system_snapshot");
    if (status) status.textContent = tr("updated");
    if (page === "home") updateHome();
    if (page === "system") updateSystemPage();
  } catch (error) {
    if (status) status.textContent = tr("failed") + ": " + String(error);
    const panel = document.querySelector<HTMLElement>("#system-detail");
    if (panel) panel.textContent = tr("failed") + ": " + String(error);
  }
}
function updateHome() {
  if (!snapshot) return;
  const gpu = Array.isArray(snapshot.gpu) ? snapshot.gpu.join(", ") : (snapshot.gpu || tr("notAvailable"));
  const drives = snapshot.drives || [];
  const ramTotal = snapshot.ramTotalBytes || 0;
  const ramUsed = Math.max(0, ramTotal - (snapshot.ramFreeBytes || 0));
  let diskTotal = 0, diskFree = 0;
  drives.forEach((drive) => { diskTotal += drive.totalBytes || 0; diskFree += drive.freeBytes || 0; });
  const diskUsed = Math.max(0, diskTotal - diskFree);
  const ramPercent = ramTotal > 0 ? ramUsed * 100 / ramTotal : 0;
  const diskPercent = diskTotal > 0 ? diskUsed * 100 / diskTotal : 0;
  const stats = document.querySelector<HTMLElement>("#stats");
  if (stats) stats.innerHTML = stat(tr("windows"), (snapshot.os || "—") + (snapshot.version ? " · " + snapshot.version : ""), "▦") +
    stat(tr("processor"), snapshot.cpu || "—", "◈") + stat(tr("graphics"), gpu, "▱") +
    stat(tr("memory"), bytes(ramTotal), "▤") + stat(tr("storage"), bytes(diskTotal), "▣");
  const resources = document.querySelector<HTMLElement>("#system-resources");
  if (resources) resources.innerHTML = homeRing(tr("memory"), ramPercent, bytes(ramUsed) + " / " + bytes(ramTotal)) +
    homeRing(tr("storage"), diskPercent, bytes(diskUsed) + " / " + bytes(diskTotal)) +
    homeResourceInfo(tr("processor"), snapshot.cpu || tr("notAvailable"), "◈") +
    homeResourceInfo(tr("graphics"), gpu, "▱");
  const driveHost = document.querySelector<HTMLElement>("#drives");
  if (driveHost) driveHost.innerHTML = drives.map((drive) => {
    const usedPercent = drive.totalBytes ? Math.round((drive.totalBytes - drive.freeBytes) * 100 / drive.totalBytes) : 0;
    return '<div class="drive-row"><div><b>' + htmlEscape(drive.name) + '</b><span>' +
      bytes(drive.freeBytes) + ' ' + tr("free") + '</span></div><div class="meter"><i style="width:' +
      usedPercent + '%"></i></div></div>';
  }).join("") || tr("noData");
}
function updateSystemPage() {
  if (!snapshot) return;
  const host = document.querySelector<HTMLElement>("#system-detail");
  if (!host) return;
  const gpu = Array.isArray(snapshot.gpu) ? snapshot.gpu.join("<br>") : (snapshot.gpu || "—");
  host.innerHTML = '<div class="detail-grid"><div><small>' + tr("computer").toUpperCase() + '</small><b>' +
    htmlEscape(snapshot.computer || "—") + '</b></div><div><small>' + tr("windows").toUpperCase() +
    '</small><b>' + htmlEscape(snapshot.os || "—") + '</b><span>Build ' + htmlEscape(snapshot.build || "—") +
    ' · ' + htmlEscape(snapshot.version || "—") + '</span></div><div><small>' + tr("processor").toUpperCase() +
    '</small><b>' + htmlEscape(snapshot.cpu || "—") + '</b></div><div><small>' + tr("graphics").toUpperCase() +
    '</small><b>' + gpu + '</b></div><div><small>' + tr("memory").toUpperCase() + '</small><b>' +
    bytes(snapshot.ramTotalBytes) + '</b><span>' + bytes(snapshot.ramFreeBytes) + ' ' + tr("free") +
    '</span></div></div><h3>' + tr("drives") + '</h3>' + (snapshot.drives || []).map((drive) =>
      '<div class="drive-row"><div><b>' + htmlEscape(drive.name) + '</b><span>' + bytes(drive.freeBytes) +
      ' / ' + bytes(drive.totalBytes) + '</span></div></div>').join("");
}
async function loadStartup() {
  const host = document.querySelector<HTMLElement>("#startup-list");
  if (host) host.textContent = tr("loading");
  try {
    const result = await invoke<any>("get_startup_items");
    const items = Array.isArray(result?.active) ? result.active : [];
    const disabled = Array.isArray(result?.disabled) ? result.disabled : [];
    if (!host) return;
    const activeHtml = items.length ? items.map((item: any) =>
      '<article class="startup-row"><div class="startup-icon">↗</div><div><b>' +
      htmlEscape(item.Name || "Unknown") + '</b><p>' + htmlEscape(item.Command || "") +
      '</p><small>' + htmlEscape(item.Location || "") + ' · ' + htmlEscape(item.User || "") +
      '</small></div>' + (item.Manageable
        ? '<button class="secondary" data-disable-startup="' + htmlEscape(item.Name || "") + '">' + tr("disableStartup") + '</button>'
        : '<span class="read-tag">' + tr("readOnly") + '</span>') + '</article>'
    ).join("") : tr("noStartup");
    const disabledHtml = disabled.length ? disabled.map((item: any) =>
      '<article class="startup-row"><div class="startup-icon">↶</div><div><b>' +
      htmlEscape(item.name || "Unknown") + '</b><p>' + htmlEscape(item.value || "") +
      '</p><small>' + htmlEscape(item.kind || "") + ' · ' + htmlEscape(item.savedAt || "") +
      '</small></div><button class="secondary" data-restore-startup="' + htmlEscape(item.name || "") + '">' +
      tr("restoreStartup") + '</button></article>'
    ).join("") : '<p>' + tr("noDisabledStartup") + '</p>';
    host.innerHTML = '<div class="section-title"><h3>' + tr("startupTitle") + '</h3><span>' +
      items.length + '</span></div>' + activeHtml + '<div class="settings-divider"></div>' +
      '<div class="section-title"><h3>' + tr("disabledStartup") + '</h3><span>' + disabled.length +
      '</span></div>' + disabledHtml;
    host.querySelectorAll<HTMLButtonElement>("[data-disable-startup]").forEach((button) => {
      button.addEventListener("click", () => void disableStartupItem(button.dataset.disableStartup || ""));
    });
    host.querySelectorAll<HTMLButtonElement>("[data-restore-startup]").forEach((button) => {
      button.addEventListener("click", () => void restoreStartupItem(button.dataset.restoreStartup || ""));
    });
  } catch (error) {
    if (host) host.textContent = tr("failed") + ": " + String(error);
  }
}
async function disableStartupItem(name: string) {
  if (!name || !window.confirm(tr("confirmDisableStartup"))) return;
  const host = document.querySelector<HTMLElement>("#startup-result");
  if (host) host.textContent = tr("running");
  try {
    const result = await invoke<any>("disable_startup_item", { name, confirmed: true });
    if (host) host.textContent = String(result?.message || tr("result"));
    await loadStartup();
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}
async function restoreStartupItem(name: string) {
  if (!name || !window.confirm(tr("confirmRestoreStartup"))) return;
  const host = document.querySelector<HTMLElement>("#startup-result");
  if (host) host.textContent = tr("running");
  try {
    const result = await invoke<any>("restore_startup_item", { name, confirmed: true });
    if (host) host.textContent = String(result?.message || tr("result"));
    await loadStartup();
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}
setTheme(theme);
void (async () => {
  try {
    const smokeTest = await invoke<boolean>("is_smoke_test");
    if (smokeTest) {
      setLang(lang);
      enterDashboard();
      return;
    }
  } catch {
    // Older builds without the smoke-test command still use the normal welcome flow.
  }
  showLanguage();
})();


async function loadSecurity() {
  const host = document.querySelector<HTMLElement>("#defender-status");
  if (host) host.textContent = tr("loading");
  try {
    const status = await invoke<any>("get_defender_status");
    if (!host) return;
    if (!status || !status.available) {
      host.textContent = status?.error || tr("defenderUnavailable");
    } else {
      host.innerHTML =
        '<div class="status-pair"><span>' + tr("antivirus") + '</span><strong>' +
        (status.antivirusEnabled ? tr("active") : tr("inactive")) + '</strong></div>' +
        '<div class="status-pair"><span>' + tr("realtime") + '</span><strong>' +
        (status.realTimeProtection ? tr("active") : tr("inactive")) + '</strong></div>' +
        '<div class="status-pair"><span>Signature age</span><strong>' +
        htmlEscape(String(status.signatureAgeDays ?? "—")) + ' days</strong></div>';
    }
  } catch (error) {
    if (host) host.textContent = tr("defenderUnavailable") + " " + String(error);
  }
  await loadDefenderDetections();
}
async function loadDefenderDetections() {
  const host = document.querySelector<HTMLElement>("#defender-detections");
  if (!host) return;
  host.textContent = tr("loading");
  try {
    const result = await invoke<any>("get_defender_detections");
    if (result && result.available === false) {
      host.textContent = String(result.error || tr("historyUnavailable"));
      return;
    }
    const items = Array.isArray(result) ? result : result ? [result] : [];
    if (!items.length) {
      host.textContent = tr("noDetections");
      return;
    }
    host.innerHTML = items.map((item: any) => {
      const resources = Array.isArray(item.Resources) ? item.Resources.join("\n") : String(item.Resources || "—");
      return '<article class="driver-row"><div><strong>' + tr("threatId") + ': ' +
        htmlEscape(String(item.ThreatID ?? "—")) + '</strong><small>' + tr("detectionTime") + ': ' +
        htmlEscape(String(item.InitialDetectionTime || "—")) + '</small><small>' +
        tr("detectionResources") + ': ' + htmlEscape(resources) + '</small></div><span class="read-tag">' +
        (item.ActionSuccess ? tr("detectionAction") : tr("statusUnknown")) + '</span></article>';
    }).join("");
  } catch (error) {
    host.textContent = tr("historyUnavailable") + " " + String(error);
  }
}
async function startQuickScan() {
  if (!window.confirm(tr("confirmScan"))) return;
  const host = document.querySelector<HTMLElement>("#security-result");
  if (host) host.textContent = tr("running");
  try {
    const result = await invoke<any>("run_defender_quick_scan", { confirmed: true });
    if (host) host.textContent = String(result?.message || tr("result"));
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}
async function startCustomScan() {
  const path = document.querySelector<HTMLInputElement>("#scan-path")?.value.trim();
  if (!path) {
    window.alert(tr("pathPlaceholder"));
    return;
  }
  if (!window.confirm(tr("confirmScan"))) return;
  const host = document.querySelector<HTMLElement>("#security-result");
  if (host) host.textContent = tr("running");
  try {
    const result = await invoke<any>("run_defender_custom_scan", { path, confirmed: true });
    if (host) host.textContent = String(result?.message || tr("result"));
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}
async function loadCleanup() {
  const host = document.querySelector<HTMLElement>("#cleanup-list");
  if (!host) return;
  host.innerHTML = '<div class="glass panel">' + tr("loading") + '</div>';
  try {
    const rows = await invoke<Array<any>>("get_cleanup_preview");
    host.innerHTML = rows.map((row) =>
      '<article class="glass cleanup-card"><div class="cleanup-heading"><strong>' + htmlEscape(row.label) +
      '</strong><span>' + (row.exists ? tr("active") : tr("cleanupUnavailable")) + '</span></div><small>' +
      htmlEscape(row.path) + '</small><div class="cleanup-metrics"><b>' + bytes(row.bytes) +
      '</b><span>' + htmlEscape(String(row.files)) + ' ' + tr("files") + '</span></div><button class="secondary" data-clean="' +
      htmlEscape(row.id) + '" ' + (row.exists ? "" : "disabled") + '>' + tr("cleanNow") + '</button></article>'
    ).join("");
    host.querySelectorAll<HTMLButtonElement>("[data-clean]").forEach((button) => {
      button.addEventListener("click", () => void cleanTarget(button.dataset.clean || ""));
    });
  } catch (error) {
    host.textContent = String(error);
  }
}
async function cleanTarget(targetId: string) {
  if (!window.confirm(tr("confirmClean"))) return;
  const resultHost = document.querySelector<HTMLElement>("#cleanup-result");
  if (resultHost) resultHost.textContent = tr("running");
  try {
    const result = await invoke<any>("clean_temp_files", { targetId, confirmed: true });
    if (resultHost) resultHost.textContent =
      tr("cleanupResult") + ": " + String(result.deletedFiles) +
      " deleted, " + String(result.skippedRecentFiles) + " recent files skipped, " +
      String(result.failedFiles) + " could not be removed.";
    await loadCleanup();
  } catch (error) {
    if (resultHost) resultHost.textContent = String(error);
  }
}

async function loadDriverUpdates() {
  const host = document.querySelector<HTMLElement>("#driver-updates");
  if (!host) return;
  host.textContent = tr("running");
  try {
    const result = await invoke<any>("get_available_driver_updates");
    const updates = Array.isArray(result?.updates) ? result.updates : [];
    if (!updates.length) {
      host.textContent = tr("noDriverUpdates");
      return;
    }
    host.innerHTML = updates.map((item: any) =>
      '<article class="driver-row"><div><strong>' + htmlEscape(String(item.title || "Windows driver update")) +
      '</strong><small>' + htmlEscape([item.manufacturer, item.model, item.driverClass].filter(Boolean).join(" • ")) +
      '</small><small>' + htmlEscape(String(item.provider || "")) + '</small></div>' +
      '<div><span>' + htmlEscape(String(item.driverDate || "")) + '</span><small>' +
      htmlEscape(String(item.maxDownloadBytes ? bytes(item.maxDownloadBytes) : "")) + '</small></div>' +
      '<button class="secondary" data-install-driver="' + htmlEscape(String(item.updateId || "")) +
      '" data-revision="' + htmlEscape(String(item.revision ?? 0)) + '">' + tr("installDriver") + '</button></article>'
    ).join("");
    host.querySelectorAll<HTMLButtonElement>("[data-install-driver]").forEach((button) => {
      button.addEventListener("click", () => {
        void installDriverUpdate(button.dataset.installDriver || "", Number(button.dataset.revision || "0"));
      });
    });
  } catch (error) {
    host.textContent = String(error);
  }
}

async function installDriverUpdate(updateId: string, revision: number) {
  if (!updateId || !Number.isInteger(revision) || revision < 0) return;
  if (!window.confirm(tr("confirmInstallDriver"))) return;
  const host = document.querySelector<HTMLElement>("#driver-update-result");
  if (host) host.textContent = tr("running");
  try {
    const result = await invoke<any>("install_driver_update", {
      updateId, revision, confirmed: true
    });
    if (host) {
      host.textContent = result?.success
        ? (String(result?.title || tr("installDriver")) + " — " + (result?.rebootRequired ? tr("rebootRequired") : tr("updated")))
        : String(result?.message || tr("failed"));
    }
    await loadDrivers();
    await loadDriverUpdates();
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}


async function loadVendorDriverTools() {
  const host = document.querySelector<HTMLElement>("#vendor-driver-tools");
  if (!host) return;
  host.textContent = tr("loading");
  try {
    const system = await invoke<Snapshot>("get_system_snapshot");
    const names = Array.isArray(system?.gpu) ? system.gpu : [String(system?.gpu || "")];
    const devices = names.map((value) => value.toLowerCase());
    const vendors: Array<{ id: string; label: string }> = [];
    if (devices.some((name) => name.includes("amd") || name.includes("radeon"))) {
      const isRx5700 = devices.some((name) => name.includes("rx 5700 xt") || name.includes("5700 xt"));
      vendors.push({ id: isRx5700 ? "amd-rx5700xt" : "amd", label: tr("amdSupport") });
    }
    if (devices.some((name) => name.includes("nvidia") || name.includes("geforce") || name.includes("quadro"))) {
      vendors.push({ id: "nvidia", label: tr("nvidiaSupport") });
    }
    if (devices.some((name) => name.includes("intel") || name.includes("arc"))) {
      vendors.push({ id: "intel", label: tr("intelSupport") });
    }
    if (!vendors.length) {
      host.textContent = tr("noVendorGpu");
      return;
    }
    host.innerHTML = vendors.map((vendor) =>
      '<button class="secondary" data-driver-vendor="' + htmlEscape(vendor.id) + '">' +
      htmlEscape(vendor.label) + ' ↗</button>'
    ).join("");
    host.querySelectorAll<HTMLButtonElement>("[data-driver-vendor]").forEach((button) => {
      button.addEventListener("click", () => void openVendorDriverPage(button.dataset.driverVendor || ""));
    });
  } catch (error) {
    host.textContent = String(error);
  }
}
async function openVendorDriverPage(vendor: string) {
  try {
    const result = await invoke<any>("open_official_driver_page", { vendor });
    const host = document.querySelector<HTMLElement>("#vendor-driver-tools");
    if (host && !result?.success) host.textContent = tr("failed");
  } catch (error) {
    const host = document.querySelector<HTMLElement>("#vendor-driver-tools");
    if (host) host.textContent = String(error);
  }
}

async function loadDrivers() {
  const host = document.querySelector<HTMLElement>("#driver-list");
  if (!host) return;
  host.textContent = tr("loading");
  try {
    const result = await invoke<any>("get_driver_inventory");
    const rows = Array.isArray(result) ? result : result ? [result] : [];
    host.innerHTML = rows.length ? rows.map((item) =>
      '<article class="driver-row"><div><strong>' + htmlEscape(item.DeviceName || "Unknown device") +
      '</strong><small>' + htmlEscape(item.Manufacturer || "") + '</small></div><div><span>' +
      tr("driverVersion") + ': ' + htmlEscape(item.DriverVersion || "—") + '</span><small>' +
      htmlEscape(item.DriverDate || "") + '</small></div><em>' + tr("readOnly") + '</em></article>'
    ).join("") : tr("noItems");
  } catch (error) {
    host.textContent = String(error);
  }
}
async function loadAppUpdates() {
  const host = document.querySelector<HTMLElement>("#app-update-output");
  const list = document.querySelector<HTMLElement>("#app-update-list");
  if (host) host.textContent = tr("loading");
  if (list) list.textContent = tr("loading");
  try {
    const result = await invoke<any>("get_app_updates");
    if (host) host.textContent = String(result?.output || tr("noItems"));
    if (!list) return;
    const updates = Array.isArray(result?.updates) ? result.updates : [];
    if (!updates.length) {
      list.textContent = tr("noAppUpdates");
      return;
    }
    list.innerHTML = updates.map((item: any) =>
      '<article class="driver-row"><div><strong>' + htmlEscape(String(item.name || item.id)) +
      '</strong><small>' + htmlEscape(String(item.id || "")) + ' · ' + htmlEscape(String(item.source || "")) +
      '</small></div><div><span>' + tr("currentVersion") + ': ' + htmlEscape(String(item.currentVersion || "—")) +
      '</span><small>' + tr("availableVersion") + ': ' + htmlEscape(String(item.availableVersion || "—")) +
      '</small></div><button class="secondary" data-upgrade-package="' + htmlEscape(String(item.id || "")) +
      '">' + tr("installUpdate") + '</button></article>'
    ).join("");
    list.querySelectorAll<HTMLButtonElement>("[data-upgrade-package]").forEach((button) => {
      button.addEventListener("click", () => void upgradeApp(button.dataset.upgradePackage || ""));
    });
  } catch (error) {
    if (host) host.textContent = String(error);
    if (list) list.textContent = String(error);
  }
}
async function upgradeSelectedApp() {
  const packageId = document.querySelector<HTMLInputElement>("#package-id")?.value.trim() || "";
  if (!packageId) {
    window.alert(tr("packageId"));
    return;
  }
  await upgradeApp(packageId);
}
async function upgradeApp(packageId: string) {
  if (!packageId) return;
  if (!window.confirm(tr("confirmUpdate"))) return;
  const host = document.querySelector<HTMLElement>("#upgrade-result");
  if (host) host.textContent = tr("running");
  try {
    const result = await invoke<any>("upgrade_app", { packageId, confirmed: true });
    if (host) host.textContent = String(result?.output || result?.success);
    await loadAppUpdates();
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}
async function inspectGame() {
  const path = document.querySelector<HTMLInputElement>("#game-folder")?.value.trim() || "";
  if (!path) {
    window.alert(tr("folderPlaceholder"));
    return;
  }
  const host = document.querySelector<HTMLElement>("#game-results");
  if (host) host.textContent = tr("running");
  try {
    const result = await invoke<any>("inspect_game_folder", { path });
    if (!host) return;
    const matches = Array.isArray(result.matches) ? result.matches : [];
    host.innerHTML = '<div class="section-title"><h3>' + tr("upscalersFound") + '</h3><span>' +
      htmlEscape(String(matches.length)) + '</span></div><p>' + tr("inspected") + ': ' +
      htmlEscape(String(result.filesInspected)) + '</p>' +
      (matches.length ? matches.map((item: any) =>
        '<article class="driver-row"><div><strong>' + htmlEscape(item.name) +
        '</strong><small>' + htmlEscape(item.category) + '</small></div><span>' +
        bytes(item.sizeBytes) + '</span></article>'
      ).join("") : '<p>' + tr("noUpscalers") + '</p>') +
      '<small>' + tr("readOnlyNote") + '</small>';
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}



async function loadPowerPlan() {
  const host = document.querySelector<HTMLElement>("#power-plan-status");
  if (host) host.textContent = tr("loading");
  try {
    const status = await invoke<any>("get_power_plan_status");
    if (host) {
      host.innerHTML = '<div class="status-pair"><span>' + tr("activePowerPlan") +
        '</span><strong>' + htmlEscape(String(status.activeText || "—")) +
        '</strong></div><div class="status-pair"><span>Restore point</span><strong>' +
        (status.backupAvailable ? tr("active") : tr("inactive")) + '</strong></div>';
    }
    const select = document.querySelector<HTMLSelectElement>("#power-plan-select");
    if (select && status.activeGuid) {
      const current = status.activeGuid.toLowerCase();
      const option = Array.from(select.options).find((item) => item.value.toLowerCase() === current);
      if (option) select.value = option.value;
    }
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}
async function applyPowerPlan() {
  const schemeId = document.querySelector<HTMLSelectElement>("#power-plan-select")?.value || "";
  if (!schemeId || !window.confirm(tr("confirmPowerPlan"))) return;
  const host = document.querySelector<HTMLElement>("#power-plan-result");
  if (host) host.textContent = tr("running");
  try {
    const result = await invoke<any>("set_power_plan", { schemeId, confirmed: true });
    if (host) host.textContent = String(result?.message || tr("result"));
    await loadPowerPlan();
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}
async function restorePowerPlan() {
  if (!window.confirm(tr("confirmRestorePowerPlan"))) return;
  const host = document.querySelector<HTMLElement>("#power-plan-result");
  if (host) host.textContent = tr("running");
  try {
    const result = await invoke<any>("restore_power_plan", { confirmed: true });
    if (host) host.textContent = String(result?.message || tr("result"));
    await loadPowerPlan();
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}

async function loadGameMode() {
  const host = document.querySelector<HTMLElement>("#game-mode-status");
  if (host) host.textContent = tr("loading");
  try {
    const status = await invoke<any>("get_game_mode_status");
    if (host) {
      host.innerHTML = '<div class="status-pair"><span>' + tr("gameModeStatus") +
        '</span><strong>' + (status.enabled ? tr("active") : tr("inactive")) +
        '</strong></div><div class="status-pair"><span>Saved undo point</span><strong>' +
        (status.backupAvailable ? tr("active") : tr("inactive")) + '</strong></div>';
    }
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}
async function enableGameMode() {
  if (!window.confirm(tr("confirmEnableGameMode"))) return;
  const host = document.querySelector<HTMLElement>("#game-mode-result");
  if (host) host.textContent = tr("running");
  try {
    const result = await invoke<any>("enable_game_mode", { confirmed: true });
    if (host) host.textContent = String(result?.message || tr("result"));
    await loadGameMode();
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}
async function restoreGameMode() {
  if (!window.confirm(tr("confirmRestoreGameMode"))) return;
  const host = document.querySelector<HTMLElement>("#game-mode-result");
  if (host) host.textContent = tr("running");
  try {
    const result = await invoke<any>("restore_game_mode", { confirmed: true });
    if (host) host.textContent = String(result?.message || tr("result"));
    await loadGameMode();
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}


async function chooseScanPath(directory: boolean) {
  try {
    const selected = await open({ multiple: false, directory });
    if (typeof selected === "string") {
      const field = document.querySelector<HTMLInputElement>("#scan-path");
      if (field) field.value = selected;
    }
  } catch (error) {
    window.alert(String(error));
  }
}
async function chooseGameFolder() {
  try {
    const selected = await open({ multiple: false, directory: true });
    if (typeof selected === "string") {
      const field = document.querySelector<HTMLInputElement>("#game-folder");
      if (field) field.value = selected;
    }
  } catch (error) {
    window.alert(String(error));
  }
}


async function loadWindowsAppearance() {
  const host = document.querySelector<HTMLElement>("#windows-appearance-status");
  if (host) host.textContent = tr("loading");
  try {
    const status = await invoke<any>("get_windows_appearance_status");
    if (host) {
      host.innerHTML = '<div class="status-pair"><span>' + tr("darkMode") + '</span><strong>' +
        (status.darkMode === null ? tr("statusUnknown") : status.darkMode ? tr("active") : tr("inactive")) +
        '</strong></div><div class="status-pair"><span>' + tr("transparency") + '</span><strong>' +
        (status.transparency === null ? tr("statusUnknown") : status.transparency ? tr("active") : tr("inactive")) +
        '</strong></div><div class="status-pair"><span>Saved undo point</span><strong>' +
        (status.backupAvailable ? tr("active") : tr("inactive")) + '</strong></div>';
    }
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}
async function applyWindowsAppearance() {
  if (!window.confirm(tr("confirmAppearance"))) return;
  const host = document.querySelector<HTMLElement>("#windows-appearance-result");
  if (host) host.textContent = tr("running");
  try {
    const result = await invoke<any>("apply_windows_appearance", {
      darkMode: true, transparency: true, confirmed: true
    });
    if (host) host.textContent = String(result?.message || tr("result"));
    await loadWindowsAppearance();
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}
async function restoreWindowsAppearance() {
  if (!window.confirm(tr("confirmRestoreAppearance"))) return;
  const host = document.querySelector<HTMLElement>("#windows-appearance-result");
  if (host) host.textContent = tr("running");
  try {
    const result = await invoke<any>("restore_windows_appearance", { confirmed: true });
    if (host) host.textContent = String(result?.message || tr("result"));
    await loadWindowsAppearance();
  } catch (error) {
    if (host) host.textContent = String(error);
  }
}
