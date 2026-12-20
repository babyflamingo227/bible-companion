/* The Bible Companion — app logic. Gwynn LLC. Always free, no account, data stays on device.
   localStorage keys (kept compatible with earlier versions):
     favs   [{r,t}]            saved verses
     notes  [{d,t}]            journal entries
     prog   {journeyKey:[dayIndex]}  journey progress (anx, grf, hop, pic)
     ch:<bibleId|kjv|web>:<USFM>.<chapter>  {text,copy,verses?} cached chapters (YouVersion entries from the earlier site still load)
     theme  "system"|"light"|"dark"
     remind {on,time}         daily reminder (native app only)
     lastch {b,c}             last chapter read
     hl     {"<USFM>.<chapter>:<verse>": {c,n,r,t,tr,d}}  verse highlights and notes (c = "sage"|"gold"|"sky"|"", n = note)
     lang   "en"|"es"|"pt"|"ru"|"fr"  interface language (js/i18n.js; v12)
     trl    "loc"|"kjv"|"web"  Bible version while a language other than English is on
     ch:<valera|almeida|synodal|ls1910>:<USFM>.<chapter>  chapters in that language from api.getbible.net
     dl     {kjv,web: {n,at}}  offline download progress (n = books saved, of 66). The books themselves live in the
            "bc-bible-v1" Cache Storage as /bible/<tr>/<USFM>.json, never in localStorage.
*/
"use strict";

/* YouVersion settings. Leave APP_KEY empty: the key belongs on the server as the env var YOUVERSION_APP_KEY,
   used by /api/yv (Vercel) and /functions/api/yv.js (Cloudflare Pages). Without it, chapters load from the
   public-domain KJV or WEB through bible-api.com. */
var CFG = {
  APP_KEY: "",
  BIBLE_ID: 111,
  PROXY: "/api/yv",
  ATTRIBUTION: "Scripture text provided via YouVersion. See the translation's copyright notice on Bible.com."
};

var ALL = []; for (var k_ in E) E[k_].v.forEach(function (x) { ALL.push(x); });
var TABS = ["home", "sleep", "pray", "bible", "study", "more"];

/* ---------- helpers ---------- */
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function ld(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
function sv(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast("Could not save on this device."); return false; } }
var toastT;
function toast(m) { var t = $("#toast"); t.textContent = _t(m); t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("on"); }, 2000); }
function cap() { return window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? window.Capacitor : null; }
function haptic() { try { var c = cap(); if (c && c.Plugins.Haptics) c.Plugins.Haptics.impact({ style: "LIGHT" }); } catch (e) {} }

var now = new Date(), HR = now.getHours();
var DN = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 0)) / 864e5);
/* Daily devotional: DEV365 (www/js/devotionals.js) indexed by day of year on a non-leap calendar.
   In leap years Feb 29 reuses Feb 28 and later days shift back one, so Dec 25 is always index 358. */
function doy365(d) {
  var y = d.getFullYear(), n = Math.round((Date.UTC(y, d.getMonth(), d.getDate()) - Date.UTC(y, 0, 1)) / 864e5);
  var leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  if (leap && n >= 59) n = n === 59 ? 58 : n - 1;
  return n;
}
function devFor(d) {
  /* v12: a per-language devotional file (js/devotionals.<lang>.js, see js/i18n.js) is used when present. */
  var DL_ = DEV365_I18N[I18N.lang]; if (DL_ && DL_.length === 365) return DL_[doy365(d)];
  if (typeof DEV365 !== "undefined" && DEV365 && DEV365.length === 365) return DEV365[doy365(d)];
  var dn = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5);
  return DEV[dn % DEV.length];
}
var TODAY = devFor(now);
var VOTD = ALL[(DN * 5) % ALL.length];

/* Tab bar icons: thin rounded line (.o) and filled (.f) variants, 24 px grid, 1.6 stroke */
var TI = {
  home: '<path class="o" d="M4.2 10.4 12 4.1l7.8 6.3V19a1.6 1.6 0 0 1-1.6 1.6h-3.4v-5a1 1 0 0 0-1-1h-3.6a1 1 0 0 0-1 1v5H5.8A1.6 1.6 0 0 1 4.2 19Z"/>' +
        '<path class="f" fill="currentColor" d="M4.2 10.4 12 4.1l7.8 6.3V19a1.6 1.6 0 0 1-1.6 1.6h-3.4v-5a1 1 0 0 0-1-1h-3.6a1 1 0 0 0-1 1v5H5.8A1.6 1.6 0 0 1 4.2 19Z"/>',
  sleep: '<g class="o"><path d="M19.6 14.6A7.9 7.9 0 0 1 9.4 4.4a8 8 0 1 0 10.2 10.2Z"/><path d="M16.5 3.6v3M15 5.1h3"/></g>' +
         '<g class="f"><path fill="currentColor" d="M19.6 14.6A7.9 7.9 0 0 1 9.4 4.4a8 8 0 1 0 10.2 10.2Z"/><path d="M16.5 3.6v3M15 5.1h3"/></g>',
  pray: '<g class="o"><path d="M12 3c-1.8 1.6-2.8 4.3-2.8 7.2v3.3L12 15.8l2.8-2.3v-3.3c0-2.9-1-5.6-2.8-7.2Z"/><path d="M12 3v12.8"/><path d="M9.2 12.3 6.8 14.6a2 2 0 0 0-.4 2.3L8 20.5M14.8 12.3l2.4 2.3a2 2 0 0 1 .4 2.3L16 20.5"/></g>' +
        '<g class="f"><path fill="currentColor" d="M11.3 3.7C9.9 5.4 9.2 7.7 9.2 10.2v3.3l2.1 1.7Z"/><path fill="currentColor" d="M12.7 3.7c1.4 1.7 2.1 4 2.1 6.5v3.3l-2.1 1.7Z"/><path d="M9.2 12.3 6.8 14.6a2 2 0 0 0-.4 2.3L8 20.5M14.8 12.3l2.4 2.3a2 2 0 0 1 .4 2.3L16 20.5"/></g>',
  bible: '<g class="o"><path d="M12 6.6C10.2 5.3 7.6 4.6 4.6 4.6a1 1 0 0 0-1 1v11.6a1 1 0 0 0 1 1c3 0 5.6.7 7.4 2 1.8-1.3 4.4-2 7.4-2a1 1 0 0 0 1-1V5.6a1 1 0 0 0-1-1c-3 0-5.6.7-7.4 2Z"/><path d="M12 6.6v13.6"/></g>' +
         '<g class="f" fill="currentColor"><path d="M11.2 6.1C9.4 5.1 7.1 4.6 4.6 4.6a1 1 0 0 0-1 1v11.6a1 1 0 0 0 1 1c2.5 0 4.8.5 6.6 1.5Z"/><path d="M12.8 6.1c1.8-1 4.1-1.5 6.6-1.5a1 1 0 0 1 1 1v11.6a1 1 0 0 1-1 1c-2.5 0-4.8.5-6.6 1.5Z"/></g>',
  study: '<g class="o"><circle cx="10.4" cy="10.4" r="6.2"/><path d="M15 15l5 5"/><path d="M10.4 7.3v6.2M7.3 10.4h6.2" stroke-width="1.3"/></g>' +
         '<g class="f"><mask id="tstudy"><rect width="24" height="24" fill="#fff"/><path d="M10.4 7.3v6.2M7.3 10.4h6.2" stroke="#000" stroke-width="1.6" stroke-linecap="round"/></mask><circle cx="10.4" cy="10.4" r="7" fill="currentColor" stroke="none" mask="url(#tstudy)"/><path d="M15.2 15.2l4.8 4.8" stroke-width="2.6"/></g>',
  more: '<g class="o"><circle cx="12" cy="12" r="8.4"/><circle cx="8.2" cy="12" r=".9" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r=".9" fill="currentColor" stroke="none"/><circle cx="15.8" cy="12" r=".9" fill="currentColor" stroke="none"/></g>' +
        '<g class="f"><mask id="tmore"><rect width="24" height="24" fill="#fff"/><circle cx="8.2" cy="12" r="1.15"/><circle cx="12" cy="12" r="1.15"/><circle cx="15.8" cy="12" r="1.15"/></mask><circle cx="12" cy="12" r="9.2" fill="currentColor" stroke="none" mask="url(#tmore)"/></g>'
};
function tic(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + TI[n] + '</svg>'; }

var I = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
  sleep: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>',
  pray: '<path d="M12 3c2.2 2.6 3.5 4.6 3.5 6.6A3.5 3.5 0 0 1 12 13a3.5 3.5 0 0 1-3.5-3.4C8.5 7.6 9.8 5.6 12 3Z"/><path d="M6 21h12"/><path d="M9 21v-5.5h6V21"/>',
  bible: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5Z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M12 7v6M9 10h6"/>',
  more: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20.5c1.2-3.6 4-5.5 7-5.5s5.8 1.9 7 5.5"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>',
  share: '<path d="M12 3v12"/><path d="m7.5 7.5 4.5-4.5 4.5 4.5"/><path d="M5 13v6.5h14V13"/>',
  play: '<path d="M8 5.5v13l11-6.5Z" fill="currentColor"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor"/>',
  listen: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="m13.5 6.5 4 4"/>',
  back: '<path d="M15 5 8 12l7 7"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1Z"/>',
  msg: '<path d="M4 5h16v11H9l-5 4Z"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  shield: '<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6Z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6 8.5 7 8.5-7"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  note: '<path d="M9 18.5V6l11-2.5v12.5"/><circle cx="6.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  spk: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  wave: '<path d="M3 12h1.5M6.5 8.5v7M10 5v14M13.5 8v8M17 10v4M20.5 12H21"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>',
  half: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17A8.5 8.5 0 0 0 12 3.5Z" fill="currentColor"/>',
  dl: '<path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/>',
  x: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
  sparkle: '<path d="M12 3.5 13.8 10 20.5 12l-6.7 2L12 20.5 10.2 14 3.5 12l6.7-2Z"/>'
};
function ic(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[n] + '</svg>'; }
function bg(img) { return 'style="background-image:url(\'' + img + '\')"'; }

/* verse actions */
function acts(r, t, light, lg) {
  var cls = light ? "btn light" : "mini", cls2 = light ? "btn clear" : "mini";
  return '<div class="row' + (light ? " mt" : "") + '">' +
    '<button class="' + cls + '" data-save="' + esc(r) + '" data-text="' + esc(t) + '">' + ic("heart") + 'Save</button>' +
    '<button class="' + cls2 + '" data-share="' + esc(r) + '" data-text="' + esc(t) + '">' + ic("share") + 'Share</button>' +
    '<button class="' + cls2 + '" data-say="' + esc(t + " " + r) + '" data-title="' + esc(r) + '"' + (lg && lg !== "en" ? ' data-lang="' + lg + '"' : '') + ' aria-pressed="false">' + ic("listen") + '<span>Listen</span></button></div>';
}
/* v12: small note on screens whose long-form text is still English in other languages. */
function enNote() { return I18N.lang === "en" ? "" : '<p class="i18n-note">Available in English for now</p>'; }
function enAttr() { return I18N.lang === "en" ? "" : ' lang="en"'; }
function vcard(v, ver) {
  /* v12: featured verses show in the chosen language when the pack has them (English KJV otherwise). */
  var x = ver ? [v[0], v[1], ver, false] : I18N.verse(v);
  return '<div class="card"><p class="vref">' + esc(x[0]) + ' (' + x[2] + ')</p><p class="verse"' + (x[3] ? "" : enAttr()) + '>\u201C' + esc(x[1]) + '\u201D</p>' + acts(x[0], x[1], false, x[3] ? I18N.lang : "") + '</div>';
}
function greetWord() { return HR < 5 ? "evening" : HR < 12 ? "morning" : HR < 18 ? "afternoon" : "evening"; }
function dateLine() { return now.toLocaleDateString(I18N.lang === "en" ? undefined : I18N.locale, { weekday: "long", month: "long", day: "numeric" }); }
function topbar() { return ""; }
function topbarOld() {
  return '<div class="top"><div class="brand"><img src="icons/icon-192.png" alt="" width="34" height="34"><span>The Bible Companion</span></div>' +
    '<button class="iconbtn" data-t="more" data-focus="help" aria-label="Get help now">' + ic("phone") + '</button></div>';
}
function jprog(k) { var p = ld("prog", {}); return (p[k] || []).filter(function (i) { return i < J[k].d.length; }); }

/* ---------- HOME ---------- */
function rHome() {
  var VX = I18N.verse(VOTD);
  var h = topbar() +
    '<p class="eyebrow">' + esc(dateLine()) + '</p><h1>Good <em>' + greetWord() + '</em></h1><p class="lead">You are not alone today. Take a quiet moment here.</p>' +
    '<div class="photo hero sun shine" style="margin-top:20px"><span class="ph" style="background-image:url(\'img/hero-sunrise.webp\')" aria-hidden="true"></span><div class="in">' +
    '<span class="tag">' + ic("sun").replace('aria-hidden="true"', 'aria-hidden="true" width="14" height="14"') + 'Verse of the day</span>' +
    '<blockquote' + (VX[3] ? "" : enAttr()) + '>\u201C' + esc(VX[1]) + '\u201D</blockquote><div class="ref">' + esc(VX[0]) + ' \u00B7 ' + VX[2] + '</div><span class="grow"></span>' + acts(VX[0], VX[1], true, VX[3] ? I18N.lang : "") + '</div></div>' +

    '<div class="sec"><h2>Today\u2019s <em>devotional</em></h2></div>' +
    '<article class="card devo"><div class="pic" ' + bg("img/bible-light.webp") + ' role="img" aria-label="An open Bible in morning light"></div><div class="body">' +
    '<p class="vref">One minute \u00B7 ' + esc(TODAY.r) + '</p>' + (DEV365_I18N[I18N.lang] ? "" : enNote()) + '<h3 style="margin-top:6px"' + (DEV365_I18N[I18N.lang] ? "" : enAttr()) + '>' + esc(TODAY.t) + '</h3>' +
    '<p class="verse">\u201C' + esc(TODAY.v) + '\u201D</p>' +
    '<p class="lbl">Reflection</p><p style="margin:0">' + esc(TODAY.x) + '</p>' +
    '<p class="lbl">Prayer</p><p class="enc" style="margin:4px 0 0">' + esc(TODAY.p) + '</p>' +
    '<p class="lbl">Ask yourself</p><p style="margin:0">' + esc(TODAY.q) + '</p>' +
    '<div class="row mt"><button class="mini" data-save="' + esc(TODAY.r) + '" data-text="' + esc(TODAY.v) + '">' + ic("heart") + 'Save</button>' +
    '<button class="mini" data-share="' + esc(TODAY.r) + '" data-text="' + esc(TODAY.v) + '">' + ic("share") + 'Share</button>' +
    '<button class="mini" data-say="' + esc(LINES.devo(TODAY)) + '" data-title="' + esc(TODAY.t) + '" aria-pressed="false">' + ic("listen") + '<span>Listen</span></button>' +
    '<button class="mini" data-t="more" data-focus="note">' + ic("pen") + 'Journal</button></div></div></article>' +

    '<div class="sec"><h2>How are you <em>feeling</em>?</h2></div>' +
    '<p class="small" style="margin-top:-6px">Choose a feeling, or write in your own words.</p>' +
    '<div class="chips" id="chips">' + Object.keys(E).map(function (n) { return '<button class="chip" data-mood="' + n + '" aria-pressed="false">' + n + '</button>'; }).join("") + '</div>' +
    '<label class="sr" for="feel">How are you feeling today?</label><textarea id="feel" placeholder="For example: I feel anxious and overwhelmed"></textarea>' +
    '<div class="row mt"><button class="btn" id="go">Find Scripture</button></div><div id="out" aria-live="polite"></div>' +

    '<div class="sec"><h2>Your <em>journeys</em></h2></div>' +
    '<div class="scroller" role="list">' + JORDER.map(function (k) {
      var j = J[k], n = jprog(k).length, L = j.d.length;
      return '<div role="listitem"><button class="photo jcard" data-j="' + k + '" ' + bg(j.img) + '><span class="in">' +
        '<span class="tag">' + L + ' days</span><span style="flex:1"></span>' +
        '<h3>' + esc(j.n) + '</h3><span class="small" style="color:#f1ede3">' + (n ? n + " of " + L + " days complete" : esc(j.s)) + '</span>' +
        '<span class="bar" aria-hidden="true"><i style="width:' + Math.round(n / L * 100) + '%"></i></span></span></button></div>';
    }).join("") + '</div>' +

    '<div class="card help" style="margin-top:26px"><h3>Need someone <em>now</em>?</h3><p class="small" style="margin:6px 0 12px">You can call or text 988 any time in the US to reach the Suicide &amp; Crisis Lifeline.</p>' +
    '<div class="row"><a class="btn" href="tel:988">' + ic("phone") + 'Call 988</a><a class="btn ghost" href="sms:988">' + ic("msg") + 'Text 988</a></div></div>' +
    '<footer class="note">' + (I18N.lang === "en" ? 'Featured verses are King James Version (public domain). Chapter text comes from YouVersion when available, with each translation\u2019s copyright shown, or from the public-domain KJV and WEB. This app does not sell Scripture or charge anyone.' : esc(_t("@homeNote"))) + '</footer>';
  $("#home").innerHTML = h;
  $("#go").onclick = respond;
}

