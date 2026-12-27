const fs = require("fs");
const path = require("path");
const vm = require("vm");

function loadApp() {
  const root = path.join(__dirname, "..");
  const ctx = {
    window: {},
    console,
    document: {
      getElementById() {
        return null;
      },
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
  ]) {
    vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), ctx, {
      filename: file,
    });
  }
  return ctx.window;
}

module.exports = { loadApp };
