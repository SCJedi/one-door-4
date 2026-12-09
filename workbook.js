/* The workbook: a list of accounts with what still needs doing. No secrets.
   WBCore is pure logic (testable without a browser). The rest drives the page. */
var WBCore = {
  DAY: 86400000,
  STARTER: [
    ["Main email", "Roots", 1], ["Mobile phone carrier", "Roots", 1], ["Apple or Google account", "Roots", 1],
    ["Phone (device passcode)", "Roots", 1], ["Tablet or computer (device passcode)", "Roots", 1],
    ["Bank: everyday account", "Money", 2], ["Credit card", "Money", 2], ["Pension or retirement account", "Money", 2],
    ["Credit bureaus (freeze)", "Money", 2], ["Social Security", "Government", 2], ["Taxes (IRS, tax preparer)", "Government", 2],
    ["Medicare", "Health", 2], ["Other health insurance", "Health", 2], ["Pharmacy", "Health", 2], ["Doctor or hospital portal", "Health", 2],
    ["Electricity", "Home", 3], ["Gas or water", "Home", 3], ["Internet and TV", "Home", 3], ["Home phone", "Home", 3],
    ["Home or renter's insurance", "Home", 3], ["Funeral or burial plan", "Money", 3],
    ["Online shopping", "Everyday", 3], ["TV and streaming apps", "Everyday", 3], ["Social media", "Everyday", 3]
  ],
  daysSince: function (iso, now) {
    if (!iso) { return null; }
    var t = Date.parse(iso);
    if (isNaN(t)) { return null; }
    return Math.floor((now - t) / this.DAY);
  },
  /* what still needs doing on one account */
  flags: function (a, now) {
    var f = [];
    if (a.status === "closed") { return f; }
    if (a.status === "closing") { f.push("Finish closing it"); return f; }
    if (a.tier === 4) { f.push("Tier 4: close it, or move it to tier 3"); return f; }
    if (!a.inVault) { f.push("Not in the vault"); }
    var d = this.daysSince(a.verified, now);
    var limit = a.tier <= 2 ? 90 : 365;
    if (d === null) { f.push("Never tested"); }
    else if (d > limit) { f.push("Not tested for " + d + " days"); }
    if (a.tier <= 2) {
      if (!a.twofa || a.twofa === "unknown") { f.push("Second step not checked"); }
      else if (a.twofa === "none") { f.push("No second step"); }
      else if (a.twofa === "sms-person" || a.twofa === "app-person") { f.push("Second step depends on one phone"); }
    }
    if (!a.recovery) { f.push("Reset path not written down"); }
    if (a.legal === "needed") { f.push("Proper access still needed"); }
    if (a.paper) { f.push("Paper copy still exists"); }
    return f;
  },
  sorted: function (accounts, now) {
    var self = this;
    return accounts.slice().sort(function (x, y) {
      var cx = x.status === "closed" ? 1 : 0, cy = y.status === "closed" ? 1 : 0;
      if (cx !== cy) { return cx - cy; }
      if (x.tier !== y.tier) { return x.tier - y.tier; }
      var fx = self.flags(x, now).length, fy = self.flags(y, now).length;
      if (fx !== fy) { return fy - fx; }
      return String(x.name).localeCompare(String(y.name));
    });
  },
  summary: function (accounts, now) {
    var self = this, open = 0, clean = 0, closed = 0, next = null;
    this.sorted(accounts, now).forEach(function (a) {
      if (a.status === "closed") { closed++; return; }
      open++;
      var f = self.flags(a, now);
      if (!f.length) { clean++; } else if (!next) { next = { name: a.name, flag: f[0] }; }
    });
    return { open: open, clean: clean, closed: closed, next: next };
  },
  /* a typed line that looks like a secret is refused */
  looksSecret: function (text) {
    return /(pass\s*word|pass\s*code|passphrase|\bpin\b|\bpwd?\b|security answer)\s*(is|=|:)\s*\S/i.test(String(text || ""));
  },
  /* a long digit run looks like a full card, bank or ID number */
  looksNumber: function (text) {
    var t = String(text || "");
    return /(?:\d[ -]?){12,19}/.test(t) || /\b\d{3}-\d{2}-\d{4}\b/.test(t);
  },
  HELP: {
    cat: {
      Roots: "Unlocks other accounts: the main email, the mobile carrier, the Apple or Google account, device passcodes. Only a handful belong here.",
      Money: "Banks, cards, pensions, investments, loans, credit bureaus, payment apps. Anything that holds, pays or charges money.",
      Health: "Health insurers, Medicare, pharmacy, doctor and hospital portals, medical equipment suppliers.",
      Government: "Tax, Social Security, benefits, driving licence, veterans and voter accounts.",
      Home: "Electricity, gas, water, internet, landline, home insurance, rent or mortgage portal, alarm company.",
      Everyday: "Shopping, streaming, social media, memberships, loyalty cards, newspapers, games.",
      Other: "Anything that fits nowhere else. Say what it is in the notes."
    },
    tier: {
      "1": "Root. If this were lost, other accounts would be lost with it. Examples: main email, mobile number, Apple or Google account, a device passcode. Tested every 90 days by both keepers.",
      "2": "Vital. Losing it would cost money, health care or legal trouble. Examples: bank, Medicare, pharmacy, tax. Tested every 90 days.",
      "3": "Everyday. A nuisance to lose but replaceable. Examples: electricity portal, shopping, streaming. Tested once a year.",
      "4": "Not needed. Nobody uses it. The plan is to close it. Example: a shop account from years ago."
    },
    status: {
      todo: "To do. You know it exists; nothing has been done yet.",
      doing: "In progress. You have started (signed in, or changed the password) but have not finished the routine.",
      done: "Moved to the vault. The password is in the password manager and someone has signed in using only the vault.",
      closing: "Being closed. Closure has been asked for and you are waiting for the company to confirm.",
      closed: "Closed. The company confirmed it. The line stays as a record and asks for nothing more."
    },
    twofa: {
      unknown: "You have not looked yet. Check the account's security or sign-in settings, then come back and choose.",
      none: "Only the password is needed. Acceptable for tier 3. For tiers 1 and 2, turn a second step on.",
      vault: "Best choice. The 6-digit code generator is stored in the password manager item, so either keeper can produce the code without the Owner's phone.",
      "sms-both": "Codes come by text, and both the Owner's number and a keeper's number are registered with the company.",
      "sms-person": "Codes are texted only to the Owner's phone. If that phone is locked, lost or broken, nobody can sign in. Add a second number or switch method.",
      "app-person": "An approval tap or code app that exists only on the Owner's phone. Same weakness as a single text number.",
      email: "A code is sent by email. Safe as long as the main email is one of your roots and both keepers can open it.",
      other: "A security key, passkey, phone call or posted letter. Describe it in the notes so the other keeper knows what to expect."
    },
    legal: {
      na: "Nobody needs to act for the Owner here. True for most everyday accounts.",
      needed: "Someone must act for the Owner (pay, claim, decide, speak to staff) and the company has not yet recorded their authority. Typical for banks, insurers, health portals and government.",
      done: "The company has the power of attorney, proxy or authorised-user form on file, and that person has their own access."
    },
    ltype: {
      Change: "A password, phone number, email, device or person was changed on purpose.",
      Surprise: "Something went wrong or nearly did: a failed sign-in, a lockout, a missed bill.",
      "Found paper": "A written or saved password turned up outside the vault.",
      "Scam attempt": "A call, text, email or visitor asked for a code, password or money.",
      Decision: "Something the family or the Owner agreed. Example: no banking app on the tablet.",
      Note: "Anything else worth the other keeper knowing."
    }
  },
  csvCell: function (v) {
    var s = v === undefined || v === null ? "" : String(v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  },
  toCSV: function (accounts, now) {
    var self = this;
    var rows = [["Name", "Kind", "Tier", "Status", "In vault", "Last tested", "Second step", "Reset path", "Sign-in name", "Proper access", "Paid from / pays", "Needs attention", "Notes"]];
    this.sorted(accounts, now).forEach(function (a) {
      rows.push([a.name, a.cat, a.tier, a.status, a.inVault ? "yes" : "no", a.verified || "", a.twofa || "", a.recovery || "",
                 a.login || "", a.legal || "", a.pays || "", self.flags(a, now).join("; "), a.notes || ""]);
    });
    return rows.map(function (r) { return r.map(self.csvCell).join(","); }).join("\r\n");
  },
  valid: function (data) {
    return !!data && Array.isArray(data.accounts) && Array.isArray(data.log) &&
      data.accounts.every(function (a) { return a && typeof a.name === "string"; });
  }
};

if (typeof document !== "undefined" && document.getElementById("tab-accounts")) {
  (function () {
    var K = window.CareKit;
    var $ = function (id) { return document.getElementById(id); };
    var state = { v: 1, accounts: [], log: [], lastReview: "", lastChange: "", lastExport: "", unsaved: 0 };
    var editing = null;
    var pendingImport = null;
    var wipeArmed = false;

    var TWOFA = { unknown: "second step: not checked", none: "no second step", vault: "code in the vault", "sms-both": "text to two phones",
                  "sms-person": "text to one phone", "app-person": "app on one phone", email: "code by email", other: "second step: other" };
    var STATUS = { todo: "to do", doing: "in progress", done: "in the vault", closing: "being closed", closed: "closed" };

    var today = K.today;
    function clock() { return today() + " " + new Date().toTimeString().slice(0, 5); }
    function uid() { return "a" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }
    var el = K.el;

    /* every change is written to the browser at once and read back; the box at the top says what happened */
    function persist(quiet) {
      if (!quiet) { state.unsaved = (state.unsaved || 0) + 1; state.lastChange = clock(); }
      var ok = K.save("workbook", JSON.stringify(state));
      showSaved(ok);
    }
    function showSaved(ok) {
      var total = state.accounts.length + state.log.length;
      $("savedmsg").textContent = !ok
        ? "NOT saved in this browser. Save a copy to a file before you close this page."
        : (state.lastChange ? "Saved in this browser at " + state.lastChange + "." : "Nothing entered yet. Changes are saved in this browser as you make them; there is no Save button to forget.");
      var n = state.unsaved || 0;
      $("filemsg").textContent = !total ? "" :
        (state.lastExport ? "Last copy saved to a file: " + state.lastExport + ". " : "No copy has been saved to a file yet. ") +
        (n ? n + (n === 1 ? " change" : " changes") + (state.lastExport ? " made since then" : " so far") + (n === 1 ? " exists" : " exist") + " only in this browser." : "The file copy is up to date.");
      $("savestate").className = "noprint " + (!ok || (total && n >= 10) ? "rule" : (total && n ? "note" : "box"));
      $("quicksave").classList.toggle("hide", !total);
    }
    function restore() {
      var raw = K.load("workbook");
      if (!raw) { return; }
      try {
        var data = JSON.parse(raw);
        if (WBCore.valid(data)) { state = data; }
        if (typeof state.unsaved !== "number") { state.unsaved = 0; }
      } catch (e) { /* keep the empty workbook */ }
    }
    function addLog(type, text, by) {
      state.log.unshift({ date: today(), type: type, text: text, by: by || "" });
    }

    /* ---------- accounts ---------- */
    function render() {
      var now = Date.now();
      var list = $("list");
      var filter = $("filter").value;
      list.textContent = "";
      var shown = 0;
      WBCore.sorted(state.accounts, now).forEach(function (a) {
        var flags = WBCore.flags(a, now);
        var closed = a.status === "closed";
        if (filter === "flag" && !flags.length) { return; }
        if (filter === "closed" && !closed) { return; }
        if (/^[1-4]$/.test(filter) && (a.tier !== Number(filter) || closed)) { return; }
        shown++;
        var card = el("div", "acct" + (!flags.length && !closed ? " clean" : ""));
        card.appendChild(el("h3", "", a.name));
        var meta = el("div");
        meta.appendChild(el("span", "chip", "Tier " + a.tier));
        meta.appendChild(el("span", "chip", a.cat));
        meta.appendChild(el("span", "chip", STATUS[a.status] || a.status));
        if (!closed) {
          meta.appendChild(el("span", "chip", TWOFA[a.twofa] || TWOFA.unknown));
          meta.appendChild(el("span", "chip", a.verified ? "tested " + a.verified : "never tested"));
        }
        card.appendChild(meta);
        var fl = el("div");
        if (closed) { fl.appendChild(el("span", "chip", "nothing to do")); }
        else if (!flags.length) { fl.appendChild(el("span", "chip fine", "All good")); }
        else { flags.forEach(function (f) { fl.appendChild(el("span", "chip flag", f)); }); }
        card.appendChild(fl);
        var extra = [];
        if (a.login) { extra.push("Sign-in: " + a.login); }
        if (a.recovery) { extra.push("Resets go to: " + a.recovery); }
        if (a.pays) { extra.push("Money: " + a.pays); }
        if (a.notes) { extra.push(a.notes); }
        if (extra.length) { card.appendChild(el("p", "small", extra.join("  |  "))); }
        var row = el("p", "noprint");
        var edit = el("button", "btn alt", "Edit");
        edit.type = "button";
        edit.addEventListener("click", function () { openForm(a); });
        row.appendChild(edit);
        if (!closed && a.inVault) {
          var tested = el("button", "btn alt", "Tested today");
          tested.type = "button";
          tested.addEventListener("click", function () { a.verified = today(); persist(); render(); });
          row.appendChild(tested);
        }
        card.appendChild(row);
        list.appendChild(card);
      });
      $("empty").classList.toggle("hide", state.accounts.length > 0);

      var s = WBCore.summary(state.accounts, now);
      $("summary").textContent = s.open
        ? s.clean + " of " + s.open + " open accounts need nothing more" + (s.closed ? " (" + s.closed + " closed)" : "") + "."
        : "No accounts listed yet.";
      $("barfill").style.width = (s.open ? Math.round(100 * s.clean / s.open) : 0) + "%";
      $("nextup").textContent = s.next ? "Next: " + s.next.name + ": " + s.next.flag.toLowerCase() + "." : (s.open ? "Nothing needs attention." : "");
      var d = WBCore.daysSince(state.lastReview, now);
      var msg = d === null ? "No review recorded yet." : "Last review " + state.lastReview + " (" + d + " days ago)." + (d > 90 ? " A review is due." : "");
      $("reviewdue").textContent = msg;
      $("lastreview").textContent = msg;
    }

    function openForm(a) {
      editing = a || null;
      $("formtitle").textContent = a ? "Edit: " + a.name : "Add an account";
      $("f-name").value = a ? a.name : "";
      $("f-cat").value = a ? a.cat : "Money";
      $("f-tier").value = String(a ? a.tier : 2);
      $("f-status").value = a ? a.status : "todo";
      $("f-verified").value = a && a.verified ? a.verified : "";
      $("f-twofa").value = a && a.twofa ? a.twofa : "unknown";
      $("f-legal").value = a && a.legal ? a.legal : "na";
      $("f-login").value = a && a.login ? a.login : "";
      $("f-recovery").value = a && a.recovery ? a.recovery : "";
      $("f-pays").value = a && a.pays ? a.pays : "";
      $("f-notes").value = a && a.notes ? a.notes : "";
      $("f-invault").checked = !!(a && a.inVault);
      $("f-paper").checked = !!(a && a.paper);
      $("delbtn").classList.toggle("hide", !a);
      $("delbtn").textContent = "Delete";
      $("formwarn").classList.add("hide");
      showHelp();
      $("form").classList.remove("hide");
      $("form").scrollIntoView();
      $("f-name").focus();
    }
    /* the sentence under each choice explains the option now selected */
    var HELPS = [["f-cat", "h-cat", "cat"], ["f-tier", "h-tier", "tier"], ["f-status", "h-status", "status"],
                 ["f-twofa", "h-twofa", "twofa"], ["f-legal", "h-legal", "legal"], ["l-type", "h-ltype", "ltype"]];
    function showHelp() {
      HELPS.forEach(function (h) { $(h[1]).textContent = WBCore.HELP[h[2]][$(h[0]).value] || ""; });
    }
    HELPS.forEach(function (h) { $(h[0]).addEventListener("change", showHelp); });
    function closeForm() { $("form").classList.add("hide"); editing = null; }
    function warn(text) { $("formwarn").textContent = text; $("formwarn").classList.remove("hide"); }

    function saveForm() {
      var name = $("f-name").value.trim();
      if (!name) { warn("Give it a name."); return; }
      var free = [$("f-login").value, $("f-recovery").value, $("f-pays").value, $("f-notes").value];
      if (free.some(WBCore.looksSecret)) {
        warn("That looks like a password, passcode or PIN. Those go in the vault, not here. Remove it and save again.");
        return;
      }
      if (free.some(WBCore.looksNumber)) {
        warn("That looks like a full card, bank account or ID number. Write only the last four digits, then save again.");
        return;
      }
      var a = editing || { id: uid() };
      a.name = name;
      a.cat = $("f-cat").value;
      a.tier = Number($("f-tier").value);
      a.status = $("f-status").value;
      a.verified = $("f-verified").value;
      a.twofa = $("f-twofa").value;
      a.legal = $("f-legal").value;
      a.login = $("f-login").value.trim();
      a.recovery = $("f-recovery").value.trim();
      a.pays = $("f-pays").value.trim();
      a.notes = $("f-notes").value.trim();
      a.inVault = $("f-invault").checked;
      a.paper = $("f-paper").checked;
      if (a.inVault && a.status === "todo") { a.status = "done"; }
      if (!editing) { state.accounts.push(a); }
      persist(); closeForm(); render();
    }

    $("addbtn").addEventListener("click", function () { openForm(null); });
    $("cancelbtn").addEventListener("click", closeForm);
    $("savebtn").addEventListener("click", saveForm);
    $("delbtn").addEventListener("click", function () {
      if (!editing) { return; }
      if ($("delbtn").textContent === "Delete") { $("delbtn").textContent = "Press again to delete"; return; }
      var gone = editing;
      state.accounts = state.accounts.filter(function (x) { return x !== gone; });
      addLog("Change", "Removed \"" + gone.name + "\" from the workbook.", "");
      persist(); closeForm(); render(); renderLog();
    });
    $("starterbtn").addEventListener("click", function () {
      var have = {};
      state.accounts.forEach(function (a) { have[a.name.toLowerCase()] = true; });
      WBCore.STARTER.forEach(function (s) {
        if (have[s[0].toLowerCase()]) { return; }
        state.accounts.push({ id: uid(), name: s[0], cat: s[1], tier: s[2], status: "todo", verified: "", twofa: "unknown",
                              legal: s[1] === "Money" || s[1] === "Health" || s[1] === "Government" ? "needed" : "na",
                              login: "", recovery: "", pays: "", notes: "", inVault: false, paper: false });
      });
      persist(); render();
    });
    $("filter").addEventListener("change", render);

    /* ---------- tabs ---------- */
    K.all(".tabs button").forEach(function (b) {
      b.addEventListener("click", function () {
        K.all(".tabs button").forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
        ["accounts", "review", "log", "data"].forEach(function (t) {
          $("tab-" + t).classList.toggle("hide", t !== b.getAttribute("data-tab"));
        });
      });
    });

    /* ---------- review ---------- */
    $("reviewdone").addEventListener("click", function () {
      var boxes = K.all("#reviewlist input[type=checkbox]");
      var missed = boxes.filter(function (b) { return !b.checked; }).map(function (b) { return b.parentNode.textContent.trim(); });
      var text = "Three-month review: " + (boxes.length - missed.length) + " of " + boxes.length + " checks done." +
                 (missed.length ? " Not done: " + missed.join(" / ") : "");
      addLog("Review", text, $("reviewby").value.trim());
      state.lastReview = today();
      boxes.forEach(function (b) { b.checked = false; b.parentNode.classList.remove("done"); });
      persist(); render(); renderLog();
      $("reviewmsg").textContent = "Recorded in the log. " + (missed.length ? missed.length + " checks were left open; they are listed in the log entry." : "Every check was done.");
      $("reviewmsg").classList.remove("hide");
    });
    K.all("#reviewlist input[type=checkbox]").forEach(function (b) {
      b.addEventListener("change", function () { b.parentNode.classList.toggle("done", b.checked); });
    });

    /* ---------- log ---------- */
    function renderLog() {
      var box = $("loglist");
      box.textContent = "";
      if (!state.log.length) { box.appendChild(el("p", "lead", "Nothing logged yet.")); return; }
      state.log.forEach(function (e) {
        var card = el("div", "acct");
        var head = el("div");
        head.appendChild(el("span", "chip", e.date));
        head.appendChild(el("span", "chip", e.type));
        if (e.by) { head.appendChild(el("span", "chip", e.by)); }
        card.appendChild(head);
        card.appendChild(el("p", "", e.text));
        box.appendChild(card);
      });
    }
    $("logadd").addEventListener("click", function () {
      var text = $("l-text").value.trim();
      if (!text) { return; }
      if (WBCore.looksSecret(text) || WBCore.looksNumber(text)) { $("l-text").value = ""; $("l-text").placeholder = "That looked like a password or a full account number. Those go in the vault. Write it again without it."; return; }
      addLog($("l-type").value, text, $("l-by").value.trim());
      $("l-text").value = "";
      persist(); renderLog();
    });

    /* ---------- data ---------- */
    function download(name, text, mime) {
      var blob = new Blob([text], { type: mime });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      window.setTimeout(function () { URL.revokeObjectURL(a.href); document.body.removeChild(a); }, 1000);
    }
    function exportFile() {
      state.unsaved = 0; state.lastExport = clock();
      download("workbook-" + today() + ".json", JSON.stringify(state, null, 2), "application/json");
      persist(true);
    }
    $("exportbtn").addEventListener("click", exportFile);
    $("quicksave").addEventListener("click", exportFile);
    $("csvbtn").addEventListener("click", function () {
      download("accounts-" + today() + ".csv", WBCore.toCSV(state.accounts, Date.now()), "text/csv");
    });
    $("printbtn").addEventListener("click", function () {
      K.all(".tabs button")[0].click();
      $("filter").value = "all"; render();
      window.print();
    });
    $("importfile").addEventListener("change", function () {
      var file = this.files && this.files[0];
      pendingImport = null;
      $("importgo").classList.add("hide");
      if (!file) { return; }
      var reader = new FileReader();
      reader.onload = function () {
        var msg = $("importmsg");
        msg.classList.remove("hide");
        try {
          var data = JSON.parse(String(reader.result));
          if (!WBCore.valid(data)) { throw new Error("not a workbook"); }
          pendingImport = data;
          msg.textContent = "This file has " + data.accounts.length + " accounts and " + data.log.length + " log entries. This browser has " +
                            state.accounts.length + " and " + state.log.length + ".";
          $("importgo").classList.remove("hide");
        } catch (e) {
          msg.textContent = "That is not a workbook file. Nothing was changed.";
        }
      };
      reader.readAsText(file);
    });
    $("importgo").addEventListener("click", function () {
      if (!pendingImport) { return; }
      state = pendingImport;
      if (!state.lastReview) { state.lastReview = ""; }
      state.unsaved = 0;
      pendingImport = null;
      $("importgo").classList.add("hide");
      $("importmsg").textContent = "Done. The workbook now matches the file.";
      persist(true); render(); renderLog();
    });
    $("wipebtn").addEventListener("click", function () {
      if (!wipeArmed) { wipeArmed = true; this.textContent = "Press again to erase everything here"; return; }
      wipeArmed = false; this.textContent = "Erase this workbook";
      state = { v: 1, accounts: [], log: [], lastReview: "", lastChange: "", lastExport: "", unsaved: 0 };
      persist(true); render(); renderLog();
    });

    /* if the workbook is open in two tabs, the other tab's changes are picked up instead of overwritten */
    window.addEventListener("storage", function (e) {
      if (e.key === K.NS + "workbook") { restore(); render(); renderLog(); showSaved(true); }
    });
    restore();
    showHelp();
    render();
    renderLog();
    showSaved(K.works);
  }());
}