function respond() {
  var t = $("#feel").value.toLowerCase().trim();
  if (!t) { $("#out").innerHTML = '<p class="small">Write a few words or choose a feeling above.</p>'; return; }
  var sc = [];
  var PK = I18N.pack(), FK = PK && PK.feelK || {};
  for (var n in E) { var s = 0; (E[n].k + " " + (FK[n] || "")).split(" ").forEach(function (w) { if (w && t.indexOf(w) > -1) s++; }); if (t.indexOf(n.toLowerCase()) > -1 || t.indexOf(_t(n).toLowerCase()) > -1) s += 2; sc.push([n, s]); }
  sc.sort(function (a, b) { return b[1] - a[1]; });
  var top = sc[0][1] > 0 ? sc[0][0] : "Peace", e = E[top], lead = sc[0][1] > 0 ? "" : "I hold your words gently. Here is some Scripture for a heavy day.";
  var extra = sc[0][1] > 0 && sc[1][1] > 0 ? E[sc[1][0]].v[0] : null;
  var vs = e.v.slice(); if (extra && vs.length < 5) vs.push(extra); if (!extra && sc[0][1] === 0) vs.push(E.Hope.v[2]);
  $$("#chips .chip").forEach(function (c) { c.setAttribute("aria-pressed", String(c.dataset.mood === top && sc[0][1] > 0)); });
  var FX = PK && PK.feel && PK.feel[top];
  $("#out").innerHTML = '<h3 style="margin-top:22px">' + esc(_t("For when you feel")) + ' <em>' + esc(_t(top).toLowerCase()) + '</em></h3>' + (lead ? '<p class="small">' + lead + '</p>' : '') +
    vs.map(function (v) { return vcard(v); }).join("") + '<div class="card mint"><p style="margin:0">' + esc(FX ? FX[0] : e.r) + '</p></div><p class="enc">' + esc(FX ? FX[1] : e.e) + '</p>';
  $("#out").scrollIntoView({ block: "start" });
}

/* ---------- JOURNEYS ---------- */
function rJ(k, n) {
  var j = J[k], pr = jprog(k), L = j.d.length, s = n;
  if (s == null) { s = j.d.findIndex(function (_, i) { return pr.indexOf(i) < 0; }); if (s < 0) s = 0; }
  var x = j.d[s], done = pr.indexOf(s) > -1;
  $("#home").innerHTML = '<button class="back" data-back>' + ic("back") + 'Home</button>' +
    '<div class="photo jhero" ' + bg(j.img) + '><div class="in"><span class="tag">' + L + '-day journey</span><span style="flex:1"></span><h1 style="color:#fff;font-size:32px">' + esc(j.n) + '</h1>' +
    '<p style="margin:6px 0 0">' + esc(j.s) + '</p><div class="bar" role="progressbar" aria-label="Journey progress" aria-valuemin="0" aria-valuemax="' + L + '" aria-valuenow="' + pr.length + '"><i style="width:' + Math.round(pr.length / L * 100) + '%"></i></div>' +
    '<p class="small" style="color:#f1ede3;margin:8px 0 0">' + pr.length + ' of ' + L + ' days complete</p></div></div>' + enNote() +
    '<div class="dots" role="list">' + j.d.map(function (d, i) {
      var c = pr.indexOf(i) > -1;
      return '<button role="listitem" class="dot' + (c ? " done" : "") + '" data-d="' + k + ',' + i + '" aria-label="Day ' + (i + 1) + (c ? ", complete" : "") + '"' + (i === s ? ' aria-current="step"' : '') + '>' + (c && i !== s ? "\u2713" : i + 1) + '</button>';
    }).join("") + '</div>' +
    '<article class="card"><p class="vref">Day ' + (s + 1) + ' \u00B7 ' + esc(x[4]) + '</p><p class="verse">\u201C' + esc(x[1]) + '\u201D</p><p class="small" style="margin:0 0 4px;font-weight:600">' + esc(x[0]) + ' (KJV)</p>' +
    '<p class="lbl">Reflection</p><p style="margin:0">' + esc(x[2]) + '</p>' +
    '<p class="lbl">Journal prompt</p><p class="enc" style="margin:6px 0 12px">' + esc(x[3]) + '</p>' +
    '<label class="sr" for="ans">Your answer</label><textarea id="ans" placeholder="Write here. It stays on this device."></textarea>' +
    '<div class="row mt"><button class="btn" data-done="' + k + ',' + s + '">' + ic("check") + (done ? "Save again" : "Complete day " + (s + 1)) + '</button>' +
    '<button class="mini" data-share="' + esc(x[0]) + '" data-text="' + esc(x[1]) + '">' + ic("share") + 'Share</button>' +
    '<button class="mini" data-say="' + esc(LINES.journey(x, s)) + '" data-title="' + esc(j.n + ", day " + (s + 1)) + '" aria-pressed="false">' + ic("listen") + '<span>Listen</span></button></div></article>' +
    '<p class="small">Go at your own pace. There is no wrong way to do this.</p>';
  scrollTo(0, 0);
}

/* ---------- SPEECH: natural voices (Kokoro) with the device voice as the fallback ----------
   1) Recorded clips: /audio/<voice>/<hash>.mp3, made ahead of time with Kokoro-82M (tools/gen-audio.mjs).
      /audio/manifest.json lists which lines each voice has. Lines are built by www/js/lines.js.
   2) On-device Kokoro (kokoro-js, WASM, q8 model, about 92 MB once) for any other text, such as Bible chapters,
      only after the user downloads it in More. Files are cached by the browser for next time.
   3) The recording in the default voice, then the device's speechSynthesis, when neither is available. */
