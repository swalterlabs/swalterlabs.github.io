const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const siteScript = fs.readFileSync(path.join(__dirname, "..", "js", "site.js"), "utf8");

function loadSite({ languages = ["en-US"], theme } = {}) {
  const dom = new JSDOM(html, {
    runScripts: "outside-only",
    url: "https://swalterlabs.github.io/"
  });
  const { window } = dom;

  Object.defineProperty(window.navigator, "languages", {
    configurable: true,
    value: languages
  });
  window.matchMedia = () => ({ matches: true });

  if (theme) {
    window.localStorage.setItem("swalterlabs-theme", theme);
  }

  window.eval(siteScript);
  return window;
}

describe("site language", () => {
  test("selects the first supported browser language by base language", () => {
    const window = loadSite({ languages: ["fr-CA", "de-CH", "en-US"] });

    expect(window.document.documentElement.lang).toBe("de");
    expect(window.document.title).toBe("//swalter | labs — .NET-Bibliotheken");
    expect(window.document.querySelector('meta[property="og:locale"]').content).toBe("de_DE");
    expect(window.document.querySelector('[data-i18n="navigation.stack"]').textContent).toBe("Stack");
    expect(window.document.querySelector('[data-language="de"]').getAttribute("aria-pressed")).toBe("true");
  });

  test("falls back to German when the browser languages are unsupported", () => {
    const window = loadSite({ languages: ["fr-FR", "es-ES"] });

    expect(window.document.documentElement.lang).toBe("de");
    expect(window.document.querySelector('[data-i18n="hero.title.first"]').textContent).toBe("Solide Bausteine");
  });

  test("uses the browser language when its language list is empty", () => {
    const window = loadSite({ languages: [] });

    expect(window.document.documentElement.lang).toBe("en");
  });

  test("updates translated content and language button state when English is selected", () => {
    const window = loadSite({ languages: ["de-DE"] });
    window.document.querySelector('[data-language="en"]').click();

    expect(window.document.documentElement.lang).toBe("en");
    expect(window.document.title).toBe("//swalter | labs — .NET Libraries");
    expect(window.document.querySelector('meta[property="og:locale"]').content).toBe("en_US");
    expect(window.document.getElementById("theme-toggle").getAttribute("aria-label")).toBe("Dark mode");
    expect(window.document.querySelector('[data-i18n="hero.title.first"]').textContent).toBe("Practical building blocks");
    expect(window.document.querySelector('[data-i18n="hero.description"]').textContent).toContain("Reusable .NET libraries");
    expect(window.document.querySelector('[data-language="en"]').getAttribute("aria-pressed")).toBe("true");
    expect(window.document.querySelector('[data-language="de"]').getAttribute("aria-pressed")).toBe("false");
  });
});

describe("site theme", () => {
  test("restores the saved light theme and persists subsequent toggles", () => {
    const window = loadSite({ languages: ["en-US"], theme: "light" });
    const themeToggle = window.document.getElementById("theme-toggle");

    expect(window.document.documentElement.dataset.theme).toBe("light");
    expect(themeToggle.getAttribute("aria-checked")).toBe("false");
    expect(themeToggle.getAttribute("aria-label")).toBe("Light mode");
    expect(window.document.querySelector('meta[name="theme-color"]').content).toBe("#f3f4ed");

    themeToggle.click();
    expect(window.document.documentElement.dataset.theme).toBe("dark");
    expect(themeToggle.getAttribute("aria-checked")).toBe("true");
    expect(window.localStorage.getItem("swalterlabs-theme")).toBe("dark");

    themeToggle.click();
    expect(window.document.documentElement.dataset.theme).toBe("light");
    expect(window.localStorage.getItem("swalterlabs-theme")).toBe("light");
  });
});
