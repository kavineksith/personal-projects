// QA helper evaluated in the browser via agent-browser.
// Each function returns a JSON string result.
(function () {
  window.__qa = {
    kd(key, opts) {
      window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...opts }));
      return "typed:" + key;
    },
    clickKey(label) {
      const el = Array.from(document.querySelectorAll(".calc-key")).find(
        (k) => k.querySelector("span")?.textContent === label,
      );
      if (el) el.click();
      return el ? "clicked:" + label : "NOT-FOUND:" + label;
    },
    setMode(mode) {
      // selector breaks when the label contains CSS-selector metacharacters.
      const t = document.querySelector(`[role=tab][aria-label="${mode}"]`);
      if (t) t.click();
      return "mode:" + document.querySelector(".calc-tabs .is-active")?.getAttribute("aria-label");
    },
    read() {
      return JSON.stringify({
        main: document.querySelector(".calc-main-line")?.textContent,
        secondary: document.querySelector(".calc-secondary-line")?.textContent,
        angle: document.querySelector(".calc-angle-toggle span")?.textContent,
        status: document.querySelector(".calc-status-row")?.textContent,
      });
    },
  };
  return "qa-helpers-installed";
})()
