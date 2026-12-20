/* The Bible Companion: languages (v12). Gwynn LLC.
   English is the source. Each other language is a pack in /js/lang/<code>.js that calls I18N.add(code, pack):
     ui      {English text: translation}   exact strings (text, aria-label, placeholder, title, toasts, confirms)
     html    {English innerHTML: translation} headings that carry <em> accents
     re      [[regex, template]]           strings with numbers or names; {1} group, {r1} localized reference,
                                            {b1} localized book name, {t1} translated group
     books   [66 book names]  bible {n, ab}  verses {"Psalms 4:8": [localized reference, text]}
     prayers [{n, d, s}]  feel {Feeling: [reflection, encouragement]}  feelK {Feeling: "keyword stems"}
   The app writes English; a MutationObserver translates what it renders, keeping the English original so the
   language can change instantly. Bible text in other languages comes from api.getbible.net (public domain).
   Per-language long-form content: add the code to I18N.content.<kind> and ship the file; it loads with the pack:
     devotionals -> /js/devotionals.<code>.js defining DEV365_I18N[code] (same shape as DEV365)
     study       -> /js/study.<code>.js defining STUDY_I18N[code]   (same shape as STUDY)
     journeys    -> /js/journeys.<code>.js defining J_I18N[code]    (same shape as J)
   localStorage key: lang  "en"|"es"|"pt"|"ru"|"fr" */