var VOICES = [
  { id: "af_heart", n: "Heart", d: "Warm, female, calm. The gentlest bedtime reader.", c: "#8a6a3a" },
  { id: "af_bella", n: "Bella", d: "Bright, female, expressive", c: "#e0559b" },
  { id: "af_nicole", n: "Nicole", d: "Soft, female, hushed. Lovely with headphones", c: "#8c6d34" },
  { id: "af_sarah", n: "Sarah", d: "Gentle, female, steady", c: "#0ea5a4" },
  { id: "am_michael", n: "Michael", d: "Warm, male, reassuring", c: "#2563eb" },
  { id: "am_puck", n: "Puck", d: "Friendly, male, conversational", c: "#d97706" },
  { id: "bf_emma", n: "Emma", d: "Calm, female, British", c: "#be185d" },
  { id: "bm_george", n: "George", d: "Deep, male, British storyteller", c: "#475569" },
  { id: "device", n: "Device voice", d: "Your phone\u2019s built-in voice. Works offline, no download", c: "#64748b" }
];
var DEFAULT_VOICE = "af_heart";
var KOKORO = { MODEL: "onnx-community/Kokoro-82M-v1.0-ONNX", DTYPE: "q8", SIZE: "about 92 MB", tts: null, loading: null };
var SP = { id: 0, end: 0, timer: null, tick: null };
var AUD = null, MAN = null, HAVE = {};
function voiceId() { var v = ld("voice", DEFAULT_VOICE); return VOICES.some(function (x) { return x.id === v; }) ? v : DEFAULT_VOICE; }
function voiceName(id) { var v = VOICES.find(function (x) { return x.id === id; }); return v ? v.n : id; }
function loadManifest() {
  if (MAN) return Promise.resolve(MAN);
  if (location.protocol.indexOf("http") !== 0) return Promise.resolve(null);
  return fetch("/audio/manifest.json").then(function (r) { return r.ok ? r.json() : null; }).then(function (m) {
    MAN = m || { voices: {} }; HAVE = {};
    for (var v in MAN.voices) { HAVE[v] = {}; MAN.voices[v].forEach(function (h) { HAVE[v][h] = 1; }); }
    return MAN;
  }).catch(function () { return null; });
}
function clipUrl(v, line) { var h = LINES.hash(line); return HAVE[v] && HAVE[v][h] ? "/audio/" + v + "/" + h + ".mp3" : null; }
function oneTimeNote() {
  if (ld("nvnote", 0)) return; sv("nvnote", 1);
  toast("Natural voice unavailable right now, using your device voice.");
}
function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
/* Device voice */
function sayOne(text, lg) {
  return new Promise(function (res) {
    var done = false, fin = function () { if (!done) { done = true; res(); } };
    if (!("speechSynthesis" in window)) return fin();
    try {
      /* v12: other languages read with the device voice for that language. */
      var loc = lg && lg !== "en", L2 = loc ? { es: "es-ES", pt: "pt-BR", ru: "ru-RU", fr: "fr-FR" }[lg] || lg : "en-US";
      var u = new SpeechSynthesisUtterance(loc ? String(text).replace(/[\u201C\u201D\u00AB\u00BB"]/g, "").replace(/\s+/g, " ").trim() : LINES.speakable(text)); u.lang = L2; u.rate = .85; u.pitch = .95;
      var vs = speechSynthesis.getVoices().filter(function (v) { return (v.lang || "").toLowerCase().replace("_", "-").indexOf(loc ? lg : "en") === 0; });
      var pick = loc ? (vs.find(function (v) { return v.lang.replace("_", "-") === L2 && /natural|neural|premium|enhanced|google|siri/i.test(v.name); }) || vs.find(function (v) { return v.lang.replace("_", "-") === L2; }) || vs[0])
        : vs.find(function (v) { return /Samantha|Ava|Allison|Serena|Google UK English Female|Karen|Moira/i.test(v.name); }) || vs[0];
      if (pick) u.voice = pick;
      u.onend = fin; u.onerror = fin; speechSynthesis.speak(u);
    } catch (e) { fin(); }
    setTimeout(fin, Math.max(5000, text.length * 110));
  });
}
/* One audio element for the whole app, so iOS keeps playing after the first tap. */
function audioEl() {
  if (!AUD) { AUD = new Audio(); AUD.preload = "auto"; AUD.setAttribute("playsinline", ""); }
  return AUD;
}
function playUrl(url, id) {
  return new Promise(function (res) {
    var a = audioEl(), done = false;
    var fin = function (ok) { if (done) return; done = true; a.onended = a.onerror = null; clearInterval(chk); res(ok); };
    var chk = setInterval(function () { if (id !== SP.id) { try { a.pause(); } catch (e) {} fin(true); } }, 250);
    a.onended = function () { fin(true); };
    a.onerror = function () { fin(false); };
    a.src = url;
    var p = a.play(); if (p && p.catch) p.catch(function () { fin(false); });
  });
}
function prefetch(url) { if (url && url.indexOf("/audio/") === 0) { try { fetch(url).catch(function () {}); } catch (e) {} } }
/* On-device Kokoro, loaded only after the user downloads it in More. */
function kokoroWanted() { return ld("kokoro", "") === "on"; }
function kokoroLoad(onProgress) {
  if (KOKORO.tts) return Promise.resolve(KOKORO.tts);
  if (KOKORO.loading) return KOKORO.loading;
  var files = {};
  KOKORO.loading = import("/vendor/kokoro.web.js").then(function (m) {
    return m.KokoroTTS.from_pretrained(KOKORO.MODEL, {
      dtype: KOKORO.DTYPE, device: "wasm",
      progress_callback: function (p) {
        if (!onProgress || !p || !p.file) return;
        if (p.total) files[p.file] = [p.loaded || 0, p.total];
        var a = 0, b = 0; for (var f in files) { a += files[f][0]; b += files[f][1]; }
        if (b) onProgress(a / b, b);
      }
    });
  }).then(function (t) { KOKORO.tts = t; return t; }, function (e) { KOKORO.loading = null; throw e; });
  return KOKORO.loading;
}
function kokoroUrl(text, v) {
  return kokoroLoad().then(function (t) {
    return t.generate(LINES.speakable(text), { voice: v === "device" ? DEFAULT_VOICE : v, speed: 0.9 });
  }).then(function (a) { return URL.createObjectURL(a.toBlob()); });
}
/* Where a line's audio comes from: a recording in the chosen voice, the on-device model, the default recording, or the device voice. */
function sourceFor(line, v, allowModel) {
  if (v === "device") return { kind: "device" };
  var u = clipUrl(v, line); if (u) return { kind: "url", url: u };
  if (allowModel && kokoroWanted()) return { kind: "model" };
  u = clipUrl(DEFAULT_VOICE, line); if (u) return { kind: "url", url: u };
  if (kokoroWanted()) return { kind: "model" };
  return { kind: "device" };
}
function mediaSession(title) {
  try { if ("mediaSession" in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: title || "The Bible Companion", artist: "The Bible Companion", artwork: [{ src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }] }); } catch (e) {}
}
function playLines(lines, opt, btn) {
  opt = opt || {};
  stopSpeech(true);
  var id = ++SP.id, v = opt.voice || voiceId();
  if (btn) { btn.setAttribute("aria-pressed", "true"); var sp = $("span", btn); if (sp) sp.textContent = "Stop"; }
  var lgx = opt.lang && opt.lang !== "en" ? opt.lang : "";
  if (opt.mins) {
    SP.end = Date.now() + opt.mins * 6e4;
    SP.timer = setTimeout(function () { SP.sleepEnd = true; stopSpeech(); toast("Sleep well."); }, opt.mins * 6e4);
    /* Sleep-timer fade: music eases out over the last minute. */
    SP.fade = setTimeout(function () { if (MU.playing) MU.ramp(0, 58); }, Math.max(0, opt.mins * 6e4 - 6e4));
    SP.tick = setInterval(tickTimer, 1000); tickTimer();
  } else SP.end = 0;
  mediaSession(opt.title);
  if (MU.s.on) MU.start(2);
  if (!opt.nobar) npShow(opt.title, lgx ? "device" : v);
  var srcs = lines.map(function (l) { return lgx ? { kind: "device" } : sourceFor(l, v, opt.model); });
  if (srcs.some(function (s) { return s.kind === "device"; }) && !("speechSynthesis" in window) && !srcs.some(function (s) { return s.kind !== "device"; })) {
    toast("Read-aloud isn\u2019t available on this device."); stopSpeech(); return;
  }
  /* Start the first recording inside the tap, which iOS requires for audio. */
  if (srcs[0] && srcs[0].kind === "url") { var a0 = audioEl(); a0.src = srcs[0].url; var p0 = a0.play(); if (p0 && p0.catch) p0.catch(function () {}); }
  var pending = {};
  var modelFor = function (i) {
    if (!pending[i]) pending[i] = kokoroUrl(lines[i], v).catch(function () { return null; });
    return pending[i];
  };
  (async function () {
    var first = true;
    do {
      for (var i = 0; i < lines.length; i++) {
        if (id !== SP.id) return;
        var s = srcs[i], ok = false;
        MU.duck(true);
        /* Prefetch the next line while this one plays. */
        var n = (i + 1) % lines.length, ns = srcs[n];
        if (ns && (i + 1 < lines.length || opt.loop)) { if (ns.kind === "url") prefetch(ns.url); else if (ns.kind === "model") modelFor(n); }
        if (s.kind === "url") ok = await playUrl(s.url, id);
        else if (s.kind === "model") {
          var u = await modelFor(i); delete pending[i];
          if (id !== SP.id) return;
          if (u) { ok = await playUrl(u, id); setTimeout(function (x) { URL.revokeObjectURL(x); }.bind(null, u), 1000); }
        }
        if (id !== SP.id) return;
        if (!ok) { if (s.kind !== "device") oneTimeNote(); await sayOne(lines[i], lgx); }
        if (id !== SP.id) return;
        MU.duck(false);
        await wait(opt.gap || 900);
        first = false;
      }
    } while (opt.loop && SP.end && Date.now() < SP.end && id === SP.id);
    if (id === SP.id) stopSpeech();
  })();
}
function tickTimer() {
  var el = $("#tleft"); if (!el) return;
  var ms = Math.max(0, SP.end - Date.now()), m = Math.floor(ms / 6e4), s = Math.floor(ms % 6e4 / 1e3);
  el.textContent = SP.end ? m + ":" + (s < 10 ? "0" : "") + s + " left" : "";
}
function stopSpeech(quiet) {
  SP.id++; clearTimeout(SP.timer); clearTimeout(SP.fade); clearInterval(SP.tick); SP.end = 0;
  npHide(); MU.duck(false);
  if (SP.sleepEnd) { SP.sleepEnd = false; MU.stop(3); } else if (MU.playing && MU.want) MU.ramp(MU.level(), 1.5);
  try { if ("speechSynthesis" in window) speechSynthesis.cancel(); } catch (e) {}
  try { if (AUD) { AUD.pause(); AUD.removeAttribute("src"); AUD.load(); } } catch (e) {}
  $$('[aria-pressed="true"][data-say],[aria-pressed="true"][data-speak],[aria-pressed="true"][data-preview],#cl[aria-pressed="true"]').forEach(function (b) { b.setAttribute("aria-pressed", "false"); var sp = $("span", b); if (sp) sp.textContent = b.dataset.label || (b.dataset.preview ? "Preview" : "Listen"); });
  var p = $("#sleepPlay"); if (p) { p.innerHTML = ic("play"); p.setAttribute("aria-label", "Play bedtime wind-down"); delete p.dataset.on; }
  var el = $("#tleft"); if (el) el.textContent = "";
}

/* ---------- SLEEP ---------- */
var sleepMins = 0;
function rSleep() {
  var mu = musicOn();
  $("#sleep").innerHTML = topbar() +
    '<p class="eyebrow">Tonight</p><h1>Rest easy</h1><p class="lead">Slow down, breathe, and let Scripture be the last thing you hear today.</p>' +
    '<div class="photo sleepcard" style="margin-top:20px"><div class="in">' +
    '<span class="tag">' + ic("moon") + 'Bedtime wind-down</span>' +
    '<h2 style="margin-top:16px">A quiet goodnight</h2>' +
    '<p style="margin:6px 0 0">A short wind-down, then calming verses read slowly in a natural voice, with soft music underneath.</p>' +
    '<p class="small" style="margin:16px 0 4px" id="tlabel">Stop after</p>' +
    '<div class="seg" role="group" aria-labelledby="tlabel">' + [[0, "When finished"], [15, "15 min"], [30, "30 min"], [45, "45 min"]].map(function (o) {
      return '<button class="btn clear" data-mins="' + o[0] + '" aria-pressed="' + (o[0] === sleepMins) + '">' + o[1] + '</button>';
    }).join("") + '</div>' +
    '<div class="player"><button class="play shine" id="sleepPlay" aria-label="Play bedtime wind-down">' + ic("play") + '</button>' +
    '<div style="flex:1;min-width:0"><div class="timer" id="tleft" aria-live="off"></div><div class="small" id="vlabel">Voice: ' + esc(I18N.lang === "en" ? voiceName(voiceId()) : "Device voice") + '</div></div>' +
    '<button class="roundbtn" data-music aria-pressed="' + mu + '" aria-label="Background music">' + ic(mu ? "note" : "mute") + '</button></div>' +
    '</div></div>' +
    '<div class="sec"><h2>Verses for the night</h2></div>' +
    SL.map(function (v) { return vcard(v); }).join("") +
    '<div class="card"><h3>Before you sleep</h3><ul style="margin:10px 0 0;padding-left:20px">' + WIND.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join("") + '</ul></div>';
  styleSeg();
}
function styleSeg() { $$("[data-mins]").forEach(function (b) { var on = +b.dataset.mins === sleepMins; b.setAttribute("aria-pressed", String(on)); b.className = on ? "btn light" : "btn clear"; b.style.minHeight = "44px"; b.style.padding = "0 15px"; }); }
function sleepLines() {
  if (I18N.lang === "en") return LINES.sleep(WIND, SL);
  return WIND.map(_t).concat(SL.map(function (v) { var x = I18N.verse(v); return x[1] + " " + x[0] + "."; }), [_t("Goodnight. Rest well.")]);
}
/* v12: a guided prayer in the current language (translated in the language pack), or the English one. */
function prL(i) {
  var pk = I18N.pack(), x = pk && pk.prayers && pk.prayers[i], p = P[i];
  return x ? { n: x.n, d: x.d, s: x.s, img: p.img, r: p.r, v: p.v, loc: true } : p;
}

/* ---------- PRAY ---------- */
function rPray(i) {
  if (i == null) {
    $("#pray").innerHTML = topbar() +
      '<p class="eyebrow">Guided prayer</p><h1>Talk with <em>God</em></h1><p class="lead">Two quiet minutes. Read along or listen. Your own words are always welcome.</p>' +
      '<button class="photo hero jcard" style="margin-top:22px;background-image:url(\'img/pray-candle.webp\')" data-p="4"><span class="in"><span class="tag">A quiet minute</span><span style="flex:1"></span>' +
      '<h2>When everything feels <em style="color:#f3e2bf">unsettled</em></h2><span style="display:block;margin-top:6px;color:#f4f1ea">Breathe, read one verse, and receive peace.</span>' +
      '<span class="row mt"><span class="btn light">' + ic("play") + 'Begin</span></span></span></button>' +
      '<div class="sec"><h2>Prayers for <em>today</em></h2></div><div class="list">' +
      P.map(function (_, k) { var p = prL(k); return '<button class="li" data-p="' + k + '"><span class="thumb" ' + bg(p.img) + '></span><span class="t"><b>' + esc(p.n) + '</b><span>' + esc(p.d) + '</span></span>' + ic("chev").replace("<svg", '<svg class="chev"') + '</button>'; }).join("") + '</div>' +
      '<div class="card"><h3>Your own <em>prayer</em></h3><p class="small" style="margin:6px 0 10px">Write to God in your own words. It is saved to your journal on this device.</p>' +
      '<label class="sr" for="myprayer">Your prayer</label><textarea id="myprayer" placeholder="Dear God\u2026"></textarea><div class="row mt"><button class="btn" id="savePrayer">' + ic("pen") + 'Save prayer</button></div></div>';
    $("#savePrayer").onclick = function () { var v = $("#myprayer").value.trim(); if (!v) return toast("Write something first."); addNote(_t("Prayer") + "\n\n" + v); $("#myprayer").value = ""; toast("Prayer saved to your journal"); };
    return;
  }
  var p = prL(i);
  $("#pray").innerHTML = '<button class="back" data-pback>' + ic("back") + 'Prayers</button>' +
    '<div class="photo jhero" ' + bg(p.img) + '><div class="in"><span class="tag">Guided prayer \u00B7 2 min</span><span style="flex:1"></span><h1 style="color:#fff;font-size:32px">' + esc(p.n) + '</h1><p style="margin:6px 0 0">' + esc(p.d) + '</p>' +
    '<div class="row mt"><button class="btn light" data-speak="' + i + '" data-label="Listen" aria-pressed="false">' + ic("listen") + '<span>Listen</span></button></div></div></div>' +
    '<article class="card"><ol style="margin:0;padding-left:22px;display:grid;gap:14px"' + (p.loc ? "" : enAttr()) + '>' + p.s.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join("") + '</ol></article>' +
    vcard([p.r, p.v]) +
    '<div class="row"><button class="mini" data-t="more" data-focus="note">' + ic("pen") + 'Write in my journal</button></div>';
  scrollTo(0, 0);
}
function prayerSpeech(p) {
  if (!p.loc) return LINES.prayer(p);
  return p.s.map(function (x, k) { x = x.replace(/[\u201C\u201D\u00AB\u00BB]/g, ""); return k === 1 ? x + " " + I18N.refL(p.r) + "." : x; });
}

/* ---------- BIBLE ---------- */
var cur = { b: ld("lastch", { b: 42, c: 1 }).b, c: 0 };
function trPref() {
  /* v12: in other languages the version defaults to that language's Bible ("loc"), kept apart from the English choice. */
  if (I18N.lang !== "en" && I18N.bibleId()) { var l = ld("trl", "loc"); return l === "kjv" || l === "web" ? l : "loc"; }
  var t = ld("tr", "kjv"); return t === "web" ? "web" : "kjv";
}
function rBible() {
  var opts = BK.map(function (b, i) { return '<option value="' + i + '">' + (i < 39 ? "OT \u2013 " : "NT \u2013 ") + esc(b.n) + '</option>'; }).join("");
  var last = ld("lastch", null);
  $("#bible").innerHTML = topbar() +
    '<p class="eyebrow">Read</p><h1>The <em>Bible</em></h1><p class="lead">Choose a book and chapter, or search a word.</p>' +
    '<div class="list stlink"><button class="li" data-sv="home"><span class="ic">' + sic("compare") + '</span><span class="t"><b>Study tools</b><span>Compare KJV and WEB, people, places, timeline, maps and topics</span></span>' + ic("chev").replace("<svg", '<svg class="chev"') + '</button></div>' +
    (last && BK[last.b] ? '<button class="photo jcard" style="margin-top:20px;min-height:170px;background-image:url(\'img/bible-light.webp\')" data-open="' + last.b + ',' + last.c + '"><span class="in" style="min-height:170px"><span class="tag">Continue reading</span><span style="flex:1"></span><h3>' + esc(BK[last.b].n + " " + last.c) + '</h3></span></button>' : '') +
    '<div class="card" style="margin-top:18px"><div class="two"><div><label class="f" for="book">Book</label><select id="book">' + opts + '</select></div>' +
    '<div><label class="f" for="tr">Version</label><select id="tr">' + (I18N.lang !== "en" && I18N.pack() ? '<option value="loc">' + esc(I18N.pack().bible.ab) + '</option>' : '') + '<option value="kjv">KJV</option><option value="web">WEB</option></select></div></div>' +
    '<div class="grid" id="chaps" aria-label="Chapters"></div>' +
    '<div class="row">' + [["Psalms", 23], ["Psalms", 91], ["John", 3], ["Romans", 8], ["Matthew", 5], ["1 Corinthians", 13]].map(function (x) {
      var bi = BK.findIndex(function (b) { return b.n === x[0]; }); return '<button class="mini" data-open="' + bi + ',' + x[1] + '">' + (x[0] === "Psalms" ? "Psalm" : x[0]) + ' ' + x[1] + '</button>';
    }).join("") + '</div></div>' +
    '<div id="chapview"></div>' +
    '<div class="sec"><h2><em>Search</em></h2></div><label class="sr" for="q">Search</label><input id="q" placeholder="Search a word, a book, or a passage like John 3:16" autocomplete="off"><div id="res" aria-live="polite"></div>' +
    '<div class="sec"><h2>Read <em>offline</em></h2></div><div class="card" id="dlbox"></div>' +
    '<footer class="note">KJV and WEB are public domain. Chapters you have read are saved on this device for offline reading.</footer>';
  $("#book").value = cur.b; $("#tr").value = trPref();
  $("#book").onchange = function () { cur.b = +$("#book").value; chaps(); $("#chapview").innerHTML = ""; };
  $("#tr").onchange = function () { sv(I18N.lang !== "en" && I18N.bibleId() ? "trl" : "tr", $("#tr").value); dlRender(); if (cur.c) open_(cur.b, cur.c); };
  $("#q").oninput = search;
  chaps(); dlRender();
}
function chaps() {
  var b = BK[+$("#book").value], h = "";
  for (var c = 1; c <= b.ch; c++) h += '<button data-open="' + $("#book").value + ',' + c + '" aria-label="' + esc(b.n) + ' chapter ' + c + '"' + (+$("#book").value === cur.b && c === cur.c ? ' aria-current="true"' : '') + '>' + c + '</button>';
  $("#chaps").innerHTML = h;
}
function open_(bi, c, verse) {
  cur = { b: bi, c: c }; sv("lastch", cur);
  if ($("#book")) { $("#book").value = bi; chaps(); }
  var b = BK[bi], pre = b.n + " " + c + ":";
  var m = ALL.filter(function (v) { return v[0].indexOf(pre) === 0; });
  var url = "https://www.bible.com/bible/1/" + b.c + "." + c + ".KJV";
  $("#chapview").innerHTML = '<article class="card" id="chapcard"><p class="vref" id="cver">Loading</p><h2 style="margin:4px 0 6px">' + esc(b.n + " " + c) + '</h2><div id="ctext" class="ctext small" aria-busy="true"><span class="sr">Loading</span><span class="sk w90"></span><span class="sk"></span><span class="sk w80"></span><span class="sk w90"></span><span class="sk w60"></span></div>' +
    '<div class="row cnav" style="justify-content:space-between;margin-top:14px"><button class="mini" id="pv">' + ic("back") + 'Previous</button><button class="mini" id="cl" data-label="Listen" aria-pressed="false">' + ic("listen") + '<span>Listen</span></button><button class="mini" id="nx">Next' + ic("chev") + '</button></div>' +
    '<p class="small" style="margin:16px 0 6px">Also available on Bible.com</p><a class="btn ghost" target="_blank" rel="noopener" href="' + url + '">Open chapter</a>' +
    (m.length ? '<p class="lbl">Verses from this chapter in the app</p>' + m.map(function (v) { return vcard(v); }).join("") : "") + '</article>';
  $("#pv").onclick = function () { step(-1); }; $("#nx").onclick = function () { step(1); };
  $("#cl").onclick = function () {
    if (this.getAttribute("aria-pressed") === "true") return stopSpeech();
    var t = ($("#ctext").dataset.plain || "").trim(); if (!t) return toast("The chapter is still loading.");
    var lg = $("#ctext").dataset.lang || "en";
    var parts = t.match(/[^.;:!?]+[.;:!?]+["\u201D\u2019']?|[^.;:!?]+$/g) || [t];
    if (lg === "en" && voiceId() !== "device" && !kokoroWanted() && !ld("kohint", 0)) { sv("kohint", 1); toast("Tip: download the natural voice in More to hear chapters in your voice."); }
    playLines([lg === "en" ? b.n + ", chapter " + c + "." : I18N.bn(bi) + " " + c + "."].concat(parts), { gap: 250, model: true, title: b.n + " " + c, lang: lg }, this);
  };
  loadText(b, c, verse);
  $("#chapview").scrollIntoView({ block: "start" });
}
function step(d) { var b = cur.b, c = cur.c + d; if (c < 1) { if (b === 0) return; b--; c = BK[b].ch; } else if (c > BK[b].ch) { if (b === 65) return; b++; c = 1; } open_(b, c); }

function putText(o, label, verse, lg) {
  var el = $("#ctext"); if (!el) return;
  el.className = "ctext"; el.removeAttribute("aria-busy");
  el.dataset.lang = lg || "en"; el.setAttribute("lang", lg || "en");
  CURV = o.verses && o.verses.length ? o.verses : null; HLBOOK = cur.b; HLCH = cur.c;
  if (CURV) { var H = ld("hl", {}); el.innerHTML = CURV.map(function (v) { return verseSpan(v, H); }).join(" "); }
  else el.textContent = o.text;
  el.dataset.plain = o.verses && o.verses.length ? o.verses.map(function (v) { return v[1]; }).join(" ") : o.text;
  var a = document.createElement("p"); a.className = "copy"; a.textContent = o.copy || CFG.ATTRIBUTION; el.appendChild(a);
  $("#cver").textContent = label;
  if (verse && $("#v" + verse)) { var s = $("#v" + verse); if (!s.className.match(/hl-/)) { s.style.background = "var(--mint)"; s.style.borderRadius = "6px"; } s.scrollIntoView({ block: "center" }); }
  if (HLPEND && CURV) { var pv = HLPEND; HLPEND = 0; hlOpen(pv); }
  el.onclick = function (e) { if (e.target.closest(".hlbox")) return; var vs = e.target.closest(".vs"); if (vs) hlToggle(+vs.dataset.v); };
  el.onkeydown = function (e) {
    if (e.target.closest && e.target.closest(".hlbox")) { if (e.key === "Escape") hlClose(true); return; }
    var vs = e.target.closest && e.target.closest(".vs"); if (!vs) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); hlToggle(+vs.dataset.v); }
  };
}

/* ---------- Download a whole translation for offline reading ----------
   Books come from this site (/bible/<tr>/<USFM>.json, the same public-domain KJV and WEB text bible-api.com serves),
   one book at a time, and are kept in their own Cache Storage ("bc-bible-v1") so localStorage stays free for the
   journal, saved verses and highlights. Progress is the "dl" key, so a paused or interrupted download resumes. */
var BIBLE_CACHE = "bc-bible-v1", DLSIZE = { kjv: "4.4 MB", web: "4.3 MB" }, TRN = { kjv: "King James Version", web: "World English Bible" };
var DL = { tr: null, stop: false, ctl: null, msg: "" }, DLMEMO = { k: "", d: null };
function dlSupported() { return "caches" in window && window.isSecureContext !== false && location.protocol.indexOf("http") === 0; }
function dlState(tr) { var d = ld("dl", {}); return d[tr] || { n: 0 }; }
function dlUrl(tr, code) { return "/bible/" + tr + "/" + code + ".json"; }
function dlRender() {
  var box = $("#dlbox"); if (!box) return;
  if (trPref() === "loc") { var bb = I18N.pack().bible; box.innerHTML = '<p class="vref">' + esc(bb.n + " (" + bb.ab + ")") + '</p><p class="small" style="margin:0">' + esc(_t("@dlLoc")) + '</p>'; return; }
  if (!dlSupported()) { box.innerHTML = '<p class="small" style="margin:0">Downloading a whole translation isn\u2019t available in this browser. Chapters you read are still saved for offline reading.</p>'; return; }
  var tr = trPref(), T = tr.toUpperCase(), n = Math.min(dlState(tr).n || 0, BK.length), busy = DL.tr === tr, other = DL.tr && DL.tr !== tr;
  var pct = Math.round(n / BK.length * 100), h = '<p class="vref">' + esc(TRN[tr]) + ' (' + T + ')</p>';
  if (n >= BK.length && !busy) {
    h += '<h3 style="margin:4px 0 6px">Saved for <em>offline</em></h3><p class="small" style="margin:0 0 12px">Every chapter of the ' + T + ' opens without a connection.</p>' +
      '<div class="row"><button class="mini" data-dldel>' + ic("x") + 'Remove download</button></div>';
  } else {
    var msg = busy ? "Saving " + n + " of " + BK.length + " books\u2026" : DL.msg && n < BK.length ? DL.msg : n ? n + " of " + BK.length + " books saved. Resume anytime." : "Save every chapter on this device to read without a connection.";
    h += '<h3 style="margin:4px 0 6px">' + (busy ? "Downloading the " + T : n ? "Download paused" : "Download the whole " + T) + '</h3>' +
      '<p class="small" id="dlmsg" style="margin:0" aria-live="polite">' + esc(msg) + '</p>' +
      (n || busy ? '<div class="prog" id="dlprog" role="progressbar" aria-label="' + T + ' download" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div>' : '') +
      '<div class="row mt">' + (busy ? '<button class="mini" data-dlpause>Pause</button>' :
        '<button class="mini" data-dlget' + (other ? " disabled" : "") + '>' + ic("dl") + (n ? "Resume" : "Download " + T) + '</button>' + (n ? '<button class="mini" data-dldel>Remove download</button>' : '')) + '</div>' +
      (other ? '<p class="small" style="margin:10px 0 0">The ' + DL.tr.toUpperCase() + ' is downloading now. You can download this version when it finishes.</p>' : '');
  }
  h += '<p class="small" style="margin:14px 0 0">Uses about ' + DLSIZE[tr] + ' of storage on this device, kept by your browser. Free, no account. Your journal, saved verses and highlights are stored separately and are not affected.</p>';
  box.innerHTML = h;
}
function dlProgress(tr, n, name) {
  if (trPref() !== tr) return;
  var pct = Math.round(n / BK.length * 100), m = $("#dlmsg"), pr = $("#dlprog");
  if (m) m.textContent = "Saving " + name + " (" + n + " of " + BK.length + " books done)\u2026";
  if (pr) { pr.setAttribute("aria-valuenow", pct); $("i", pr).style.width = pct + "%"; }
}
async function dlStart() {
  if (DL.tr || !dlSupported()) return;
  var tr = trPref(), T = tr.toUpperCase(), err = "", cache;
  DL.tr = tr; DL.stop = false; DL.msg = "";
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) {}
  dlRender(); var pb = $("[data-dlpause]"); if (pb) pb.focus({ preventScroll: true });
  try { cache = await caches.open(BIBLE_CACHE); } catch (e) { err = "This browser could not open storage for the download."; }
  for (var i = dlState(tr).n || 0; !err && !DL.stop && i < BK.length; i++) {
    dlProgress(tr, i, BK[i].n);
    var url = dlUrl(tr, BK[i].c), txt = null;
    /* Sequential and gentle: one book at a time, with backoff when the server asks us to slow down. */
    for (var a = 0; a < 5 && !DL.stop && !err; a++) {
      try {
        DL.ctl = window.AbortController ? new AbortController() : null;
        var r = await fetch(url, { cache: "no-cache", signal: DL.ctl ? DL.ctl.signal : undefined });
        if (r.ok) { var t = await r.text(), j = JSON.parse(t); if (!j || !j.chapters || j.chapters.length !== BK[i].ch) throw 0; txt = t; break; }
        if (r.status !== 429 && r.status < 500) { err = "The download could not continue (error " + r.status + "). Tap Resume to try again."; break; }
        var ra = parseInt(r.headers.get("retry-after"), 10); await wait((ra > 0 ? Math.min(ra, 60) : Math.pow(2, a + 1)) * 1000);
      } catch (e) {
        if (DL.stop) break;
        if (!navigator.onLine) { err = "You are offline. Tap Resume when you are connected."; break; }
        await wait(Math.pow(2, a + 1) * 1000);
      }
    }
    if (!txt) { if (!DL.stop && !err) err = "The connection dropped, so the download paused. Tap Resume to continue."; break; }
    try { await cache.put(url, new Response(txt, { headers: { "Content-Type": "application/json" } })); }
    catch (e) { err = "This device is out of storage space. Free up some space, then tap Resume."; break; }
    var d = ld("dl", {}); d[tr] = { n: i + 1, at: Date.now() }; sv("dl", d);
    await wait(150);
  }
  DL.tr = null; DL.ctl = null; DL.msg = err;
  var done = dlState(tr).n >= BK.length;
  dlRender();
  var f = $("[data-dldel]") || $("[data-dlget]"); if (f && document.activeElement === document.body) f.focus({ preventScroll: true });
  toast(done ? T + " saved for offline reading" : err ? "Download paused" : "Download paused. Resume anytime.");
}
function dlPause() { DL.stop = true; if (DL.ctl) try { DL.ctl.abort(); } catch (e) {} }
async function dlRemove() {
  var tr = trPref(), T = tr.toUpperCase();
  if (!confirm(_t("Remove the downloaded " + T + " from this device? Chapters you have already read stay saved."))) return;
  if (DL.tr === tr) { dlPause(); while (DL.tr) await wait(100); }
  try { var c = await caches.open(BIBLE_CACHE); await Promise.all(BK.map(function (b) { return c.delete(dlUrl(tr, b.c)); })); } catch (e) {}
  DLMEMO = { k: "", d: null };
  var d = ld("dl", {}); delete d[tr]; sv("dl", d); DL.msg = "";
  dlRender(); var g = $("[data-dlget]"); if (g) g.focus({ preventScroll: true });
  toast(T + " download removed");
}
/* Reader lookup: one chapter from a downloaded book, or null. */
async function dlChapter(tr, code, c) {
  if (!dlSupported()) return null;
  try {
    var url = dlUrl(tr, code), d = DLMEMO.k === url ? DLMEMO.d : null;
    if (!d) { var m = await (await caches.open(BIBLE_CACHE)).match(url); if (!m) return null; d = await m.json(); DLMEMO = { k: url, d: d }; }
    var v = d.chapters && d.chapters[c - 1]; if (!v || !v.length) return null;
    return { verses: v, copy: TRN[tr] + ", public domain. Downloaded for offline reading." };
  } catch (e) { return null; }
}

/* Reader lookup from this site's /bible/<tr>/<USFM>.json (also kept in "bc-bible-v1" once read), or null. */
async function siteChapter(tr, code, c) {
  try {
    var d = await getBook(tr, code), v = d.chapters && d.chapters[c - 1]; if (!v || !v.length) return null;
    return { verses: v, text: v.map(function (x) { return x[1]; }).join(" "), copy: TRN[tr] + ", public domain." };
  } catch (e) { return null; }
}

/* ---------- Verse highlights and notes ---------- */
var CURV = null, HLBOOK = 0, HLCH = 0, HLPEND = 0;
var HLC = [["sage", "Amber"], ["gold", "Gold"], ["sky", "Stone"]]; /* keys unchanged for saved highlights; labels follow the gold theme */
function hlKey(v) { return BK[HLBOOK].c + "." + HLCH + ":" + v; }
function hlRef(k) { var m = /^([1-3A-Z]{3})\.(\d+):(\d+)$/.exec(k), bi = m ? BK.findIndex(function (b) { return b.c === m[1]; }) : -1; return bi < 0 ? null : { b: bi, c: +m[2], v: +m[3] }; }
function hlName(c) { var x = HLC.find(function (h) { return h[0] === c; }); return x ? x[1] : ""; }
function verseSpan(v, H) {
  var h = H[hlKey(v[0])] || null, cls = "vs" + (h && h.c ? " hl-" + h.c : "") + (h && h.n ? " hasnote" : "");
  var sr = h ? '<span class="sr">' + (h.c ? ", " + hlName(h.c) + " highlight" : "") + (h.n ? ", has a note" : "") + '</span>' : "";
  return '<span id="v' + v[0] + '" class="' + cls + '" data-v="' + v[0] + '" role="button" tabindex="0" aria-expanded="false"><sup>' + v[0] + '</sup>' + esc(v[1]) +
    (h && h.n ? '<span class="nmark" aria-hidden="true">' + ic("pen") + '</span>' : "") + sr + '</span>';
}
function hlVerse(v) { var x = (CURV || []).find(function (y) { return +y[0] === +v; }); return x ? x[1] : ""; }
function hlLabel() { var t = $("#cver"), m = t && /\(([^()]+)\)\s*$/.exec(t.textContent); return m ? m[1] : "KJV"; }
function hlToggle(v) { var box = $("#hlbox"); if (box && +box.dataset.v === v) { hlClose(true); return; } hlOpen(v); }
function hlOpen(v) {
  var sp = $("#v" + v); if (!sp) return;
  hlClose(false);
  var h = ld("hl", {})[hlKey(v)] || {}, ref = BK[HLBOOK].n + " " + HLCH + ":" + v;
  sp.setAttribute("aria-expanded", "true"); sp.setAttribute("aria-controls", "hlbox");
  sp.insertAdjacentHTML("afterend", '<span class="hlbox" id="hlbox" role="group" aria-label="Highlight and note for ' + esc(ref) + '" data-v="' + v + '">' +
    '<span class="vref" style="display:block">' + esc(ref) + '</span>' +
    '<span class="row" role="group" aria-label="Highlight color">' + HLC.map(function (c) {
      return '<button class="hlsw hl-' + c[0] + '" data-hlc="' + c[0] + '" aria-pressed="' + (h.c === c[0]) + '" aria-label="' + c[1] + ' highlight">' + ic("check") + '</button>';
    }).join("") + '<button class="mini" data-hlc="" aria-pressed="false"' + (h.c ? "" : " disabled") + '>' + ic("x") + 'No color</button></span>' +
    '<label class="f" for="hlnote">Note</label><textarea id="hlnote" maxlength="500" placeholder="A short note. It stays on this device.">' + esc(h.n || "") + '</textarea>' +
    '<span class="row mt"><button class="mini" data-hlsave>' + ic("pen") + 'Save note</button>' + (h.n ? '<button class="mini" data-hldel>Delete note</button>' : "") +
    '<button class="mini" data-hlclose>Close</button></span></span>');
  var f = $(".hlsw[aria-pressed=\"true\"]", $("#hlbox")) || $(".hlsw", $("#hlbox")); if (f) f.focus({ preventScroll: true });
  $("#hlbox").scrollIntoView({ block: "nearest" });
}
function hlClose(refocus) {
  var box = $("#hlbox"); if (!box) return;
  var v = box.dataset.v; box.remove();
  var sp = $("#v" + v); if (sp) { sp.setAttribute("aria-expanded", "false"); sp.removeAttribute("aria-controls"); if (refocus) sp.focus({ preventScroll: true }); }
}
/* Saves one verse's color and note. An entry with neither is removed. */
function hlSet(v, patch) {
  var H = ld("hl", {}), k = hlKey(v), h = H[k] || {};
  if ("c" in patch) h.c = patch.c; if ("n" in patch) h.n = patch.n;
  if (!h.c && !h.n) delete H[k];
  else { h.r = BK[HLBOOK].n + " " + HLCH + ":" + v; h.t = hlVerse(v) || h.t || ""; h.tr = hlLabel(); h.d = Date.now(); H[k] = h; }
  if (!sv("hl", H)) return false;
  var sp = $("#v" + v);
  if (sp) { var ns = document.createElement("span"); ns.innerHTML = verseSpan([v, hlVerse(v)], H); sp.replaceWith(ns.firstChild); }
  return true;
}
function hlRemove(k) {
  var H = ld("hl", {}); if (!H[k]) return;
  if (H[k].n && !confirm(_t("Remove this highlight and its note?"))) return;
  delete H[k]; sv("hl", H); draw(); toast("Removed");
}
/* v12: a chapter in the current language from api.getbible.net (public-domain texts), saved like the others.
   The Russian Synodal numbers most Psalms one lower (Psalm 23 is its 22); synPs maps the KJV number. */
function synPs(c) { return c <= 8 || c >= 148 ? c : c <= 10 ? 9 : c <= 113 ? c - 1 : c <= 115 ? 113 : c === 116 ? 114 : c <= 146 ? c - 1 : 147; }
function locClean(s) { return String(s || "").replace(/[\[\]]/g, "").replace(/\s+/g, " ").replace(/\s+([,.])/g, "$1").trim(); }
async function locChapter(bi, c) {
  var id = I18N.bibleId(), cc = id === "synodal" && bi === 18 ? synPs(c) : c, key = "ch:" + id + ":" + BK[bi].c + "." + cc, o = ld(key, null);
  if (o && o.verses && o.verses.length) return { o: o, cc: cc };
  var ctl = window.AbortController ? new AbortController() : null, tm = setTimeout(function () { if (ctl) ctl.abort(); }, 9000);
  try {
    var r = await fetch("https://api.getbible.net/v2/" + id + "/" + (bi + 1) + "/" + cc + ".json", { signal: ctl ? ctl.signal : undefined });
    if (!r.ok) throw 0;
    var d = await r.json(), vs = (d.verses || []).map(function (v) { return [v.verse, locClean(v.text)]; }).filter(function (v) { return v[1]; });
    if (!vs.length) throw 0;
    var bb = I18N.pack().bible;
    o = { text: vs.map(function (v) { return v[1]; }).join(" "), verses: vs, copy: bb.n + ". " + _t("Public domain. Text via api.getbible.net.") };
    sv(key, o); return { o: o, cc: cc };
  } catch (e) { return null; } finally { clearTimeout(tm); }
}
async function loadText(b, c, verse, force) {
  var bi0 = BK.indexOf(b);
  if (!force && trPref() === "loc") {
    var lg = I18N.lang, got = await locChapter(bi0, c);
    if (!(cur.c === c && BK[cur.b] === b)) return;
    if (got && lg === I18N.lang) {
      var bb = I18N.pack().bible; putText(got.o, bb.n + " (" + bb.ab + ")", verse, lg);
      if (got.cc !== c) { var h2 = $("#chapcard h2"); if (h2) h2.textContent = I18N.bn(bi0) + " " + c + " (" + got.cc + ")"; }
      return;
    }
    /* Not reachable: fall back to the English KJV below. */
    return loadText(b, c, verse, "kjv");
  }
  var id = b.c + "." + c, yvKey = "ch:" + CFG.BIBLE_ID + ":" + id, want = id;
  var stillHere = function () { return cur.c === c && BK[cur.b] === b && want === id; };
  /* 1) YouVersion text saved by this or the earlier site */
  var hit = ld(yvKey, null);
  if (hit && hit.text) { putText(hit, "YouVersion", verse); return; }
  /* 2) YouVersion: direct key (legacy) or server proxy with the key in an env var */
  var yvOff = false; try { yvOff = sessionStorage.getItem("yv") === "off"; } catch (e) {}
  if (CFG.APP_KEY || (!yvOff && location.protocol.indexOf("http") === 0)) {
    try {
      var r = CFG.APP_KEY
        ? await fetch("https://api.youversion.com/v1/bibles/" + CFG.BIBLE_ID + "/passages/" + id + "?format=text", { headers: { "X-YVP-App-Key": CFG.APP_KEY, "Accept": "application/json" } })
        : await fetch(CFG.PROXY + "?bible=" + CFG.BIBLE_ID + "&passage=" + encodeURIComponent(id), { headers: { "Accept": "application/json" } });
      var ct = r.headers.get("content-type") || "";
      if (r.ok && ct.indexOf("json") > -1) {
        var j = await r.json();
        if (j && j.content) { var o = { text: j.content, copy: j.copyright || CFG.ATTRIBUTION }; sv(yvKey, o); if (stillHere()) putText(o, "YouVersion", verse); return; }
        if (j && j.configured === false) { try { sessionStorage.setItem("yv", "off"); } catch (e) {} }
      }
      if (!CFG.APP_KEY && (r.status === 503 || r.status === 404 || r.status === 405 || ct.indexOf("json") < 0)) { try { sessionStorage.setItem("yv", "off"); } catch (e) {} }
    } catch (e) { try { sessionStorage.setItem("yv", "off"); } catch (e2) {} }
  }
  /* 3) Public-domain fallback: KJV or WEB from bible-api.com */
  var tr = force || trPref(); if (tr === "loc") tr = "kjv";
  var fk = "ch:" + tr + ":" + id, NAMES = { kjv: "King James Version", web: "World English Bible" };
  var label = NAMES[tr] + " (" + tr.toUpperCase() + ")";
  var cached = ld(fk, null);
  /* v10: one-chapter books (Obadiah, Philemon, 2 John, 3 John, Jude) were saved by earlier versions with only verse 1,
     because bible-api.com reads "jude+1" as Jude verse 1. Such an entry is dropped and the chapter is loaded again. */
  if (cached && b.ch === 1 && !(cached.verses && cached.verses.length > 1)) { try { localStorage.removeItem(fk); } catch (e) {} cached = null; }
  if (cached && (cached.text || cached.verses)) { if (stillHere()) putText(cached, label, verse); return; }
  /* 3b) A whole translation downloaded for offline reading (Cache Storage) */
  var off = await dlChapter(tr, b.c, c);
  if (off) { if (stillHere()) putText(off, label, verse); return; }
  /* 3c) One-chapter books come from this site's own copy of the book (the same public-domain text) */
  if (b.ch === 1) { var own = await siteChapter(tr, b.c, c); if (own) { sv(fk, own); if (stillHere()) putText(own, label, verse); return; } }
  try {
    var q = (b.n + " " + c).toLowerCase().replace(/ /g, "+");
    var res = await fetch("https://bible-api.com/" + q + "?translation=" + tr);
    if (!res.ok) throw 0;
    var d = await res.json(); if (!d || !d.text) throw 0;
    var o2 = { text: d.text.trim(), verses: (d.verses || []).map(function (v) { return [v.verse, String(v.text).replace(/\s+/g, " ").trim()]; }), copy: NAMES[tr] + ", public domain. Text via bible-api.com." };
    sv(fk, o2); if (stillHere()) putText(o2, label, verse);
  } catch (e) {
    /* bible-api.com unavailable: fall back to this site's copy of the book */
    var own2 = await siteChapter(tr, b.c, c);
    if (own2) { sv(fk, own2); if (stillHere()) putText(own2, label, verse); return; }
    var el = $("#ctext"); if (!el || !stillHere()) return;
    el.className = "ctext small"; el.textContent = navigator.onLine ? "This chapter could not load right now. Use the Bible.com link below, or try again in a moment." : "You are offline. Chapters you have read before are saved on this device.";
    $("#cver").textContent = "Not available";
  }
}
function search() {
  var raw = $("#q").value.trim(), q = raw.toLowerCase(), h = "";
  if (q.length < 2) { $("#res").innerHTML = ""; return; }
  /* v12: book names also match in the current language ("Juan 3:16", "Псалтирь 23"). */
  var bnl = function (i) { return I18N.bn(i).toLowerCase(); };
  var m = raw.match(/^((?:[1-3][\s-]*)?[^\d\s:][^\d:]*?)\s+(\d{1,3})(?::(\d{1,3}))?/);
  if (m) {
    var nm = m[1].toLowerCase().replace(/\s+/g, " ").replace(/^psalm$/, "psalms");
    var bi = BK.findIndex(function (b, i) { return b.n.toLowerCase() === nm || bnl(i) === nm; });
    if (bi < 0) bi = BK.findIndex(function (b, i) { return b.n.toLowerCase().indexOf(nm) === 0 || bnl(i).indexOf(nm) === 0; });
    if (bi > -1 && +m[2] >= 1 && +m[2] <= BK[bi].ch) h += '<div class="row" style="margin:12px 0"><button class="btn" data-open="' + bi + ',' + m[2] + (m[3] ? "," + m[3] : "") + '">Read ' + esc(BK[bi].n + " " + m[2] + (m[3] ? ":" + m[3] : "")) + '</button></div>';
  }
  var books = BK.map(function (b, i) { return b.n.toLowerCase().indexOf(q) > -1 || bnl(i).indexOf(q) > -1 ? '<button class="mini" style="margin:4px 4px 0 0" data-open="' + i + ',1">' + esc(b.n) + '</button>' : ""; }).join("");
  if (books) h += '<div style="margin:12px 0">' + books + '</div>';
  var vs = ALL.concat(SL.map(function (v) { return [v[0], v[1]]; })).filter(function (v) { var x = I18N.verse(v); return v[1].toLowerCase().indexOf(q) > -1 || v[0].toLowerCase().indexOf(q) > -1 || (x[3] && (x[1].toLowerCase().indexOf(q) > -1 || x[0].toLowerCase().indexOf(q) > -1)); });
  var seen = {}; vs = vs.filter(function (v) { if (seen[v[0]]) return false; seen[v[0]] = 1; return true; });
  h += vs.map(function (v) { return vcard(v); }).join("");
  $("#res").innerHTML = h || '<p class="small">No match yet. Try another word, a book name, or a passage like Psalm 23.</p>';
}

/* ---------- STUDY (v10) ----------
   Translation compare (KJV and WEB from this site's /bible/<tr>/<USFM>.json, kept in "bc-bible-v1" once read),
   people and places, a timeline, simple drawn maps and topic studies. Data lives in study.js; nothing leaves the device. */
var ST = { v: "home", map: "israel", topic: "", pf: "all", q: "", cmp: null, focus: "" };
var SVIEWS = [["compare", "Compare"], ["people", "People"], ["places", "Places"], ["timeline", "Timeline"], ["maps", "Maps"], ["topics", "Topics"]];
var SI = {
  compare: '<rect x="3.5" y="4.5" width="7.5" height="15" rx="1.5"/><rect x="13" y="4.5" width="7.5" height="15" rx="1.5"/><path d="M5.8 8.5h3M5.8 11.5h3M5.8 14.5h2M15.3 8.5h3M15.3 11.5h3M15.3 14.5h2"/>',
  people: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19.5c.8-3.2 3-5 5.5-5s4.7 1.8 5.5 5"/><circle cx="16.5" cy="9.5" r="2.4"/><path d="M15.2 14.6c2.4-.4 4.6 1 5.3 4.4"/>',
  places: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.4"/>',
  timeline: '<path d="M12 3v18"/><circle cx="12" cy="6.5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="17.5" r="1.8"/><path d="M14.5 6.5h5M4.5 12h5M14.5 17.5h4"/>',
  maps: '<path d="M3.5 6.5 9 4.5l6 2 5.5-2v13l-5.5 2-6-2-5.5 2Z"/><path d="M9 4.5v13M15 6.5v13"/>',
  topics: '<path d="M5 4.5h11l3 3v12H5Z"/><path d="M8.5 10h7M8.5 13.5h7M8.5 17h4"/>'
};
function sic(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SI[n] + '</svg>'; }
var SDESC = {
  compare: "KJV and WEB side by side, verse by verse",
  people: STUDY.people.length + " people of the Bible, with key verses",
  places: STUDY.places.length + " places, from Ur to Rome",
  timeline: "The story in order, with approximate dates",
  maps: "The Exodus, Israel in Jesus\u2019 time, Paul\u2019s journeys",
  topics: STUDY.topics.length + " topics, from peace to rest"
};
function sref(r) {
  var m = /^(.+?) (\d+)(?::(\d+)(?:-(\d+))?)?$/.exec(r); if (!m) return null;
  var bi = BK.findIndex(function (b) { return b.n === m[1]; }); if (bi < 0) return null;
  return { b: bi, c: +m[2], v: m[3] ? +m[3] : 0, label: (m[1] === "Psalms" ? "Psalm" : m[1]) + " " + m[2] + (m[3] ? ":" + m[3] + (m[4] ? "\u2013" + m[4] : "") : "") };
}
function srefBtn(r) {
  var o = sref(r); if (!o) return "";
  return '<button class="mini sref" data-open="' + o.b + "," + o.c + (o.v ? "," + o.v : "") + '" aria-label="Read ' + esc(o.label) + ' in the Bible">' + esc(o.label) + '</button>';
}
function placeById(id) { return STUDY.places.find(function (p) { return p.id === id; }); }
function openStudy(v, focus, map) {
  if (v && v !== "home" && !SVIEWS.some(function (x) { return x[0] === v; })) v = "home";
  ST.v = v || "home"; ST.focus = focus || ""; if (map && STUDY.maps[map]) ST.map = map;
  if (curTab !== "study") show("study"); else rStudy();
}
function rStudy() {
  var s = $("#study"); if (!s) return;
  s.innerHTML = '<p class="eyebrow">Learn</p><h1>Study <em>the Bible</em></h1><p class="lead">Compare translations, meet the people and places, and follow the story through time. Free, with no account.</p>' +
    '<nav class="snav" aria-label="Study sections"><button class="chip" data-sv="home" aria-pressed="' + (ST.v === "home") + '">Overview</button>' +
    SVIEWS.map(function (x) { return '<button class="chip" data-sv="' + x[0] + '" aria-pressed="' + (ST.v === x[0]) + '">' + x[1] + '</button>'; }).join("") + '</nav>' +
    (ST.v !== "home" && ST.v !== "compare" ? enNote() : "") + '<div id="stbody"' + (ST.v !== "home" && ST.v !== "compare" ? enAttr() : "") + '></div>';
  var V = { home: stHome, compare: stCompare, people: stPeople, places: stPlaces, timeline: stTimeline, maps: stMaps, topics: stTopics };
  (V[ST.v] || stHome)();
  var on = $('.snav [aria-pressed="true"]'), nv = $(".snav");
  if (on && nv) { var r1 = on.getBoundingClientRect(), r0 = nv.getBoundingClientRect(); if (r1.right > r0.right - 8 || r1.left < r0.left) nv.scrollLeft += r1.left - r0.left - 16; }
  if (ST.focus) {
    var f = document.getElementById(ST.focus); ST.focus = "";
    if (f) { setTimeout(function () { f.scrollIntoView({ block: "center" }); f.focus({ preventScroll: true }); f.classList.add("flash"); setTimeout(function () { f.classList.remove("flash"); }, 1600); }, 60); }
  }
  navSync();
}
function stHome() {
  $("#stbody").innerHTML = '<div class="stiles">' + SVIEWS.map(function (x) {
    return '<button class="stile" data-sv="' + x[0] + '"><span class="sico">' + sic(x[0]) + '</span><span class="stt">' + x[1] + '</span><span class="sts">' + esc(SDESC[x[0]]) + '</span></button>';
  }).join("") + '</div>' +
    '<div class="sec"><h2>Start with a <em>topic</em></h2></div><div class="chips">' + STUDY.topics.map(function (t) { return '<button class="chip" data-sv="topics" data-stopic="' + t.id + '">' + esc(t.n) + '</button>'; }).join("") + '</div>' +
    '<footer class="note">Descriptions are short summaries with Scripture references, so you can read each passage yourself. Dates are approximate and some are traditional or debated. Verse text is the King James Version and the World English Bible, both public domain.</footer>';
}

/* Translation compare */
var SBOOKS = {};
function bookUrl(tr, code) { return "/bible/" + tr + "/" + code + ".json"; }
async function getBook(tr, code) {
  var url = bookUrl(tr, code); if (SBOOKS[url]) return SBOOKS[url];
  var d = null, c = null;
  try { if (dlSupported()) { c = await caches.open(BIBLE_CACHE); var m = await c.match(url); if (m) d = await m.json(); } } catch (e) {}
  if (!d) {
    var r = await fetch(url); if (!r.ok) throw new Error("book " + r.status);
    if (c) { try { await c.put(url, r.clone()); } catch (e) {} }
    d = await r.json();
  }
  var ks = Object.keys(SBOOKS); if (ks.length > 5) delete SBOOKS[ks[0]];
  SBOOKS[url] = d; return d;
}
function stCompare() {
  var c = ST.cmp || { b: cur.b || 18, c: cur.c || 23, v: 0 }; ST.cmp = c;
  $("#stbody").innerHTML = '<div class="card"><div class="cmpsel"><div><label class="f" for="cbk">Book</label><select id="cbk">' +
    BK.map(function (b, i) { return '<option value="' + i + '">' + esc(b.n) + '</option>'; }).join("") + '</select></div>' +
    '<div><label class="f" for="cch">Chapter</label><select id="cch"></select></div><div><label class="f" for="cvs">Verse</label><select id="cvs"><option value="0">All</option></select></div></div>' +
    '<p class="small" style="margin:12px 0 0">King James Version (1611, revised 1769) and World English Bible (a modern public-domain update of the 1901 American Standard Version).</p></div>' +
    '<div id="cmpout" aria-live="polite"></div>';
  var bk = $("#cbk"), ch = $("#cch"), vs = $("#cvs");
  var fillCh = function () { var n = BK[c.b].ch, h = ""; for (var i = 1; i <= n; i++) h += '<option value="' + i + '">' + i + '</option>'; ch.innerHTML = h; ch.value = c.c; };
  bk.value = c.b; fillCh();
  bk.onchange = function () { c.b = +bk.value; c.c = 1; c.v = 0; fillCh(); cmpLoad(); };
  ch.onchange = function () { c.c = +ch.value; c.v = 0; cmpLoad(); };
  vs.onchange = function () { c.v = +vs.value; cmpDraw(); };
  cmpLoad();
}
var CMP = null;
async function cmpLoad() {
  var c = ST.cmp, b = BK[c.b], out = $("#cmpout"); if (!out) return;
  out.innerHTML = '<div class="card calm"><p class="small" style="margin:0">Loading ' + esc(b.n + " " + c.c) + '\u2026</p></div>';
  var want = b.c + "." + c.c;
  try {
    var r = await Promise.all([getBook("kjv", b.c), getBook("web", b.c)]);
    if (!ST.cmp || BK[ST.cmp.b].c + "." + ST.cmp.c !== want) return;
    CMP = { k: r[0].chapters[c.c - 1] || [], w: r[1].chapters[c.c - 1] || [] };
    var nums = {}; CMP.k.concat(CMP.w).forEach(function (v) { nums[v[0]] = 1; });
    var vs = $("#cvs"); if (vs) { vs.innerHTML = '<option value="0">All</option>' + Object.keys(nums).map(Number).sort(function (a, z) { return a - z; }).map(function (n) { return '<option value="' + n + '">' + n + '</option>'; }).join(""); vs.value = c.v || 0; }
    cmpDraw();
  } catch (e) {
    out.innerHTML = '<div class="card calm"><p class="small" style="margin:0">' + (navigator.onLine ? "This chapter could not load right now. Please try again in a moment." : "You are offline. Translations you have downloaded in the Bible tab, and chapters you have compared before, work offline.") + '</p></div>';
  }
}
function cmpDraw() {
  var c = ST.cmp, b = BK[c.b], out = $("#cmpout"); if (!out || !CMP) return;
  var K = {}, Wb = {}, nums = {};
  CMP.k.forEach(function (v) { K[v[0]] = v[1]; nums[v[0]] = 1; }); CMP.w.forEach(function (v) { Wb[v[0]] = v[1]; nums[v[0]] = 1; });
  var list = Object.keys(nums).map(Number).sort(function (a, z) { return a - z; }).filter(function (n) { return !c.v || n === c.v; });
  var miss = '<span class="cmiss">Not in this translation\u2019s text.</span>';
  out.innerHTML = '<article class="card calm cmpcard"><div class="cmphead"><h2>' + esc(b.n + " " + c.c) + (c.v ? '<span>:' + c.v + '</span>' : '') + '</h2>' +
    '<button class="mini" data-open="' + c.b + "," + c.c + (c.v ? "," + c.v : "") + '">' + ic("bible") + 'Open in reader</button></div>' +
    '<div class="cmpcols cmplbl" aria-hidden="true"><p class="lbl">KJV</p><p class="lbl">WEB</p></div>' +
    list.map(function (n) {
      return '<div class="cmprow"><p class="cvn">Verse ' + n + '</p><div class="cmpcols">' +
        '<div><p class="lbl cmt">KJV</p><p class="ctv" lang="en">' + (K[n] ? esc(K[n]) : miss) + '</p></div>' +
        '<div><p class="lbl cmt">WEB</p><p class="ctv" lang="en">' + (Wb[n] ? esc(Wb[n]) : miss) + '</p></div></div></div>';
    }).join("") +
    '<p class="copy">King James Version and World English Bible, both public domain.</p></article>';
}

/* People */
function stPeople() {
  $("#stbody").innerHTML = '<div class="card"><label class="f" for="spq">Find a person</label><input id="spq" type="search" placeholder="Name or word, like shepherd" autocomplete="off" value="' + esc(ST.q) + '">' +
    '<div class="segc full" role="group" aria-label="Testament" style="margin-top:12px">' + [["all", "All"], ["OT", "Old Testament"], ["NT", "New Testament"]].map(function (x) {
      return '<button data-sfilt="' + x[0] + '" aria-pressed="' + (ST.pf === x[0]) + '">' + x[1] + '</button>'; }).join("") + '</div></div>' +
    '<p class="small" id="spcount" aria-live="polite" style="margin:4px 6px"></p><div id="splist"></div>';
  $("#spq").oninput = function () { ST.q = this.value; peopleDraw(); };
  peopleDraw();
}
function peopleDraw() {
  var q = ST.q.trim().toLowerCase();
  var L = STUDY.people.filter(function (p) { return (ST.pf === "all" || p.t === ST.pf) && (!q || (p.n + " " + p.g + " " + p.d).toLowerCase().indexOf(q) > -1); });
  $("#spcount").textContent = L.length === 1 ? "1 person" : L.length + " people";
  $("#splist").innerHTML = L.length ? L.map(function (p) {
    return '<article class="card scard" id="pp-' + p.id + '" tabindex="-1" aria-labelledby="pph-' + p.id + '"><p class="vref">' + (p.t === "OT" ? "Old Testament" : "New Testament") + ' \u00B7 ' + esc(p.g) + '</p>' +
      '<h3 id="pph-' + p.id + '">' + esc(p.n) + '</h3><p class="sdesc">' + esc(p.d) + '</p>' +
      '<p class="lbl">Key verses</p><div class="row">' + p.r.map(srefBtn).join("") + '</div>' +
      (p.pl.length ? '<p class="lbl">Places</p><div class="row">' + p.pl.map(function (id) { var pl = placeById(id); return pl ? '<button class="mini splace" data-sv="places" data-splace="' + id + '">' + sic("places") + esc(pl.n) + '</button>' : ""; }).join("") + '</div>' : '') + '</article>';
  }).join("") : '<div class="card"><p class="small" style="margin:0">No one matches yet. Try another name or word.</p></div>';
}

/* Places */
function stPlaces() {
  $("#stbody").innerHTML = '<p class="small" style="margin:14px 6px 0">Tap a reference to read it, or see the place on a map.</p>' + STUDY.places.map(function (p) {
    return '<article class="card scard" id="pl-' + p.id + '" tabindex="-1" aria-labelledby="plh-' + p.id + '"><p class="vref">' + esc(p.g) + '</p>' +
      '<h3 id="plh-' + p.id + '">' + esc(p.n) + '</h3>' + (p.a ? '<p class="aka">Also called ' + esc(p.a) + '</p>' : '') + '<p class="sdesc">' + esc(p.d) + '</p>' +
      '<p class="lbl">Key verses</p><div class="row">' + p.r.map(srefBtn).join("") + '</div>' +
      (p.m.length ? '<div class="row mt">' + p.m.map(function (m) { return '<button class="mini" data-sv="maps" data-smap="' + m + '" data-splace="' + p.id + '">' + sic("maps") + 'Map: ' + esc(STUDY.maps[m].n) + '</button>'; }).join("") + '</div>' : '') + '</article>';
  }).join("");
}

/* Timeline */
function stTimeline() {
  var era = "", h = "";
  STUDY.timeline.forEach(function (t, i) {
    if (t.e !== era) { if (era) h += '</ol>'; era = t.e; h += '<h2 class="tlera">' + esc(era) + '</h2><ol class="tl">'; }
    h += '<li class="tli"><p class="tly">' + esc(t.y) + '</p><h3>' + esc(t.n) + '</h3><p class="sdesc">' + esc(t.d) + '</p><div class="row">' + t.r.map(srefBtn).join("") + '</div></li>';
  });
  $("#stbody").innerHTML = '<div class="card mint"><p class="small" style="margin:0">Dates are approximate. Many early dates are traditional, and scholars differ on some (such as the Exodus). The order follows the biblical story.</p></div>' + h + '</ol>';
}

/* Maps */
function mapSvg(id) {
  var m = STUDY.maps[id], fs = { israel: 22, ane: 14, paul: 13 }[id] || 13, r = id === "israel" ? 8 : 4.8;
  var lab = function (t, x, y, a, cls) {
    var ln = t.split("\n");
    return '<text class="' + cls + '" x="' + x + '" y="' + y + '" text-anchor="' + a + '">' + ln.map(function (s, i) { return '<tspan x="' + x + '" dy="' + (i ? "1.15em" : (ln.length > 1 ? "-0.2em" : "0.35em")) + '">' + esc(s) + '</tspan>'; }).join("") + '</text>';
  };
  var pos = function (p, side, off) {
    var o = off;
    if (side === "l") return [p.x - o, p.y, "end"];
    if (side === "tl") return [p.x - o * 0.6, p.y - o * 1.5, "end"];
    if (side === "bl") return [p.x - o * 0.6, p.y + o * 1.6, "end"];
    if (side === "b") return [p.x, p.y + o * 2, "middle"];
    return [p.x + o, p.y, "start"];
  };
  var h = '<svg class="map map-' + id + '" viewBox="0 0 ' + m.w + ' ' + m.h + '" style="font-size:' + fs + 'px;--pr:' + r + '" role="group" aria-label="Map: ' + esc(m.n) + '">' +
    '<rect class="sea" width="' + m.w + '" height="' + m.h + '"/>' +
    '<path class="land" d="' + m.land + '"/>' + (m.lakes ? '<path class="lake" d="' + m.lakes + '"/>' : '') + (m.rivers ? '<path class="river" d="' + m.rivers + '"/>' : '') +
    m.labels.map(function (l) { return lab(l.t, l.x, l.y, "middle", "ml ml-" + l.c); }).join("") +
    m.routes.map(function (rt) { return '<path class="route rt-' + rt.id + '" d="' + rt.d + '"><title>' + esc(rt.n) + '</title></path>'; }).join("") +
    m.dots.map(function (d) { var q = pos(d, d.s || "r", 6); return '<g class="mdot"><circle cx="' + d.x + '" cy="' + d.y + '" r="2.6"><title>' + esc(d.n) + '</title></circle>' + (d.s ? lab(d.n, q[0], q[1], q[2], "ml ml-dot") : "") + '</g>'; }).join("") +
    m.pins.map(function (p) {
      var q = pos(p, p.s, r + 4);
      return '<a class="pin" href="#pl-' + p.id + '" data-splace="' + p.id + '" aria-label="' + esc(p.n) + ', open place details"><circle class="halo" cx="' + p.x + '" cy="' + p.y + '" r="' + (r * 2.6) + '"/><circle class="dotp" cx="' + p.x + '" cy="' + p.y + '" r="' + r + '"/>' + lab(p.n, q[0], q[1], q[2], "ml ml-pin") + '</a>';
    }).join("") + '</svg>';
  return h;
}
function stMaps() {
  var id = ST.map, m = STUDY.maps[id];
  $("#stbody").innerHTML = '<div class="segc full mapseg" role="group" aria-label="Choose a map">' + Object.keys(STUDY.maps).map(function (k) {
      return '<button data-smap="' + k + '" aria-pressed="' + (k === id) + '">' + esc({ ane: "Exodus", israel: "Jesus\u2019 time", paul: "Paul" }[k] || STUDY.maps[k].n) + '</button>'; }).join("") + '</div>' +
    '<figure class="card mapcard"><h2>' + esc(m.n) + '</h2><p class="vref" style="margin:2px 0 12px">' + esc(m.sub) + '</p>' +
    '<div class="mapwrap mw-' + id + '" tabindex="0" role="region" aria-label="' + esc(m.n) + ' map' + (id !== "israel" ? ", scrolls sideways on small screens" : "") + '">' + mapSvg(id) + '</div>' +
    (m.routes.length ? '<ul class="legend">' + m.routes.map(function (rt) { return '<li><svg viewBox="0 0 34 8" aria-hidden="true"><path class="route rt-' + rt.id + '" d="M2 4h30"/></svg>' + esc(rt.n) + '</li>'; }).join("") + '</ul>' : '') +
    '<p class="small mhint" id="mhint" hidden>Swipe the map sideways to see all of it. Tap a place for details.</p>' +
    '<figcaption class="small">' + esc(m.note) + ' Coastlines simplified from Natural Earth.</figcaption></figure>' +
    '<p class="hdr">Places on this map</p><div class="list">' + m.pins.map(function (p) {
      return '<button class="li" data-sv="places" data-splace="' + p.id + '"><span class="ic">' + sic("places") + '</span><span class="t"><b>' + esc(p.n) + '</b><span>' + esc(placeById(p.id).g) + '</span></span>' + ic("chev").replace("<svg", '<svg class="chev"') + '</button>';
    }).join("") + '</div>';
  var w = $(".mapwrap");
  w.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest("[data-splace]"); if (!a) return; e.preventDefault(); openStudy("places", "pl-" + a.getAttribute("data-splace")); });
  var tgt = ST.mapFocus; ST.mapFocus = "";
  requestAnimationFrame(function () {
    var svg = $("svg.map", w); if (!svg || w.scrollWidth <= w.clientWidth + 2) return;
    var k = svg.getBoundingClientRect().width / m.w, p = tgt && m.pins.find(function (x) { return x.id === tgt; });
    var cx = p ? p.x : { ane: 290, paul: 400 }[id] || m.w / 2;
    w.scrollLeft = Math.max(0, cx * k - w.clientWidth / 2);
    var hn = $("#mhint"); if (hn) hn.hidden = false;
    if (p) { var el = $('[data-splace="' + p.id + '"]', svg); if (el) { el.classList.add("hot"); setTimeout(function () { el.classList.remove("hot"); }, 2400); } }
  });
}

