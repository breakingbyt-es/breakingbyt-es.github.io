/*
  i18n.js
  2026/12/01

  Localization: en-US and es-ES.
  Language precedence: saved user choice (localStorage) > detected origin > English.
  Origin is detected client-side (no permission prompt, no third party):
  Spanish time zone first, then the browser's preferred languages.

  Load synchronously in <head>, before main.js. Non-English visitors get the
  page hidden (html.i18n-pending) until strings are swapped, avoiding a flash.

  Breaking Bytes S.L. 2026
*/

"use strict";

const I18N = (() => {
  const STORAGE_KEY = "bb-lang";
  const DEFAULT_LANG = "en";
  const SPAIN_TIME_ZONES = ["Europe/Madrid", "Atlantic/Canary", "Africa/Ceuta"];
  const TRANSLATED_ATTRS = ["placeholder", "alt", "content", "aria-label"];

  const STRINGS = {
    en: {
      htmlLang: "en-US",
      "meta.description": "Modern software analysis solutions",
      "lang.label": "Language",
      "index.title": "Breaking Bytes",
      "index.logoAlt": "Breaking Bytes logo",
      "index.heading": "Building a smarter world",
      "index.tagline": "Bringing intelligence to the physical world.",
      "signup.label": "STAY IN THE LOOP",
      "signup.emailLabel": "Email address",
      "signup.emailPlaceholder": "you@example.com",
      "signup.button": "NOTIFY\u00a0ME",
      "thanks.title": "Breaking Bytes - You're in",
      "thanks.heading": "You've been added to the list!",
      "thanks.tagline": "Thanks for sharing the ride with us.",
      "thanks.back": "\u2190 BACK\u00a0TO\u00a0BASE",
      "thanks.note": "AUTO-RETURN IN 10S",
      status: [
        "DEVELOPING...", "RESEARCHING...", "ANALYZING MARKETS...",
        "MONITORING COMPETITION...", "COMBOBULATING...", "CODING...",
        "BABYSITTING LLMS..."],
    },
    es: {
      htmlLang: "es-ES",
      "meta.description": "Soluciones modernas de análisis de software",
      "lang.label": "Idioma",
      "index.title": "Breaking Bytes",
      "index.logoAlt": "Logotipo de Breaking Bytes",
      "index.heading": "Construyendo un mundo más inteligente",
      "index.tagline": "Llevando la inteligencia al mundo físico.",
      "signup.label": "MANTENTE AL DÍA",
      "signup.emailLabel": "Correo electrónico",
      "signup.emailPlaceholder": "tu@ejemplo.com",
      "signup.button": "AVÍSAME",
      "thanks.title": "Breaking Bytes - Ya estás dentro",
      "thanks.heading": "¡Ya estás en la lista!",
      "thanks.tagline": "Gracias por acompañarnos en el viaje.",
      "thanks.back": "\u2190 VOLVER\u00a0A\u00a0LA\u00a0BASE",
      "thanks.note": "RETORNO AUTOMÁTICO EN 10S",
      status: [
        "DESARROLLANDO...", "INVESTIGANDO...", "ANALIZANDO MERCADOS...",
        "VIGILANDO A LA COMPETENCIA...", "COMBOBULANDO...", "PROGRAMANDO...",
        "HACIENDO DE CANGURO DE LLMS..."],
    },
  };

  const isSupported = (lang) => Object.hasOwn(STRINGS, lang);

  // Storage can throw when disabled (privacy modes, blocked site data)
  const loadSaved = () => {
    try {
      const lang = localStorage.getItem(STORAGE_KEY);
      return isSupported(lang) ? lang : null;
    } catch {
      return null;
    }
  };

  const save = (lang) => {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Choice still applies for this page view; it just won't persist
    }
  };

  const detect = () => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (SPAIN_TIME_ZONES.includes(timeZone)) return "es";
    const preferred = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const tag of preferred) {
      const primary = String(tag).split("-")[0].toLowerCase();
      if (isSupported(primary)) return primary;
    }
    return DEFAULT_LANG;
  };

  let current = loadSaved() ?? detect();

  const strings = () => STRINGS[current];

  const apply = () => {
    const s = strings();
    document.documentElement.lang = s.htmlLang;
    for (const el of document.querySelectorAll("[data-i18n]")) {
      el.textContent = s[el.dataset.i18n];
    }
    for (const attr of TRANSLATED_ATTRS) {
      for (const el of document.querySelectorAll(`[data-i18n-${attr}]`)) {
        el.setAttribute(attr, s[el.getAttribute(`data-i18n-${attr}`)]);
      }
    }
    for (const btn of document.querySelectorAll(".lang-btn")) {
      btn.setAttribute("aria-pressed", String(btn.dataset.lang === current));
    }
  };

  // An explicit click always persists, even when it matches the detected language
  const setLang = (lang) => {
    if (!isSupported(lang)) return;
    save(lang);
    if (lang === current) return;
    current = lang;
    apply();
    document.dispatchEvent(new CustomEvent("langchange", { detail: { lang } }));
  };

  document.documentElement.lang = strings().htmlLang;
  if (current !== DEFAULT_LANG) document.documentElement.classList.add("i18n-pending");

  document.addEventListener("DOMContentLoaded", () => {
    apply();
    document.documentElement.classList.remove("i18n-pending");
    for (const btn of document.querySelectorAll(".lang-btn")) {
      btn.addEventListener("click", () => setLang(btn.dataset.lang));
    }
  });

  return { strings, setLang };
})();