var DEV365_I18N = {}, STUDY_I18N = {}, J_I18N = {};
var I18N = (function () {
  "use strict";
  var V = "12";
  var LANGS = [["en", "English"], ["es", "Español"], ["pt", "Português"], ["ru", "Русский"], ["fr", "Français"]];
  var LOCALE = { en: "en-US", es: "es-ES", pt: "pt-BR", ru: "ru-RU", fr: "fr-FR" };
  /* getbible.net translation ids (all public domain texts). */
  var BIBLES = { es: "valera", pt: "almeida", ru: "synodal", fr: "ls1910" };
  var content = { devotionals: [], study: [], journeys: [] };
  var packs = {}, pending = {};
  var lang = "en";
  try { var s = JSON.parse(localStorage.getItem("lang")); if (LANGS.some(function (x) { return x[0] === s; })) lang = s; } catch (e) {}
  document.documentElement.lang = lang;

  function src(path) { return path + "?v=" + V; }
  function files(l) {
    var f = ["/js/lang/" + l + ".js"];
    if (content.devotionals.indexOf(l) > -1) f.push("/js/devotionals." + l + ".js");
    if (content.study.indexOf(l) > -1) f.push("/js/study." + l + ".js");
    if (content.journeys.indexOf(l) > -1) f.push("/js/journeys." + l + ".js");
    return f;
  }
  /* First load: the pack is written in before the app scripts run, so the first render is already translated. */
  if (lang !== "en") files(lang).forEach(function (f) { document.write('<script src="' + src(f) + '"><\/script>'); });

  function P() { return lang === "en" ? null : packs[lang] || null; }
  var reCache = {};
  function res(p) { if (!reCache[lang]) reCache[lang] = (p.re || []).map(function (x) { return [new RegExp(x[0]), x[1]]; }); return reCache[lang]; }

  /* Book index from an English name ("Psalm" and "Psalms" both work). */
  var BKI = null;
  function bookIndex(n) {
    if (typeof BK === "undefined") return -1;
    if (!BKI) { BKI = {}; BK.forEach(function (b, i) { BKI[b.n] = i; }); BKI.Psalm = 18; }
    return BKI.hasOwnProperty(n) ? BKI[n] : -1;
  }
  function bn(i) { var p = P(); return p && p.books && p.books[i] ? p.books[i] : (typeof BK !== "undefined" && BK[i] ? BK[i].n : ""); }
  /* "Psalms 4:8" -> "Salmos 4:8". Unknown text comes back unchanged. */
  function refL(r) {
    var p = P(); if (!p || !r) return r;
    if (p.verses && p.verses[r]) return p.verses[r][0];
    var m = /^(.+?) (\d.*)$/.exec(r); if (!m) return r;
    var i = bookIndex(m[1]); return i < 0 ? r : bn(i) + " " + m[2];
  }
  /* A featured verse [ref, KJV text] in the current language: [ref, text, version label, localized?]. */
  function verse(v) {
    var p = P(), x = p && p.verses ? p.verses[v[0]] : null;
    return x && x[1] ? [x[0], x[1], p.bible.ab, true] : [v[0], v[1], "KJV", false];
  }
  function fill(tpl, g) {
    return tpl.replace(/\{([rbt]?)(\d)\}/g, function (_, k, n) {
      var s = g[+n]; if (s == null) return "";
      return k === "r" ? refL(s) : k === "b" ? bn(bookIndex(s)) || s : k === "t" ? t(s) : s;
    });
  }
  /* Translate one English string. */
  function t(s) {
    var p = P(); if (!p || s == null) return s;
    s = String(s);
    if (p.ui.hasOwnProperty(s)) return p.ui[s];
    var R = res(p);
    for (var i = 0; i < R.length; i++) { var m = R[i][0].exec(s); if (m) return fill(R[i][1], m); }
    return s;
  }
  function has(s) { var p = P(); return !!(p && t(s) !== s); }

  /* ---------- DOM pass ---------- */
  var ORIG = new WeakMap(), ATTRS = ["aria-label", "placeholder", "title"], busy = false;
  function skip(el) { return !el || el.closest("textarea,script,style,[data-noi18n]"); }
  function trText(n) {
    var o = ORIG.get(n), cur = n.nodeValue;
    if (!o || (cur !== o.t)) o = { o: cur }; /* new text from the app */
    var raw = o.o, s = raw.trim(); if (!s || !/[A-Za-z]/.test(s)) return;
    var tr = t(s), out = tr === s ? raw : raw.replace(s, tr);
    o.t = out; ORIG.set(n, o);
    if (out !== cur) n.nodeValue = out;
  }
  function trAttr(el, a) {
    var v = el.getAttribute(a); if (v == null) return;
    var m = ORIG.get(el) || {}, o = m[a];
    if (!o || v !== o.t) o = { o: v };
    var tr = t(o.o); o.t = tr; m[a] = o; ORIG.set(el, m);
    if (tr !== v) el.setAttribute(a, tr);
  }
  function trHtml(el) {
    var p = P(), o = ORIG.get(el), cur = el.innerHTML;
    if (o && o.h != null && cur === o.ht) { var want = p && p.html[o.h] ? p.html[o.h] : o.h; if (want !== cur) { el.innerHTML = want; o.ht = want; } return; }
    if (p && p.html.hasOwnProperty(cur)) { var h = p.html[cur]; ORIG.set(el, { h: cur, ht: h }); el.innerHTML = h; }
  }
  function run(root) {
    root = root || document.body; if (!root) return;
    busy = true;
    try {
      if (root.nodeType === 3) { if (!skip(root.parentElement)) trText(root); return; }
      if (root.nodeType !== 1 || root.closest("script,style,[data-noi18n]")) return;
      var ems = root.querySelectorAll("em"), seen = [];
      for (var i = 0; i < ems.length; i++) { var pe = ems[i].parentElement; if (pe && seen.indexOf(pe) < 0) { seen.push(pe); trHtml(pe); } }
      if (root.firstElementChild && root.firstElementChild.tagName === "EM") trHtml(root);
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
      while ((n = w.nextNode())) { if (!skip(n.parentElement)) trText(n); }
      ATTRS.forEach(function (a) {
        if (root.hasAttribute && root.hasAttribute(a)) trAttr(root, a);
        var els = root.querySelectorAll("[" + a + "]");
        for (var j = 0; j < els.length; j++) if (!els[j].closest("svg") || a === "aria-label") trAttr(els[j], a);
      });
    } finally { busy = false; }
  }
  var obs = null;
  function watch() {
    if (obs || !window.MutationObserver) return;
    obs = new MutationObserver(function (ms) {
      if (lang === "en" && !document.documentElement.hasAttribute("data-i18n-was")) return;
      ms.forEach(function (m) {
        if (m.type === "attributes") { if (!m.target.closest("[data-noi18n]")) trAttr(m.target, m.attributeName); return; }
        for (var i = 0; i < m.addedNodes.length; i++) run(m.addedNodes[i]);
      });
    });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ATTRS });
  }

  /* ---------- Switching ---------- */
  function load(l, cb) {
    if (l === "en" || packs[l]) return cb(true);
    if (pending[l]) { pending[l].push(cb); return; }
    pending[l] = [cb];
    var list = files(l), left = list.length, ok = true;
    list.forEach(function (f) {
      var s = document.createElement("script"); s.src = src(f);
      s.onload = s.onerror = function (e) { if (e && e.type === "error" && f.indexOf("/lang/") > -1) ok = false; if (--left === 0) { var q = pending[l]; delete pending[l]; q.forEach(function (fn) { fn(ok && !!packs[l]); }); } };
      document.head.appendChild(s);
    });
  }
  var listeners = [];
  function set(l, cb) {
    if (!LANGS.some(function (x) { return x[0] === l; })) l = "en";
    load(l, function (ok) {
      if (!ok) { if (cb) cb(false); return; }
      lang = l;
      try { localStorage.setItem("lang", JSON.stringify(l)); } catch (e) {}
      document.documentElement.lang = l;
      document.documentElement.setAttribute("data-i18n-was", "1");
      run(document.body);
      listeners.forEach(function (fn) { try { fn(l); } catch (e) {} });
      if (cb) cb(true);
    });
  }
  function init() { watch(); if (lang !== "en") run(document.body); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();

  return {
    get lang() { return lang; },
    get locale() { return LOCALE[lang]; },
    langs: LANGS, content: content, bibleId: function () { return BIBLES[lang] || ""; },
    add: function (l, p) { packs[l] = p; delete reCache[l]; },
    pack: P, t: t, has: has, bn: bn, refL: refL, verse: verse, bookIndex: bookIndex, run: run, set: set,
    onChange: function (fn) { listeners.push(fn); }
  };
})();
function _t(s) { return I18N.t(s); }
