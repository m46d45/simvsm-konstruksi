const fs = require("fs");
const path = require("path");
const vm = require("vm");

function loadApp(savedSession) {
  const root = path.join(__dirname, "..");
  const storage = new Map();
  if (savedSession !== undefined) {
    storage.set(
      "simvsm-session-v1",
      typeof savedSession === "string" ? savedSession : JSON.stringify(savedSession)
    );
  }
  const elements = new Map();
  function createElement() {
    return {
      children: [],
      classList: {
        add() {},
        remove() {},
        toggle() {},
      },
      appendChild(child) {
        this.children.push(child);
      },
      remove() {},
      setAttribute() {},
    };
  }
  function getElement(selector) {
    if (!elements.has(selector)) elements.set(selector, createElement());
    return elements.get(selector);
  }
  const body = createElement();
  body.listeners = {};
  body.addEventListener = (type, handler) => {
    body.listeners[type] = handler;
  };
  const ctx = {
    window: {},
    console,
    document: {
      readyState: "complete",
      body,
      getElementById: getElement,
      querySelector: getElement,
      querySelectorAll() {
        return [];
      },
      createElement,
    },
    localStorage: {
      getItem(key) {
        return storage.has(key) ? storage.get(key) : null;
      },
      setItem(key, value) {
        storage.set(key, String(value));
      },
      removeItem(key) {
        storage.delete(key);
      },
    },
    requestAnimationFrame() {},
    scrollTo() {},
    setTimeout() {
      return 0;
    },
  };
  ctx.window = ctx;
  ctx.global = ctx;
  vm.createContext(ctx);
  for (const file of [
    "js/data.js",
    "js/simulator.js",
    "js/vsm-map.js",
    "js/charts.js",
    "js/coach.js",
    "js/stats.js",
    "js/app.js",
  ]) {
    vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), ctx, {
      filename: file,
    });
  }
  return ctx.window;
}

module.exports = { loadApp };
