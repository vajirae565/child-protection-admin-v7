"use strict";

const I18N = {
  si: {
    subtitle: "ඇඩ්මින් පාලන පුවරුව • Admin Control Center",
    sign_in: "🔐 ඇතුළු වන්න (Sign In)",
    forgot_pw: "මුරපදය අමතකද?",
    nav_parents: "දෙමාපියන් සහ අනුමැති",
    nav_requests: "ඉවත් කිරීමේ ඉල්ලීම්",
    nav_config: "බැංකු සහ දැනුම්දීම්",
    nav_security: "ආරක්ෂාව සහ මෙවලම්",
    sign_out: "ඉවත් වන්න",
    refresh: "↻ අලුත් කරන්න",
    kpi_total: "මුළු දෙමාපියන්",
    kpi_pending: "අනුමැතිය අපේක්ෂිත",
    kpi_active: "සක්‍රිය",
    kpi_inactive: "කල් ඉකුත් / නැවතූ",
    filter_all: "සියල්ල",
    filter_pending: "Pending",
    filter_active: "Active",
    filter_expired: "Expired",
    filter_paused: "Paused/Blocked",
    add_parent: "＋ දෙමාපියෙකු එක් කරන්න",
    select_parent_title: "දෙමාපිය ගිණුමක් තෝරන්න",
    select_parent_desc: "අනුමැතිය, කාලය, දරුවන්ගේ සීමාව, Kill-Switches සහ Chat මෙතනින් පාලනය කරන්න.",
    scan_now: "දැන් පරීක්ෂා කරන්න",
    save_config: "💾 සුරකින්න සහ ඇප් වෙත යවන්න",
    bank_heading: "💳 බැංකු විස්තර සහ දැනුම්දීම්",
    preview_heading: "📱 Parent App හි පෙනෙන ආකාරය",
    change_pw_heading: "🔐 Admin මුරපදය වෙනස් කරන්න",
    update_pw: "මුරපදය යාවත්කාලීන කරන්න",
    session_quota: "⚡ Session දත්ත",
  },
  ta: {
    subtitle: "நிர்வாக கட்டுப்பாட்டு மையம் • Admin Control Center",
    sign_in: "🔐 உள்நுழை (Sign In)",
    forgot_pw: "கடவுச்சொல் மறந்ததா?",
    nav_parents: "பெற்றோர் & அனுமதிகள்",
    nav_requests: "நீக்கக் கோரிக்கைகள்",
    nav_config: "வங்கி & அறிவிப்புகள்",
    nav_security: "பாதுகாப்பு & கருவிகள்",
    sign_out: "வெளியேறு",
    refresh: "↻ புதுப்பி",
    kpi_total: "மொத்த பெற்றோர்",
    kpi_pending: "அனுமதி காத்திருப்பு",
    kpi_active: "செயலில்",
    kpi_inactive: "காலாவதி / நிறுத்தம்",
    filter_all: "அனைத்தும்",
    filter_pending: "Pending",
    filter_active: "Active",
    filter_expired: "Expired",
    filter_paused: "Paused/Blocked",
    add_parent: "＋ பெற்றோரைச் சேர்",
    select_parent_title: "பெற்றோர் கணக்கைத் தேர்ந்தெடுக்கவும்",
    select_parent_desc: "அனுமதி, காலம், குழந்தை வரம்பு, Kill-Switches மற்றும் Chat ஐ இங்கிருந்து நிர்வகிக்கவும்.",
    scan_now: "இப்போது தேடு",
    save_config: "💾 சேமி & செயலிகளுக்கு அனுப்பு",
    bank_heading: "💳 வங்கி விவரங்கள் & அறிவிப்புகள்",
    preview_heading: "📱 Parent App முன்னோட்டம்",
    change_pw_heading: "🔐 Admin கடவுச்சொல் மாற்றம்",
    update_pw: "கடவுச்சொல்லைப் புதுப்பி",
    session_quota: "⚡ Session தரவு",
  },
  en: {
    subtitle: "Admin Pro Control Center",
    sign_in: "🔐 Sign In to Admin Panel",
    forgot_pw: "Forgot password?",
    nav_parents: "Parents & Approvals",
    nav_requests: "Removal Requests",
    nav_config: "Bank & Notices",
    nav_security: "Admin Security & Tools",
    sign_out: "Sign Out",
    refresh: "↻ Refresh",
    kpi_total: "Total Parents",
    kpi_pending: "Pending Approval",
    kpi_active: "Active",
    kpi_inactive: "Expired / Paused",
    filter_all: "All",
    filter_pending: "Pending",
    filter_active: "Active",
    filter_expired: "Expired",
    filter_paused: "Paused/Blocked",
    add_parent: "＋ Add Parent",
    select_parent_title: "Select a Parent Account",
    select_parent_desc: "Approve, set expiry & child limits, toggle Feature Kill-Switches, inspect devices, or chat directly.",
    scan_now: "Scan Now",
    save_config: "💾 Save & Push Live to Apps",
    bank_heading: "💳 Bank Details & Global Notice",
    preview_heading: "📱 Live Parent App Preview",
    change_pw_heading: "🔐 Change Admin Password",
    update_pw: "Update Password",
    session_quota: "⚡ Session Quota",
  },
};

let currentLang = localStorage.getItem("fg_admin_lang") || "si";

function applyAdminLang(lang) {
  currentLang = I18N[lang] ? lang : "en";
  localStorage.setItem("fg_admin_lang", currentLang);
  const dict = I18N[currentLang];
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    if (dict[key]) el.textContent = dict[key];
  });
  document.querySelectorAll(".lang-chip").forEach((b) => {
    b.classList.toggle("active", b.dataset.lang === currentLang);
  });
  const activeNav = document.querySelector(".nav-item.active [data-i18n]");
  if (activeNav && document.getElementById("page-title")) {
    document.getElementById("page-title").textContent = activeNav.textContent;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".lang-chip").forEach((b) => {
    b.addEventListener("click", () => applyAdminLang(b.dataset.lang));
  });
  applyAdminLang(currentLang);
});
