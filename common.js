/* Shared behaviour for every page: storage with a safety check, names, navigation,
   remembered tick boxes, search, printing, detail levels. */
(function () {
  var APP = window.APP || { name: "One Door" };
  var NS = "onedoor4-";
  var page = (location.pathname.split("/").pop() || "index.html").replace(/\.html$/, "") || "index";

  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) { e.className = cls; }
    if (text !== undefined) { e.textContent = text; }
    return e;
  }
  function today() { var d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }

  /* ---------- storage: every write is read back, so "saved" means saved ---------- */
  var mem = {};
  function rawSet(k, v) {
    try { window.localStorage.setItem(NS + k, v); return window.localStorage.getItem(NS + k) === v; } catch (e) { return false; }
  }
  var works = rawSet("selftest", String(Date.now()));
  function load(k) {
    if (!works) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; }
    try { return window.localStorage.getItem(NS + k); } catch (e) { return null; }
  }
  function save(k, v) {
    if (!works) { mem[k] = v; return false; }
    return rawSet(k, v);
  }
  function drop(k) { delete mem[k]; try { window.localStorage.removeItem(NS + k); } catch (e) { /* nothing to remove */ } }

  var cameBack = false;
  try {
    if (!window.sessionStorage.getItem(NS + "sess")) {
      window.sessionStorage.setItem(NS + "sess", "1");
      if (works && load("test")) { window.sessionStorage.setItem(NS + "back", "1"); }
    }
    cameBack = window.sessionStorage.getItem(NS + "back") === "1";
  } catch (e) { /* session storage is optional */ }
  if (works && !load("seen")) { save("seen", today()); }

  /* ---------- reader's choices: text size and colours, on every page ---------- */
  var ui = { size: "", theme: "" };
  try { var u0 = JSON.parse(load("ui") || "{}") || {}; ui.size = u0.size || ""; ui.theme = u0.theme || ""; } catch (e) { /* defaults */ }
  function applyUi() {
    var r = document.documentElement;
    if (ui.size) { r.setAttribute("data-size", ui.size); } else { r.removeAttribute("data-size"); }
    if (ui.theme) { r.setAttribute("data-theme", ui.theme); } else { r.removeAttribute("data-theme"); }
  }
  applyUi();
  function segRow(label, opts, key) {
    var box = el("div");
    box.appendChild(el("h3", "", label));
    var row = el("div", "seg");
    opts.forEach(function (o) {
      var b = el("button", "", o[0]);
      b.type = "button";
      b.setAttribute("aria-pressed", ui[key] === o[1] ? "true" : "false");
      b.addEventListener("click", function () {
        ui[key] = o[1]; save("ui", JSON.stringify(ui)); applyUi();
        all("button", row).forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      });
      row.appendChild(b);
    });
    box.appendChild(row);
    return box;
  }
  function settingsInto(target) {
    target.appendChild(segRow("Text size", [["Normal", ""], ["Large", "l"], ["Largest", "xl"]], "size"));
    target.appendChild(segRow("Colours", [["Match my device", ""], ["Light", "light"], ["Dark", "dark"]], "theme"));
  }
  /* a pop-up sheet built on the browser's own dialog, so focus and the Escape key behave */
  function sheet(title) {
    var old = document.getElementById("sheet");
    if (old && old.parentNode) { old.parentNode.removeChild(old); }
    var d = el("dialog", "sheet-dlg");
    d.id = "sheet";
    var head = el("div", "head");
    head.appendChild(el("h2", "", title));
    var x = el("button", "xbtn", "Close");
    x.type = "button";
    head.appendChild(x);
    var body = el("div", "in");
    d.appendChild(head); d.appendChild(body);
    document.body.appendChild(d);
    function close() { try { if (d.open && d.close) { d.close(); } } catch (e) { /* already closed */ } if (d.parentNode) { d.parentNode.removeChild(d); } }
    x.addEventListener("click", close);
    d.addEventListener("click", function (ev) { if (ev.target === d) { close(); } });
    d.addEventListener("close", function () { if (d.parentNode) { d.parentNode.removeChild(d); } });
    return { body: body, close: close, open: function () { if (d.showModal) { d.showModal(); } else { d.setAttribute("open", ""); } } };
  }

  /* ---------- names: from a personal link (#owner=...&keeper=...) or this browser ---------- */
  var FIELDS = ["owner", "keeper", "keeperPhone", "backup", "backupPhone", "agent"];
  var names = {};
  try { names = JSON.parse(load("names") || "{}") || {}; } catch (e) { names = {}; }
  if (location.hash.length > 1 && location.hash.indexOf("=") !== -1) {
    try {
      var hp = new URLSearchParams(location.hash.slice(1));
      var got = false;
      FIELDS.forEach(function (f) {
        if (hp.has(f)) { names[f] = hp.get(f).replace(/[<>{}]/g, "").slice(0, 60); got = true; }
      });
      if (got) { save("names", JSON.stringify(names)); }
    } catch (e) { /* a broken link just shows the generic wording */ }
  }
  var T = {
    O: names.owner || "the Owner",
    K: names.keeper || "the Keeper",
    B: names.backup || "the Backup keeper",
    A: names.agent || "the POA agent"
  };
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function fill(text) { return text.replace(/\{([OKBA])\}/g, function (m, k) { return T[k]; }); }
  function fillNode(n) {
    var txt = n.nodeValue;
    var prev = n.previousSibling;
    var opens = !prev || (prev.nodeType === 1 && prev.classList.contains("tag"));
    n.nodeValue = txt.replace(/\{([OKBA])\}/g, function (m, k, off) {
      var before = txt.slice(0, off);
      var start = /[.!?]["')]?\s+$/.test(before) || (/^\s*$/.test(before) && opens);
      return start ? cap(T[k]) : T[k];
    });
  }
  function swap(root) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    var node, list = [];
    while ((node = walker.nextNode())) {
      var tag = node.parentNode && node.parentNode.nodeName;
      if (tag !== "SCRIPT" && tag !== "STYLE" && node.nodeValue.indexOf("{") !== -1) { list.push(node); }
    }
    list.forEach(fillNode);
  }
  swap(document.body);
  document.title = fill(document.title) + " | " + APP.name;
  /* data-named="keeper" shows only when that name is set; data-unnamed is the opposite */
  all("[data-named]").forEach(function (e) { e.classList.toggle("hide", !names[e.getAttribute("data-named")]); });
  all("[data-unnamed]").forEach(function (e) { e.classList.toggle("hide", !!names[e.getAttribute("data-unnamed")]); });

  /* ---------- navigation and footer ---------- */
  var LOGO = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#1246c4"/>' +
    '<path d="M11 24.5V13a5 5 0 0 1 10 0v11.5z" fill="#fff"/><circle cx="18.1" cy="18.6" r="1.35" fill="#f0b429"/>' +
    '<path d="M7.5 24.5h17" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>';
  function brandLink() {
    var a = el("a", "brand");
    a.href = "index.html";
    a.innerHTML = LOGO;
    a.appendChild(el("span", "", APP.name));
    return a;
  }
  var PAGES = [
    ["Get it done", [["index", "The guide"], ["workbook", "Workbook"], ["printouts", "Printouts"]]],
    ["For the family", [["family", "Family and helpers"], ["phone", "Locked phone"], ["setup", "Names"]]],
    ["Understand it", [["why", "Why it works"], ["plan", "The plan"], ["keeper", "Keepers' walkthrough"], ["words", "What is...?"]]]
  ];
  function pageLink(p, cls) {
    var a = el("a", cls || "", p[1]);
    a.href = p[0] + ".html";
    if (p[0] === page) { a.setAttribute("aria-current", "page"); a.classList.add(cls === "rowlink" ? "cur" : "here"); }
    return a;
  }
  /* every page: all the pages in one sheet, plus text size and colours */
  function siteMenu() {
    var d = sheet("Menu");
    PAGES.forEach(function (g) {
      d.body.appendChild(el("h3", "", g[0]));
      g[1].forEach(function (p) { d.body.appendChild(pageLink(p, "rowlink")); });
    });
    settingsInto(d.body);
    d.open();
  }
  var slot = document.getElementById("brandslot");
  if (slot) { slot.parentNode.replaceChild(brandLink(), slot); }
  var nav = document.getElementById("nav");
  if (nav) {
    var head = el("header", "site"), hin = el("div", "inner");
    hin.appendChild(brandLink());
    var links = el("nav", "links");
    links.setAttribute("aria-label", "Main");
    [["index", "The guide"], ["workbook", "Workbook"], ["family", "Family"], ["phone", "Locked phone"], ["printouts", "Printouts"], ["why", "Why it works"]]
      .forEach(function (p) { links.appendChild(pageLink(p)); });
    hin.appendChild(links);
    var mb = el("button", "hbtn", "Menu");
    mb.type = "button";
    mb.addEventListener("click", siteMenu);
    hin.appendChild(mb);
    head.appendChild(hin);
    document.body.insertBefore(head, document.body.firstChild);
    if (nav.parentNode) { nav.parentNode.removeChild(nav); }
  }
  if (document.querySelector(".wrap")) {
    var foot = el("footer", "site"), fin = el("div", "inner"), cols = el("div", "cols");
    var about = el("div", "about");
    about.appendChild(brandLink());
    about.appendChild(el("p", "", "One Keeper, one vault, one phone call. A family system for passwords, phones and online accounts."));
    cols.appendChild(about);
    PAGES.forEach(function (g) {
      var c = el("div"), ul = el("ul");
      c.appendChild(el("h4", "", g[0]));
      g[1].forEach(function (p) { ul.appendChild(el("li")).appendChild(pageLink(p)); });
      c.appendChild(ul);
      cols.appendChild(c);
    });
    fin.appendChild(cols);
    fin.appendChild(el("p", "legal", APP.name + " is a free guide. It is general information, not legal, financial or security advice. " +
      "Nothing you type on these pages is sent anywhere: it stays in your own browser. Never type a password, PIN or full card number into any page here."));
    foot.appendChild(fin);
    document.body.appendChild(foot);
  }

  /* ---------- call buttons ---------- */
  function tel(name, phone) {
    var a = el("a", "callbtn", "Call " + name + ": " + phone);
    a.href = "tel:" + phone.replace(/[^0-9+]/g, "");
    return a;
  }
  all(".callrow").forEach(function (row) {
    var any = false;
    if (names.keeperPhone) { row.appendChild(tel(T.K, names.keeperPhone)); any = true; }
    if (names.backupPhone) { row.appendChild(tel(T.B, names.backupPhone)); any = true; }
    if (!any) { row.textContent = "The phone numbers are on the fridge card."; }
  });

  /* ---------- remembered tick boxes ---------- */
  var boxes = all("input[type=checkbox][id]").filter(function (b) { return !b.closest("[data-nopersist]"); });
  function counts() {
    all("[data-phase]").forEach(function (ph) {
      var mine = all("input[type=checkbox][id]", ph);
      var c = ph.querySelector(".count");
      if (c) { c.textContent = mine.filter(function (b) { return b.checked; }).length + " of " + mine.length; }
    });
    var overall = document.getElementById("overall");
    if (overall && boxes.length) {
      overall.textContent = boxes.filter(function (b) { return b.checked; }).length + " of " + boxes.length + " steps done.";
    }
  }
  boxes.forEach(function (b) {
    if (load(page + "-" + b.id) === "1") { b.checked = true; }
    if (b.parentNode.classList.contains("check")) { b.parentNode.classList.toggle("done", b.checked); }
    b.addEventListener("change", function () {
      save(page + "-" + b.id, b.checked ? "1" : "0");
      if (b.parentNode.classList.contains("check")) { b.parentNode.classList.toggle("done", b.checked); }
      counts();
    });
  });
  counts();

  /* ---------- detail levels (pages that have .levels buttons) ---------- */
  var levelButtons = all(".levels button");
  function setLevel(n) {
    document.body.classList.remove("lvl-1", "lvl-2", "lvl-3");
    document.body.classList.add("lvl-" + n);
    levelButtons.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-lvl") === String(n) ? "true" : "false"); });
    save("level", String(n));
  }
  if (levelButtons.length) {
    levelButtons.forEach(function (b) { b.addEventListener("click", function () { setLevel(b.getAttribute("data-lvl")); }); });
    var lv = load("level");
    setLevel(lv === "2" || lv === "3" ? lv : "1");
  }

  /* ---------- plain-word search over anything with data-k ---------- */
  var q = document.getElementById("q");
  if (q) {
    var items = all("[data-k]");
    var count = document.getElementById("count");
    var nomatch = document.getElementById("nomatch");
    var STOP = { the: 1, a: 1, an: 1, is: 1, it: 1, to: 1, of: 1, my: 1, do: 1, i: 1, what: 1, how: 1, "if": 1, on: 1, "in": 1,
                 and: 1, or: 1, "for": 1, me: 1, we: 1, can: 1, does: 1, has: 1, when: 1, that: 1, "this": 1, are: 1, was: 1,
                 "with": 1, should: 1, they: 1, their: 1, them: 1 };
    var index = items.map(function (e) { return ((e.getAttribute("data-k") || "") + " " + e.textContent).toLowerCase(); });
    var run = function () {
      var words = q.value.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(function (w) { return w && !STOP[w]; });
      var shown = 0, hits = [];
      items.forEach(function (e, i) {
        var hit = true;
        if (words.length) {
          var score = 0;
          words.forEach(function (w) { if (index[i].indexOf(w) !== -1) { score++; } });
          hit = score >= Math.max(1, Math.ceil(words.length * 0.6));
        }
        e.classList.toggle("hide", !hit);
        if (hit) { shown++; hits.push(e); }
      });
      all("[data-searchhide]").forEach(function (e) { e.classList.toggle("hide", words.length > 0); });
      if (count) { count.textContent = words.length ? shown + (shown === 1 ? " answer" : " answers") + " found" : ""; }
      if (nomatch) { nomatch.classList.toggle("hide", !(words.length && shown === 0)); }
      if (words.length && hits.length <= 2) { hits.forEach(function (h) { if (h.tagName === "DETAILS") { h.open = true; } }); }
    };
    q.addEventListener("input", run);
    all("[data-q]").forEach(function (c) { c.addEventListener("click", function () { q.value = c.getAttribute("data-q"); run(); }); });
  }

  /* ---------- print one sheet on its own ---------- */
  all("[data-print]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var target = document.querySelector(btn.getAttribute("data-print"));
      if (!target) { return; }
      var box = el("div");
      box.id = "printbox";
      box.appendChild(target.cloneNode(true));
      document.body.appendChild(box);
      document.body.classList.add("print-one");
      window.print();
      window.setTimeout(function () {
        document.body.classList.remove("print-one");
        if (box.parentNode) { box.parentNode.removeChild(box); }
      }, 500);
    });
  });

  /* ---------- the save-safety panel (any element with id="storebox") ---------- */
  function renderStore(box) {
    box.textContent = "";
    var proven = load("proven"), test = load("test"), seen = load("seen");
    var panel, btn;
    if (!works) {
      panel = el("div", "rule");
      panel.appendChild(el("p", "big", "This browser is NOT saving anything."));
      panel.appendChild(el("p", "", "It may be a private or incognito window, or storage may be switched off. Everything you type on these pages will be gone when you close this tab."));
      panel.appendChild(el("p", "", "Open this page in a normal window before you start. If you have already typed things in, go to Workbook > Data > Save a copy before you leave."));
      box.appendChild(panel);
      return;
    }
    if (proven) {
      panel = el("div", "good");
      panel.appendChild(el("p", "sans", "Saving is proven in this browser (close-and-reopen test passed on " + proven + ")."));
    } else if (test) {
      panel = el("div", "note");
      panel.appendChild(el("p", "sans", (cameBack ? "Welcome back. " : "") + "Close-and-reopen test started " + test + "."));
      panel.appendChild(el("p", "", "Quit the browser completely (close every window; on a phone or tablet, swipe the browser away), open it again and come back to this page. Then press the button."));
      btn = el("button", "btn", "I quit the browser and came back");
      btn.type = "button";
      btn.addEventListener("click", function () {
        if (load("test")) { save("proven", today()); drop("test"); }
        renderStore(box);
      });
      panel.appendChild(btn);
      btn = el("button", "btn alt", "Cancel the test");
      btn.type = "button";
      btn.addEventListener("click", function () { drop("test"); renderStore(box); });
      panel.appendChild(btn);
    } else {
      panel = el("div", "note");
      panel.appendChild(el("p", "sans", "Saving works right now. It is not yet proven to survive closing this browser."));
      panel.appendChild(el("p", "", "Prove it once, before you put real work in. It takes one minute."));
      btn = el("button", "btn", "Start the close-and-reopen test");
      btn.type = "button";
      btn.addEventListener("click", function () {
        save("test", today() + " " + new Date().toTimeString().slice(0, 5));
        renderStore(box);
      });
      panel.appendChild(btn);
    }
    if (seen && seen !== today()) { panel.appendChild(el("p", "small", "Information first saved here on " + seen + " is still present today.")); }

    var more = el("details");
    more.appendChild(el("summary", "sans", "Where is my information kept, and what can make it disappear?"));
    var ul = el("ul");
    ["It is kept inside this browser, on this device. It is not sent anywhere and there is no account to sign in to.",
     "Another device, another browser, or another browser profile will not have it. Move it with Workbook > Data > Save a copy, then Open a copy.",
     "A private or incognito window forgets everything when it closes.",
     "Clearing browsing data, cookies or site data deletes it.",
     "Some browsers tidy up by themselves. Safari on iPhone, iPad and Mac can clear data from websites you have not opened for about a week.",
     "A broken, lost or replaced device takes it with it.",
     "The protection against all of these is the same: after every sitting, save a copy to a file and keep that file in the password manager."
    ].forEach(function (t) { ul.appendChild(el("li", "", t)); });
    more.appendChild(ul);
    if (navigator.storage && navigator.storage.persist) {
      var out = el("p", "small", "");
      var pb = el("button", "btn alt", "Ask the browser to protect this data from automatic clean-up");
      pb.type = "button";
      pb.addEventListener("click", function () {
        navigator.storage.persist().then(function (yes) {
          out.textContent = yes ? "The browser agreed. It will not clear this data on its own. Clearing it by hand still deletes it."
                                : "The browser would not promise. That is common. Saving a copy to a file is what protects you.";
        });
      });
      more.appendChild(pb);
      more.appendChild(out);
      if (navigator.storage.persisted) {
        navigator.storage.persisted().then(function (yes) { if (yes) { out.textContent = "The browser has already agreed to protect this data from automatic clean-up."; } });
      }
    }
    panel.appendChild(more);
    box.appendChild(panel);
  }
  var storebox = document.getElementById("storebox");
  if (storebox) { renderStore(storebox); }

  window.CareKit = { all: all, el: el, load: load, save: save, drop: drop, works: works, today: today,
                     T: T, names: names, FIELDS: FIELDS, APP: APP, fill: fill, NS: NS,
                     sheet: sheet, settingsInto: settingsInto, LOGO: LOGO, PAGES: PAGES, pageLink: pageLink };
}());
