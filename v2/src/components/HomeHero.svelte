<script lang="ts">
  type Language = "en" | "fa";

  let { lang = "en" }: { lang: Language } = $props();

  const copy = $derived(
    lang === "fa"
      ? {
          eyebrow: "WIN + FLOW  /  CONTROL CENTER",
          title: "ویندوز، مرتب‌تر؛ بدون شلوغ‌کاری",
          body: "وضعیت سیستم را یک‌جا ببین، تغییرات را با خیال راحت مدیریت کن و هر وقت لازم شد به حالت قبل برگرد.",
          refresh: "به‌روزرسانی گزارش",
          safe: "تغییرات قابل‌بازگشت",
          local: "پردازش محلی",
          themes: "۶ تم، از جمله فانتزی"
        }
      : {
          eyebrow: "WIN + FLOW  /  CONTROL CENTER",
          title: "A calmer, cleaner Windows.",
          body: "Your system at a glance. Make careful changes, keep the original settings safe, and restore them whenever you need.",
          refresh: "Refresh system report",
          safe: "Undo-first changes",
          local: "Local-first",
          themes: "Six themes, including Fantasy"
        }
  );
</script>

<section class="home-hero" dir={lang === "fa" ? "rtl" : "ltr"} aria-label="WinGlass overview">
  <img class="hero-photo" src="/images/mountain-lake.webp" alt="" fetchpriority="high" />
  <div class="hero-shade"></div>
  <div class="hero-copy">
    <span class="hero-eyebrow"><i></i>{copy.eyebrow}</span>
    <h2>{copy.title}</h2>
    <p>{copy.body}</p>
    <div class="hero-badges">
      <span><b>✓</b>{copy.safe}</span>
      <span><b>⌂</b>{copy.local}</span>
      <span><b>✧</b>{copy.themes}</span>
    </div>
    <button class="hero-refresh" id="refresh" type="button">
      <span class="refresh-icon">↻</span>
      {copy.refresh}
    </button>
  </div>
  <div class="hero-signature" aria-hidden="true">
    <span class="signature-mark">W</span>
    <span>WinGlass <b>2.0</b></span>
  </div>
</section>
<style>
  .home-hero {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    display: flex;
    align-items: center;
    min-height: 260px;
    margin: 0 0 28px;
    padding: clamp(24px, 3.2vw, 42px);
    border: 1px solid rgba(220, 244, 238, .16);
    border-radius: 26px;
    background: #101b1b;
    box-shadow: 0 16px 38px rgba(0,0,0,.2);
  }
  .hero-photo, .hero-shade {
    position: absolute;
    z-index: -1;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .hero-photo {
    object-fit: cover;
    object-position: center 51%;
    opacity: .8;
  }
  .hero-shade {
    background:
      linear-gradient(90deg, rgba(5,14,16,.97) 0%, rgba(5,14,16,.82) 37%, rgba(5,14,16,.32) 76%, rgba(5,14,16,.2) 100%),
      linear-gradient(0deg, rgba(5,14,16,.58), transparent 68%);
  }
  [dir="rtl"] .hero-shade {
    background:
      linear-gradient(270deg, rgba(5,14,16,.97) 0%, rgba(5,14,16,.82) 37%, rgba(5,14,16,.32) 76%, rgba(5,14,16,.2) 100%),
      linear-gradient(0deg, rgba(5,14,16,.58), transparent 68%);
  }
  .hero-copy { max-width: 700px; position: relative; z-index: 1; }
  .hero-eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    color: #a6e6c9;
    font: 800 10px/1.3 "Segoe UI", Tahoma, sans-serif;
    letter-spacing: .14em;
  }
  .hero-eyebrow i {
    width: 7px; height: 7px; border-radius: 50%;
    background: #81e2b2;
    box-shadow: 0 0 14px rgba(129,226,178,.45);
  }
  .hero-copy h2 {
    margin: 15px 0 9px;
    color: #f4fbf8;
    font-size: clamp(25px, 3vw, 36px);
    line-height: 1.24;
    letter-spacing: -.035em;
    font-weight: 750;
  }
  .hero-copy p {
    max-width: 590px;
    margin: 0;
    color: rgba(235,246,241,.78);
    font-size: 13px;
    line-height: 1.85;
  }
  .hero-badges { display:flex; flex-wrap:wrap; gap:8px; margin-top:17px; }
  .hero-badges span {
    display:inline-flex; align-items:center; gap:7px;
    padding:7px 10px;
    border:1px solid rgba(225,245,236,.18);
    border-radius:30px;
    background:rgba(5,17,17,.42);
    color:rgba(240,249,245,.9);
    font-size:10px;
  }
  .hero-badges b { color:#9ce7bc; font-size:12px; }
  .hero-refresh {
    display:inline-flex; align-items:center; gap:9px;
    min-height:39px; margin-top:20px; padding:0 15px;
    border:1px solid rgba(191,245,213,.38);
    border-radius:12px;
    background:linear-gradient(135deg,#a1e5bd,#63be91);
    color:#0a1a13;
    font:700 11px "Segoe UI", Tahoma, sans-serif;
    cursor:pointer;
    transition:background .16s ease, transform .16s ease;
  }
  .hero-refresh:hover { transform:translateY(-1px); background:#b8f0cd; }
  .hero-refresh:focus-visible { outline:2px solid #fff; outline-offset:3px; }
  .refresh-icon { font-size:17px; line-height:1; }
  .hero-signature {
    position:absolute; inset-inline-end:25px; bottom:22px;
    display:flex; align-items:center; gap:9px;
    color:rgba(245,255,249,.78);
    font-size:11px; letter-spacing:.06em;
    text-shadow:0 2px 14px rgba(0,0,0,.35);
  }
  .hero-signature b { color:#9be2b8; }
  .signature-mark {
    width:28px; height:28px; display:grid; place-items:center;
    border:1px solid rgba(196,245,216,.45); border-radius:9px;
    background:rgba(6,24,17,.5); color:#a5e8c1; font-weight:900;
  }
  @media (max-width: 640px) {
    .home-hero { min-height:300px; padding:23px 20px; border-radius:20px; }
    .hero-photo { object-position:62% center; }
    .hero-shade { background:linear-gradient(90deg,rgba(5,14,16,.94),rgba(5,14,16,.58)),linear-gradient(0deg,rgba(5,14,16,.65),transparent); }
    [dir="rtl"] .hero-shade { background:linear-gradient(270deg,rgba(5,14,16,.94),rgba(5,14,16,.58)),linear-gradient(0deg,rgba(5,14,16,.65),transparent); }
    .hero-signature { display:none; }
  }
  @media (prefers-reduced-motion: reduce) {
    .hero-refresh { transition:none; }
  }
</style>