/* Topics */
function stTopics() {
  var t = STUDY.topics.find(function (x) { return x.id === ST.topic; });
  $("#stbody").innerHTML = '<div class="chips tchips" role="group" aria-label="Topics">' + STUDY.topics.map(function (x) { return '<button class="chip" data-stopic="' + x.id + '" aria-pressed="' + (t && t.id === x.id) + '">' + esc(x.n) + '</button>'; }).join("") + '</div>' +
    '<div id="sttopic" aria-live="polite">' + (t ? '<div class="sec" id="tp-' + t.id + '" tabindex="-1"><h2>' + esc(t.n) + '</h2></div><p class="small" style="margin:-4px 6px 6px">' + esc(t.s) + ' ' + t.v.length + ' passages.</p>' +
      t.v.map(function (v) {
        var o = sref(v[0]), lbl = o ? o.label : v[0];
        return '<div class="card"><p class="vref">' + esc(lbl) + ' (KJV)</p><p class="verse">\u201C' + esc(v[1]) + '\u201D</p>' +
          '<div class="row">' + (o ? '<button class="mini" data-open="' + o.b + "," + o.c + (o.v ? "," + o.v : "") + '" aria-label="Read ' + esc(lbl) + ' in context">' + ic("bible") + 'In context</button>' : '') +
          '<button class="mini" data-save="' + esc(lbl) + '" data-text="' + esc(v[1]) + '">' + ic("heart") + 'Save</button>' +
          '<button class="mini" data-share="' + esc(lbl) + '" data-text="' + esc(v[1]) + '">' + ic("share") + 'Share</button></div></div>';
      }).join("") : '<div class="card"><p class="small" style="margin:0">Choose a topic to see what Scripture says about it, with each passage ready to read in context.</p></div>') + '</div>';
}
function studyClick(e) {
  var b = e.target.closest("button"); if (!b) return; var D = b.dataset;
  if (D.sfilt) { ST.pf = D.sfilt; $$("[data-sfilt]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); peopleDraw(); return true; }
  if (D.smap && !D.sv) { ST.map = D.smap; stMaps(); var f = $('[data-smap="' + D.smap + '"]'); if (f) f.focus({ preventScroll: true }); return true; }
  if (D.stopic && !D.sv) { ST.topic = D.stopic; stTopics(); var tp = $("#tp-" + D.stopic); if (tp) { tp.scrollIntoView({ block: "start" }); tp.focus({ preventScroll: true }); } return true; }
  return false;
}
function studyNav(D) {
  if (D.stopic) ST.topic = D.stopic;
  if (D.smap) { ST.map = D.smap; ST.mapFocus = D.splace || ""; openStudy("maps"); return; }
  if (D.sv === "topics" && D.stopic) { openStudy("topics", "tp-" + D.stopic); return; }
  openStudy(D.sv, D.splace ? "pl-" + D.splace : "");
}

/* ---------- MORE ---------- */
function addNote(t) { var n = ld("notes", []); n.unshift({ d: new Date().toLocaleDateString(), t: t }); sv("notes", n); }
function rMore() {
  var rem = ld("remind", { on: false, time: "08:00" }), native = !!(cap() && cap().Plugins && cap().Plugins.LocalNotifications);
  var th = ld("theme", "system"), vid = voiceId();
  $("#more").innerHTML = topbar() +
    '<p class="eyebrow">Your space</p><h1>Kept <em>close</em></h1><p class="lead">Everything here stays on this device. No account needed.</p>' +
    '<div class="sec"><h2>Saved <em>verses</em></h2></div><div id="favs"></div>' +
    '<div class="sec"><h2>Highlights &amp; <em>notes</em></h2></div><div id="hls"></div>' +
    '<div class="sec"><h2>Journal</h2></div>' +
    '<div class="card mint"><p class="lbl" style="margin-top:0">Today\u2019s prompt</p><p class="enc" style="margin:4px 0 12px">' + esc(TODAY.q) + '</p>' +
    '<label class="sr" for="note">Journal entry</label><textarea id="note" placeholder="Write freely. Only you can see this."></textarea><div class="row mt"><button class="btn" id="addNote">' + ic("pen") + 'Save entry</button></div></div><div id="notes"></div>' +
    '<p class="hdr" id="langhdr">Language</p><div class="list"><button class="li" data-lang-open aria-labelledby="langhdr langcur"><span class="ic" style="background:#5856d6">' + GLOBE + '</span><span class="t"><b id="langcur" data-noi18n>' + esc(langName(I18N.lang)) + '</b><span data-noi18n>English \u00B7 Espa\u00F1ol \u00B7 Portugu\u00EAs \u00B7 \u0420\u0443\u0441\u0441\u043A\u0438\u0439 \u00B7 Fran\u00E7ais</span></span>' + ic("chev").replace("<svg", '<svg class="chev"') + '</button></div>' +
    '<p class="hdr">Appearance</p><div class="list"><div class="li static wrap"><div class="segc full" role="group" aria-label="Appearance">' +
    [["light", "Light", "sun"], ["dark", "Dark", "moon"], ["system", "System", "half"]].map(function (o) { return '<button data-theme="' + o[0] + '" aria-pressed="' + (th === o[0]) + '">' + ic(o[2]) + o[1] + '</button>'; }).join("") + '</div></div></div>' +
    '<p class="foot">System follows your phone\u2019s Light or Dark setting.</p>' +

    '<p class="hdr" id="vhdr">Voice</p>' + (I18N.lang === "en" ? "" : '<p class="foot" style="margin:-2px 16px 10px">Read-aloud in this language uses your device\u2019s voice.</p>') + '<div class="list" role="radiogroup" aria-labelledby="vhdr">' + VOICES.map(function (v) {
      var on = v.id === vid;
      return '<div class="li static vrow"><label><input type="radio" name="voice" value="' + v.id + '"' + (on ? " checked" : "") + '>' +
        '<span class="avatar" style="background:' + v.c + '" aria-hidden="true">' + (v.id === "device" ? ic("wave").replace("<svg", '<svg width="16" height="16"') : v.n[0]) + '</span>' +
        '<span class="t"><b>' + esc(v.n) + (v.id === DEFAULT_VOICE ? ' <span style="display:inline;font-size:13px;color:var(--label-2)">\u00B7 Default</span>' : '') + '</b><span>' + esc(v.d) + '</span></span></label>' +
        '<button class="mini" data-preview="' + v.id + '" data-label="Preview" aria-pressed="false" aria-label="Preview ' + esc(v.n) + '">' + ic("play") + '<span>Preview</span></button></div>';
    }).join("") + '</div>' +
    '<p class="foot">Natural voices are open-source Kokoro voices, recorded ahead of time and free to use. Heart reads everything. The other voices read Sleep and guided prayers, and use the on-device voice below for anything else, or Heart until it is downloaded. Voices are AI-generated.</p>' +

    '<p class="hdr">Natural voice for Bible chapters</p><div class="list"><div class="li static wrap" id="kobox">' + koRow() + '</div></div>' +
    '<p class="foot">Runs on this device (no account, no cost). Downloaded once from Hugging Face and saved by your browser. Without it, chapters use your device voice.</p>' +

    '<p class="hdr">Music</p><div class="list">' +
    '<div class="li static"><span class="ic" style="background:#ff2d55">' + ic("note") + '</span><span class="t"><b id="mulbl">Background music</b></span><label class="switch"><input type="checkbox" id="muOn" aria-labelledby="mulbl"' + (musicOn() ? " checked" : "") + '><span></span></label></div>' +
    '<div class="li static wrap"><span class="ic" style="background:#8e8e93">' + ic("spk") + '</span><span class="t"><b><label for="muVol">Volume</label></b></span><input type="range" id="muVol" class="full" min="0" max="100" step="1" value="' + Math.round(MU.s.vol * 100) + '" style="--p:' + Math.round(MU.s.vol * 100) + '%"></div>' +
    '<div class="li static wrap"><span class="ic" style="background:#c4a265">' + ic("sparkle") + '</span><span class="t"><b id="trlbl">Soundscape</b></span><div class="tracks full" role="group" aria-labelledby="trlbl">' +
    MUSIC.map(function (t) { return '<button class="chip" data-track="' + t.id + '" aria-pressed="' + (MU.s.track === t.id) + '">' + esc(t.n) + '</button>'; }).join("") + '</div></div></div>' +
    '<p class="foot">Original ambient music by Gwynn LLC. It plays softly under the voice and pauses when you leave the app.</p>' +

    '<p class="hdr">Reminders</p><div class="list">' +
    '<div class="li static"><span class="ic" style="background:#ff3b30">' + ic("bell") + '</span><span class="t"><b id="remlbl">Daily verse reminder</b><span>' + (native ? "A gentle reminder each day." : "Available in the iPhone and Android app.") + '</span></span>' +
    '<label class="switch"><input type="checkbox" id="remOn" aria-labelledby="remlbl"' + (rem.on && native ? " checked" : "") + (native ? "" : " disabled") + '><span></span></label></div>' +
    '<div class="li static"><span class="ic" style="background:#ff9500">' + ic("sun") + '</span><span class="t"><b><label for="remTime">Reminder time</label></b></span><input id="remTime" type="time" value="' + esc(rem.time || "08:00") + '" style="width:136px;flex:none;background:var(--fill);padding:6px 8px;font-size:16px"' + (native ? "" : " disabled") + '></div></div>' +

    '<div class="sec" id="help"><h2>If you need <em>someone</em> now</h2></div>' +
    '<div class="card help"><p style="margin-top:0">If you are thinking about harming yourself, or you are in danger, please reach out right away. You deserve support.</p>' +
    '<div class="row"><a class="btn" href="tel:988">' + ic("phone") + 'Call 988</a><a class="btn ghost" href="sms:988">' + ic("msg") + 'Text 988</a><a class="btn ghost" href="tel:911">' + ic("phone") + 'Call 911</a></div>' +
    '<p class="small" style="margin-bottom:0">988 is the Suicide &amp; Crisis Lifeline in the US, free and open 24 hours a day. For an emergency, call 911. Outside the US, contact your local emergency number or crisis line.</p></div>' +

    '<div class="sec"><h2>Study</h2></div><div class="list"><button class="li" data-sv="home"><span class="ic">' + sic("maps") + '</span><span class="t"><b>Study the Bible</b><span>Compare translations, people, places, timeline, maps and topics</span></span>' + ic("chev").replace("<svg", '<svg class="chev"') + '</button></div>' +
    '<div class="sec"><h2>About</h2></div><div class="list">' +
    '<a class="li" href="/about.html"><span class="ic" style="background:#c4a265">' + ic("sparkle") + '</span><span class="t"><b>About The Bible Companion</b><span>What it is and who makes it</span></span>' + ic("chev").replace("<svg", '<svg class="chev"') + '</a>' +
    '<a class="li" href="privacy.html"><span class="ic" style="background:#34c759">' + ic("shield") + '</span><span class="t"><b>Privacy &amp; terms</b><span>No account, no ads, no tracking</span></span>' + ic("chev").replace("<svg", '<svg class="chev"') + '</a>' +
    '<a class="li" href="mailto:gwynnllc@proton.me?subject=The%20Bible%20Companion"><span class="ic" style="background:#007aff">' + ic("mail") + '</span><span class="t"><b>Contact support</b><span>gwynnllc@proton.me</span></span>' + ic("chev").replace("<svg", '<svg class="chev"') + '</a></div>' +
    '<p class="small" style="text-align:center;margin-top:18px">The Bible Companion is always free, with no ads and no account. It offers Scripture and encouragement, and is not medical, mental health, or professional counseling. Featured verses are King James Version (public domain).<br>\u00A9 2026 Gwynn LLC</p>';
  $("#addNote").onclick = function () { var v = $("#note").value.trim(); if (!v) return toast("Write something first."); addNote(v); $("#note").value = ""; draw(); toast("Entry saved"); };
  $("#remOn").onchange = function () { remind(this.checked); };
  $("#muOn").onchange = function () { setMusic(this.checked); };
  $("#muVol").oninput = function () { this.style.setProperty("--p", this.value + "%"); MU.setVol(this.value / 100); };
  $$('input[name="voice"]').forEach(function (r) { r.onchange = function () { if (!PREMIUM.voiceAllowed(this.value)) { PREMIUM.showPaywall("voices.extra"); var c = $('input[name="voice"][value="' + voiceId() + '"]'); if (c) c.checked = true; return; } sv("voice", this.value); var l = $("#vlabel"); if (l && I18N.lang === "en") l.textContent = "Voice: " + voiceName(this.value); toast("Voice: " + voiceName(this.value)); }; });
  $("#remTime").onchange = function () { var r = ld("remind", { on: false, time: "08:00" }); r.time = this.value || "08:00"; sv("remind", r); if (r.on) remind(true); };
  draw();
}
function draw() {
  if (!$("#favs")) return;
  var f = ld("favs", []);
  $("#favs").innerHTML = f.length ? f.map(function (x) {
    return '<div class="card"><p class="vref">' + esc(I18N.refL(x.r)) + '</p><p class="verse">\u201C' + esc(x.t) + '\u201D</p><div class="row"><button class="mini" data-share="' + esc(x.r) + '" data-text="' + esc(x.t) + '">' + ic("share") + 'Share</button><button class="mini" data-rm="' + esc(x.r) + '">Remove</button></div></div>';
  }).join("") : '<div class="card"><p class="small" style="margin:0">No saved verses yet. Tap Save on any verse to keep it here.</p></div>';
  var H = ld("hl", {}), ks = Object.keys(H).filter(function (k) { return hlRef(k); }).sort(function (a, b) { return (H[b].d || 0) - (H[a].d || 0); });
  $("#hls").innerHTML = ks.length ? ks.map(function (k) {
    var h = H[k], o = hlRef(k);
    return '<div class="card hlcard"><p class="vref">' + (h.c ? '<span class="dotc hl-' + h.c + '" role="img" aria-label="' + hlName(h.c) + ' highlight"></span>' : '') + esc(I18N.refL(h.r)) + (h.tr ? ' (' + esc(h.tr) + ')' : '') + '</p>' +
      (h.t ? '<p class="verse">\u201C' + esc(h.t) + '\u201D</p>' : '') + (h.n ? '<p class="hnote"><span class="sr">Your note: </span>' + esc(h.n) + '</p>' : '') +
      '<div class="row"><button class="mini" data-hledit="' + o.b + ',' + o.c + ',' + o.v + '" aria-label="Open ' + esc(h.r) + ' to edit">' + ic("pen") + 'Open</button>' +
      (h.t ? '<button class="mini" data-share="' + esc(h.r) + '" data-text="' + esc(h.t) + '">' + ic("share") + 'Share</button>' : '') +
      '<button class="mini" data-hlrm="' + esc(k) + '" aria-label="Remove ' + esc(h.r) + ' highlight">Remove</button></div></div>';
  }).join("") : '<div class="card"><p class="small" style="margin:0">No highlights yet. In the Bible tab, tap any verse to highlight it or add a note.</p></div>';
  var n = ld("notes", []);
  $("#notes").innerHTML = n.map(function (x, i) {
    return '<div class="card"><p class="vref">' + esc(x.d) + '</p><p style="white-space:pre-wrap;margin:8px 0 12px">' + esc(x.t) + '</p><button class="mini" data-dn="' + i + '">Delete</button></div>';
  }).join("");
}
async function remind(on) {
  var c = cap(), LN = c && c.Plugins && c.Plugins.LocalNotifications, r = ld("remind", { on: false, time: "08:00" });
  if (!LN) { toast("Daily reminders work in the app version."); var el = $("#remOn"); if (el) el.checked = false; return; }
  try {
    await LN.cancel({ notifications: [{ id: 1 }] });
    if (!on) { r.on = false; sv("remind", r); toast("Reminder turned off"); return; }
    var p = await LN.requestPermissions();
    if (p.display !== "granted") { toast("Notifications are turned off in Settings."); $("#remOn").checked = false; return; }
    var hm = (r.time || "08:00").split(":"), v = devFor(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
    await LN.schedule({ notifications: [{ id: 1, title: _t("A quiet minute"), body: "\u201C" + v.v.slice(0, 90) + (v.v.length > 90 ? "\u2026" : "") + "\u201D " + v.r, schedule: { on: { hour: +hm[0], minute: +hm[1] }, repeats: true, allowWhileIdle: true } }] });
    r.on = true; sv("remind", r); toast("Reminder set for " + r.time);
  } catch (e) { toast("Could not set the reminder."); }
}
function isDark() { var t = ld("theme", "system"); return t === "dark" || (t !== "light" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches); }
function themeColor() {
  var meta = $('meta[name="theme-color"]'); if (!meta) return;
  meta.setAttribute("content", curTab === "sleep" ? "#070707" : isDark() ? "#070707" : "#f4efe6");
}
function setTheme(t) {
  sv("theme", t);
  if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t); else document.documentElement.removeAttribute("data-theme");
  $$("[data-theme]").forEach(function (b) { if (b.tagName === "BUTTON") b.setAttribute("aria-pressed", String(b.dataset.theme === t)); });
  themeColor(); flipUi();
}
/* One-tap day/night switch in the top bar (matches Selah). */
function flipUi() {
  var d = isDark();
  $$("[data-themeflip]").forEach(function (b) { b.innerHTML = ic(d ? "sun" : "moon"); b.setAttribute("aria-label", d ? "Switch to day mode" : "Switch to night mode"); b.setAttribute("aria-pressed", String(d)); });
}

/* ---------- MUSIC: original ambient loops (Gwynn LLC), Web Audio for gapless looping, volume and ducking ----------
   Settings in localStorage "music": {on, vol, track}. On by default. Never starts before a tap.
   Web Audio follows the iPhone ring/silent switch; the music pauses when the app goes to the background. */
var MUSIC = [
  { id: "twilight", n: "Twilight", src: "/music/twilight.m4a" },
  { id: "still-waters", n: "Still Waters", src: "/music/still-waters.m4a" },
  { id: "gentle-rain", n: "Gentle Rain", src: "/music/gentle-rain.m4a" },
  { id: "morning-light", n: "Morning Light", src: "/music/morning-light.m4a" }
];
var MU = {
  s: (function () { var d = { on: true, vol: 0.25, track: "twilight" }, m = ld("music", d); return { on: m.on !== false, vol: typeof m.vol === "number" ? Math.min(1, Math.max(0, m.vol)) : .25, track: MUSIC.some(function (t) { return t.id === m.track; }) ? m.track : "twilight" }; })(),
  ctx: null, gain: null, src: null, bufs: {}, playing: false, ducked: false, want: false,
  save: function () { sv("music", this.s); },
  level: function () { return this.s.vol * (this.ducked ? 0.32 : 1); },
  ensure: function () {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    if (!this.ctx) { this.ctx = new AC(); this.gain = this.ctx.createGain(); this.gain.gain.value = 0; this.gain.connect(this.ctx.destination); }
    if (this.ctx.state === "suspended" && !document.hidden) { try { this.ctx.resume(); } catch (e) {} }
    return this.ctx;
  },
  load: function (id) {
    var t = MUSIC.find(function (x) { return x.id === id; }) || MUSIC[0], me = this;
    if (me.bufs[t.id]) return me.bufs[t.id];
    me.bufs[t.id] = fetch(t.src).then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (ab) {
      return new Promise(function (res, rej) { var p = me.ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
    }).catch(function (e) { delete me.bufs[t.id]; throw e; });
    return me.bufs[t.id];
  },
  ramp: function (to, secs) {
    if (!this.ctx) return; var g = this.gain.gain, n = this.ctx.currentTime;
    g.cancelScheduledValues(n); g.setValueAtTime(g.value, n); g.linearRampToValueAtTime(to, n + Math.max(.05, secs));
  },
  /* Call only from a tap (or after one). Fades in over 3 s. */
  start: function (fade) {
    if (!this.s.on) return; this.want = true;
    if (!this.ensure()) return; var me = this;
    if (me.playing) { me.ramp(me.level(), fade || 1.5); return; }
    me.playing = true;
    me.load(me.s.track).then(function (buf) {
      if (!me.want) { me.playing = false; return; }
      var src = me.ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(me.gain);
      src.start(0); me.src = src; me.ramp(me.level(), fade || 3);
    }).catch(function () { me.playing = false; });
    musicUi();
  },
  stop: function (fade) {
    this.want = false; if (!this.ctx || !this.playing) { this.playing = false; musicUi(); return; }
    var me = this, src = me.src; me.ramp(0, fade || 1.2); me.playing = false; me.src = null;
    setTimeout(function () { try { src && src.stop(); } catch (e) {} }, ((fade || 1.2) + .1) * 1000);
    musicUi();
  },
  duck: function (on) { this.ducked = on; if (this.playing) this.ramp(this.level(), on ? .4 : 1.4); },
  setVol: function (v) { this.s.vol = v; this.save(); if (this.playing) this.ramp(this.level(), .15); },
  setTrack: function (id) {
    this.s.track = id; this.save();
    if (this.playing) { var me = this; me.stop(1.2); setTimeout(function () { me.start(2); }, 1300); }
    else if (this.s.on) this.start(2);
  }
};
function musicOn() { return MU.s.on; }
function setMusic(on) { MU.s.on = !!on; MU.save(); if (on) MU.start(2); else MU.stop(1); musicUi(); }
function musicUi() {
  var on = MU.s.on;
  $$("[data-music]").forEach(function (b) { b.setAttribute("aria-pressed", String(on)); b.innerHTML = ic(on ? "note" : "mute"); b.setAttribute("aria-label", on ? "Turn music off" : "Turn music on"); });
  var c = $("#muOn"); if (c) c.checked = on;
}
document.addEventListener("visibilitychange", function () {
  if (!MU.ctx) return;
  try { if (document.hidden) MU.ctx.suspend(); else if (MU.playing) MU.ctx.resume(); } catch (e) {}
});

/* ---------- On-device Kokoro download row ---------- */
function koSupported() { return typeof WebAssembly === "object" && "caches" in window && location.protocol.indexOf("http") === 0; }
function koRow() {
  if (!koSupported()) return '<span class="ic" style="background:#8e8e93">' + ic("dl") + '</span><span class="t"><b>Not available here</b><span>This device can\u2019t run the voice model. Chapters use the device voice.</span></span>';
  if (kokoroWanted()) return '<span class="ic" style="background:#34c759">' + ic("check") + '</span><span class="t"><b>Downloaded</b><span>Chapters read in your chosen voice.</span></span><button class="mini" data-kodel>Remove</button>';
  return '<span class="ic" style="background:#c4a265">' + ic("dl") + '</span><span class="t"><b>Download natural voice</b><span>One time, ' + KOKORO.SIZE + '. Best on Wi\u2011Fi.</span></span><button class="mini" data-koget>' + ic("dl") + '<span>Get</span></button>';
}
function koDownload(btn) {
  var box = $("#kobox"); if (!box) return;
  btn.disabled = true; $("span", btn).textContent = "0%";
  if (!$(".prog", box)) box.insertAdjacentHTML("beforeend", '<div class="prog" role="progressbar" aria-label="Voice download" aria-valuemin="0" aria-valuemax="100"><i></i></div>');
  kokoroLoad(function (f, total) {
    var pct = Math.round(f * 100), pr = $(".prog", box); if (pr) { $("i", pr).style.width = pct + "%"; pr.setAttribute("aria-valuenow", pct); }
    var s = $("span", btn); if (s) s.textContent = pct + "%";
  }).then(function () { sv("kokoro", "on"); box.innerHTML = koRow(); toast("Natural voice ready"); },
    function () { box.innerHTML = koRow(); toast("Download didn\u2019t finish. Check your connection."); });
}
function koRemove() {
  sv("kokoro", ""); KOKORO.tts = null; KOKORO.loading = null;
  try { caches.delete("transformers-cache"); } catch (e) {}
  var box = $("#kobox"); if (box) box.innerHTML = koRow(); toast("Voice removed from this device");
}

/* ---------- Navigation bar: large title collapses into it on scroll ---------- */
var NAMES = { home: "Home", sleep: "Sleep", pray: "Pray", bible: "Bible", study: "Study", more: "More" };
function navSync() {
  var t = $(".nb-title"); if (!t) return;
  var sec = $("#" + curTab), h = sec && $("h1", sec);
  if (h && I18N.lang !== "en") I18N.run(h);
  t.textContent = h ? h.textContent : NAMES[curTab] || "";
  onScroll();
}
function onScroll() {
  var nb = $(".navbar"); if (!nb) return;
  var sec = $("#" + curTab), h = sec && $("h1", sec), lim = h ? h.getBoundingClientRect().bottom : 60;
  nb.classList.toggle("scrolled", lim < 50 + (parseFloat(getComputedStyle(nb).paddingTop) || 0));
}
addEventListener("scroll", function () { requestAnimationFrame(onScroll); }, { passive: true });

/* ---------- Now playing bar (read-aloud player) ---------- */
function npShow(title, voice) {
  var np = $("#np"); if (!np) return;
  $("b", np).textContent = title || "Read aloud";
  $(".t span", np).textContent = voice === "device" ? "Device voice" : voiceName(voice) + " \u00B7 natural voice";
  np.classList.add("on"); document.body.classList.add("playing");
}
function npHide() { var np = $("#np"); if (np) np.classList.remove("on"); document.body.classList.remove("playing"); }

/* ---------- Welcome moment (first open) and first-tap music ---------- */
function welcome() {
  if (ld("welcomed", 0)) {
    var once = function () { removeEventListener("click", once, true); removeEventListener("touchend", once, true); if (MU.s.on) MU.start(3); };
    addEventListener("click", once, true); addEventListener("touchend", once, true);
    return;
  }
  var w = document.createElement("div");
  w.className = "welcome"; w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true"); w.setAttribute("aria-labelledby", "wtitle");
  w.innerHTML = '<div class="sky"><div class="stars"></div></div><img src="/icons/icon-192.png" alt="" width="76" height="76"><h1 id="wtitle">Welcome</h1>' +
    '<p>A quiet place for Scripture, prayer and rest.</p><button class="btn light" id="wgo">Tap to begin</button><p class="fine">Soft music will play. Turn it off anytime with the note button.</p>';
  document.body.appendChild(w);
  var go = function (e) {
    if (e) e.preventDefault();
    sv("welcomed", 1); if (MU.s.on) MU.start(3);
    w.classList.add("out"); setTimeout(function () { w.remove(); }, 800);
    var m = $("#main"); if (m) m.focus({ preventScroll: true });
  };
  w.addEventListener("click", go);
  setTimeout(function () { var b = $("#wgo"); if (b) b.focus(); }, 50);
}

/* ---------- LANGUAGE (v12): globe pill in the top bar and a row in More open the picker ---------- */
var GLOBE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M2.8 12h18.4"/><path d="M12 2.8a14 14 0 0 1 3.6 9.2A14 14 0 0 1 12 21.2 14 14 0 0 1 8.4 12 14 14 0 0 1 12 2.8Z"/></svg>';
function langName(l) { var x = I18N.langs.find(function (y) { return y[0] === l; }); return x ? x[1] : l; }
function langUi() {
  $$(".lcode").forEach(function (e) { e.textContent = I18N.lang.toUpperCase(); });
  $$(".lpill").forEach(function (b) { b.setAttribute("aria-label", "Language"); b.title = langName(I18N.lang); });
}
var LANGRET = null;
function langPicker() {
  langClose(true); LANGRET = document.activeElement;
  var w = document.createElement("div");
  w.className = "lmodal"; w.id = "langm"; w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true"); w.setAttribute("aria-labelledby", "langt");
  w.innerHTML = '<div class="lm"><div class="lglobe" aria-hidden="true">' + GLOBE + '</div><h2 id="langt">Select language</h2><div class="lopts">' +
    I18N.langs.map(function (l) { return '<button class="lopt" data-setlang="' + l[0] + '" lang="' + l[0] + '" aria-pressed="' + (l[0] === I18N.lang) + '" data-noi18n>' + l[1] + '</button>'; }).join("") +
    '</div><button class="lcancel" data-langclose>Cancel</button></div>';
  document.body.appendChild(w);
  w.addEventListener("click", function (e) { if (e.target === w) langClose(); });
  w.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { e.preventDefault(); langClose(); return; }
    if (e.key === "Tab") { var f = $$("button", w), a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  });
  requestAnimationFrame(function () { w.classList.add("on"); var on = $('[aria-pressed="true"]', w) || $("button", w); if (on) on.focus({ preventScroll: true }); });
}
function langClose(now_) {
  var w = $("#langm"); if (!w) return;
  w.removeAttribute("id"); w.classList.remove("on");
  if (now_) w.remove(); else setTimeout(function () { w.remove(); }, 220);
  if (LANGRET && LANGRET.focus && document.body.contains(LANGRET)) LANGRET.focus({ preventScroll: true }); LANGRET = null;
}
/* Re-render in the new language; the English originals stay in the DOM pass, so nothing else needs to change. */
I18N.onChange(function () {
  TODAY = devFor(now); langUi(); flipUi(); musicUi();
  if (!curTab) return;
  var y = scrollY, onCh = curTab === "bible" && cur.c ? cur.c : 0;
  R[curTab](); themeColor(); navSync();
  if (onCh) open_(cur.b, onCh); else scrollTo(0, Math.min(y, document.documentElement.scrollHeight));
  haptic();
});

/* ---------- ROUTER ---------- */
var R = { home: rHome, sleep: rSleep, pray: function () { rPray(); }, bible: rBible, study: rStudy, more: rMore }, curTab = null;
function show(t, focus) {
  if (TABS.indexOf(t) < 0) t = "home";
  if (t !== curTab) stopSpeech(true);
  curTab = t;
  TABS.forEach(function (s) { $("#" + s).hidden = s !== t; });
  $$(".tabbar button").forEach(function (n) { if (n.dataset.t === t) n.setAttribute("aria-current", "page"); else n.removeAttribute("aria-current"); });
  document.body.classList.toggle("night", t === "sleep");
  R[t]();
  themeColor(); flipUi(); navSync();
  try { history.replaceState(null, "", t === "home" ? location.pathname : location.pathname + "?tab=" + t); } catch (e) {}
  if (focus && $("#" + focus)) { var f = $("#" + focus); f.scrollIntoView({ block: "center" }); if (f.focus) f.focus({ preventScroll: true }); }
  else scrollTo(0, 0);
}

document.addEventListener("click", function (e) {
  var b = e.target.closest("button"); if (!b) return; var D = b.dataset;
  if (D.sv) { studyNav(D); return; }
  if (studyClick(e)) return;
  if (D.t && !b.closest(".li")) { show(D.t, D.focus); return; }
  if (D.j) { rJ(D.j); return; }
  if (D.d) { var a = D.d.split(","); rJ(a[0], +a[1]); return; }
  if (D.back !== undefined) { rHome(); scrollTo(0, 0); return; }
  if (D.done) {
    var p = D.done.split(","), k = p[0], n = +p[1], pr = ld("prog", {});
    pr[k] = pr[k] || []; if (pr[k].indexOf(n) < 0) pr[k].push(n); sv("prog", pr);
    var ans = ($("#ans").value || "").trim();
    if (ans) addNote(J[k].n + ", day " + (n + 1) + " prompt: " + J[k].d[n][3] + "\n\n" + ans);
    haptic(); toast("Day " + (n + 1) + " complete" + (ans ? ", saved to journal" : ""));
    rJ(k, n < J[k].d.length - 1 ? n + 1 : n); return;
  }
  if (D.mood) { $("#feel").value = D.mood; respond(); return; }
  if (D.save) { var f = ld("favs", []); if (!f.some(function (x) { return x.r === D.save; })) { f.push({ r: D.save, t: D.text }); sv("favs", f); } haptic(); toast("Saved to your verses"); return; }
  if (D.share) {
    var s = "\u201C" + D.text + "\u201D \u2014 " + D.share + "\n" + _t("Shared from The Bible Companion");
    var c = cap();
    if (c && c.Plugins.Share) c.Plugins.Share.share({ text: s }).catch(function () {});
    else if (navigator.share) navigator.share({ text: s }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(s).then(function () { toast("Copied"); }, function () { toast("Could not copy"); });
    return;
  }
  if (D.rm) { sv("favs", ld("favs", []).filter(function (x) { return x.r !== D.rm; })); draw(); toast("Removed"); return; }
  if (D.dn !== undefined) { if (!confirm(_t("Delete this journal entry?"))) return; var nt = ld("notes", []); nt.splice(+D.dn, 1); sv("notes", nt); draw(); return; }
  if (D.say) { if (b.getAttribute("aria-pressed") === "true") return stopSpeech(); playLines([D.say], { title: D.title || "Read aloud", lang: D.lang }, b); return; }
  if (D.speak) { if (b.getAttribute("aria-pressed") === "true") return stopSpeech(); var pp = prL(+D.speak); playLines(prayerSpeech(pp), { gap: 1600, title: pp.n, lang: pp.loc ? I18N.lang : "" }, b); return; }
  if (D.langOpen !== undefined) { langPicker(); return; }
  if (D.setlang) { var nl = D.setlang; I18N.set(nl, function (ok) { langClose(); if (!ok) toast(navigator.onLine ? "Could not load that language. Please try again." : "You are offline. Connect once to add this language."); }); return; }
  if (D.langclose !== undefined) { langClose(); return; }
  if (D.p) { rPray(+D.p); return; }
  if (D.pback !== undefined) { stopSpeech(); rPray(); scrollTo(0, 0); return; }
  if (D.mins !== undefined) { if (+D.mins > 15 && !PREMIUM.isPremium("sleep.long")) { PREMIUM.showPaywall("sleep.long"); return; } sleepMins = +D.mins; styleSeg(); return; }
  if (b.id === "sleepPlay") {
    if (SP.id && b.dataset.on) { stopSpeech(); return; }
    playLines(sleepLines(), { loop: sleepMins > 0, mins: sleepMins, gap: 2200, title: "Bedtime wind-down", nobar: true, lang: I18N.lang });
    b.innerHTML = ic("stop"); b.setAttribute("aria-label", "Stop"); b.dataset.on = "1"; return;
  }
  if (D.hlc !== undefined) { var hb = $("#hlbox"); if (!hb) return; var hv = +hb.dataset.v; if (hlSet(hv, { c: D.hlc })) { haptic(); toast(D.hlc ? hlName(D.hlc) + " highlight" : "Color removed"); hlOpen(hv); var fb = $('[data-hlc="' + D.hlc + '"]', $("#hlbox")); if (fb && !fb.disabled) fb.focus({ preventScroll: true }); } return; }
  if (D.hlsave !== undefined) { var hb2 = $("#hlbox"); if (!hb2) return; var hv2 = +hb2.dataset.v, nt2 = ($("#hlnote").value || "").trim().slice(0, 500); if (hlSet(hv2, { n: nt2 })) { toast(nt2 ? "Note saved" : "Note cleared"); hlClose(true); } return; }
  if (D.hldel !== undefined) { var hb3 = $("#hlbox"); if (!hb3) return; if (hlSet(+hb3.dataset.v, { n: "" })) { toast("Note deleted"); hlClose(true); } return; }
  if (D.dlget !== undefined) { dlStart(); return; }
  if (D.dlpause !== undefined) { dlPause(); return; }
  if (D.dldel !== undefined) { dlRemove(); return; }
  if (D.hlclose !== undefined) { hlClose(true); return; }
  if (D.hlrm) { hlRemove(D.hlrm); return; }
  if (D.hledit) { var he = D.hledit.split(","); HLPEND = +he[2]; show("bible"); open_(+he[0], +he[1], +he[2]); return; }
  if (D.open) { var o = D.open.split(","); if (curTab !== "bible") show("bible"); open_(+o[0], +o[1], o[2] ? +o[2] : 0); return; }
  if (D.themeflip !== undefined) { setTheme(isDark() ? "light" : "dark"); haptic(); toast(isDark() ? "Night mode" : "Day mode"); return; }
  if (D.theme) { setTheme(D.theme); return; }
  if (D.music !== undefined) { setMusic(!MU.s.on); haptic(); toast(MU.s.on ? "Music on" : "Music off"); return; }
  if (D.track) {
    if (!PREMIUM.trackAllowed(D.track)) { PREMIUM.showPaywall("music.extra"); return; }
    $$("[data-track]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    if (!MU.s.on) { MU.s.on = true; musicUi(); }
    MU.setTrack(D.track); return;
  }
  if (D.preview) { if (b.getAttribute("aria-pressed") === "true") return stopSpeech(); playLines([LINES.preview], { voice: D.preview, title: "Preview: " + voiceName(D.preview) }, b); return; }
  if (D.koget !== undefined) { if (!PREMIUM.isPremium("audio.offline")) { PREMIUM.showPaywall("audio.offline"); return; } koDownload(b); return; }
  if (D.kodel !== undefined) { koRemove(); return; }
  if (D.npstop !== undefined) { stopSpeech(); return; }
});

/* ---------- START ---------- */
(function init() {
  var nav = $("#tabs");
  nav.innerHTML = [["home", "Home"], ["sleep", "Sleep"], ["pray", "Pray"], ["bible", "Bible"], ["study", "Study"], ["more", "More"]].map(function (t) {
    return '<li><button data-t="' + t[0] + '">' + tic(t[0]) + '<span>' + t[1] + '</span></button></li>';
  }).join("");
  if ("speechSynthesis" in window) { try { speechSynthesis.getVoices(); } catch (e) {} }
  $$(".lpill").forEach(function (b) { if (!$("svg", b)) b.insertAdjacentHTML("afterbegin", GLOBE); });
  langUi();
  loadManifest();
  musicUi();
  if (window.matchMedia) { var mq = matchMedia("(prefers-color-scheme: dark)"); var f = function () { themeColor(); flipUi(); }; if (mq.addEventListener) mq.addEventListener("change", f); else if (mq.addListener) mq.addListener(f); }
  welcome();
  var q0 = new URLSearchParams(location.search).get("tab") || location.hash.replace("#", "");
  /* ?journey=<key> opens that journey (linked from about.html); ?tab=peace is the older Peace in Chaos link. */
  var jq = new URLSearchParams(location.search).get("journey");
  /* ?tab=study&s=<compare|people|places|timeline|maps|topics> opens that Study section (linked from about.html). */
  var s0 = new URLSearchParams(location.search).get("s");
  if (q0 === "study" && s0) ST.v = SVIEWS.some(function (x) { return x[0] === s0; }) ? s0 : "home";
  if (q0 === "peace") { show("home"); rJ("pic"); } else if (jq && Object.prototype.hasOwnProperty.call(J, jq)) { show("home"); rJ(jq); } else show(TABS.indexOf(q0) > -1 ? q0 : "home");
  if ("serviceWorker" in navigator && location.protocol === "https:" || location.hostname === "localhost") {
    if ("serviceWorker" in navigator) addEventListener("load", function () { navigator.serviceWorker.register("/sw.js").catch(function () {}); });
  }
})();
