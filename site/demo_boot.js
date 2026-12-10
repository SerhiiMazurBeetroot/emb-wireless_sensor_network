/* Loaded before web_page.js on the GitHub Pages demo (demo.html).
 * There is no gateway behind the static site, so /api/ requests fail fast
 * instead of hitting the Pages server, and the page starts in Demo mode. */
(function () {
  const realFetch = window.fetch.bind(window);
  window.fetch = function (url, opts) {
    if (String(url).indexOf("/api/") === 0) {
      return Promise.reject(new Error("no gateway on the static demo"));
    }
    return realFetch(url, opts);
  };

  window.addEventListener("DOMContentLoaded", function () {
    /* setDemo is a global from web_page.js. */
    setDemo(true);
    const demo = document.getElementById("demo");
    if (demo) demo.hidden = true;

    const tools = document.querySelector(".page-tools");
    if (tools && window.top === window) {
      const back = document.createElement("a");
      back.className = "btn";
      back.href = "./";
      back.textContent = "← Project";
      tools.insertBefore(back, tools.firstChild);
    }
  });
})();
