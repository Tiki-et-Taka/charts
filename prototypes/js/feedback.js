/* Signalement bugs / suggestions — lien footer (desktop) + barre mobile. */
(function () {
  const ERRORS = {
    non_connecte: "Connecte-toi pour envoyer un message.",
    feedback_type: "Choisis Bug ou Suggestion.",
    feedback_court: "Écris au moins quelques mots.",
    feedback_long: "Message trop long (2000 caractères max).",
  };

  let ready = false;
  let openFn = null;

  function explain(err) {
    const code = (err && (err.message || err.code || "")).toString();
    for (const key of Object.keys(ERRORS)) {
      if (code.indexOf(key) !== -1) return ERRORS[key];
    }
    return "Envoi impossible pour le moment, réessaie.";
  }

  function ensureStyles() {
    if (document.getElementById("chartsFeedbackCss")) return;
    const style = document.createElement("style");
    style.id = "chartsFeedbackCss";
    style.textContent = [
      ".fb-foot{margin-left:auto;display:flex;align-items:center;pointer-events:auto;}",
      ".fb-veil{position:fixed;inset:0;z-index:120;background:rgba(0,0,0,.55);}",
      ".fb-veil[hidden],.fb-panel[hidden]{display:none!important;}",
      ".fb-panel{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:121;",
      "width:min(420px,calc(100vw - 32px));max-height:min(86vh,560px);overflow:auto;",
      "background:#141414;color:#f2f0eb;border:1px solid #2a2a2a;padding:18px 18px 16px;",
      "font-family:Oswald,sans-serif;box-shadow:0 24px 60px rgba(0,0,0,.45);}",
      ".fb-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:14px;}",
      ".fb-kicker{margin:0;font-family:IBM Plex Mono,ui-monospace,monospace;font-size:10px;",
      "letter-spacing:.12em;text-transform:uppercase;color:#8a8680;}",
      ".fb-head h2{margin:4px 0 0;font-size:22px;letter-spacing:.04em;text-transform:uppercase;font-weight:600;}",
      ".fb-close{appearance:none;border:0;background:transparent;color:#8a8680;font-size:24px;",
      "line-height:1;cursor:pointer;padding:0 2px;}",
      ".fb-close:hover{color:#f2f0eb;}",
      ".fb-kinds{display:flex;gap:8px;margin:0 0 12px;}",
      ".fb-kinds label{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;",
      "border:1px solid #2a2a2a;padding:9px 8px;cursor:pointer;font-family:IBM Plex Mono,ui-monospace,monospace;",
      "font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:#8a8680;}",
      ".fb-kinds label:has(input:checked){border-color:#e68a1e;color:#f2f0eb;background:#1a1612;}",
      ".fb-kinds input{accent-color:#e68a1e;}",
      ".fb-panel textarea{display:block;width:100%;min-height:120px;resize:vertical;box-sizing:border-box;",
      "border:1px solid #2a2a2a;background:#101010;color:#f2f0eb;padding:10px 12px;",
      "font-family:IBM Plex Mono,ui-monospace,monospace;font-size:12px;line-height:1.45;}",
      ".fb-panel textarea:focus{outline:1px solid #e68a1e;border-color:#e68a1e;}",
      ".fb-hint{margin:8px 0 0;font-family:IBM Plex Mono,ui-monospace,monospace;font-size:10px;",
      "color:#8a8680;letter-spacing:.04em;}",
      ".fb-msg{margin:10px 0 0;min-height:1.2em;font-family:IBM Plex Mono,ui-monospace,monospace;",
      "font-size:11px;color:#c44b3a;}",
      ".fb-msg.ok{color:#7a9a62;}",
      ".fb-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:14px;}",
      ".fb-actions button{appearance:none;border:1px solid #2a2a2a;background:transparent;color:#f2f0eb;",
      "font:inherit;font-size:12px;letter-spacing:.1em;text-transform:uppercase;padding:9px 14px;cursor:pointer;}",
      ".fb-actions .fb-send{background:#e68a1e;border-color:#e68a1e;color:#111;font-weight:600;}",
      ".fb-actions .fb-send:disabled{opacity:.45;cursor:default;}",
      ".fb-actions button:hover:not(:disabled){border-color:#3a3a3a;}",
      ".fb-actions .fb-send:hover:not(:disabled){filter:brightness(1.05);}",
      ".mobile-legal{justify-content:space-between;align-items:center;}",
      ".mobile-legal [data-feedback-open]{margin-left:auto;appearance:none;border:0;background:none;padding:0;",
      "font:inherit;font-family:IBM Plex Mono,ui-monospace,monospace;font-size:9px;font-weight:400;",
      "letter-spacing:.06em;text-transform:uppercase;color:#6a6660;cursor:pointer;}",
      ".mobile-legal [data-feedback-open]:active{color:#c8c4bc;}"
    ].join("");
    document.head.appendChild(style);
  }

  function pageRef() {
    try {
      return (location.pathname.split("/").pop() || "") + (location.search || "") + (location.hash || "");
    } catch {
      return "";
    }
  }

  function makeButton() {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("data-feedback-open", "");
    btn.textContent = "Bug / suggestion";
    return btn;
  }

  function placeTriggers() {
    const foot = document.querySelector("footer.site-foot, footer.foot");
    if (foot && !foot.querySelector("[data-feedback-open]")) {
      let slot = foot.querySelector(".fb-foot");
      if (!slot) {
        slot = document.createElement("div");
        slot.className = "fb-foot";
        foot.appendChild(slot);
      }
      slot.appendChild(makeButton());
    }
    const legal = document.querySelector(".mobile-legal");
    if (legal && !legal.querySelector("[data-feedback-open]")) {
      legal.appendChild(makeButton());
    }
  }

  function ensureUi() {
    if (ready) {
      placeTriggers();
      return;
    }
    ensureStyles();

    const veil = document.createElement("div");
    veil.className = "fb-veil";
    veil.hidden = true;

    const panel = document.createElement("aside");
    panel.className = "fb-panel";
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "fbTitle");
    panel.innerHTML = [
      '<div class="fb-head">',
      '  <div><p class="fb-kicker">Retour</p><h2 id="fbTitle">Bug ou idée</h2></div>',
      '  <button type="button" class="fb-close" data-fb-close aria-label="Fermer">×</button>',
      "</div>",
      '<form id="fbForm" novalidate>',
      '  <div class="fb-kinds" role="radiogroup" aria-label="Type">',
      '    <label><input type="radio" name="fbKind" value="bug" checked> Bug</label>',
      '    <label><input type="radio" name="fbKind" value="suggestion"> Suggestion</label>',
      "  </div>",
      '  <textarea id="fbMessage" name="message" maxlength="2000" required',
      '    placeholder="Décris le bug ou l’idée…"></textarea>',
      '  <p class="fb-hint">Ton pseudo et la page en cours sont joints au message.</p>',
      '  <p class="fb-msg" id="fbStatus" role="status"></p>',
      '  <div class="fb-actions">',
      '    <button type="button" data-fb-close>Annuler</button>',
      '    <button type="submit" class="fb-send" id="fbSend">Envoyer</button>',
      "  </div>",
      "</form>"
    ].join("");

    document.body.appendChild(veil);
    document.body.appendChild(panel);

    const form = panel.querySelector("#fbForm");
    const status = panel.querySelector("#fbStatus");
    const send = panel.querySelector("#fbSend");
    const message = panel.querySelector("#fbMessage");

    function open() {
      status.textContent = "";
      status.classList.remove("ok");
      message.value = "";
      const bug = panel.querySelector('input[value="bug"]');
      if (bug) bug.checked = true;
      veil.hidden = false;
      panel.hidden = false;
      try { message.focus(); } catch (_) {}
    }

    function close() {
      veil.hidden = true;
      panel.hidden = true;
    }

    openFn = open;
    veil.addEventListener("click", close);
    panel.querySelectorAll("[data-fb-close]").forEach(el => el.addEventListener("click", close));
    document.addEventListener("keydown", ev => {
      if (ev.key === "Escape" && !panel.hidden) close();
    });
    document.addEventListener("click", ev => {
      const hit = ev.target && ev.target.closest && ev.target.closest("[data-feedback-open]");
      if (!hit) return;
      ev.preventDefault();
      open();
    });

    form.addEventListener("submit", async ev => {
      ev.preventDefault();
      status.textContent = "";
      status.classList.remove("ok");
      const kindEl = panel.querySelector('input[name="fbKind"]:checked');
      const kind = kindEl ? kindEl.value : "bug";
      const text = (message.value || "").trim();
      if (text.length < 8) {
        status.textContent = ERRORS.feedback_court;
        return;
      }
      if (!window.ChartsApi || !ChartsApi.db) {
        status.textContent = "Serveur indisponible.";
        return;
      }
      send.disabled = true;
      try {
        const { data, error } = await ChartsApi.db().rpc("submit_feedback", {
          p_kind: kind,
          p_message: text,
          p_page: pageRef(),
          p_ua: (navigator.userAgent || "").slice(0, 280)
        });
        if (error) throw error;
        if (!data || data.ok !== true) throw new Error("envoi_refuse");
        status.textContent = "Merci — message envoyé.";
        status.classList.add("ok");
        message.value = "";
        setTimeout(close, 900);
      } catch (err) {
        status.textContent = explain(err);
      } finally {
        send.disabled = false;
      }
    });

    ready = true;
    placeTriggers();
  }

  function boot() {
    ensureUi();
    const obs = new MutationObserver(() => placeTriggers());
    obs.observe(document.body, { childList: true, subtree: true });
  }

  window.ChartsFeedback = {
    open: function () { if (openFn) openFn(); else { ensureUi(); if (openFn) openFn(); } }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
