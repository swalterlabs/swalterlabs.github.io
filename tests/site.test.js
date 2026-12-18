const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const siteScript = fs.readFileSync(path.join(__dirname, "..", "js", "site.js"), "utf8");

function loadSite({
  languages = ["en-US"],
  theme,
  date,
  reducedMotion = true,
  random = 0.9
} = {}) {
  const dom = new JSDOM(html, {
    runScripts: "outside-only",
    url: "https://swalterlabs.github.io/"
  });
  const { window } = dom;

  Object.defineProperty(window.navigator, "languages", {
    configurable: true,
    value: languages
  });
  window.matchMedia = () => ({ matches: reducedMotion });

  let now = (date ?? new Date()).getTime();
  const NativeDate = window.Date;
  window.Date = class extends NativeDate {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }

    static now() {
      return now;
    }
  };

  const context = Object.fromEntries([
    "arc", "beginPath", "clearRect", "clip", "closePath", "fill",
    "fillRect", "lineTo", "moveTo", "rect", "restore", "rotate",
    "save", "setTransform", "stroke", "translate"
  ].map(method => [method, jest.fn()]));
  window.HTMLCanvasElement.prototype.getContext = () => context;
  window.Math.random = () => random;

  const animationFrames = [];
  window.requestAnimationFrame = callback => {
    animationFrames.push(callback);
    return animationFrames.length;
  };
  window.cancelAnimationFrame = jest.fn();
  window.__advanceTime = milliseconds => {
    now += milliseconds;
  };
  window.__drawFrame = () => {
    const callback = animationFrames.shift();
    callback?.(now);
  };
  window.__canvasContext = context;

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

describe("December snow", () => {
  test("appears only in December when reduced motion is not requested", () => {
    const november = loadSite({
      date: new Date("2026-11-30T12:00:00"),
      reducedMotion: false
    });
    const reducedMotion = loadSite({
      date: new Date("2026-12-24T12:00:00"),
      reducedMotion: true
    });

    expect(november.document.querySelector(".snowfall-canvas")).toBeNull();
    expect(reducedMotion.document.querySelector(".snowfall-canvas")).toBeNull();
    expect(november.document.querySelector(".snowplow")).toBeNull();
    expect(reducedMotion.document.querySelector(".snowplow")).toBeNull();
  });

  test("accumulates snow every ten seconds and sends the plow through after a minute", () => {
    const window = loadSite({
      date: new Date("2026-12-01T12:00:00"),
      reducedMotion: false
    });
    const context = window.__canvasContext;
    const snowplow = window.document.querySelector(".snowplow");

    expect(snowplow.getAttribute("viewBox")).toBe("0 0 220 100");
    expect(snowplow.style.visibility).toBe("hidden");

    window.__drawFrame();
    expect(context.closePath).not.toHaveBeenCalled();

    window.__advanceTime(10 * 1000);
    window.__drawFrame();
    expect(context.closePath).toHaveBeenCalled();
    expect(context.lineTo).toHaveBeenCalledWith(0, window.innerHeight - 4);

    window.__advanceTime(49_999);
    window.__drawFrame();
    expect(snowplow.style.visibility).toBe("hidden");

    window.__advanceTime(1);
    window.__drawFrame();
    expect(snowplow.style.visibility).toBe("visible");
    expect(snowplow.style.transform).toMatch(/^translate3d\(-\d/);
    expect(snowplow.style.getPropertyValue("--snowplow-cab")).toBe("#c9ff00");
    const expectedBottom = -Math.min(192, Math.max(128, window.innerWidth * 0.18)) * 100 / 220 * 0.08;
    expect(Number.parseFloat(snowplow.style.bottom)).toBeCloseTo(expectedBottom);

    context.closePath.mockClear();
    window.__advanceTime(7000);
    window.__drawFrame();
    expect(snowplow.style.visibility).toBe("hidden");
    expect(context.closePath).not.toHaveBeenCalled();
  });

  test("adds star-like sparkles on December 24 through 26", () => {
    const ordinaryDay = loadSite({
      date: new Date("2026-12-23T12:00:00"),
      reducedMotion: false
    });
    ordinaryDay.__drawFrame();
    expect(ordinaryDay.__canvasContext.stroke).not.toHaveBeenCalled();

    for (const day of [24, 25, 26]) {
      const holiday = loadSite({
        date: new Date(`2026-12-${day}T12:00:00`),
        reducedMotion: false
      });
      holiday.__drawFrame();
      expect(holiday.__canvasContext.stroke).toHaveBeenCalledTimes(14);
      expect(holiday.__canvasContext.strokeStyle).toBe("#ffd166");
    }
  });

  test("adds rockets and sparkler effects on December 31", () => {
    const newYear = loadSite({
      date: new Date("2026-12-31T23:59:00"),
      reducedMotion: false
    });
    const context = newYear.__canvasContext;
    const rocketColors = [];
    context.stroke.mockImplementation(() => {
      if (context.lineWidth === 2.5) {
        rocketColors.push(context.strokeStyle);
      }
    });

    newYear.__drawFrame();
    const launchStrokes = context.stroke.mock.calls.length;
    expect(context.strokeStyle).toBe("#ffd166");
    expect(rocketColors[rocketColors.length - 1]).toBe("#ffd166");
    newYear.__advanceTime(1100);
    newYear.__drawFrame();

    expect(launchStrokes).toBeGreaterThan(0);
    expect(context.stroke.mock.calls.length).toBeGreaterThan(launchStrokes);

    let delayUntilNextRocket = 1700;
    for (const color of ["#fff0a6", "#4f78aa", "#bd4d58"]) {
      newYear.__advanceTime(delayUntilNextRocket);
      newYear.__drawFrame();
      expect(rocketColors[rocketColors.length - 1]).toBe(color);
      delayUntilNextRocket = 2800;
    }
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
