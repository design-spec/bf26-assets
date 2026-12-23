/*!
 * SMM26 L1 + квіз запису на пробний урок (/{мова}/self-social) — логіка сторінки для Webflow.
 * Розмітка — у Webflow (класи smm_*, атрибути data-smm-*), вигляд — smm26.css, конфіг — window.SMM26_CONFIG (footer).
 * Заявку створює allright.com/webflow/index.js (обробник form.onsubmit, POST /api/v1/users?go-to=true);
 * у шляху є «self», тож index.js сам веде на вибір часу пробного (go-to). Відповідь ловимо обгорткою fetch (як NY26).
 * Події Jitsu smm_* — каталог: Claude Doc «SMM L1 (self-social): події Jitsu».
 * Дебаг: window.SMM26, ?smm_debug=1, ?_t2=1 (index.js лише пише payload у консоль), ?ab=a|b|off, ?s=en|de|math, ?smm_plans=sample.
 */
(function () {
  'use strict';

  var CFG = window.SMM26_CONFIG;
  if (!CFG) { console.warn('[smm26] SMM26_CONFIG is missing'); return; }

  var doc = document, root = doc.documentElement;
  var params = new URLSearchParams(location.search);
  var IS_PROD = /(^|\.)kid\.allright\.com$/.test(location.hostname);
  var DEBUG = !!CFG.debug || params.has('smm_debug');
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var ATTR_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_market', 'gclid', 'fbclid', 'ttclid'];
  var SUBJECTS = ['en', 'de', 'math'];
  var KID_STEPS = ['kid1', 'kid2', 'kid3', 'kid4'];
  // назви кроків у подіях — за стандартом аналітики («Назви кроків воронок», 22.12.2026); id екранів у розмітці не змінюються
  var STEP_NAMES = { age: 'age-range', ageinfo: 'age-range-info', studied: { en: 'child-know-english', de: 'studied-before', math: 'studied-before' },
    goals: 'main-thing', name: 'child-name', hobby: 'child-hobby', temper: 'temperament-child', profile: 'summary',
    phone: 'user-info-phone', email: 'user-info-email' };
  function stepName(id) { var n = STEP_NAMES[id]; return n && typeof n === 'object' ? n[S.subj] || n.en : n || id; }
  // крок у подіях: step — номер у порядку предмета (1 …), step_name — назва за стандартом
  function stepInfo(id) { var i = order().indexOf(id); return { step: i > -1 ? i + 1 : null, step_name: stepName(id) }; }
  var K = { attr: 'smm26:attr', lead: 'smm26:lead' };
  var QUIZ_VERSION = CFG.quizVersion || 'smm26_v1';
  var PLANS_API = 'https://allright.com/api/v1/payment-plans';
  // тека цього скрипта (CDN або локально code/) — звідти беремо img/charlie.riv; currentScript є лише під час першого виконання
  var BASE = (function () { var s = doc.currentScript && doc.currentScript.src; return s ? s.replace(/[^\/]*$/, '') : ''; })();
  root.setAttribute('data-smm', '');

  /* ---------------------------------------------------------------- helpers */

  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function log() { if (DEBUG) console.log.apply(console, ['[smm26]'].concat([].slice.call(arguments))); }
  function merge() { var o = {}, k, i, x; for (i = 0; i < arguments.length; i++) { x = arguments[i]; for (k in x) o[k] = x[k]; } return o; }
  function txt(el) { return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16);
    });
  }
  var store = {
    get: function (k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function scrollToEl(el, offset) {
    if (!el) return;
    var y = el.getBoundingClientRect().top + window.pageYOffset - (offset || 0);
    window.scrollTo({ top: Math.max(0, y), behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  /* ---------------------------------------------------------------- locale */

  function detectLocale() {
    var seg = (location.pathname.split('/')[1] || '').toLowerCase();
    if (CFG.locales[seg]) return seg;
    var lang = (root.getAttribute('lang') || '').toLowerCase().split('-')[0];
    return CFG.locales[lang] ? lang : CFG.defaultLocale;
  }
  var LOCALE = detectLocale();
  var LOC = CFG.locales[LOCALE] || CFG.locales[CFG.defaultLocale];
  var L = { code: LOCALE, phoneCode: LOC[0], phoneLen: LOC[1], eu: !!LOC[2] };
  var T = merge(CFG.texts[CFG.defaultLocale], CFG.texts[LOCALE] || {});
  root.setAttribute('lang', T.htmlLang || LOCALE);
  if ((CFG.rtlLocales || []).indexOf(LOCALE) > -1) root.setAttribute('dir', 'rtl');
  function tpl(s, v) { return String(s == null ? '' : s).replace(/\{(\w+)\}/g, function (m, k) { return v && k in v ? v[k] : m; }); }
  // множина: uk/ru/sr/cs/sk/pl мають 3 форми [1, 2–4, 5+]; решта мов — [1, інше]
  function plural(forms, n) {
    if (!forms) return '';
    if (typeof forms === 'string') return forms;
    if (forms.length < 3) return forms[n === 1 ? 0 : 1];
    var m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return forms[0];
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return forms[1];
    return forms[2];
  }

  /* ---------------------------------------------------------------- attribution */

  // Справжні мітки з адреси зберігаємо (перший рекламний перехід); значення за замовчуванням — лише якщо міток немає ніде
  var ATTR = (function () {
    var saved = store.get(K.attr) || {};
    var fresh = ATTR_KEYS.some(function (k) { return params.get(k); });
    if (fresh) ATTR_KEYS.forEach(function (k) { saved[k] = params.get(k) || ''; });
    store.set(K.attr, saved);
    return saved;
  })();
  function decodeSafe(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }
  function hasCookieUtm() { return /utm_source/.test(decodeSafe(doc.cookie)); }
  function attrValues() {
    var out = {};
    ATTR_KEYS.forEach(function (k) { out[k] = ATTR[k] || ''; });
    if (!out.utm_source && !hasCookieUtm()) Object.keys(CFG.defaultUtm || {}).forEach(function (k) { if (!out[k]) out[k] = CFG.defaultUtm[k]; });
    return out;
  }
  function isAdTraffic() { return ['utm_source', 'fbclid', 'gclid', 'ttclid'].some(function (k) { return params.get(k); }); }

  /* ---------------------------------------------------------------- A/B на кнопках предметів (вимкнено, поки CFG.ab.on = false) */

  var AB = CFG.ab || {}, abNew = false;
  var abVariant = (function () {
    if (!AB.id) return '';
    var forced = (params.get('ab') || '').toLowerCase(), name = AB.id, re = new RegExp('(?:^|;\\s*)' + name + '=([ab])');
    var expire = function (days) { return '; path=/; max-age=' + (days * 864e2) + '; SameSite=Lax'; };
    if (forced === 'off') { doc.cookie = name + '=' + expire(0); return ''; }
    if (forced === 'a' || forced === 'b') { doc.cookie = name + '=' + forced + expire(AB.days || 30); return forced; }
    var m = doc.cookie.match(re);
    if (m) return m[1];
    if (!AB.on || !isAdTraffic() || /bot|crawl|spider|headless|lighthouse/i.test(navigator.userAgent)) return '';
    var v = Math.random() < (AB.shareB == null ? 0.5 : AB.shareB) ? 'b' : 'a';
    doc.cookie = name + '=' + v + expire(AB.days || 30);
    abNew = true;
    return v;
  })();
  if (abVariant) root.setAttribute('data-smm-ab', abVariant);

  /* ---------------------------------------------------------------- analytics */

  function safeConsent() { try { return !!CFG.consent.hasConsent(); } catch (e) { return false; } }
  var consentOk = !L.eu || safeConsent();
  var queue = [];
  function track(name, p) {
    var payload = merge({ locale: LOCALE, quiz_version: QUIZ_VERSION }, p || {});
    if (abVariant && !('ab' in payload)) { payload.ab = abVariant; payload.ab_test = AB.id; }
    if (!consentOk) { queue.push([name, payload]); log('queued (no consent)', name, payload); return; }
    log(name, payload);
    try { return CFG.analytics.send(name, payload); } catch (e) { return undefined; }
  }
  // Перед переходом зі сторінки: дочекатися відправки подій (Promise від Jitsu), але не довше maxMs
  function settle(list, maxMs) {
    var ps = (list || []).filter(function (x) { return x && typeof x.then === 'function'; });
    return new Promise(function (done) {
      if (!ps.length || typeof Promise.all !== 'function') { setTimeout(done, 250); return; }
      var t = setTimeout(done, maxMs || CFG.leaveWaitMs || 1000);
      Promise.all(ps.map(function (p) { return p.then(null, function () {}); })).then(function () { clearTimeout(t); done(); });
    });
  }
  function onConsent(ok) {
    if (ok) { consentOk = true; while (queue.length) { var q = queue.shift(); log(q[0], q[1]); CFG.analytics.send(q[0], q[1]); } }
    else queue.length = 0;
  }
  addEventListener('CookiebotOnAccept', function () { if (L.eu) onConsent(safeConsent()); });
  addEventListener('CookiebotOnDecline', function () { if (L.eu) onConsent(false); });

  /* ---------------------------------------------------------------- static content */

  var LOGO = CFG.logoSvg || '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 30" aria-hidden="true" focusable="false"> <path fill-rule="evenodd" clip-rule="evenodd" d="M99.816 10.364c0 2.85-1.64 5.135-4.257 6.16l3.128 4.08c.438.58.675 1.152.675 1.682 0 .682-.245 1.273-.677 1.694-.432.421-1.038.66-1.738.66-.83 0-1.493-.361-2.01-1.023l-.001-.001-4.712-6.218h-2.857v4.77c0 1.438-1.06 2.472-2.536 2.472-1.447 0-2.506-1.036-2.506-2.471V5.919c0-1.408 1.06-2.441 2.506-2.441h7.16c2.309 0 4.174.63 5.64 1.906 1.468 1.28 2.184 2.956 2.184 4.98zm18.244 12.804c1.834 0 3.339-.513 4.471-1.551-.039 1.233-.463 2.178-1.197 2.825-.774.68-1.919 1.055-3.395 1.055-1.442 0-2.889-.373-4.375-1.125l-.006-.004-.007-.002c-.486-.208-.913-.341-1.262-.341-.578 0-1.073.194-1.423.543-.35.35-.539.837-.539 1.398 0 .763.414 1.382 1.188 1.823 1.823 1.143 4.1 1.708 6.787 1.708 2.852 0 5.089-.808 6.679-2.449 1.585-1.635 2.383-3.838 2.383-6.557v-9.567c0-.638-.23-1.192-.631-1.587s-.962-.62-1.603-.62c-1.085 0-1.914.66-2.164 1.63-1.266-1.177-2.856-1.777-4.755-1.777-2.313 0-4.241.693-5.765 2.118h-.001l-.001.001c-1.492 1.423-2.238 3.184-2.238 5.268 0 2 .749 3.701 2.27 5.123h.001l.001.001c1.521 1.392 3.387 2.087 5.582 2.087zm4.624-7.181c0 .94-.366 1.74-1.11 2.41-.713.64-1.628.977-2.729.977-1.098 0-2.013-.336-2.758-.976-.714-.67-1.08-1.47-1.08-2.411 0-.943.367-1.742 1.08-2.381.744-.67 1.659-1.006 2.758-1.006 1.101 0 2.014.337 2.726 1.003l.003.003.003.002c.741.639 1.107 1.437 1.107 2.379zm32.33 2.679v-5.919h3.024c.579 0 1.073-.194 1.423-.544.35-.348.539-.837.539-1.397s-.189-1.049-.539-1.398c-.35-.35-.844-.543-1.423-.543h-3.024V7.42c0-.68-.235-1.265-.661-1.68-.426-.414-1.025-.644-1.724-.644-.697 0-1.303.23-1.736.643-.434.414-.679.999-.679 1.68v1.445h-1.029c-.591 0-1.093.193-1.449.542-.354.35-.543.838-.543 1.399 0 .56.189 1.05.543 1.398.356.35.858.543 1.449.543h1.029v7.008c0 1.574.506 2.839 1.44 3.71.931.869 2.265 1.322 3.876 1.322.985 0 1.911-.12 2.777-.361l.007-.002.007-.003c.525-.186.94-.456 1.224-.814.285-.36.425-.796.425-1.291 0-.59-.198-1.09-.574-1.44-.377-.35-.909-.53-1.539-.53-.041 0-.116.01-.185.019h-.004l-.054.008-.241.033a6.11 6.11 0 01-.725.057c-.581 0-.975-.158-1.23-.436-.257-.282-.404-.725-.404-1.361zM87.367 7.684h4.05c1.063 0 1.9.304 2.469.811.567.505.887 1.229.887 2.105 0 .876-.32 1.6-.887 2.105-.57.506-1.406.81-2.468.81h-4.05V7.685zm17.811-.118c1.65 0 2.839-1.115 2.839-2.677 0-1.53-1.187-2.677-2.839-2.677-1.68 0-2.869 1.145-2.869 2.677 0 .773.293 1.446.805 1.925.512.478 1.231.752 2.064.752zm0 1.151c-.715 0-1.33.247-1.765.676-.436.428-.681 1.026-.681 1.707v11.157c0 .681.245 1.28.681 1.708.435.428 1.05.675 1.765.675.702 0 1.309-.248 1.74-.676.431-.428.676-1.026.676-1.707V11.1c0-.681-.245-1.279-.676-1.707-.431-.428-1.038-.676-1.74-.676zm34.861-.147c-1.951 0-3.517.66-4.655 2.003V5.654c0-1.32-1.031-2.323-2.386-2.323-.697 0-1.304.23-1.736.643-.434.414-.679.998-.679 1.68v16.632c0 .682.245 1.273.677 1.694.432.421 1.039.66 1.738.66.7 0 1.3-.24 1.725-.662.425-.421.661-1.012.661-1.692v-5.945c.015-1.155.35-2.006.888-2.566.535-.559 1.292-.851 2.196-.851.853 0 1.554.29 2.046.851.493.567.795 1.434.795 2.624v5.887c0 .68.237 1.27.661 1.692.425.423 1.024.662 1.724.662s1.307-.239 1.739-.66c.432-.421.676-1.012.676-1.694v-7.27c0-1.983-.586-3.57-1.751-4.707-1.159-1.159-2.604-1.739-4.319-1.739zM49.724 3.94c.567.41 1.01 1.019 1.338 1.809l6.497 14.984v.003c.215.537.347 1.007.347 1.428 0 .71-.252 1.33-.698 1.773-.447.444-1.077.698-1.808.698-.596 0-1.112-.15-1.536-.465-.421-.313-.735-.776-.956-1.374l-1.094-2.635h-8.569l-1.064 2.606v.001c-.236.596-.548 1.064-.951 1.383-.407.323-.893.484-1.45.484-1.412 0-2.447-1-2.447-2.324 0-.365.135-.808.347-1.34l.001-.002 6.62-15.224v-.001c.358-.788.816-1.395 1.385-1.804.572-.411 1.244-.614 2.01-.614.779 0 1.459.202 2.028.614zM44.77 16.19l2.773-6.887 2.746 6.887H44.77zM62.3 3.326c-.713 0-1.327.238-1.764.66-.436.42-.681 1.012-.681 1.693v16.573c0 .682.245 1.28.68 1.708.436.429 1.05.675 1.766.675.701 0 1.308-.247 1.74-.676.43-.428.675-1.025.675-1.707V5.68c0-.681-.245-1.272-.677-1.693-.432-.421-1.039-.66-1.738-.66zm8.38 0c-.713 0-1.327.238-1.764.66-.436.42-.681 1.012-.681 1.693v16.573c0 .682.245 1.28.68 1.708.435.429 1.05.675 1.765.675.702 0 1.309-.247 1.74-.676.431-.428.676-1.025.676-1.707V5.68c0-.681-.245-1.272-.677-1.693-.432-.421-1.039-.66-1.739-.66z" fill="currentColor"></path> <path fill-rule="evenodd" clip-rule="evenodd" d="M12.316 25.45c-.582-1.098-.142-2.448.983-3.017 2.533-1.279 7.21-4.063 10.67-7.256 1.74-1.607 3.016-3.177 3.635-4.576.583-1.318.52-2.284-.052-3.142-1.122-1.683-3.642-2.563-6.098-1.855-2.23.644-4.573 2.715-4.811 7.339-.013.241-.05.798-.349 1.34a2.438 2.438 0 01-1.104 1.039 2.486 2.486 0 01-1.684.15c-.706-.185-1.163-.636-1.3-.77l-.002-.003a6.35 6.35 0 01-.554-.64c-.281-.364-.604-.833-.92-1.292l-.09-.13a48.237 48.237 0 00-1.166-1.64C8.61 9.85 7.732 8.87 6.887 8.294c-.802-.548-1.243-.532-1.582-.398-.508.201-.623.425-.681.685-.09.407-.046 1.164.43 2.304C6 13.143 8.27 16.01 11.462 18.55a2.202 2.202 0 01.327 3.149 2.331 2.331 0 01-3.226.32C4.99 19.175 2.131 15.739.81 12.576.152 11.005-.221 9.272.142 7.635c.395-1.785 1.603-3.16 3.441-3.887 2.304-.912 4.404-.165 5.931.877 1.387.947 2.56 2.293 3.47 3.479 1.357-3.6 4.04-5.89 7.17-6.792 4.084-1.178 8.843.107 11.241 3.706 1.627 2.44 1.434 5.064.42 7.357-.979 2.211-2.768 4.274-4.696 6.054-3.88 3.582-8.962 6.59-11.713 7.98-1.125.568-2.508.139-3.09-.96z" fill="#FE8B21"></path> </svg>';
  // квіз, інфо-крок про вік: img/age-<предмет>-<група>.webp (960×960). Свої фото в німецької й математики — лише 10–12 і 13+
  // (те саме справжнє фото з прапором ФРН / косинцем і книгою DEUTSCH / АЛГЕБРА), для 4–6 і 7–9 — спільні з англійською.
  // Англійська й німецька ділять одні елементи, тож src міняємо при відкритті квізу; тоді ж вантажимо 4 фото предмета наперед.
  // Справжню картинку, поставлену у Webflow замість заглушки, не чіпаємо.
  // картинки прихованих кроків квізу мають loading=lazy і не вантажаться до показу — вантажимо наперед, коли крок уже близько
  function warmImgs(sel) { $$(sel).forEach(function (im) { im.loading = 'eager'; }); }
  var AGE_OWN = { de: ['10-12', '13'], math: ['10-12', '13'] };
  function setAgeImg(cur, warm) {
    if (BASE) $$('.smm_ageinfo').forEach(function (c) {
      var fors = (c.getAttribute('data-smm-for') || '').split(' '), g = c.getAttribute('data-smm-group'), im = $('.smm_scr-img', c);
      if (!g || !im) return;
      if (!im.hasAttribute('data-smm-cdn')) {
        var src = im.getAttribute('src') || '';
        if (src && !/placeholder|(^|\/)ph(\.svg)?$/.test(src)) return;
        im.setAttribute('data-smm-cdn', ''); im.removeAttribute('srcset'); im.removeAttribute('sizes');
      }
      var s = fors.indexOf(cur) > -1 ? cur : fors[0], own = (AGE_OWN[s] || []).indexOf(g) > -1 ? s : 'en',
        url = BASE + 'img/age-' + own + '-' + g + '.webp';
      if (im.src !== url) im.src = url;
      if (warm && s === cur) im.loading = 'eager';
    });
  }
  function fillStatic() {
    // «All Right» — з нерозривним пробілом (правило бренду; Webflow і freeform-код його гублять)
    var nb = 'All' + String.fromCharCode(160) + 'Right';
    $$('[class*="smm_"]').forEach(function (el) {
      for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.indexOf('All Right') > -1) n.nodeValue = n.nodeValue.replace(/All Right/g, nb);
    });
    if (LOGO) $$('[data-smm-logo]').forEach(function (el) { if (!el.querySelector('svg')) el.innerHTML = LOGO; });
    $$('[data-smm-ext]').forEach(function (a) { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener'); });
    $$('[data-smm-legal]').forEach(function (a) {               // юридичні PDF: свої для uk, pl, en, es, it, ro; решта — en
      var lang = (CFG.legalLangs || ['uk', 'pl', 'en', 'es', 'it', 'ro']).indexOf(LOCALE) > -1 ? LOCALE : 'en';
      a.href = 'https://allright.com/legal/' + a.getAttribute('data-smm-legal') + '/' + lang + '.pdf';
    });
    $$('.smm_obj').forEach(function (c, i) { c.style.setProperty('--i', String(i)); });
    // картинки з CDN, поки у Webflow стоїть заглушка; справжню картинку, поставлену у Webflow, не чіпаємо.
    // «Що зазвичай зупиняє батьків» — img/obj-<data-smm-obj>.webp (16:10); «Інші теми» — img/topic-<data-smm-topic>.webp (630×750).
    // Зібрано у Figma (робочий файл команди All Right, сторінка 2) зі справжніх банерів блогу й фото з Weave; оригінали — art/obj*, art/topics
    function cdnImg(card, attr, imgSel, prefix) {
      if (BASE) $$(card).forEach(function (c) {
        var k = c.getAttribute(attr), im = $(imgSel, c), src = im && im.getAttribute('src') || '';
        if (!k || !im || (src && !/placeholder|(^|\/)ph(\.svg)?$/.test(src))) return;
        im.removeAttribute('srcset'); im.removeAttribute('sizes');
        im.src = BASE + 'img/' + prefix + k + '.webp';
      });
    }
    cdnImg('.smm_obj', 'data-smm-obj', '.smm_obj-img', 'obj-');
    cdnImg('.smm_topic', 'data-smm-topic', '.smm_topic-img', 'topic-');
    // квіз для дитини К1–К4: img/kid1…kid4.webp (960×960; Figma AI + фірмові рендери Чарлі, art/kid)
    cdnImg('.smm_scr[data-smm-step^="kid"]', 'data-smm-step', '.smm_kidmedia .smm_scr-img', '');
    // анкета: Чарлі над аркушем — img/charlie.webp (фірмовий рендер, той самий, що статичний кадр першого екрана)
    cdnImg('.smm_prof-hero', 'data-smm-img', '.smm_prof-cha', '');
    setAgeImg(root.getAttribute('data-smm-cur') || 'en');
    // placeholder у Webflow — зарезервований атрибут (поле отримує «Example Text»): справжній текст лежить у data-smm-ph
    $$('[data-smm-ph]').forEach(function (el) { el.setAttribute('placeholder', el.getAttribute('data-smm-ph')); });
    // Webflow обрізає пробіли на межах вбудованих елементів («Від237 ₴за урок») — повертаємо їх
    var W = /[0-9A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0590-\u05FF\u02BC]/;
    $$('[class*="smm_"] span, [class*="smm_"] strong, [class*="smm_"] b, [class*="smm_"] em, [class*="smm_"] a').forEach(function (el) {
      if (el.closest('[data-smm-logo]') || getComputedStyle(el).display.indexOf('inline') !== 0) return;
      var t = el.textContent, p = el.previousSibling, n = el.nextSibling;
      if (!t) return;
      if (p && p.nodeType === 3 && W.test(p.nodeValue.slice(-1)) && W.test(t.charAt(0))) p.nodeValue += ' ';
      if (n && n.nodeType === 3 && W.test(n.nodeValue.charAt(0)) && /\S$/.test(t)) n.nodeValue = ' ' + n.nodeValue;
    });
  }

  /* ================================================================ КВІЗ ================================================================ */

  var quiz = $('[data-smm-quiz]'), form = quiz && $('[data-smm-form]', quiz);
  var S = { subj: null, step: null, hist: [], place: '', a: {}, sel: {}, fails: 0, sending: false, eventId: null };
  function resetAnswers() { S.a = { child_hobby: [] }; S.sel = {}; S.fails = 0; }
  resetAnswers();
  // шапка квізу як у квізі allright.com: стрілка-іконка замість «←» і лічильник кроків «3 / 20» (у Webflow-розмітці його немає — додаємо тут)
  var qTop = quiz && $('.smm_q-top', quiz), qCnt = qTop && $('[data-smm-cnt]', qTop), qBack = quiz && $('[data-smm-back]', quiz);
  if (qBack && !qBack.querySelector('svg')) qBack.innerHTML = '<svg viewBox="0 0 16 13" aria-hidden="true" focusable="false"><path fill="currentColor" d="M.602 6.352c0 .234.101.468.28.64l5.157 5.149c.188.18.39.265.617.265.492 0 .852-.351.852-.828a.83.83 0 00-.258-.617L5.492 9.18 3.227 7.11l1.82.109h9.469c.515 0 .875-.36.875-.867 0-.516-.36-.875-.875-.875h-9.47l-1.812.109 2.258-2.07L7.25 1.734a.83.83 0 00.258-.617c0-.476-.36-.828-.852-.828-.226 0-.437.086-.64.281L.883 5.703a.9.9 0 00-.281.649z"/></svg>';
  if (qTop && !qCnt) { qCnt = doc.createElement('div'); qCnt.className = 'smm_q-cnt'; qCnt.setAttribute('data-smm-cnt', ''); qTop.appendChild(qCnt); }
  // логотип у шапці квізу веде на L1: закриває квіз і повертає на початок сторінки (v1.1.25)
  var qLogo = qTop && $('.smm_q-logo', qTop);
  if (qLogo) { qLogo.setAttribute('role', 'button'); qLogo.setAttribute('tabindex', '0'); qLogo.setAttribute('aria-label', 'На головну сторінку'); }
  function order() { return (CFG.orders || {})[S.subj] || CFG.orders.en; }
  function isOpen() { return root.hasAttribute('data-smm-open'); }
  function scr(step) { return quiz && $('[data-smm-step="' + step + '"]', quiz); }
  function lastStep() { var o = order(); return o[o.length - 1]; }

  // --- історія браузера: «Назад» на телефоні веде на попередній крок, а з першого — закриває квіз
  var guard = false;
  function pushGuard() { if (!guard && history.pushState) { try { history.pushState({ smm: 'quiz' }, ''); guard = true; } catch (e) {} } }
  addEventListener('popstate', function () {
    if (!guard) return;
    guard = false;
    if (!isOpen()) return;
    if (S.step === 'sending') { pushGuard(); return; }
    if (S.hist.length) { back(true); pushGuard(); } else closeQuiz(true);
  });

  /* квіз закрили посеред проходження (фон, «Назад», логотип) — наступне відкриття того самого предмета продовжує з того ж кроку
     з тією ж історією «Назад» і відповідями (v1.1.45). Інший предмет або завершений квіз дитини — з початку. */
  var parked = null;
  // на картці предмета першого екрана — бейдж «Продовжити», поки квіз цього предмета відкладено (CSS за html[data-smm-parked], v1.1.46)
  function park(p) { parked = p; if (p) root.setAttribute('data-smm-parked', p.subj); else root.removeAttribute('data-smm-parked'); }
  function openQuiz(subj, place) {
    if (!quiz || SUBJECTS.indexOf(subj) < 0) return;
    if (S.subj !== subj) { resetAnswers(); park(null); $$('.smm_existing', quiz).forEach(function (b) { b.classList.remove('is-on'); }); }   // адреса в блоці — від предмета
    var resume = parked && parked.subj === subj ? parked : null; park(null);
    S.subj = subj; S.place = place || ''; S.hist = resume ? resume.hist : []; S.sending = false;
    root.setAttribute('data-smm-cur', subj);
    setAgeImg(subj, true);
    warmImgs('[data-smm-step="kid1"] .smm_kidmedia .smm_scr-img'); // «Я дитина» — на першому кроці квізу
    warmImgs('.smm_prof-cha');                                       // Чарлі на анкеті
    root.setAttribute('data-smm-open', '');
    $$('video').forEach(function (v) { if (!v.closest('[data-smm-quiz]')) try { v.pause(); } catch (e) {} });   // ролик за квізом не грає далі
    pushGuard();
    try { quiz.setAttribute('tabindex', '-1'); quiz.focus({ preventScroll: true }); } catch (e) {}   kbPageY = window.pageYOffset;   // фокус у діалог без прокрутки сторінки
    if (resume) { go(resume.step, false); return; }   // smm_quiz_start не дублюємо: повторний показ кроку — лише smm_quiz_step_view
    track('smm_quiz_start', { subject: subj, place: S.place });
    go(order()[0], false);
  }

  function closeQuiz(fromPop, finished) {
    park(!finished && S.step && S.step !== 'sending' && S.step !== order()[0] ? { subj: S.subj, step: S.step, hist: S.hist.slice() } : null);
    blurField(); kbSync();
    root.removeAttribute('data-smm-open');
    root.removeAttribute('data-smm-at');
    S.step = null; S.hist = [];
    if (!fromPop && guard) { guard = false; try { history.back(); } catch (e) {} }
  }

  function go(step, push) {
    if (!scr(step)) { console.warn('[smm26] no screen', step); return; }
    if (push !== false && S.step) S.hist.push(S.step);
    blurField();   // поле попереднього кроку ховається: інакше iOS лишає клавіатуру відкритою
    S.shownAt = Date.now();
    root.setAttribute('data-smm-dir', S.goBack ? 'b' : 'f'); S.goBack = false;   // напрям переходу для анімації екранів (CSS)
    S.step = step;
    $$('.smm_scr', quiz).forEach(function (el) { el.classList.toggle('is-on', el.getAttribute('data-smm-step') === step); });
    root.setAttribute('data-smm-at', step);
    var o = order(), i = o.indexOf(step), kid = KID_STEPS.indexOf(step);
    if (i > -1) { root.removeAttribute('data-smm-noprog'); if (qCnt) qCnt.innerHTML = '<b>' + (i + 1) + '</b> / ' + o.length; }
    else root.setAttribute('data-smm-noprog', '');
    var main = $('.smm_scr-main', scr(step)); if (main) main.scrollTop = 0;
    renderStep(step);
    if (kid > -1) track('smm_kid_step_view', { subject: S.subj, step: kid + 1 });
    else if (i > -1) track('smm_quiz_step_view', merge({ subject: S.subj }, stepInfo(step)));
    if (step === 'profile') track('smm_quiz_result_view', merge({ subject: S.subj }, stepInfo(step)));   // екран «Ваша анкета»
    var inp = $('.smm_inp', scr(step));
    if (inp && AUTOFOCUS) setTimeout(function () { if (S.step === step) focusField(inp); }, 320);
  }

  // автофокус — лише з мишкою (v1.1.50): на телефоні й планшеті поле звичайне, доки його не торкнуться (зразок — WEB-8792)
  var AUTOFOCUS = !!(window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches) && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  function focusField(inp) { try { inp.focus({ preventScroll: true }); } catch (e) {} }
  function activeField() { var a = doc.activeElement; return a && a.classList && a.classList.contains('smm_inp') && quiz.contains(a) ? a : null; }
  function blurField() { var a = activeField(); if (a) a.blur(); }

  /* Клавіатура на телефоні (v1.1.50). iOS Safari й Android Chrome не зменшують сторінку під клавіатуру, лише visualViewport —
     тож поки поле у фокусі, квіз займає рівно видиму частину екрана, і кнопка стоїть над клавіатурою (CSS: html[data-smm-kb]).
     Вбудовані браузери Android, які самі зменшують вікно, цього режиму не вмикають: квіз і так має висоту вікна. */
  var vv = window.visualViewport, kbPageY = null;
  function kbSync() {
    var a = isOpen() ? activeField() : null;
    var on = !!(a && vv && vv.scale < 1.1 && root.clientHeight - vv.height > 120);
    if (on) {
      root.style.setProperty('--smm-kb-top', Math.max(0, Math.round(vv.offsetTop)) + 'px');
      root.style.setProperty('--smm-kb-h', Math.round(vv.height) + 'px');
      if (!root.hasAttribute('data-smm-kb')) { root.setAttribute('data-smm-kb', ''); revealField(); }
    } else if (root.hasAttribute('data-smm-kb')) {
      root.removeAttribute('data-smm-kb');
      if (kbPageY != null && Math.abs(window.pageYOffset - kbPageY) > 1) window.scrollTo({ top: kbPageY, behavior: 'instant' });   // iOS міг зсунути сторінку під квізом
    }
  }
  // поле разом із текстом помилки — у видимій частині екрана квізу
  function revealField() {
    var sc = S.step && scr(S.step), main = sc && $('.smm_scr-main', sc), inp = sc && $('.smm_inp', sc);
    if (!main || !inp) return;
    var err = errBox(S.step), last = err && err.classList.contains('is-on') ? err : inp, m = main.getBoundingClientRect();
    var low = last.getBoundingClientRect().bottom + 8 - m.bottom, high = inp.getBoundingClientRect().top - 8 - m.top;
    if (low > 0) main.scrollTop += Math.min(low, Math.max(0, high)); else if (high < 0) main.scrollTop += high;
  }
  function setupKeyboard() {
    quiz.addEventListener('focusin', function (e) {
      if (!e.target.classList || !e.target.classList.contains('smm_inp')) return;
      setTimeout(function () { kbSync(); revealField(); }, 350);
    });
    quiz.addEventListener('focusout', function () { setTimeout(kbSync, 0); });
    if (vv) { vv.addEventListener('resize', function () { kbSync(); if (activeField()) revealField(); }); vv.addEventListener('scroll', kbSync); }
    // натиск на кнопку не забирає фокус у поля: клавіатура не закривається, і кнопка не тікає з-під пальця
    quiz.addEventListener('mousedown', function (e) { if (activeField() && e.target.closest('[data-smm-next]')) e.preventDefault(); });
    // поки клавіатура відкрита, палець не тягне сторінку під квізом; прокрутка всередині екрана й списку країн працює
    quiz.addEventListener('touchmove', function (e) {
      if (!root.hasAttribute('data-smm-kb') || !e.cancelable) return;
      for (var n = e.target; n && n !== quiz; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return;
      e.preventDefault();
    }, { passive: false });
  }

  function back(fromPop) {
    if (S.sending) return;
    if (!S.hist.length) { closeQuiz(fromPop); return; }
    track('smm_quiz_back', merge({ subject: S.subj }, stepInfo(S.step)));
    S.goBack = true; go(S.hist.pop(), false);
  }

  function next() {
    var step = S.step;
    if (KID_STEPS.indexOf(step) > -1) {
      var k = KID_STEPS.indexOf(step);
      if (k < KID_STEPS.length - 1) go(KID_STEPS[k + 1]);
      else { track('smm_kid_done', { subject: S.subj }); closeQuiz(false, true); setTimeout(function () { window.scrollTo({ top: 0, behavior: 'auto' }); }, 0); }
      return;
    }
    if (!isValid(step)) {
      if (Date.now() - (S.shownAt || 0) < 350) return;   // подвійний клік на попередньому кроці — не помилка на цьому
      validate(step);
      var bad = $('.smm_inp', scr(step)); if (bad && AUTOFOCUS) focusField(bad);
      revealField();
      return;
    }
    clearErr(step);
    if (step === 'name') S.a.child_name = (field('child_name') || {}).value.trim();
    var ms = $('[data-smm-multi]', scr(step)) || (scr(step).hasAttribute('data-smm-multi') ? scr(step) : null);
    if (ms) {   // мультивибір (child-hobby): відповідь шлемо на «Далі» — коди в порядку варіантів через кому
      var picked = S.sel[ms.getAttribute('data-smm-field')] || [];
      track('smm_quiz_answer', merge({ subject: S.subj }, stepInfo(step), { value: $$('[data-smm-val]', ms).map(function (o) { return o.getAttribute('data-smm-val'); }).filter(function (v) { return picked.indexOf(v) > -1; }).join(',') }));
    }
    if (step === lastStep()) { submit(); return; }
    var o = order(), i = o.indexOf(step);
    if (i > -1 && i < o.length - 1) go(o[i + 1]);
  }

  // --- поля форми
  function field(name) { return form && form.querySelector('[name="' + name + '"]:not([type=hidden])'); }
  function setHidden(name, value) {
    var h = form.querySelector('input[type=hidden][name="' + name + '"]');
    if (!h) { h = doc.createElement('input'); h.type = 'hidden'; h.name = name; form.appendChild(h); }
    h.value = value == null ? '' : value;
  }
  function errBox(step) { return $('[data-smm-err]', scr(step)); }
  function showErr(step, msg, inputName) {
    var b = errBox(step); if (b) { b.textContent = msg || ''; b.classList.toggle('is-on', !!msg); }
    var inp = inputName && field(inputName); if (inp) inp.classList.toggle('is-err', !!msg);
    if (inp) { if (msg) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid'); }
  }
  function clearErr(step) { showErr(step, '', FIELD[step]); }

  // кнопка на кроках з полями завжди активна (v1.1.50): перевіряємо на «Далі». Порожнє поле має свій текст, неправильне — свій
  var FIELD = { name: 'child_name', phone: 'phone', email: 'email' };
  function val(step) { return ((field(FIELD[step]) || {}).value || '').trim(); }
  function isValid(step) {
    if (step === 'name') return val(step).length >= 2;
    if (step === 'hobby') return S.a.child_hobby.length > 0;
    if (step === 'phone') { var d = phoneDigits(val(step)); return !!d && phoneValid(d); }
    if (step === 'email') return EMAIL_RE.test(val(step));
    return true;
  }
  function validate(step) {
    var ok = isValid(step), empty = FIELD[step] && !val(step);
    var msg = { name: T.nameError, hobby: T.hobbyError, phone: empty && T.phoneEmpty || T.phoneError, email: empty && T.emailEmpty || T.emailError }[step];
    showErr(step, ok ? '' : msg, FIELD[step]);
    return ok;
  }

  // --- відповіді: тексти беремо з розмітки (тож вони перекладаються разом зі сторінкою), коди — для подій
  function labelOf(el) { return el ? txt(el.classList.contains('smm_chip') ? el.lastElementChild : el) : ''; }
  function ageGroup(n) { n = +n; return n <= 6 ? '4-6' : n <= 9 ? '7-9' : n <= 12 ? '10-12' : '13'; }

  // v1.1.38: іконки рядків анкети — 3D-емоджі вибраної відповіді, ті самі, що у варіантах квізу (smm26.css, .smm_opt[data-smm-val]);
  // вік — торт, інтереси — емоджі першого вибраного захоплення (img/em/hob-<val>.webp, Microsoft Fluent 3D, MIT)
  var OPT_EM = { none: 'seedling', school: 'school', apps: 'mobile', tutor: 'teacher', confident: 'microphone', clubs: 'abacus', gaps: 'puzzle', speaking: 'smirk',
    exams: 'grad', travel: 'luggage', second_lang: 'book', moving: 'globe', family: 'wave', general: 'bulb', grades: 'chart', logic: 'brain', tests: 'writing',
    olympiad: 'medal', open: 'star', observer: 'eyes', shy: 'shy', mood: 'sun' };
  var HOB_EM = ['minecraft', 'roblox', 'animals', 'travel', 'cartoons', 'toys', 'constructors', 'drawing', 'sport', 'music'];
  function profEm(f) {
    if (f === 'age') return 'cake';
    if (f === 'child_hobby') { var h = (S.sel.child_hobby || [])[0]; return HOB_EM.indexOf(h) > -1 ? 'hob-' + h : 'star'; }
    var v = S.sel[f];
    if (f === 'goals' && v === 'school') return 'book';
    return OPT_EM[v] || '';
  }

  function renderStep(step) {
    var el = scr(step);
    // позначки вибраного
    $$('[data-smm-age]', el).forEach(function (t) { t.classList.toggle('is-sel', t.getAttribute('data-smm-age') === S.a.child_age); });
    var f = el.getAttribute('data-smm-field');
    if (f) $$('[data-smm-val]', el).forEach(function (o) {
      var v = o.getAttribute('data-smm-val');
      o.classList.toggle('is-sel', f === 'child_hobby' ? !!(S.sel.child_hobby && S.sel.child_hobby.indexOf(v) > -1) : S.sel[f] === v);
      o.setAttribute('aria-pressed', o.classList.contains('is-sel') ? 'true' : 'false');
    });
    // ім'я дитини в заголовках
    var nm = S.a.child_name || '';
    $$('[data-smm-name]', quiz).forEach(function (s) { s.textContent = nm || s.getAttribute('data-smm-fallback') || ''; });
    $$('[data-smm-name-colon]', quiz).forEach(function (s) { s.textContent = ': '; s.style.display = nm ? '' : 'none'; });
    if (step === 'profile') {
      var age = $('[data-smm-age="' + S.a.child_age + '"]', quiz);
      var sum = { age: age ? (txt($('.smm_age-n', age)) + ' ' + txt($('.smm_age-u', age))).trim() : '',
        goals: S.a.goals || '', is_studied_before: S.a.is_studied_before || '', child_hobby: S.a.child_hobby.join(', '), temperament: S.a.temperament || '' };
      $$('[data-smm-sum]', el).forEach(function (r) {
        var f = r.getAttribute('data-smm-sum'), ic = $('.smm_prow-ic', r.closest('.smm_prow')), em = profEm(f);
        r.textContent = sum[f] || '—';
        if (ic && em && BASE) { ic.style.backgroundImage = 'url(' + BASE + 'img/em/' + em + '.webp)'; ic.setAttribute('data-smm-em', em); }
      });
      // інтереси — чипами
      var hv = $('[data-smm-sum="child_hobby"]', el);
      if (hv && S.a.child_hobby.length) {
        hv.textContent = '';
        S.a.child_hobby.forEach(function (t) { var c = doc.createElement('span'); c.className = 'smm_prow-chip'; c.textContent = t; hv.appendChild(c); });
      }
    }
    // перед анкетою підвантажуємо її емоджі (крок «характер» — останній перед нею; емоджі характеру вже в .smm_q-top::after)
    if (step === 'temper' && BASE) ['age', 'goals', 'is_studied_before', 'child_hobby'].forEach(function (f) { var em = profEm(f); if (em) new Image().src = BASE + 'img/em/' + em + '.webp'; });
    if (step === 'phone') itiPad();
  }

  var advTimer;
  function autoNext() { clearTimeout(advTimer); advTimer = setTimeout(next, reduceMotion ? 80 : 260); }

  function onQuizClick(e) {
    var t = e.target;
    var backBtn = t.closest('[data-smm-back]'); if (backBtn) { e.preventDefault(); back(); return; }
    if (qLogo && t.closest('.smm_q-logo')) {
      e.preventDefault();
      if (S.sending || S.step === 'sending') return;   // заявка вже надсилається — не перериваємо
      closeQuiz(); setTimeout(function () { window.scrollTo({ top: 0, behavior: 'auto' }); }, 0);
      return;
    }
    if (!S.step) return;
    var ageEl = t.closest('[data-smm-age]');
    if (ageEl) {
      S.a.child_age = ageEl.getAttribute('data-smm-age'); S.a.who_user_is = 'parent';
      root.setAttribute('data-smm-agegroup', ageGroup(S.a.child_age));
      renderStep(S.step);
      track('smm_quiz_answer', merge({ subject: S.subj }, stepInfo('age'), { value: S.a.child_age }));
      autoNext(); return;
    }
    if (t.closest('[data-smm-act="kid"]')) {
      S.a.who_user_is = 'child';
      track('smm_kid_start', { subject: S.subj });
      warmImgs('.smm_kidmedia .smm_scr-img');
      go('kid1'); return;
    }
    var opt = t.closest('[data-smm-val]');
    if (opt) {
      var sc = opt.closest('[data-smm-field]'), f = sc && sc.getAttribute('data-smm-field'), v = opt.getAttribute('data-smm-val');
      if (!f) return;
      if (sc.hasAttribute('data-smm-multi')) {
        var list = S.sel[f] || (S.sel[f] = []), at = list.indexOf(v);
        if (at > -1) list.splice(at, 1); else list.push(v);
        S.a[f] = $$('[data-smm-val]', sc).filter(function (o) { return list.indexOf(o.getAttribute('data-smm-val')) > -1; }).map(labelOf);
        renderStep(S.step); clearErr(S.step);
        return;
      }
      S.sel[f] = v; S.a[f] = labelOf(opt);
      renderStep(S.step);
      track('smm_quiz_answer', merge({ subject: S.subj }, stepInfo(S.step), { value: v }));
      autoNext(); return;
    }
    var nx = t.closest('[data-smm-next]');
    if (nx) { e.preventDefault(); next(); return; }
    var bk = t.closest('[data-smm-booking-link]');
    if (bk) { e.preventDefault(); goBooking(); return; }
    var lg = t.closest('[data-smm-login]');
    if (lg) track('smm_login_click', { place: lg.getAttribute('data-smm-login'), subject: S.subj });
  }

  function onQuizKey(e) {
    var t = e.target;
    if (e.key === 'Enter' && t.classList && t.classList.contains('smm_inp')) { e.preventDefault(); next(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && t.getAttribute && t.getAttribute('role') === 'button') { e.preventDefault(); t.click(); return; }
    if (e.key === 'Escape' && isOpen() && !S.sending) back();
  }

  function onQuizInput(e) {
    var t = e.target; if (!t.classList || !t.classList.contains('smm_inp')) return;
    var step = S.step;
    if (step === 'name') S.a.child_name = t.value.trim();
    if (errBox(step) && errBox(step).classList.contains('is-on')) clearErr(step);   // почали виправляти — помилка зникає
  }

  /* ---------------------------------------------------------------- телефон (intl-tel-input, як NY26) */

  var ITI = null;
  function homeCountry() { return ((CFG.phone && CFG.phone.countryByLocale) || {})[LOCALE] || ''; }
  function setupIti() {
    var tel = field('phone');
    if (!tel || !window.intlTelInput || !CFG.phone) return;
    var home = homeCountry(), pref = (CFG.phone.preferred || []).slice();
    if (home) { pref = pref.filter(function (c) { return c !== home; }); pref.unshift(home); }
    ITI = window.intlTelInput(tel, { initialCountry: home || 'auto', preferredCountries: pref, separateDialCode: true,
      autoPlaceholder: 'polite', utilsScript: CFG.phone.utilsUrl, formatOnDisplay: false });
    tel.addEventListener('countrychange', function () { itiPad(); if (S.step === 'phone') clearErr('phone'); });
    addEventListener('resize', itiPad);
  }
  // iti ставить полю відступ зліва за шириною блока «прапорець +380 ▾», виміряною, поки екран квізу прихований (на клоні без наших стилів) —
  // виходить вужче за справжній, і цифри та підказка залазять під код і стрілку (видно на iPhone). Перераховуємо за реальною шириною,
  // щойно екран телефону видно, і після зміни країни (iti щоразу ставить свій відступ, наш — після нього).
  function itiPad() {
    var tel = field('phone'), box = tel && tel.parentNode, fc = box && $('.iti__flag-container,.iti__country-container', box);
    if (fc && fc.offsetWidth) tel.style.paddingLeft = (fc.offsetWidth + 12) + 'px';
  }
  function phoneCountry() { return ITI ? ITI.getSelectedCountryData() : null; }
  function phoneDigits(v) {
    var d = String(v).replace(/\D/g, ''), c = phoneCountry(), cc = c ? String(c.dialCode) : L.phoneCode.replace(/\D/g, '');
    if (d.length > 8 && d.indexOf(cc) === 0) d = d.slice(cc.length);
    return d.replace(/^0+/, '');
  }
  function lenOk(d, len) {
    if (!len) return d.length >= 6 && d.length <= 14;
    return Array.isArray(len) ? d.length >= len[0] && d.length <= len[1] : d.length === len;
  }
  function phoneValid(digits) {
    var c = phoneCountry();
    if (!c) return lenOk(digits, L.phoneLen);
    if (window.intlTelInputUtils && ITI) return ITI.isValidNumber();
    return lenOk(digits, c.iso2 === homeCountry() ? L.phoneLen : null);
  }
  function phoneE164(digits) {
    var c = phoneCountry();
    if (c) { if (window.intlTelInputUtils && ITI) { var n = ITI.getNumber(); if (n) return n; } return '+' + c.dialCode + digits; }
    return L.phoneCode + digits;
  }

  /* ---------------------------------------------------------------- відправка заявки */

  var pending = null;   // { timer, wf }

  function fillHidden() {
    var a = attrValues();
    Object.keys(a).forEach(function (k) { setHidden(k, a[k]); });
    setHidden('subjects', S.subj === 'en' ? '' : S.subj);            // index.js: subjects → [de] | [math]; англійська — за замовчуванням
    setHidden('child_age', S.a.child_age || '');
    setHidden('who_user_is', 'parent');
    setHidden('is_studied_before', S.a.is_studied_before || '');
    setHidden('child_hobby', S.a.child_hobby.join(', '));
    setHidden('temperament', S.a.temperament || '');
    // index.js не пропускає quiz_version, тож маркер кампанії — у goals (як ny26): «smm26; <мета>»
    setHidden('goals', [CFG.goalsMarker || 'smm26', S.a.goals || '—'].join('; '));
  }

  function submit() {
    if (S.sending) return;
    var phone = field('phone'), digits = phoneDigits(phone ? phone.value : '');
    if (!digits || !phoneValid(digits)) { go('phone'); validate('phone'); return; }
    // повернулися зі сторінки бронювання: заявка вже є — не створюємо другу, ведемо на той самий вибір часу
    var saved = store.get(K.lead);
    if (saved && saved.url && Date.now() - (saved.ts || 0) < 864e5 && !params.has('_t2')) {
      S.bookingUrl = saved.url; S.sending = true; go('sending', false); root.setAttribute('data-smm-lead', '');
      goBooking(true); return;
    }
    track('smm_quiz_contact_submit', { subject: S.subj });
    if (!S.eventId) S.eventId = uuid();
    fillHidden();
    var handler = form.onsubmit;                    // обробник index.js (перепризначається його MutationObserver)
    S.sending = true;
    $$('.smm_existing,.smm_fallback', quiz).forEach(function (b) { b.classList.remove('is-on'); });
    clearErr('email');
    go('sending', false);
    var shown = phone.value; phone.value = phoneE164(digits);   // index.js бере номер із FormData синхронно
    var wf = null; try { wf = wfSnapshot(); } catch (err) {}
    pending = { wf: wf, timer: setTimeout(function () { onFail('timeout'); }, CFG.submitTimeoutMs || 15000) };
    try {
      if (typeof handler !== 'function') throw new Error('index.js handler missing');
      handler.call(form, { preventDefault: function () {}, target: form, currentTarget: form, type: 'submit' });
    } catch (err) { console.error('[smm26] submit', err); onFail('network'); }
    setTimeout(function () { phone.value = shown; }, 0);
    if (params.has('_t2')) setTimeout(function () { onLead({ user_id: 'test-' + S.eventId, 'go-to': null }); }, 600);
  }

  // нативний сабміт Webflow не потрібен: заявку відправляє index.js (capture — раніше за webflow.js та index.js)
  function onSubmitEvent(e) { e.preventDefault(); e.stopImmediatePropagation(); if (S.step === lastStep()) next(); }

  // учень уже має акаунт (повторна реєстрація): сервер кладе id у data.id, а посилання — у meta["go-to"]; зводимо до user_id / go-to
  function leadBody(b) {
    var id = b && b.data && b.data.id, go = b && b.meta && b.meta['go-to'];
    return b && !b.user_id && !b['go-to'] && id && go ? { user_id: id, 'go-to': go } : b;
  }

  // відповідь POST /api/v1/users (go-to — посилання на вибір часу пробного уроку)
  (function () {
    if (!window.fetch || window.__smm26FetchHooked) return;
    window.__smm26FetchHooked = true;
    var orig = window.fetch;
    window.fetch = function (input) {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      var p = orig.apply(this, arguments);
      if (/\/api\/v1\/users/.test(url) && pending) {
        // index.js переходить на бронювання, щойно отримає відповідь: віддаємо її після identify і smm_lead_created (≤1 с)
        return p.then(function (res) {
          return res.clone().json().catch(function () { return null; }).then(function (b) {
            log('api', res.status, b);
            if (res.ok) b = leadBody(b);
            if (res.ok && b && (b.user_id || b['go-to'])) return settle(onLead(b)).then(function () { return res; });
            if (res.status >= 400 && res.status < 500) onFieldErrors(b, res.status);
            else onFail(res.status >= 500 ? '5xx' : String(res.status));
            return res;
          }).catch(function () { return res; });
        }, function (err) { onFail('network'); throw err; });
      }
      return p;
    };
  })();

  function onLead(b) {
    if (!pending) return [];
    clearTimeout(pending.timer);
    var wf = pending.wf; pending = null;
    S.bookingUrl = b['go-to'] || b.go_to || null;
    var uid = b.user_id ? String(b.user_id) : '';
    if (S.bookingUrl && !/^test-/.test(uid)) store.set(K.lead, { id: uid, url: S.bookingUrl, ts: Date.now() });
    wfCopy(wf, { subject: S.subj, lang: LOCALE, crm_user_id: uid, event_id: S.eventId || '' });
    root.setAttribute('data-smm-lead', '');
    // Jitsu: склеїти візит з лідом — identify ДО smm_lead_created; тестові відповіді _t2 не ідентифікуємо
    var sent = [];
    if (uid && !/^test-/.test(uid)) { try { if (window.jitsu && typeof window.jitsu.identify === 'function') sent.push(window.jitsu.identify(uid, { id: uid })); } catch (e) {} }
    sent.push(track('smm_lead_created', { subject: S.subj }));
    // на сторінках /self… index.js переходить за go-to сам; якщо за 3 с переходу немає — переходимо ми
    setTimeout(function () { root.setAttribute('data-smm-lead-slow', ''); }, (CFG.goToWaitMs || 3000) + 2000);
    if (S.bookingUrl && !params.has('_t2')) setTimeout(function () { goBooking(); }, CFG.goToWaitMs || 3000);
    return sent;
  }

  function onFieldErrors(b, status) {
    var out = {};
    var list = b && b.errors ? (Array.isArray(b.errors) ? b.errors : Object.keys(b.errors).map(function (k) { return { field: k, detail: b.errors[k] }; })) : [];
    list.forEach(function (er) {
      var f = String(er.field || (er.source && er.source.pointer) || '').split('/').pop().split('.').pop();
      var msg = er.detail || er.message || er.title;
      if (/NOT_UNIQUE/.test(er.code || '') || /already in use|already exists|taken/i.test(msg || '')) msg = (f === 'email' ? T.emailTaken : T.phoneTaken) || msg;
      else if (f === 'phone' || f === 'email') msg = f === 'email' ? T.emailError : T.phoneError;   // не показуємо батькам текст сервера (англійською)
      if ((f === 'phone' || f === 'email') && msg) out[f] = String(msg);
    });
    // email або телефон уже належать акаунту (може прийти один код або обидва) — показуємо блок, а не помилку поля
    var hasAccount = list.some(function (er) { return er && /^(EMAIL_NOT_UNIQUE|AUTH_PHONE_NOT_UNIQUE)$/.test(er.code || ''); });
    if (pending) { clearTimeout(pending.timer); pending = null; }
    S.sending = false; root.removeAttribute('data-smm-lead');
    track('smm_lead_error', { subject: S.subj, status: String(status || '4xx'), fields: Object.keys(out).join(',') });
    if (hasAccount) { go('email', false); showExisting(); return; }
    if (out.phone) { go('phone', false); showErr('phone', out.phone, 'phone'); return; }
    if (out.email) { go('email', false); showErr('email', out.email, 'email'); return; }
    go('email', false);
    showFail();
  }

  // «У вас уже є акаунт»: тексти й адреса — CFG.existing[мова][предмет]; немає мови в конфігу — беремо defaultLocale
  function showExisting() {
    var box = $('[data-smm-existing]', quiz); if (!box) { showFail(); return; }
    var c = (CFG.existing || {})[LOCALE] || (CFG.existing || {})[CFG.defaultLocale], s = c && (c.subjects[S.subj] || c.subjects.en);
    if (s) {
      var title = $('.smm_existing-txt', box), link = $('a', box), sub = $('.smm_existing-sub', box);
      if (!sub) { sub = document.createElement('div'); sub.className = 'smm_existing-sub'; box.appendChild(sub); }
      title.textContent = c.title; sub.textContent = s.text;
      link.textContent = s.button; link.href = s.url;
    }
    box.classList.add('is-on');
  }

  function onFail(status) {
    if (pending) { clearTimeout(pending.timer); pending = null; }
    if (!S.sending) return;
    S.sending = false; root.removeAttribute('data-smm-lead');
    track('smm_lead_error', { subject: S.subj, status: String(status || 'network') });
    go('email', false);
    showFail();
  }

  function showFail() {
    S.fails++;
    showErr('email', T.sendError);
    if (S.fails >= 2) {                                  // дві невдачі поспіль — запасний шлях: реєстрація на allright.com
      var box = $('[data-smm-fallback-box]', quiz), link = $('[data-smm-fallback-link]', quiz);
      if (link && CFG.fallbackUrl) link.href = CFG.fallbackUrl(LOCALE, S.subj, S.a.child_age);
      if (box) box.classList.add('is-on');
    }
  }

  function goBooking(repeat) {
    if (!S.bookingUrl) return;
    var sent = track('smm_booking_click', repeat ? { subject: S.subj, repeat: true } : { subject: S.subj });
    var url = S.bookingUrl;
    settle([sent]).then(function () { location.assign(url); });
  }

  /* ---- копія заявки у Webflow Forms (нативний сабміт заблоковано, тому шлемо самі після успіху CRM) — як NY26 ---- */
  function wfSnapshot() {
    var fields = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      var t = (el.type || '').toLowerCase(), n = el.getAttribute('data-name') || el.name;
      if (!n || el.disabled || /^(submit|button|file|reset)$/.test(t) || el.tagName === 'FIELDSET' || el.tagName === 'BUTTON') return;
      if (t === 'checkbox' || t === 'radio') { if (el.checked) fields[n] = el.value; return; }
      fields[n] = String(el.value == null ? '' : el.value).trim();
    });
    return { name: form.getAttribute('data-name') || 'smm26-quiz', pageId: form.getAttribute('data-wf-page-id') || root.getAttribute('data-wf-page') || '',
      elementId: form.getAttribute('data-wf-element-id') || '', fields: fields };
  }
  function wfToken() {
    var i = form.querySelector('[name="cf-turnstile-response"]'); if (i && i.value) return i.value;
    try { var d = window.jQuery && window.jQuery.data(form, '.w-form'); if (d && d.turnstileToken) return d.turnstileToken; } catch (e) {}
    return '';
  }
  function wfCopy(snap, extra, tries) {
    try {
      var site = root.getAttribute('data-wf-site');
      if (!snap || !site || CFG.webflowCopy === false || params.has('_t2')) return;
      var needToken = !!doc.querySelector('[data-turnstile-sitekey]'), token = wfToken();
      tries = tries || 0;
      if (needToken && !token && tries < 16) return setTimeout(function () { wfCopy(snap, extra, tries + 1); }, 500);
      if (needToken) snap.fields['cf-turnstile-response'] = token;
      Object.keys(extra || {}).forEach(function (k) { snap.fields[k] = extra[k] == null ? '' : String(extra[k]); });
      var body = new URLSearchParams();
      [['name', snap.name], ['pageId', snap.pageId], ['elementId', snap.elementId], ['domain', root.getAttribute('data-wf-domain') || location.hostname],
        ['source', location.href], ['test', 'false'], ['dolphin', 'false']].forEach(function (kv) { body.append(kv[0], kv[1]); });
      Object.keys(snap.fields).forEach(function (k) { body.append('fields[' + k + ']', snap.fields[k]); });
      fetch('https://webflow.com/api/v1/form/' + site, { method: 'POST', body: body, keepalive: true, credentials: 'omit' })
        .then(function (r) { if (!r.ok) console.warn('[smm26] webflow copy', r.status); })
        .catch(function (err) { console.warn('[smm26] webflow copy', err); });
    } catch (err) { console.warn('[smm26] webflow copy', err); }
  }

  /* ================================================================ L1 ================================================================ */

  var ptab = 'en';

  // Єдина точка входу всіх кнопок предметів: подія, розвилка тесту, відкриття квізу
  function startSubject(subj, place) {
    if (subj === 'tab') subj = ptab;
    if (SUBJECTS.indexOf(subj) < 0) return;
    var dest = abVariant === 'b' && AB.dest && AB.dest[subj] ? AB.dest[subj] : '';
    var clicked = track('smm_subject_click', { subject: subj, place: place, dest: dest ? 'core' : 'quiz' });
    if (dest) { handoff(subj, place, dest, clicked); return; }
    openQuiz(subj, place);
  }

  // Варіант B тесту веде кнопку на квіз allright.com: передаємо мітки з адреси (або збережені з першого рекламного переходу)
  function handoff(subj, place, dest, clicked) {
    var target = tpl(dest, { lang: LOCALE }), q = [], hasUtm = false;
    location.search.replace(/^\?/, '').split('&').forEach(function (x) {
      if (!x || /^(ab|s)=/.test(x)) return;
      if (/^utm_source=/.test(x)) hasUtm = true;
      q.push(x);
    });
    if (!hasUtm) ATTR_KEYS.forEach(function (k) { if (ATTR[k]) q.push(k + '=' + encodeURIComponent(ATTR[k])); });
    var sent = track('smm_ab_handoff', { subject: subj, place: place, target: target });
    settle([clicked, sent]).then(function () { location.assign(target + (q.length ? (target.indexOf('?') > -1 ? '&' : '?') + q.join('&') : '')); });
  }

  function onPageClick(e) {
    var t = e.target;
    if (quiz && quiz.contains(t)) return;
    if (t === doc.body && isOpen()) { if (!S.sending && S.step !== 'sending') closeQuiz(); return; }   // клік по затемненому фону навколо квізу (body::after)
    var subjEl = t.closest('[data-smm-subj]');
    if (subjEl) { e.preventDefault(); startSubject(subjEl.getAttribute('data-smm-subj'), subjEl.getAttribute('data-smm-place') || ''); return; }
    var act = t.closest('[data-smm-act]'), obj = t.closest('[data-smm-obj]'), objKey = obj ? obj.getAttribute('data-smm-obj') : '';
    if (act) {
      var a = act.getAttribute('data-smm-act'), place = act.getAttribute('data-smm-place') || (obj ? 'objection' : '');
      e.preventDefault();
      if (a === 'share') { share(act); return; }
      var pp = { place: place, action: a }; if (objKey) pp.objection = objKey;
      track('smm_cta_click', pp);
      if (a === 'prices') scrollToEl($('#prices'), 8);
      else if (a === 'subjects') scrollToEl($('#subjects'), 8);
      return;
    }
    var topic = t.closest('[data-smm-topic]');
    if (topic) { track('smm_link_click', { topic: topic.getAttribute('data-smm-topic'), place: obj ? 'objection' : 'topics' }); return; }
    var login = t.closest('[data-smm-login]');
    if (login) { track('smm_login_click', { place: login.getAttribute('data-smm-login') }); return; }
    var tab = t.closest('[data-smm-ptab]');
    if (tab) { setTab(tab.getAttribute('data-smm-ptab'), true); return; }
    var tryEl = t.closest('[data-smm-try]');
    if (tryEl) { e.preventDefault(); startSubject(ptab, 'price_card'); return; }
    var plan = t.closest('[data-smm-plan]');
    if (plan) {
      $$('[data-smm-plan]').forEach(function (p) { p.classList.toggle('is-sel', p === plan); });
      track('smm_price_plan_click', { subject: ptab, plan: +plan.getAttribute('data-smm-plan') });
      return;
    }
    var play = t.closest('[data-smm-video]');
    if (play) { playVideo(play); return; }
    if (obj && !t.closest('a')) {
      $$('[data-smm-obj]').forEach(function (o) { o.classList.toggle('is-sel', o === obj); });
      track('smm_objection_click', { objection: objKey });
    }
  }

  function setTab(subj, user) {
    if (SUBJECTS.indexOf(subj) < 0) return;
    ptab = subj; root.setAttribute('data-smm-tab', subj);
    $$('[data-smm-ptab]').forEach(function (t) { var on = t.getAttribute('data-smm-ptab') === subj; t.classList.toggle('is-sel', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); });
    if (user) track('smm_price_tab', { subject: subj });
  }

  // «Надіслати другому з батьків»: меню «Поділитися» телефону, інакше — копіювання посилання
  // «Скопіювати посилання на сторінку» (картка «Порадитися з чоловіком чи дружиною»): завжди копіює адресу сторінки, без системного меню «Поділитися».
  // Вигляд — як copy-button-variants (21st.dev): іконки «копіювати» / «готово» і два підписи перехресно згасають (CSS .smm_cp*).
  // Підписи беруться з Webflow: кнопка — початковий, [data-smm-copied] — «Посилання скопійовано».
  var CP_ICONS = '<svg class="smm_cp-cp" viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>' +
    '<svg class="smm_cp-ok" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>';
  function initCopyBtn() {
    $$('[data-smm-act="share"]').forEach(function (b) {
      if (b.querySelector('.smm_cp-ic')) return;
      var box = b.closest('.smm_obj-body') || doc, c = $('[data-smm-copied]', box) || $('[data-smm-copied]');
      var t1 = txt(b), t2 = txt(c) || t1;
      var ic = doc.createElement('span'); ic.className = 'smm_cp-ic'; ic.setAttribute('aria-hidden', 'true'); ic.innerHTML = CP_ICONS;
      var lab = doc.createElement('span'); lab.className = 'smm_cp-t'; lab.setAttribute('aria-live', 'polite');
      var a = doc.createElement('span'); a.className = 'smm_cp-a'; a.textContent = t1;
      var d = doc.createElement('span'); d.className = 'smm_cp-b'; d.textContent = t2; d.setAttribute('aria-hidden', 'true');
      lab.appendChild(a); lab.appendChild(d);
      b.textContent = ''; b.appendChild(ic); b.appendChild(lab); b.classList.add('smm_cp'); b.setAttribute('role', 'button');
    });
  }
  function share(btn) {
    var url = location.origin + location.pathname;
    var ok = function () {
      track('smm_share_click', { method: 'copy', objection: 'consult' });
      if (!btn) return;
      var a = $('.smm_cp-a', btn), d = $('.smm_cp-b', btn);
      btn.classList.add('is-copied'); if (a && d) { a.setAttribute('aria-hidden', 'true'); d.removeAttribute('aria-hidden'); }
      clearTimeout(btn.smmT);
      btn.smmT = setTimeout(function () { btn.classList.remove('is-copied'); if (a && d) { d.setAttribute('aria-hidden', 'true'); a.removeAttribute('aria-hidden'); } }, 2500);
    };
    var fallback = function () {
      var ta = doc.createElement('textarea'); ta.value = url; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      doc.body.appendChild(ta); ta.select(); try { doc.execCommand('copy'); } catch (e) {} ta.remove(); ok();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, fallback);
    else fallback();
  }


  /* ---------------------------------------------------------------- картки «Що зупиняє»: накладання під час прокрутки */

  function initStack() {
    var cards = $$('.smm_obj'); if (cards.length < 2) return;
    /* Стос як ScrollStack (reactbits.dev): картки липнуть сходинками (top = 14 + 12·i) і відклеюються ВСІ РАЗОМ.
       Липка картка відклеюється, коли низ її margin-box доходить до кінця списку, тож кожній даємо margin-bottom
       так, щоб top + висота + margin-bottom був однаковий (= в останньої картки); наступній — стільки ж від'ємного
       margin-top, щоб відступи між картками не змінились (margin буває й від'ємний — у вищих карток).
       Після останньої картки — «утримання» (.smm_obj-list::after): зібраний стос стоїть ще трохи й тоді їде вгору.
       offsetHeight не враховує scale. */
    var tops = [];
    function level() {
      cards.forEach(function (c) { c.style.marginBottom = ''; c.style.marginTop = ''; });
      tops = cards.map(function (c) { return parseFloat(getComputedStyle(c).top) || 0; });
      var ends = cards.map(function (c, i) { return tops[i] + c.offsetHeight; }), last = ends[ends.length - 1];
      cards.forEach(function (c, i) {
        if (i === cards.length - 1) return;
        var d = Math.round(last - ends[i]); if (!d) return;
        c.style.marginBottom = d + 'px'; cards[i + 1].style.marginTop = -d + 'px';
      });
    }
    level();
    if ('ResizeObserver' in window) { var lt, ro = new ResizeObserver(function () { clearTimeout(lt); lt = setTimeout(function () { level(); fx(); }, 60); }); cards.forEach(function (c) { ro.observe(c); }); }   // самі картки: margin не міняє їхній розмір, тож без зациклення
    else addEventListener('resize', function () { level(); fx(); });
    var ticking = false;
    function fx() {
      ticking = false; if (reduceMotion) return;
      /* глибина картки = скільки наступних карток уже лягло на неї (0…n−1): що глибше, то менша, як у ScrollStack */
      var rs = cards.map(function (c) { return c.getBoundingClientRect(); }), depth = cards.map(function () { return 0; });
      for (var j = 1; j < cards.length; j++) {
        var h = cards[j - 1].offsetHeight, start = tops[j - 1] + h, span = Math.max(1, h - (tops[j] - tops[j - 1]));
        var cover = Math.min(1, Math.max(0, (start - rs[j].top) / span));
        for (var i = 0; i < j; i++) depth[i] += cover;
      }
      cards.forEach(function (c, i) {
        var s = Math.max(0.84, 1 - 0.04 * depth[i]), f = 1, n = rs[i + 1];
        if (n) f = Math.min(1, Math.max(0, (n.top - rs[i].top - 90) / 180));   // видно менше ~270px — вміст згасає, лишається чистий край картки
        c.style.transform = s < 0.9995 ? 'scale(' + s.toFixed(4) + ')' : '';
        if (f < 1) c.style.setProperty('--smm-fade', f.toFixed(3)); else c.style.removeProperty('--smm-fade');
      });
    }
    addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(fx); } }, { passive: true });
    fx();
  }

  /* ---------------------------------------------------------------- відео (CMS «Відгуки»: data-smm-yt = YouTube ID) */

  function ytId(v) { var m = String(v || '').match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : (/^[\w-]{11}$/.test(String(v || '').trim()) ? String(v).trim() : ''); }
  function initVideos() {
    var sec = $('[data-smm-videos]'); if (!sec) return;
    var cards = $$('[data-smm-video]', sec).filter(function (c) { var id = ytId(c.getAttribute('data-smm-yt')); if (!id) { (c.closest('.w-dyn-item') || c).remove(); return false; } c.setAttribute('data-smm-yt', id); return true; });
    if (cards.length) {
      cards.forEach(function (c) {                   // CMS Child age — число; додаємо «рік / роки / років»
        var ag = $('.smm_v-age', c), n = txt(ag);
        if (ag && /^\d+$/.test(n)) ag.textContent = n + ' ' + plural(T.ageYears || ['рік', 'роки', 'років'], +n);
      });
      cards.forEach(function (c) { c.classList.add('has-poster'); c.style.backgroundImage = 'url(https://i.ytimg.com/vi/' + c.getAttribute('data-smm-yt') + '/hqdefault.jpg)'; });
    } else cards = cfgVideos(sec);
    if (!cards.length) return;                       // немає відео — блок прихований разом із заголовком (CSS)
    sec.classList.add('has-videos');
    var vs = $('[data-smm-vs]', sec), ticking = false;
    function fx() {
      ticking = false; if (!vs) return;
      var r = vs.getBoundingClientRect(), cx = r.left + r.width / 2;
      cards.forEach(function (c) { var cr = c.getBoundingClientRect(); var d = Math.min(1, Math.abs(cr.left + cr.width / 2 - cx) / cr.width); c.style.transform = 'scale(' + (1 - 0.12 * d).toFixed(4) + ')'; });
    }
    if (vs && !reduceMotion) { vs.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(fx); } }, { passive: true }); fx(); }
  }
  /* CMS-список порожній → картки з CFG.videos[мова]: { id, who, line?, src (mp4), poster } */
  function cfgVideos(sec) {
    var list = ((CFG.videos || {})[LOCALE] || []).filter(function (v) { return v && v.src; }); if (!list.length) return [];
    var vs = doc.createElement('div'); vs.className = 'smm_vs'; vs.setAttribute('data-smm-vs', ''); vs.setAttribute('role', 'list');
    list.forEach(function (v, i) {
      var it = doc.createElement('div'), c = doc.createElement('div');
      it.className = 'smm_vitem'; it.setAttribute('role', 'listitem');
      c.className = 'smm_vcard'; c.setAttribute('data-smm-video', ''); c.setAttribute('data-smm-src', v.src); c.setAttribute('data-smm-vid', v.id || 'video_' + (i + 1));
      c.innerHTML = '<div class="smm_v-line"></div><div class="smm_v-play" role="button" tabindex="0">▶</div><div class="smm_v-who"><div class="smm_v-name"></div><div class="smm_v-age"></div></div>';
      $('.smm_v-line', c).textContent = v.line || '';
      $('.smm_v-name', c).textContent = v.who || '';
      if (!v.who) $('.smm_v-who', c).remove();
      $('.smm_v-play', c).setAttribute('aria-label', (T.videoPlay || 'Відтворити відео') + (v.who ? ': ' + v.who : ''));
      if (v.poster) { c.classList.add('has-poster'); c.setAttribute('data-smm-poster', v.poster); c.style.backgroundImage = 'url("' + String(v.poster).replace(/"/g, '%22') + '")'; }
      it.appendChild(c); vs.appendChild(it);
    });
    ($('[data-smm-vwrap]', sec) || sec).appendChild(vs);
    vs.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('smm_v-play')) { e.preventDefault(); playVideo(e.target.closest('[data-smm-video]')); } });
    return $$('[data-smm-video]', vs);
  }
  function playVideo(card) {
    var id = card.getAttribute('data-smm-yt'), src = card.getAttribute('data-smm-src');
    if ((!id && !src) || card.classList.contains('is-playing')) return;
    $$('[data-smm-video].is-playing').forEach(function (c) {
      c.classList.remove('is-playing');
      $$('iframe, video', c).forEach(function (m) { try { if (m.pause) m.pause(); } catch (e) {} m.parentNode.removeChild(m); });
    });
    var title = [txt($('.smm_v-name', card)), txt($('.smm_v-age', card))].filter(Boolean).join(', ') || txt($('.smm_v-who', card)) || 'video', m;
    if (src) {                                       // mp4 з allright.com (як на /uk/10thbirthday)
      m = doc.createElement('video'); m.src = src; m.controls = true; m.autoplay = true; m.playsInline = true;
      m.setAttribute('playsinline', ''); m.setAttribute('preload', 'auto'); m.setAttribute('aria-label', title);
      if (card.getAttribute('data-smm-poster')) m.poster = card.getAttribute('data-smm-poster');
    } else {
      m = doc.createElement('iframe');
      m.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1&rel=0&modestbranding=1&cc_load_policy=1&hl=' + LOCALE + '&cc_lang_pref=' + LOCALE;
      m.allow = 'autoplay; encrypted-media; picture-in-picture'; m.setAttribute('allowfullscreen', ''); m.title = title;
    }
    card.appendChild(m); card.classList.add('is-playing');
    if (src) { var pr = m.play && m.play(); if (pr && pr.catch) pr.catch(function () {}); }
    try { card.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' }); } catch (e) {}
    track('smm_video_play', { id: id || card.getAttribute('data-smm-vid') });
  }

  /* ---------------------------------------------------------------- ціни як на allright.com (payment-plans) */

  function unit(a) { var b = a['price-curr-parts'] || {}; return +b.priceWithDecimal || parseFloat(String(b.priceFormatted || '').replace(/[^\d,.]/g, '').replace(',', '.')) || Infinity; }
  function rounded(parts, val) { var f = String(parts.priceFormatted || ''), w = String(Math.round(val)); return /\d/.test(f) ? f.replace(/\d[\d\s., ]*\d|\d/, w) : w + ' ' + (parts.currencySymbol || ''); }
  function initPlans() {
    var box = $('[data-smm-plans]'); if (!box) return;
    var done = false, perWeek = CFG.plansPerWeek || 3;
    function render(json, source) {
      if (done) return; done = true;
      var rows = ((json && json.data) || []).map(function (p) { return p.attributes || {}; })
        .filter(function (a) { return a['is-show'] !== false && a['price-curr-parts']; })
        .sort(function (a, b) { return (+b['period-amount'] || 0) - (+a['period-amount'] || 0); });   // як у прототипі: 18 → 1
      if (!rows.length) { track('smm_prices_loaded', { plans: 0, source: source }); return; }
      var best = rows.reduce(function (m, a) { return unit(a) < unit(m) ? a : m; }, rows[0]);
      var currency = '', bonus = null, bonusPlan = null;
      box.innerHTML = '';
      rows.forEach(function (a) {
        var n = +a['period-amount'] || 1, qty = +a.qty || 0, base = a['price-curr-parts'], save = a['cost-saving-percents'] || null;
        var fb = a['first-payment-bonus'] || {}, isBest = a === best && rows.length > 1;
        currency = currency || base.currency || '';
        if ((+fb.amount || 0) > 0 && (!bonus || +fb.amount > +bonus.amount)) { bonus = fb; bonusPlan = a; }
        var card = doc.createElement('div');
        card.className = 'smm_plan' + (isBest ? ' is-best' : '');
        card.setAttribute('data-smm-plan', String(n)); card.setAttribute('role', 'listitem');
        var feats = (T.planFeatures || {})[n] || (T.planFeatures || {}).other || [];
        var span = (T.planSpan || {})[n] || (n + ' ' + plural(T.planMonths, n));
        card.innerHTML = (isBest ? '<div class="smm_plan-best"></div>' : '') +
          '<div class="smm_plan-title"></div><div class="smm_plan-sub"></div>' +
          '<div class="smm_plan-price"><div class="smm_plan-num"></div><div class="smm_plan-cur"><div class="smm_plan-sym"></div><div class="smm_plan-per"></div></div></div>' +
          (save && save.value > 0 ? '<div class="smm_plan-save"></div>' : '') +
          '<ul class="smm_plan-feats"></ul><a class="smm_plan-try" href="#" data-smm-try></a>';
        if (isBest) $('.smm_plan-best', card).textContent = T.planBest || '';
        $('.smm_plan-title', card).textContent = ((a['additional-data'] || {}).typeLabel) || tpl(T.planTitle, { span: span });
        $('.smm_plan-sub', card).textContent = tpl(T.planSub || '{qty} {lessons}', { qty: qty, lessons: plural(T.planLessons, qty), span: span });
        $('.smm_plan-num', card).textContent = isFinite(unit(a)) ? String(Math.round(unit(a))) : (base.wholeNumber || '');
        $('.smm_plan-sym', card).textContent = base.currencySymbol || base.currency || '';
        $('.smm_plan-per', card).textContent = T.planPerLesson || '';
        if (save && save.value > 0) $('.smm_plan-save', card).textContent = save.label || tpl(T.planSaving, { n: save.value });
        var ul = $('.smm_plan-feats', card);
        feats.forEach(function (f) { var li = doc.createElement('li'); li.textContent = f; ul.appendChild(li); });
        if (!feats.length) ul.remove();
        $('.smm_plan-try', card).textContent = T.planTry || '';
        box.appendChild(card);
      });
      box.setAttribute('role', 'list');
      // «Від N за урок» у картці «Скільки це коштує?» — найнижча ціна за урок
      $$('[data-smm-minprice]').forEach(function (el) { el.textContent = rounded(best['price-curr-parts'], unit(best)); });
      // банер акції — лише коли API дає реальну знижку першої оплати (як на allright.com)
      var promo = $('[data-smm-promo]');
      if (promo && bonus && bonusPlan) {
        var set = function (s, v) { var el = $(s, promo); if (el) el.textContent = v || ''; };
        var typeLabel = (bonusPlan['additional-data'] || {}).typeLabel || '';
        set('[data-smm-promo-title]', [bonus.banner_title, typeLabel].filter(Boolean).join(': '));
        set('[data-smm-promo-old]', (bonusPlan['virtual-old-price-curr-total-parts'] || {}).priceFormatted);
        set('[data-smm-promo-new]', (bonusPlan['price-curr-total-parts'] || {}).priceFormatted);
        set('[data-smm-promo-pct]', '−' + (bonus.display_amount || bonus.amount) + '%');
        promo.classList.add('is-on');
      }
      track('smm_prices_loaded', { plans: rows.length, currency: currency, source: source,
        bonus_title: bonus ? String(bonus.banner_title || '') : '', max_amount: bonus ? Math.round(+bonus.amount * 100) / 100 : 0 });
    }
    if (params.get('smm_plans') === 'sample') return render(CFG.plansSample, 'snapshot');
    if (!window.fetch) return;
    setTimeout(function () { if (!done) { done = true; track('smm_prices_loaded', { plans: 0, source: 'timeout' }); } }, CFG.plansTimeoutMs || 3000);
    var q = { locale: CFG.plansLocale || LOCALE, qty_per_week: perWeek }, mk = (CFG.plansMarket || {})[LOCALE];
    if (mk) { q.currency = mk[0]; q.country_code = mk[1]; }
    if (params.get('cc')) q.country_code = params.get('cc').toUpperCase();
    fetch(PLANS_API + '?' + Object.keys(q).map(function (k) { return 'filter%5B' + k + '%5D=' + encodeURIComponent(q[k]); }).join('&'), { credentials: 'omit' })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (j) { render(j, 'api'); })
      .catch(function (e) {
        // staging (*.webflow.io): CORS дозволяє лише kid.allright.com — показуємо знімок цін; на проді — лише перелік переваг
        if (!done && !IS_PROD && CFG.plansSample) return render(CFG.plansSample, 'snapshot');
        if (!done) { done = true; track('smm_prices_loaded', { plans: 0, source: 'error', reason: String(e && e.message || e).slice(0, 60) }); }
      });
  }

  /* ---------------------------------------------------------------- Чарлі на першому екрані (Rive) */
  // Голова лисеняти Чарлі з файлу аніматора: img/charlie.riv — полегшена копія charlie_ai_test_andrii_v2.riv (charlie_slim.py:
  // без метаданих картинок і без реквізиту інших анімацій). JS замінює <img class="smm_hero-pic"> (заглушка у Webflow) на div.smm_hero-pic.smm_cha:
  // спершу статичний кадр (img/charlie.webp — той самий кадр, з якого стартує анімація), потім canvas Rive поверх.
  // Рантайм Rive (canvas-lite, ~410 КБ) вантажимо після load сторінки, у простої; без нього, із «зменшеним рухом» або Save-Data лишається статичний кадр.
  // Режисура: idle_regular по колу; кліпання кожні 2–5 с (іноді двічі); раз на 5–9 с — «настрій» (сміх, підморгування, сердечка, позіхання, помах);
  // перший — помах (hello), позіхання не частіше ніж раз на 25 с, один настрій двічі поспіль не буває. Поза екраном, у фоні й під квізом — пауза.
  var RIVE_JS = 'https://cdn.jsdelivr.net/npm/@rive-app/canvas-lite@2.61.0/';
  var CHA_REGION = { minX: 225, minY: 60, maxX: 1745, maxY: 1340 };   // ділянка артборда в canvas: 19:16, рамка × 1,36 (запас під помах і сердечка)
  // [скільки грати, с; зсув старту, с; вага вибору] — тривалість = поки анімація рухається (далі в .riv статичний хвіст), hello — без «виростання» з нуля
  var CHA_MOODS = { laughter: [2, 0, 4], wink: [0.7, 0, 3], love_short: [1.5, 0, 2], yawn: [2.4, 0, 2], hello: [1.4, 0.3, 2] };
  var chaApi = {};

  function initCharlie() {
    var img = $('img.smm_hero-pic');
    if (!img) return;
    var box = doc.createElement('div');
    box.className = img.className + ' smm_cha';
    box.setAttribute('aria-hidden', 'true');
    img.parentNode.replaceChild(box, img);
    chaApi.box = box;
    if (reduceMotion || !BASE || !window.WebAssembly || !window.fetch || !window.Promise) return;
    var con = navigator.connection;
    if (con && (con.saveData || /2g$/.test(con.effectiveType || ''))) return;
    function later() { if (window.requestIdleCallback) requestIdleCallback(loadRive, { timeout: 2000 }); else setTimeout(loadRive, 300); }
    if (doc.readyState === 'complete') later(); else addEventListener('load', later);
    function loadRive() {
      var s = doc.createElement('script');
      s.src = RIVE_JS + 'rive.js'; s.async = true;
      s.onload = function () {
        var R = window.rive;
        if (!R || !R.RuntimeLoader) return;
        try { R.RuntimeLoader.setWasmUrl(RIVE_JS + 'rive.wasm'); } catch (e) {}
        var riv = fetch(BASE + 'img/charlie.riv').then(function (r) { if (!r.ok) throw new Error('riv ' + r.status); return r.arrayBuffer(); });
        Promise.all([R.RuntimeLoader.awaitInstance(), riv])
          .then(function (a) { return a[0].load(new Uint8Array(a[1])).then(function (file) { playCharlie(box, a[0], file); }); })
          .catch(function (e) { log('charlie', e); });
      };
      doc.head.appendChild(s);
    }
  }

  function playCharlie(box, rv, file) {
    var ab = file.artboardByName('charlie_ai_animation');
    if (!ab) return;
    function inst(n) { var a = ab.animationByName(n); return a ? new rv.LinearAnimationInstance(a, ab) : null; }
    function rnd(a, b) { return a + Math.random() * (b - a); }
    var idle = inst('idle_regular');
    if (!idle) return;
    var cv = doc.createElement('canvas');
    box.appendChild(cv);
    var rd = rv.makeRenderer(cv);
    var T = 0, mood = null, blink = null, nextBlink = rnd(1.5, 3), nextMood = 0.8, lastMood = '', lastYawn = -99, forced = 'hello';
    function pick() {
      var ks = Object.keys(CHA_MOODS).filter(function (k) { return k !== lastMood && (k !== 'yawn' || T - lastYawn > 25); });
      var sum = 0, i, r;
      for (i = 0; i < ks.length; i++) sum += CHA_MOODS[ks[i]][2];
      r = Math.random() * sum;
      for (i = 0; i < ks.length; i++) { r -= CHA_MOODS[ks[i]][2]; if (r <= 0) return ks[i]; }
      return ks[0];
    }
    function step(dt) {
      T += dt;
      idle.advance(dt); idle.apply(1);
      if (!mood && !blink && T >= nextMood) {
        var n = forced || pick(), m = CHA_MOODS[n], a = m && inst(n);
        forced = '';
        if (a) { if (m[1]) a.advance(m[1]); mood = { a: a, n: n, t: 0, len: m[0] - m[1] }; lastMood = n; if (n === 'yawn') lastYawn = T; }
        else nextMood = T + 6;
      }
      if (mood) {   // настрій поверх idle: м'який вхід 0,15 с і вихід 0,3 с, щоб поза голови не стрибала
        mood.a.advance(dt); mood.t += dt;
        mood.a.apply(Math.max(0, Math.min(1, mood.t / 0.15, (mood.len - mood.t) / 0.3)));
        if (mood.t >= mood.len) { mood.a.delete(); mood = null; nextMood = T + rnd(5, 9); nextBlink = Math.max(nextBlink, T + rnd(1, 2.5)); }
      } else if (!blink && T >= nextBlink) blink = { a: inst('blink'), t: 0 };
      if (blink) {   // кліпання (0,14 с на початку blink) — повна сила, воно чіпає лише повіки
        if (blink.a) { blink.a.advance(dt); blink.a.apply(1); }
        blink.t += dt;
        if (blink.t >= 0.22 || !blink.a) { if (blink.a) blink.a.delete(); blink = null; nextBlink = T + (Math.random() < 0.2 ? 0.12 : rnd(2, 5)); }
      }
      ab.advance(dt);
    }
    function fit() {
      var d = Math.min(window.devicePixelRatio || 1, 3), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d);
      if (w && h && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; }
    }
    function draw() {
      rd.clear(); rd.save();
      rd.align(rv.Fit.contain, rv.Alignment.center, { minX: 0, minY: 0, maxX: cv.width, maxY: cv.height }, CHA_REGION);
      ab.draw(rd); rd.restore();
    }
    var vis = true, pending = false, last = 0, live = false, dead = false;
    function on() { return vis && !dead && !doc.hidden && !isOpen(); }
    function loop(ts) {
      pending = false;
      if (!on()) return;
      var dt = last ? Math.min((ts - last) / 1000, 0.05) : 0;
      last = ts;
      try { step(dt); draw(); }
      catch (e) { dead = true; box.classList.remove('is-live'); log('charlie', e); return; }
      if (!live) { live = true; box.classList.add('is-live'); }
      pending = true; rv.requestAnimationFrame(loop);
    }
    function kick() { if (!pending && on()) { last = 0; pending = true; rv.requestAnimationFrame(loop); } }
    fit();
    addEventListener('resize', fit);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { vis = es[es.length - 1].isIntersecting; kick(); }).observe(box);
    if ('MutationObserver' in window) new MutationObserver(kick).observe(root, { attributes: true, attributeFilter: ['data-smm-open'] });
    doc.addEventListener('visibilitychange', kick);
    chaApi.play = function (n) { if (CHA_MOODS[n]) { forced = n; nextMood = T; } };
    chaApi.state = function () { return { t: Math.round(T * 10) / 10, mood: mood && mood.n, blink: !!blink, live: live, running: pending, w: cv.width, h: cv.height }; };
    kick();
  }

  /* ---------------------------------------------------------------- перегляд блоків і глибина прокрутки */

  function initViews() {
    var seen = {};
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (en) {
          var k = en.target.getAttribute('data-smm-section');
          if (en.isIntersecting && !seen[k]) { seen[k] = 1; track('smm_section_view', { section: k }); io.unobserve(en.target); }
        });
      }, { threshold: 0.3 });
      $$('[data-smm-section]').forEach(function (s) { if (s.getAttribute('data-smm-section') !== 'header') io.observe(s); });
    }
    var marks = [25, 50, 75, 100], hit = {}, ticking = false;
    function depth() {
      ticking = false; if (isOpen()) return;
      var h = doc.documentElement.scrollHeight - window.innerHeight; if (h <= 0) return;
      var pct = (window.pageYOffset / h) * 100;
      marks.forEach(function (m) { if (pct >= m - 1 && !hit[m]) { hit[m] = 1; track('smm_scroll', { percent: m }); } });
    }
    addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(depth); } }, { passive: true });
  }

  /* ---------------------------------------------------------------- старт */

  function init() {
    if ('scrollRestoration' in history) { try { history.scrollRestoration = 'manual'; } catch (e) {} }
    fillStatic();
    initCharlie();
    initCopyBtn();
    setTab('en', false);
    // Webflow сам плавно прокручує до цілі a[href="#quiz"], і сторінка під квізом зсувалась (v1.1.49); href="#" він не чіпає
    $$('a[href="#quiz"]').forEach(function (a) { a.setAttribute('href', '#'); });
    $$('.smm_hero .smm_subj[data-smm-subj]').forEach(function (a) {   // бейдж «Продовжити» (прихований, поки квіз не відкладено)
      if ($('.smm_subj-cont', a)) return;
      var b = doc.createElement('span'); b.className = 'smm_subj-cont'; b.textContent = T.resumeBadge || 'Продовжити'; a.appendChild(b);
    });
    if (quiz && form) {
      form.setAttribute('novalidate', '');
      form.setAttribute('data-name', form.getAttribute('data-name') || 'smm26-quiz');
      form.addEventListener('submit', onSubmitEvent, true);
      var hob = scr('hobby'), hf = hob && $('.smm_scr-foot', hob);   // у розмітці «Інтересів» місця для помилки немає — ставимо над кнопкою (v1.1.50)
      if (hf && !errBox('hobby')) { var he = doc.createElement('div'); he.className = 'smm_err smm_err-foot'; he.setAttribute('data-smm-err', ''); hf.insertBefore(he, hf.firstChild); }
      quiz.addEventListener('click', onQuizClick);
      quiz.addEventListener('keydown', onQuizKey);
      quiz.addEventListener('input', onQuizInput);
      setupKeyboard();
      setupIti();
    }
    doc.addEventListener('click', onPageClick);
    doc.addEventListener('keydown', function (e) {
      var t = e.target;
      if (quiz && quiz.contains(t)) return;
      if ((e.key === 'Enter' || e.key === ' ') && t.getAttribute && t.getAttribute('role') === 'tab') { e.preventDefault(); t.click(); }
    });
    initStack();
    initVideos();
    initPlans();
    initViews();
    track('smm_page_view', {});
    if (abVariant && abNew) track('smm_ab_assigned', { ab: abVariant, ab_test: AB.id });
    var deep = (params.get('s') || '').toLowerCase();
    if (SUBJECTS.indexOf(deep) > -1) startSubject(deep, 'deeplink');
    window.SMM26 = { state: S, track: track, open: openQuiz, close: closeQuiz, go: go, locale: LOCALE, ab: abVariant, charlie: chaApi };
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})();
