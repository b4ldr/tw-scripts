// Version: 0.1.5
var TwScriptsCore = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/shared/index.mjs
  var index_exports = {};
  __export(index_exports, {
    isGameScreen: () => isGameScreen,
    postGameAction: () => postGameAction
  });

  // src/shared/game-page.mjs
  function isGameScreen(location, screen) {
    return location.pathname === "/game.php" && new URLSearchParams(location.search).get("screen") === screen;
  }

  // src/shared/game-request.mjs
  function postGameAction({ send, query, form }) {
    if (typeof send !== "function") throw new Error("A request transport is required.");
    return send(`/game.php?${new URLSearchParams(query)}`, {
      method: "POST",
      headers: {
        "Accept": "application/json, text/javascript, */*; q=0.01",
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "TribalWars-Ajax": "1",
        "X-Requested-With": "XMLHttpRequest"
      },
      body: new URLSearchParams(form)
    });
  }
  return __toCommonJS(index_exports);
})();
