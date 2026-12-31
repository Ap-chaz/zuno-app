/*
 * ZUNO pay button for any website.
 *
 *   <script src="https://escrowzuno.co.ke/sdk/zuno.js" async></script>
 *   <button class="zuno-pay-button" data-public-key="zuno_pk_..." data-amount="2500"
 *           data-item="Leather bag">Pay safely with ZUNO</button>
 *
 * or: Zuno.checkout({ publicKey, amount, item, ref, onComplete, onClose })
 *
 * onComplete runs in the shopper's browser, so use it to show a thank-you message only. Before you
 * send anything, check the signed update on your own server.
 */
(function () {
  "use strict";
  if (window.Zuno && window.Zuno.checkout) return;

  var script = document.currentScript;
  var api =
    (script && script.getAttribute("data-api")) ||
    "https://zuno-app-production-0657372e.up.railway.app/api";
  api = api.replace(/\/+$/, "");
  var busy = false;

  function fail(options, message) {
    busy = false;
    var error = new Error(message);
    if (typeof options.onError === "function") options.onError(error);
    else window.alert(message);
    return error;
  }

  function call(fn, value) {
    if (typeof fn !== "function") return;
    try {
      fn(value);
    } catch (e) {
      console.error(e);
    }
  }

  /** The window over the page. Returns a function that closes it. */
  function open(url, options) {
    var origin = new URL(url).origin;
    var before = document.activeElement;
    var overflow = document.documentElement.style.overflow;
    var result = null;

    var back = document.createElement("div");
    back.setAttribute("role", "dialog");
    back.setAttribute("aria-modal", "true");
    back.setAttribute("aria-label", "Pay with ZUNO");
    back.style.cssText =
      "position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;" +
      "justify-content:center;background:rgba(15,20,35,.55);margin:0;padding:0";
    var frame = document.createElement("iframe");
    frame.title = "Pay with ZUNO";
    frame.src = url + (url.indexOf("?") < 0 ? "?" : "&") + "embed=1";
    var small = window.matchMedia("(max-width: 560px)");
    function fit() {
      frame.style.cssText = small.matches
        ? "border:0;width:100%;height:100%;background:#fff;display:block"
        : "border:0;width:460px;height:min(760px,92vh);background:#fff;border-radius:20px;display:block";
    }
    fit();
    back.appendChild(frame);

    function close() {
      window.removeEventListener("message", hear);
      document.removeEventListener("keydown", key);
      if (small.removeEventListener) small.removeEventListener("change", fit);
      if (back.parentNode) back.parentNode.removeChild(back);
      document.documentElement.style.overflow = overflow;
      if (before && before.focus) before.focus();
      busy = false;
      call(options.onClose, result);
      if (result && options.redirectUrl) window.location.assign(options.redirectUrl);
    }
    function key(e) {
      if (e.key === "Escape") close();
    }
    function hear(e) {
      // Only our own window, on our own address, may speak
      if (e.source !== frame.contentWindow || e.origin !== origin) return;
      var m = e.data;
      if (!m || m.source !== "zuno-checkout") return;
      if (m.event === "complete" && !result) {
        result = { sessionId: m.sessionId, transactionId: m.transactionId, ref: m.ref, mode: m.mode };
        call(options.onComplete, result);
      }
      if (m.event === "close") close();
    }
    window.addEventListener("message", hear);
    document.addEventListener("keydown", key);
    if (small.addEventListener) small.addEventListener("change", fit);
    document.documentElement.style.overflow = "hidden";
    document.body.appendChild(back);
    frame.focus();
    return close;
  }

  /** Resolves with { sessionId, close }. */
  function checkout(options) {
    options = options || {};
    var key = String(options.publicKey || "");
    if (key.indexOf("zuno_sk_") === 0) {
      return Promise.reject(fail(options, "Never put a ZUNO secret key in a web page. Use the public key."));
    }
    if (busy) return Promise.reject(new Error("A ZUNO checkout is already open."));
    busy = true;
    return fetch(api + "/v1/checkout/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      credentials: "omit",
      body: JSON.stringify({
        amount: options.amount,
        item_name: options.item,
        item_description: options.description,
        api_ref: options.ref,
        redirect_url: options.redirectUrl,
        buyer_name: options.buyerName,
        buyer_phone: options.buyerPhone,
        buyer_email: options.buyerEmail,
      }),
    }).then(
      function (res) {
        return res
          .json()
          .catch(function () {
            return {};
          })
          .then(function (body) {
            if (!res.ok || !body.checkout_url) {
              throw fail(options, body.message || body.error || "The checkout could not open. Try again.");
            }
            return { sessionId: body.session_id, close: open(body.checkout_url, options) };
          });
      },
      function () {
        throw fail(options, "The checkout could not open. Check your connection and try again.");
      },
    );
  }

  function dress(button) {
    if (button.hasAttribute("data-zuno-ready")) return;
    button.setAttribute("data-zuno-ready", "");
    if (button.tagName === "BUTTON" && !button.hasAttribute("type")) button.type = "button";
    if (!button.textContent.trim()) button.textContent = "Pay safely with ZUNO";
    if (!button.hasAttribute("data-unstyled")) {
      button.style.cssText =
        "display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 24px;" +
        "border:0;border-radius:999px;background:#f5b22e;color:#141a29;font:600 15px/1.2 system-ui,sans-serif;" +
        "cursor:pointer;" +
        button.style.cssText;
    }
  }

  function dressAll() {
    Array.prototype.forEach.call(document.querySelectorAll(".zuno-pay-button"), dress);
  }

  // One listener for the whole page, so buttons added later work too
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest(".zuno-pay-button");
    if (!b || b.disabled) return;
    e.preventDefault();
    var d = b.dataset;
    b.setAttribute("aria-busy", "true");
    checkout({
      publicKey: d.publicKey,
      amount: d.amount,
      item: d.item,
      description: d.description,
      ref: d.ref,
      redirectUrl: d.redirectUrl,
      buyerName: d.buyerName,
      buyerPhone: d.buyerPhone,
      buyerEmail: d.buyerEmail,
      onComplete: function (r) {
        b.dispatchEvent(new CustomEvent("zuno:complete", { bubbles: true, detail: r }));
      },
      onClose: function (r) {
        b.dispatchEvent(new CustomEvent("zuno:close", { bubbles: true, detail: r }));
      },
    })
      .catch(function () {})
      .then(function () {
        b.removeAttribute("aria-busy");
      });
  });

  window.Zuno = { checkout: checkout };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", dressAll);
  else dressAll();
  if (window.MutationObserver) {
    new MutationObserver(dressAll).observe(document.documentElement, { childList: true, subtree: true });
  }
})();
