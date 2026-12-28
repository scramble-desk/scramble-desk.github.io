// Light or dark, for both pages. Loaded in the head and not as a module: a module runs after the first drawing, and the wrong colours would flash.
"use strict";
(() => {
  const KEY = "scramble-checklist.theme"; // "light" or "dark". Without it the page follows the phone
  const phone = matchMedia("(prefers-color-scheme: dark)");
  let picked = "";
  try { picked = localStorage.getItem(KEY) || ""; } catch { /* storage is blocked: follow the phone */ }

  function show() {
    const theme = picked || (phone.matches ? "dark" : "light");
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#1a1d24" : "#ffffff"; // the bar above the page
  }

  window.theme = {
    get: () => picked,
    set(theme) {
      picked = theme;
      try {
        if (theme) localStorage.setItem(KEY, theme);
        else localStorage.removeItem(KEY);
      } catch { /* it lasts until the page is closed */ }
      show();
    },
  };
  phone.addEventListener("change", show);
  window.addEventListener("storage", (e) => { if (e.key === KEY) { picked = e.newValue || ""; show(); } });
  show();
})();
