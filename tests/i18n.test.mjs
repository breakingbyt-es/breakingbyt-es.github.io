// Run: node --test tests/
// Loads assets/i18n.js in an isolated VM with stubbed browser globals.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SOURCE = readFileSync(new URL("../assets/i18n.js", import.meta.url), "utf8");

const fakeElement = (dataset = {}, attrs = {}) => ({
  dataset,
  textContent: "",
  getAttribute: (name) => attrs[name] ?? null,
  setAttribute: (name, value) => { attrs[name] = value; },
  attrs,
});

const load = ({ timeZone = "America/New_York", languages = ["en-US"], saved = null,
                storageThrows = false, elements = {} } = {}) => {
  const store = new Map(saved === null ? [] : [["bb-lang", saved]]);
  const listeners = {};
  const events = [];
  const classes = new Set();
  const context = {
    Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone }) }) },
    navigator: { languages, language: languages[0] },
    localStorage: {
      getItem: (k) => { if (storageThrows) throw new Error("denied"); return store.get(k) ?? null; },
      setItem: (k, v) => { if (storageThrows) throw new Error("denied"); store.set(k, v); },
    },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init.detail; } },
    document: {
      documentElement: { lang: "", classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } },
      addEventListener: (type, fn) => { listeners[type] = fn; },
      dispatchEvent: (e) => events.push(e),
      querySelectorAll: (sel) => elements[sel] ?? [],
    },
  };
  vm.createContext(context);
  vm.runInContext(SOURCE, context);
  return {
    I18N: vm.runInContext("I18N", context),
    html: context.document.documentElement,
    classes, store, events,
    ready: () => listeners.DOMContentLoaded(),
  };
};

test("defaults to English outside Spain with non-Spanish browser", () => {
  const { I18N, html, classes } = load({ languages: ["de-DE", "fr"] });
  assert.equal(I18N.strings().htmlLang, "en-US");
  assert.equal(html.lang, "en-US");
  assert.equal(classes.has("i18n-pending"), false);
});

for (const timeZone of ["Europe/Madrid", "Atlantic/Canary", "Africa/Ceuta"]) {
  test(`Spanish time zone ${timeZone} selects es-ES even with English browser`, () => {
    const { I18N, html, classes } = load({ timeZone, languages: ["en-GB"] });
    assert.equal(I18N.strings().htmlLang, "es-ES");
    assert.equal(html.lang, "es-ES");
    assert.equal(classes.has("i18n-pending"), true);
  });
}

test("Spanish browser outside Spain selects es-ES", () => {
  const { I18N } = load({ timeZone: "America/Mexico_City", languages: ["es-MX"] });
  assert.equal(I18N.strings().htmlLang, "es-ES");
});

test("first supported browser language wins", () => {
  assert.equal(load({ languages: ["de", "en", "es"] }).I18N.strings().htmlLang, "en-US");
  assert.equal(load({ languages: ["de", "es", "en"] }).I18N.strings().htmlLang, "es-ES");
});

test("saved choice overrides detected origin", () => {
  const { I18N } = load({ timeZone: "Europe/Madrid", languages: ["es-ES"], saved: "en" });
  assert.equal(I18N.strings().htmlLang, "en-US");
});

test("unsupported or prototype-key saved values are ignored", () => {
  for (const saved of ["fr", "toString", "__proto__"]) {
    const { I18N } = load({ timeZone: "Europe/Madrid", saved });
    assert.equal(I18N.strings().htmlLang, "es-ES", saved);
  }
});

test("blocked storage falls back to detection and still switches", () => {
  const { I18N } = load({ timeZone: "Europe/Madrid", storageThrows: true });
  assert.equal(I18N.strings().htmlLang, "es-ES");
  I18N.setLang("en");
  assert.equal(I18N.strings().htmlLang, "en-US");
});

test("setLang persists, translates marked elements and notifies", () => {
  const heading = fakeElement({ i18n: "index.heading" });
  const input = fakeElement({}, { "data-i18n-placeholder": "signup.emailPlaceholder" });
  const en = fakeElement({ lang: "en" });
  const es = fakeElement({ lang: "es" });
  en.addEventListener = es.addEventListener = () => {};
  const { I18N, html, classes, store, events, ready } = load({
    timeZone: "Europe/Madrid",
    elements: {
      "[data-i18n]": [heading],
      "[data-i18n-placeholder]": [input],
      ".lang-btn": [en, es],
    },
  });

  ready();
  assert.equal(classes.has("i18n-pending"), false);
  assert.equal(heading.textContent, "Construyendo un mundo más inteligente");
  assert.equal(input.attrs.placeholder, "tu@ejemplo.com");
  assert.equal(es.attrs["aria-pressed"], "true");
  assert.equal(store.has("bb-lang"), false, "detection alone must not persist");

  I18N.setLang("en");
  assert.equal(html.lang, "en-US");
  assert.equal(heading.textContent, "Building a smarter world");
  assert.equal(input.attrs.placeholder, "you@example.com");
  assert.equal(en.attrs["aria-pressed"], "true");
  assert.equal(es.attrs["aria-pressed"], "false");
  assert.equal(store.get("bb-lang"), "en");
  assert.deepEqual(events.map((e) => [e.type, e.detail.lang]), [["langchange", "en"]]);
});

test("clicking the already-detected language persists it", () => {
  const { I18N, store, events } = load({ timeZone: "Europe/Madrid" });
  I18N.setLang("es");
  assert.equal(store.get("bb-lang"), "es");
  assert.equal(events.length, 0);
});

test("every page key is translated in both languages", () => {
  const html = ["index.html", "thanks.html"]
    .map((f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8")).join("\n");
  const keys = [...html.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(keys.length > 0);
  for (const lang of ["en", "es"]) {
    const { I18N } = load({ saved: lang });
    for (const key of keys) {
      assert.equal(typeof I18N.strings()[key], "string", `${lang}: ${key}`);
    }
    assert.ok(I18N.strings().status.length > 0);
  }
});
