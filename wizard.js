/* The guide: one screen at a time. Real choices fill in the names and the workbook;
   scenario questions ("ask") teach one idea each and note which ideas needed a second try. */
(function () {
  var K = window.CareKit, W = window.WBCore;
  var $ = function (id) { return document.getElementById(id); };
  var el = K.el;

  /* ---------------- saved progress ---------------- */
  var S = { at: "welcome", last: "", started: false, mode: "", names: {}, ans: {}, miss: {}, seen: {}, later: {}, done: {}, skip: [], loop: null, reached: 0 };
  try {
    var raw = JSON.parse(K.load("wizard") || "null");
    if (raw && typeof raw === "object" && raw.at) { for (var k in raw) { if (Object.prototype.hasOwnProperty.call(raw, k)) { S[k] = raw[k]; } } }
  } catch (e) { /* start fresh */ }
  if (!S.names || typeof S.names !== "object") { S.names = {}; }
  K.FIELDS.forEach(function (f) { if (!S.names[f] && K.names[f]) { S.names[f] = K.names[f]; } });
  function keep() { K.save("wizard", JSON.stringify(S)); }
  function keepNames() { K.save("names", JSON.stringify(S.names)); }

  function fill(t) {
    var text = String(t);
    return text.replace(/\{([OKB])\}/g, function (m, c, off) {
      var v = c === "O" ? (S.names.owner || "the Owner") : c === "K" ? (S.names.keeper || "the Keeper") : (S.names.backup || "the Backup keeper");
      /* a role word that opens a sentence gets its capital letter */
      return /(^|[.!?]["')]?\s+|^["'])$/.test(text.slice(0, off)) ? v.charAt(0).toUpperCase() + v.slice(1) : v;
    });
  }
  function self() { return S.mode === "self"; }

  /* ---------------- the workbook (same data the Workbook page uses) ---------------- */
  function wbLoad() {
    try { var d = JSON.parse(K.load("workbook") || "null"); if (W.valid(d)) { return d; } } catch (e) { /* fall through */ }
    return { v: 1, accounts: [], log: [], lastReview: "", lastChange: "", lastExport: "", unsaved: 0 };
  }
  function wbSave(d) {
    d.unsaved = (d.unsaved || 0) + 1;
    d.lastChange = K.today() + " " + new Date().toTimeString().slice(0, 5);
    K.save("workbook", JSON.stringify(d));
  }
  function wbAdd(d, name, cat, tier) {
    var low = name.toLowerCase();
    if (d.accounts.some(function (a) { return a.name.toLowerCase() === low; })) { return false; }
    d.accounts.push({ id: "a" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), name: name, cat: cat, tier: tier,
      status: "todo", verified: "", twofa: "unknown", legal: (cat === "Money" || cat === "Health" || cat === "Government") ? "needed" : "na",
      login: "", recovery: "", pays: "", notes: "", inVault: false, paper: false });
    return true;
  }
  function pending(tier1) {
    var d = wbLoad();
    return W.sorted(d.accounts, Date.now()).filter(function (a) {
      if (a.status === "closed" || a.status === "closing") { return false; }
      if (tier1 ? a.tier !== 1 : a.tier === 1) { return false; }
      if (S.skip.indexOf(a.id) !== -1) { return false; }
      return !(a.inVault && a.verified);
    });
  }
  function download(name, text, mime) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    window.setTimeout(function () { URL.revokeObjectURL(a.href); document.body.removeChild(a); }, 1000);
  }
  function familyLink() {
    var base = location.href.split("#")[0].split("?")[0].replace(/[^\/]*$/, "") + "family.html";
    var parts = [];
    ["owner", "keeper", "keeperPhone", "backup", "backupPhone"].forEach(function (f) {
      if (S.names[f]) { parts.push(f + "=" + encodeURIComponent(S.names[f])); }
    });
    return base + (parts.length ? "#" + parts.join("&") : "");
  }

  /* ---------------- the optional quiz: what each idea boils down to ---------------- */
  var IDEA = {
    guess: "Never guess a password. Each guess uses up a chance. A phone call uses none.",
    two: "Two keepers. One person alone is a single copy.",
    oneplace: "A password lives in the password app and nowhere else.",
    roots: "The main email and the mobile number can reset everything else. Guard them first.",
    order: "Password app first, website second, test third.",
    onephone: "If codes go to one phone only, that one phone can lock everybody out.",
    envelope: "One sealed, dated envelope is fine. Loose notes are not.",
    tested: "A password nobody has tried is a belief. Sign in with it and it becomes a fact.",
    permission: "Having the password is not permission. Use the access the bank gives an agent.",
    caller: "Give nothing to anyone who contacted you. Hang up and ring the number you already have.",
    newdevice: "A new phone or tablet is set up by the Keeper, from the backup.",
    rhythm: "Twenty minutes every three months keeps all of this working."
  };

  var CH = ["Level 1: Stop the lockouts", "Level 2: Everything else", "Level 3: Make it last", "Optional: quick quiz"];
  var QUIZ = 3;

  /* ---------------- the screens ----------------
     "do" is the workhorse: a picture, numbered steps, one Done button. The reason behind it sits
     in a closed "Why?" box, so nobody has to read it to finish. */
  var steps = [
    { id: "welcome", ch: 0, t: "welcome" },

    { id: "who", ch: 0, t: "pick", key: "mode", pic: "people", h: "Who is this for?",
      opts: [["Someone I help: a parent, a partner, a friend", "other"], ["Me", "self"]],
      after: function (v) { S.mode = v; } },

    { id: "names", ch: 0, t: "text", pic: "people", h: "Name your team",
      p: function () { return [self() ? "You, and one person you trust as your spare." : "You hold the passwords. One more person is your spare. That is the whole team."]; },
      fields: function () {
        return self()
          ? [["owner", "Your first name", "Example: Pat"], ["backup", "Your spare person's first name", "Example: Alex"]]
          : [["owner", "What the family calls the person you help", "Example: Mom"], ["keeper", "Your first name", "Example: Sam"], ["backup", "Your spare person's first name", "Example: Alex"]];
      },
      why: "One person holding everything is a single copy: a long flight or a week in hospital and nobody can get in. Two people who can each do it alone fixes that. Everybody else simply asks one of the two.",
      after: function () { if (self()) { S.names.keeper = S.names.owner; } } },

    { id: "app", ch: 0, t: "do", pic: "app", h: "Get a password app",
      list: ["Tap the button below. Make a free account.", "It asks for one main password. Use four plain words you can type, like a short silly sentence.", "Put the app on your phone too."],
      link: ["https://bitwarden.com/", "Open Bitwarden"],
      alt: "Already use a password app that two people can share? Keep it and tap Done.",
      dont: "No notebooks, sticky notes, texts or photos of passwords.",
      doit: "From now on every password lives in this app, and only there.",
      why: "Notebooks and notes go out of date the first time a password changes, and then people guess from them. One place means one current answer. Bitwarden is one well-known choice; any password app that lets two people share will do." },

    { id: "sheet", ch: 0, t: "do", pic: "paper", h: "Write the main password on paper",
      list: ["Write your main password by hand, once.", "Lock the paper away at home.", "Tell {B} where it is."],
      link: ["printouts.html#s5", "Open a sheet to print"],
      dont: "Do not keep it in your wallet, on the fridge or in a photo.",
      why: "The company cannot reset this one password. If you forget it, the app is shut for good. One piece of paper, locked away, is the only spare." },

    { id: "invite", ch: 0, t: "do", pic: "share", h: "Add {B} as your spare",
      list: ["Send {B} the message below.", "When {B} has the app, make a shared folder in it named {O}.", "Invite {B} to that folder."],
      share: function () { return "Hi " + (S.names.backup || "") + ". I am putting " + (self() ? "my" : (S.names.owner || "the family") + "'s") + " passwords somewhere safe and I would like you to be my spare, in case I am ever not around. Please install the Bitwarden app (free), make your own account, and tell me the email you used. I will send you an invitation."; },
      shareLabel: "Send the message to {B}",
      dont: "Never give anyone your own main password. {B} makes their own.",
      why: "The spare has to be able to do everything without you: that is what makes them a spare and not a helper. In Bitwarden the shared folder is called an Organization with a Collection; other apps call it a shared vault." },

    { id: "phone", ch: 0, t: "pick", key: "phone", pic: "phone", h: "What phone does {O} have?",
      opts: [["An iPhone", "iphone"], ["An Android phone (Samsung, Pixel and others)", "android"], ["No smartphone", "none"]],
      after: function (v) {
        var d = wbLoad(), n = 0;
        n += wbAdd(d, "Main email", "Roots", 1) ? 1 : 0;
        n += wbAdd(d, "Mobile phone carrier", "Roots", 1) ? 1 : 0;
        if (v !== "none") {
          n += wbAdd(d, v === "iphone" ? "Apple Account" : "Google Account", "Roots", 1) ? 1 : 0;
          n += wbAdd(d, "Phone (device passcode)", "Roots", 1) ? 1 : 0;
        }
        if (n) { wbSave(d); }
      } },

    { id: "loop1", ch: 0, t: "loop", tier1: true, when: function () { return loopLive(true); } },

    { id: "fridge", ch: 0, t: "do", pic: "fridge", h: "Put the card on the fridge",
      list: ["Print the card.", "Stick it where visitors will see it.", "Tell the family: do not guess, ring {K}."],
      link: ["printouts.html#s2", "Open the fridge card"],
      dont: "Nobody guesses a passcode. Not even once.",
      doit: "Stuck? Stop and ring {K}. Waiting is always safe.",
      why: "A phone cannot see who is holding it. Ten wrong tries look like a thief, so it locks for good and has to be wiped. Three relatives with a few tries each get to ten very quickly. A phone call uses up no tries at all." },

    { id: "m1", ch: 0, t: "milestone", h: "Level 1 done!",
      p: ["The lockout problem is fixed. The things that can reset everything else are safe, two people can get in, and everybody knows who to ring.", "You can stop here today. Your place is kept."] },

    { id: "grid", ch: 1, t: "grid", pic: "grid", h: "Tap everything {O} has" },

    { id: "hunt", ch: 1, t: "do", pic: "search", h: "Catch the ones you forgot",
      list: ["Look through the apps on {O}'s phone.", "Search the email inbox for \"welcome\" and \"receipt\".", "Glance at a bank statement for regular charges."],
      alt: "Found more? Press Back and add them. Or tap Done and add them another day.",
      why: "Most people think they have about twenty accounts and it is usually far more. Every account leaves tracks in email, on the phone and on statements." },

    { id: "loop2", ch: 1, t: "loop", tier1: false, when: function () { return loopLive(false); } },

    { id: "shred", ch: 1, t: "do", pic: "shred", h: "Shred the old notes",
      list: ["Cross out each account in the old notebook as you finish it.", "When a page is all crossed out, shred it.", "Leave an envelope marked \"Found paper\" where the notebook lived."],
      link: ["printouts.html#s6", "Open the envelope label"],
      why: "An old note that is still lying around will be believed by somebody one day, and they will guess from it. The envelope gives stray notes somewhere to go without anybody being told off." },

    { id: "m2", ch: 1, t: "milestone", h: "Level 2 done!",
      p: ["Every account is in the app and has been tried. Nothing depends on anyone's memory any more."] },

    { id: "envelope", ch: 2, t: "do", pic: "envelope", h: "Seal one emergency envelope",
      list: ["By hand, write the phone passcode, the email password and where your main-password paper is.", "Seal it. Sign across the flap. Write the date.", "Give it to a third person you trust to lock away."],
      link: ["printouts.html#s4", "Open a sheet to print"],
      dont: "No copies. No photo of it.",
      why: "Apps fail and people forget. One sealed, dated envelope is paper with the faults taken out: there is only one, it has a date, and a broken seal shows it was opened." },

    { id: "share", ch: 2, t: "share", pic: "share", h: "Send the family their page" },

    { id: "poa", ch: 2, t: "pick", key: "poa", pic: "bank", when: function () { return !self(); }, h: "Has {O} signed a power of attorney?",
      p: ["That is a legal paper naming someone who may act for {O}."],
      opts: [["Yes", "yes"], ["No", "no"], ["I am not sure", "unsure"]] },

    { id: "bank", ch: 2, t: "do", pic: "bank", when: function () { return !self() && S.ans.poa === "yes"; }, h: "Show the paper to the bank",
      list: ["The person named in the paper takes it to each bank.", "They ask for their own online access.", "Social Security, Medicare and the tax office each have their own form."],
      link: ["keeper.html", "Open the full list"],
      dont: "Do not sign in as {O} to move money.",
      why: "Having the password is not the same as being allowed. Many banks forbid signing in as someone else and may freeze the account when they notice, at the worst moment. The bank gives a legally named person their own way in." },

    { id: "poahelp", ch: 2, t: "do", pic: "bank", when: function () { return self() || S.ans.poa !== "yes"; },
      h: function () { return self() ? "Think about a power of attorney" : "Ask about a power of attorney"; },
      list: function () { return self() ? ["Ask a lawyer about a power of attorney while you are well.", "Tell {B} where the signed paper is kept."] : ["Ask {O} whether they would like one.", "A lawyer can set it up. {O} has to sign while able to."]; },
      why: "Passwords let someone get in. They do not give anyone the right to act. That takes a legal paper, and it can only be signed while the person is able to. This guide is general information and not legal advice." },

    { id: "cal", ch: 2, t: "cal", pic: "calendar", h: "Set a reminder" },
    { id: "savefile", ch: 2, t: "savefile", pic: "save", h: "Save your safety copy" },
    { id: "end", ch: 2, t: "end" },

    /* ---- optional: thirteen quick questions for anyone who wants the reasons to stick ---- */
    { id: "q_guess", ch: QUIZ, t: "ask", idea: "guess",
      h: "{O}'s phone asks for the passcode. Nobody is quite sure of it. You remember an old one. What is the best move?",
      opts: [["Try the one I remember. It is probably right.", false, "Most people would. Here is the catch: your sister remembers a different one, and so does {O}. Three people, a few tries each, and the phone has counted ten. It cannot tell a family from a thief."],
             ["Try a few until one works.", false, "Each try uses up a chance, and there are only ten. This is the quickest way to a wiped phone."],
             ["Stop, and ring the one person who keeps the current passcode.", true, "Yes. A phone call uses up no chances at all. And waiting is always safe: nothing gets worse while the phone sits on the table."]] },
    { id: "q_two", ch: QUIZ, t: "ask", idea: "two",
      h: "{K} keeps every password. One day {K} is on a long flight, and a login is needed. What should already be in place?",
      opts: [["A card in the kitchen drawer with the important passwords, just in case", false, "That card will be out of date within a month, and then people guess from it. That is the problem we started with."],
             ["Nothing. People can wait until {K} lands.", false, "Waiting is safe, and for a flight it is fine. But what about a week in hospital? One keeper alone is one copy."],
             ["A second person who can open the password app on their own", true, "Right. A spare. Not a helper who asks you, but someone who can do it all without you."]] },
    { id: "q_oneplace", ch: QUIZ, t: "ask", idea: "oneplace",
      h: "You have just changed the pharmacy password. Where does the new one go?",
      opts: [["In the password app, and I tell {O} so they know it too", false, "Kind, but now there are two copies, and {O} may write theirs down. {O} never needs to know a new password. That is the gift."],
             ["In the password app. Nowhere else.", true, "Yes. One place, one current answer. If it is not in there, it is not the password."],
             ["In the password app, plus a text to my sister as a spare", false, "A text message sits on two phones for years, where anyone holding either phone can read it. Your spare person can already open the app; that is the spare."]] },
    { id: "q_roots", ch: QUIZ, t: "ask", idea: "roots",
      h: "A thief can have just one of these. Which one hurts the most?",
      opts: [["The bank password", false, "Bad, but fixable: press \"Forgot password\" and the bank sends a reset to the email. Which means whoever holds the email can get the bank too."],
             ["The password to the main email", true, "Yes. Every account says \"forgot your password? We will email you.\" So the email is the locksmith for every door in the house."],
             ["The shopping account with the saved card", false, "Annoying, and a quick call to the card company sorts it. It does not open anything else."]] },
    { id: "q_order", ch: QUIZ, t: "ask", idea: "order",
      h: "You are about to change the email password. What do you do first?",
      opts: [["Change it on the email website, then write it in the password app", false, "Imagine the wifi drops right after you press Change. The new password is live and written nowhere. Now you are locked out of the locksmith."],
             ["Save the new password in the password app, then change it on the website", true, "Yes. App first. If anything interrupts you, the new password is already safe."],
             ["Write it on a sticky note while I do it, then throw the note away", false, "Notes do not get thrown away. They get put in a drawer \"for now\"."]] },
    { id: "q_onephone", ch: QUIZ, t: "ask", idea: "onephone",
      h: "The bank texts a security code to {O}'s phone, and only that phone. The phone is in the repair shop. Who can sign in to the bank?",
      opts: [["The Keeper. The password is in the app.", false, "The password gets you to the next screen, which says \"enter the code we just texted\". The code is on a phone in a repair shop."],
             ["Nobody", true, "Right. One phone had become the only way in. Wherever you can, register a keeper's number as well, and keep the backup codes in the app."]] },
    { id: "q_envelope", ch: QUIZ, t: "ask", idea: "envelope",
      h: "Is there any paper in this system at all?",
      opts: [["No. Paper is the enemy.", false, "Nearly. But apps fail and people forget main passwords. On that day you want one piece of paper, done properly."],
             ["Yes: a little card in {O}'s purse or wallet with the main passwords", false, "A purse is the first thing lost or stolen, and that card would open everything."],
             ["Yes: one sealed, signed, dated envelope, locked away", true, "Yes. One copy, a date, and a seal that shows whether anyone has opened it. Paper with the faults taken out."]] },
    { id: "q_tested", ch: QUIZ, t: "ask", idea: "tested",
      h: "You find the old notebook with a password for every account. What now?",
      opts: [["Wonderful. Type them all into the password app and I am finished.", false, "Then the app is a tidy copy of the notebook, including every password that stopped working years ago. You would not know which until the day it mattered."],
             ["Try each one. Only the ones that actually sign in go into the app.", true, "Yes. A password nobody has tried is a belief. One you just signed in with is a fact."],
             ["Throw the notebook away and start fresh", false, "Not yet. It is your best list of which accounts exist. Use it as a map, then shred it page by page."]] },
    { id: "q_permission", ch: QUIZ, t: "ask", idea: "permission",
      h: function () { return self() ? "Your spare person has your bank password. You are in hospital and a bill needs paying from your account. What is the right way?" : "You have {O}'s bank password. {O} is in hospital and a bill needs paying from {O}'s account. What is the right way?"; },
      opts: [["Sign in as the account owner and pay it. That is what the password is for.", false, "You can. But many banks forbid it, and when they notice someone else signing in they may freeze the account, at the worst moment. A key to your neighbour's house does not make it your house."],
             ["Use the access the bank gives to a legally named agent, or ask the bank how to get it", true, "Yes. Being able to get in and being allowed to act are different things. The bank wants to see the legal paper, and then gives the agent their own way in."],
             ["Text the password to a relative who is good with computers", false, "Now it is on two phones for ever, and the relative has no more permission than you did."]] },
    { id: "q_caller", ch: QUIZ, t: "ask", idea: "caller",
      h: "The phone rings. \"This is the bank's fraud team. We have seen a strange payment. To stop it, read me the code we just texted.\" They know {O}'s name and address. What do you do?",
      opts: [["Read them the code. They clearly know who we are.", false, "A name and address are in the phone book. The code is the one thing they do not have, and the moment they have it they are inside the account."],
             ["Ask them to prove they are from the bank", false, "They will, very convincingly. That is their job. You cannot test a caller by asking the caller."],
             ["Hang up, and ring the number printed on the bank card", true, "Yes. When they ring you, they chose the moment and the story. When you ring the number on the card, you chose. A real bank loses nothing; a thief loses everything."]] },
    { id: "q_newdevice", ch: QUIZ, t: "ask", idea: "newdevice",
      h: "A grandchild arrives with a brand-new tablet as a present and offers to set it up right now. What is the kind answer?",
      opts: [["\"Lovely, go ahead!\"", false, "A new account gets made on the sofa with a password nobody records, and in a month it is locked. It is also the commonest way contacts and photos go missing."],
             ["\"Lovely! Let us ring the Keeper first. It takes them half an hour to do it properly.\"", true, "Yes. New devices and new accounts go through the Keeper, so they land in the app and on the list from the first minute."],
             ["\"No thank you, we are not allowed new things.\"", false, "New things are very welcome. They just come in through the one door."]] },
    { id: "q_rhythm", ch: QUIZ, t: "ask", idea: "rhythm",
      h: "Everything is set up perfectly. When do you next look at it?",
      opts: [["When something goes wrong", false, "By then it has been going wrong quietly for months: a password changed by phone, a card that expired, a helper who left."],
             ["Every three months, for about twenty minutes", true, "Yes. Like pressing the button on a smoke alarm. Try the important passwords, check the phone is still backing up, look for stray notes."],
             ["Never. It is finished.", false, "A tidy desk does not stay tidy, and nobody has to be careless for that. A small regular check is what makes it last."]] },
    { id: "quizend", ch: QUIZ, t: "quizend" }
  ];
  var byId = {};
  steps.forEach(function (s, i) { byId[s.id] = i; });
  var END = byId.end;
  if (byId[S.at] === undefined) { S.at = "welcome"; }
  /* opening the page again always starts at the home screen, with the place kept in S.last */
  if (S.at !== "welcome") { S.last = S.at; S.at = "welcome"; }
  if (S.last && byId[S.last] === undefined) { S.last = ""; }
  if (S.reached > END) { S.reached = END; }

  /* an account loop is only a screen while it has something to show */
  function skippedIn(t1) {
    var d = wbLoad();
    return S.skip.filter(function (id) { return d.accounts.some(function (a) { return a.id === id && (t1 ? a.tier === 1 : a.tier !== 1); }); });
  }
  function loopLive(t1) { return pending(t1).length > 0 || skippedIn(t1).length > 0; }

  /* ---------------- moving about ---------------- */
  function idx() { return byId[S.at]; }
  function usable(i) { return !steps[i].when || steps[i].when(); }
  function land(id) {
    stopTalk();
    closeMenu();
    S.at = id;
    var i = byId[id];
    if (id !== "welcome" && i <= END) { S.last = id; }
    if (i <= END && i > S.reached) { S.reached = i; }
    keep();
    show();
    window.scrollTo(0, 0);
  }
  /* every screen is an entry in the browser's history, so the phone's own Back button steps back a screen */
  function go(i) {
    land(steps[i].id);
    try { window.history.pushState({ at: S.at }, "", "#" + S.at); } catch (e) { /* history is a convenience */ }
  }
  window.addEventListener("popstate", function (ev) {
    var id = (ev.state && ev.state.at) || location.hash.slice(1);
    var i = byId[id] === undefined ? 0 : byId[id];
    while (i > 0 && !usable(i)) { i--; }
    land(steps[i].id);
  });
  try { window.history.replaceState({ at: "welcome" }, "", location.pathname + location.search); } catch (e) { /* fine without */ }
  function next() { var i = idx() + 1; while (i < steps.length - 1 && !usable(i)) { i++; } if (i < steps.length) { go(i); } }
  function back() { var i = idx() - 1; while (i > 0 && !usable(i)) { i--; } if (i >= 0) { go(i); } }
  function resumeIndex() { return S.last && byId[S.last] !== undefined ? byId[S.last] : Math.max(1, S.reached); }
  /* the screens of one level that apply to this family, in order */
  function partSteps(c) { var out = []; steps.forEach(function (s, i) { if (s.ch === c && s.t !== "welcome" && usable(i)) { out.push(i); } }); return out; }

  /* ---------------- drawing ---------------- */
  /* status marks: one per mood, drawn in the brand's own line style */
  var MARK = {
    cheer: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    think: '<path d="M9 9.3a3 3 0 1 1 4.7 2.5c-1 .7-1.7 1.3-1.7 2.4M12 17.7v.1"/>',
    kind: '<path d="M12 11v6.2M12 7.2v.1"/>'
  };
  /* instruction-sheet line drawings, one per job */
  var PIC = {
    people: '<circle cx="42" cy="26" r="10"/><path d="M22 68 q20 -34 40 0"/><circle cx="82" cy="30" r="8"/><path d="M66 68 q16 -28 32 0"/>',
    app: '<rect x="42" y="6" width="36" height="68" rx="6"/><rect x="51" y="38" width="18" height="14" rx="2"/><path d="M55 38 v-6 a5 5 0 0 1 10 0 v6"/><path d="M56 66 h8"/>',
    paper: '<rect x="34" y="8" width="42" height="56" rx="3"/><path d="M42 22 h26 M42 32 h26 M42 42 h16"/><path d="M70 70 l22 -22 6 6 -22 22 -8 2 z"/>',
    share: '<rect x="14" y="14" width="26" height="50" rx="5"/><rect x="80" y="14" width="26" height="50" rx="5"/><path d="M48 39 h22 M62 31 l8 8 -8 8"/>',
    phone: '<rect x="42" y="6" width="36" height="68" rx="6"/><circle cx="60" cy="64" r="3"/><path d="M52 14 h16"/>',
    key: '<rect x="14" y="12" width="92" height="56" rx="6"/><path d="M14 26 h92"/><circle cx="44" cy="48" r="8"/><path d="M52 48 h32 M74 48 v8 M82 48 v6"/>',
    fridge: '<rect x="40" y="4" width="40" height="72" rx="4"/><path d="M40 30 h40 M47 12 v10 M47 38 v14"/><rect x="56" y="40" width="16" height="18"/><path d="M60 46 h8 M60 51 h8"/>',
    grid: '<rect x="22" y="14" width="20" height="20" rx="4"/><rect x="50" y="14" width="20" height="20" rx="4"/><rect x="78" y="14" width="20" height="20" rx="4"/><rect x="22" y="46" width="20" height="20" rx="4"/><rect x="50" y="46" width="20" height="20" rx="4"/><rect x="78" y="46" width="20" height="20" rx="4"/><path d="M26 24 l5 5 8 -9 M54 56 l5 5 8 -9"/>',
    search: '<circle cx="52" cy="34" r="20"/><path d="M67 49 l22 22"/>',
    shred: '<rect x="40" y="4" width="40" height="34" rx="2"/><path d="M48 14 h24 M48 24 h24"/><rect x="26" y="38" width="68" height="12" rx="3"/><path d="M40 56 v18 M50 56 v14 M60 56 v18 M70 56 v14 M80 56 v18"/>',
    envelope: '<rect x="18" y="16" width="84" height="50" rx="4"/><path d="M18 20 l42 28 42 -28"/><circle cx="60" cy="52" r="6"/>',
    bank: '<path d="M18 30 L60 8 L102 30 Z M24 68 h72 M30 36 v26 M48 36 v26 M72 36 v26 M90 36 v26 M18 74 h84"/>',
    calendar: '<rect x="24" y="14" width="72" height="56" rx="6"/><path d="M24 30 h72 M42 8 v12 M78 8 v12 M46 50 l9 9 18 -19"/>',
    save: '<path d="M60 8 v38 M44 32 l16 16 16 -16 M22 54 v16 h76 v-16"/>'
  };
  function face(mood, big) {
    var f = $("face");
    if (!MARK[mood]) { f.className = "mark" + (big ? " big" : ""); f.innerHTML = K.LOGO; return; }
    f.className = "badge " + mood + (big ? " big" : "");
    f.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + MARK[mood] + '</svg>';
  }
  function pic(name) {
    var f = $("face");
    if (!PIC[name]) { face("happy"); return; }
    f.className = "pic";
    f.innerHTML = '<svg viewBox="0 0 120 80" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">' + PIC[name] + '</svg>';
  }
  function val(x) { return typeof x === "function" ? x() : x; }
  function paras(body, list, cls) { (val(list) || []).forEach(function (t) { body.appendChild(el("p", cls || "", fill(t))); }); }
  function button(label, cls, fn) {
    var b = el("button", cls, label);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  function goBtn(label, fn) { var b = button(label || "Next", "go", fn || next); b.id = "go"; return b; }
  /* IKEA-style numbered steps: big numerals, one action each */
  function numbered(body, list) {
    var ol = el("ol", "nums");
    (val(list) || []).forEach(function (t) { ol.appendChild(el("li")).appendChild(el("span", "", fill(t))); });
    body.appendChild(ol);
  }
  function linkOut(body, link) {
    if (!link) { return; }
    var a = el("a", "go second act", link[1]);
    a.href = link[0];
    a.target = "_blank";
    a.rel = "noopener";
    body.appendChild(el("p")).appendChild(a);
  }
  function rules(body, st) {
    if (st.dont) { var no = el("div", "rulerow no"); no.appendChild(el("b", "", "\u2715")); no.appendChild(el("span", "", fill(st.dont))); body.appendChild(no); }
    if (st.doit) { var yes = el("div", "rulerow yes"); yes.appendChild(el("b", "", "\u2713")); yes.appendChild(el("span", "", fill(st.doit))); body.appendChild(yes); }
  }
  function why(body, text) {
    if (!text) { return; }
    var d = el("details", "howto");
    d.appendChild(el("summary", "", "Why? (you can skip this)"));
    d.appendChild(el("p", "", fill(text)));
    body.appendChild(d);
  }
  function eyebrow(body) {
    var i = idx(), mine = partSteps(steps[i].ch), pos = mine.indexOf(i) + 1;
    if (pos) { body.appendChild(el("p", "eyebrow", "Step " + pos + " of " + mine.length)); }
  }
  /* send a ready-made message through the phone's own share sheet, or copy it */
  function shareOut(text, note) {
    var copied = function () { note.textContent = "Copied. Paste it into a text or email."; };
    var copy = function () {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(copied, function () { note.textContent = "Press and hold the message above to copy it."; }); }
      else { note.textContent = "Press and hold the message above to copy it."; }
    };
    if (navigator.share) { navigator.share({ text: text }).then(function () { note.textContent = "Sent."; }, copy); } else { copy(); }
  }
  /* a burst of paper for the big moments */
  function party() {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { return; }
    var box = el("div", "party");
    var cols = ["#1246c4", "#f0b429", "#5b8cff", "#12633a", "#0b1b2e", "#c9d8ff"];
    for (var n = 0; n < 60; n++) {
      var bit = el("i");
      bit.style.left = (Math.random() * 100) + "%";
      bit.style.background = cols[n % cols.length];
      bit.style.animationDelay = (Math.random() * 0.6) + "s";
      bit.style.animationDuration = (1.6 + Math.random() * 1.4) + "s";
      bit.style.transform = "rotate(" + Math.round(Math.random() * 360) + "deg)";
      box.appendChild(bit);
    }
    document.body.appendChild(box);
    window.setTimeout(function () { if (box.parentNode) { box.parentNode.removeChild(box); } }, 3600);
  }

  var shownOnce = false;
  function show() {
    var i = idx(), st = steps[i];
    var home = st.t === "welcome";
    var body = $("body");
    body.textContent = "";
    $("backbtn").style.visibility = i > 0 ? "visible" : "hidden";
    var ref = home ? Math.max(resumeIndex(), S.reached) : i;
    $("chapter").textContent = home ? "" : CH[st.ch];
    $("stepno").textContent = "";
    var prog = $("prog");
    prog.textContent = "";
    for (var c = 0; c < QUIZ; c++) {
      var list = partSteps(c), fillTo = 0;
      if (st.ch === QUIZ) { list = []; }
      if (S.started && list.length) {
        if (list[list.length - 1] < ref || ref >= END) { fillTo = 100; }
        else if (list[0] <= ref) { fillTo = Math.round(100 * (list.filter(function (x) { return x < ref || (x === ref && steps[x].t === "milestone"); }).length) / list.length); }
      }
      var seg = el("span"), bar = el("i");
      bar.style.width = fillTo + "%";
      seg.appendChild(bar);
      prog.appendChild(seg);
    }
    prog.setAttribute("aria-valuenow", String(S.started ? Math.round(100 * Math.min(ref, END) / END) : 0));
    var note = $("savenote");
    note.className = K.works ? "" : "bad";
    note.textContent = K.works ? "Your place is saved on this device as you go." : "This window is NOT saving your work. Open the guide in a normal window, not a private one.";
    DRAW[st.t](st, body);
    var stage = $("stage");
    stage.classList.remove("in");
    void stage.offsetWidth;
    stage.classList.add("in");
    var h = body.querySelector("h1");
    if (h) { h.classList.toggle("long", h.textContent.length > 90); }
    if (h && shownOnce) { h.tabIndex = -1; try { h.focus({ preventScroll: true }); } catch (e) { /* older browsers */ } }
    shownOnce = true;
  }

  /* ---------------- read the screen aloud, where the browser can ---------------- */
  var talk = window.speechSynthesis && window.SpeechSynthesisUtterance ? window.speechSynthesis : null;
  function stopTalk() {
    if (!talk) { return; }
    try { talk.cancel(); } catch (e) { /* nothing was being read */ }
    $("listenbtn").textContent = "Listen";
  }
  if (talk) {
    $("listenbtn").hidden = false;
    $("listenbtn").addEventListener("click", function () {
      if (talk.speaking) { stopTalk(); return; }
      var sel = "h1,p,button.opt,.reply,li,.stat,.rulerow";
      var bits = [];
      Array.prototype.forEach.call($("body").querySelectorAll(sel), function (e) {
        if (e.parentNode.closest && e.parentNode.closest(sel + ",details:not([open])")) { return; }
        var t = e.textContent.replace(/[\u2713\u2715]/g, "").replace(/\s+/g, " ").trim();
        if (t) { bits.push(t); }
      });
      var u = new window.SpeechSynthesisUtterance(bits.join(". "));
      u.rate = 0.92;
      u.onend = u.onerror = function () { $("listenbtn").textContent = "Listen"; };
      $("listenbtn").textContent = "Stop";
      talk.speak(u);
    });
  }

  function levelRows(body) {
    var ref = Math.max(resumeIndex(), S.reached);
    for (var c = 0; c < QUIZ; c++) {
      (function (c) {
        var list = partSteps(c);
        var row = button("", "rowlink", function () { S.started = true; go(list[0]); });
        row.appendChild(el("span", "", CH[c]));
        if (S.started && (list[list.length - 1] < ref || ref >= END)) { row.appendChild(el("span", "st done", "Done")); }
        else if (S.started && list[0] <= ref) { row.appendChild(el("span", "st here", "In progress")); }
        else { row.appendChild(el("span", "st", list.length + " steps")); }
        row.setAttribute("data-part", String(c));
        body.appendChild(row);
      }(c));
    }
  }

  var DRAW = {
    welcome: function (st, body) {
      if (!S.started) {
        face("happy", true);
        body.appendChild(el("h1", "", K.APP.name));
        body.appendChild(el("p", "", "Stop the family getting locked out of phones and accounts. One short step at a time."));
        body.appendChild(goBtn("Get started", function () { S.started = true; next(); })).classList.add("glow");
        body.appendChild(el("p", "eyebrow", "Have these ready"));
        var ul = el("ul", "trust");
        ["Your own phone or computer", "The phone of the person you are helping", "A pen, paper and one envelope"].forEach(function (t) { ul.appendChild(el("li", "", t)); });
        body.appendChild(ul);
        body.appendChild(el("p", "quiet", "Free. No sign-up. Nothing you type is sent anywhere. You will never be asked to type a password here. Level 1 fixes the main problem; the rest can wait for another day."));
        return;
      }
      face("happy");
      var r = resumeIndex(), rs = steps[r];
      var far = Math.max(r, S.reached);
      body.appendChild(el("h1", "", "Welcome back"));
      var carry = goBtn(far >= END && r >= END ? "See the summary" : "Carry on", function () { go(r); });
      carry.classList.add("glow");
      carry.appendChild(el("small", "", CH[rs.ch]));
      body.appendChild(carry);
      levelRows(body);

      var d = wbLoad(), live = d.accounts.filter(function (a) { return a.status !== "closed" && a.status !== "closing"; });
      var safe = live.filter(function (a) { return a.inVault && a.verified; }).length;
      var later = steps.filter(function (s) { return S.later[s.id] && !S.done[s.id] && usable(byId[s.id]); });
      var stats = el("div", "stats");
      function stat(big, small, href, alert) {
        var box = el(href ? "a" : "div", "stat" + (alert ? " alert" : ""));
        if (href) { box.href = href; }
        box.appendChild(el("b", "", big));
        box.appendChild(el("span", "", small));
        stats.appendChild(box);
      }
      if (live.length) { stat(safe + " of " + live.length, "accounts are safely in the password app. Tap to see the list.", "workbook.html"); }
      if (live.length) {
        if (!d.lastExport) { stat("No safety copy", "Your list lives only in this browser. Use the button below to save a copy.", "", true); }
        else if (d.unsaved) { stat(d.unsaved + (d.unsaved === 1 ? " change" : " changes"), "since your last safety copy on " + d.lastExport.slice(0, 10) + ".", "", true); }
        else { stat("Copy saved", "Your safety copy is up to date (" + d.lastExport.slice(0, 10) + ")."); }
      }
      if (stats.firstChild) { body.appendChild(stats); }
      later.forEach(function (s) {
        var row = button("", "rowlink", function () { go(byId[s.id]); });
        row.appendChild(el("span", "", fill(val(s.h))));
        row.appendChild(el("span", "st", "For later"));
        body.appendChild(row);
      });
      if (live.length && (!d.lastExport || d.unsaved)) { body.appendChild(button("Save a safety copy now", "go second", function () { go(byId.savefile); })); }
      var again = button("Start again from the beginning", "linkish", function () {
        if (again.textContent.indexOf("Press again") === -1) { again.textContent = "Press again to wipe the guide's progress (your account list is kept)"; return; }
        S = { at: "welcome", last: "", started: false, mode: "", names: S.names, ans: {}, miss: {}, seen: {}, later: {}, done: {}, skip: [], loop: null, reached: 0 };
        keep(); show();
      });
      body.appendChild(el("p")).appendChild(again);
    },

    /* the workhorse: picture, numbered steps, one Done button */
    "do": function (st, body) {
      pic(st.pic);
      eyebrow(body);
      body.appendChild(el("h1", "", fill(val(st.h))));
      numbered(body, st.list);
      linkOut(body, st.link);
      if (st.share) {
        var text = st.share();
        var ta = el("textarea", "out");
        ta.readOnly = true; ta.value = text;
        body.appendChild(ta);
        var note = el("p", "quiet", "");
        body.appendChild(button(fill(st.shareLabel || "Send the message"), "go second act", function () { shareOut(text, note); }));
        body.appendChild(note);
      }
      if (st.alt) { body.appendChild(el("p", "quiet", fill(st.alt))); }
      rules(body, st);
      why(body, st.why);
      body.appendChild(goBtn(S.done[st.id] ? "Done already. Next" : "Done", function () { S.done[st.id] = true; delete S.later[st.id]; next(); }));
      body.appendChild(button("Later", "go second", function () { if (!S.done[st.id]) { S.later[st.id] = true; } next(); }));
    },

    milestone: function (st, body) {
      face("cheer", true);
      body.appendChild(el("h1", "", st.h));
      paras(body, st.p);
      body.appendChild(goBtn("Keep going")).classList.add("glow");
      body.appendChild(button("Stop here for today", "go second", function () {
        var j = idx() + 1;
        while (j < END && !usable(j)) { j++; }
        S.last = steps[j].id;
        if (j > S.reached) { S.reached = j; }
        keep();
        go(0);
      }));
      if (!S.done[st.id]) { S.done[st.id] = true; keep(); party(); }
    },

    /* a real choice: the answer is kept and used */
    pick: function (st, body) {
      pic(st.pic);
      eyebrow(body);
      body.appendChild(el("h1", "", fill(val(st.h))));
      paras(body, st.p);
      st.opts.forEach(function (o) {
        var b = button(fill(o[0]), "opt" + (S.ans[st.key] === o[1] ? " on" : ""), function () {
          S.ans[st.key] = o[1];
          if (st.after) { st.after(o[1]); }
          next();
        });
        body.appendChild(b);
      });
    },

    /* optional quiz: one idea per question; never blocks anything */
    ask: function (st, body) {
      face("think");
      var asks = partSteps(QUIZ).filter(function (x) { return steps[x].t === "ask"; });
      body.appendChild(el("p", "eyebrow", "Question " + (asks.indexOf(idx()) + 1) + " of " + asks.length));
      body.appendChild(el("h1", "", fill(val(st.h))));
      var reply = el("div");
      var first = !S.seen[st.id];
      st.opts.forEach(function (o) {
        var b = button(fill(o[0]), "opt", function () {
          if (b.classList.contains("wrong")) { return; }
          reply.textContent = "";
          if (o[1]) {
            b.classList.add("right");
            face("cheer");
            Array.prototype.forEach.call(body.querySelectorAll(".opt"), function (x) { if (x !== b) { x.classList.add("wrong"); } });
            var good = el("div", "reply yes");
            good.appendChild(el("span", "verdict", "That is the one"));
            good.appendChild(el("span", "", fill(o[2])));
            reply.appendChild(good);
            reply.appendChild(goBtn());
            S.seen[st.id] = true;
            keep();
          } else {
            b.classList.add("wrong");
            face("kind");
            if (first) { S.miss[st.idea] = true; keep(); }
            var hint = el("div", "reply no");
            hint.appendChild(el("span", "verdict", "Not quite. Here is the catch"));
            hint.appendChild(el("span", "", fill(o[2])));
            reply.appendChild(hint);
          }
          if (reply.scrollIntoView) { try { reply.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) { reply.scrollIntoView(false); } }
        });
        b.setAttribute("data-ok", o[1] ? "1" : "0");
        body.appendChild(b);
      });
      body.appendChild(reply);
      var row = el("p");
      row.appendChild(button("Skip this question", "linkish", next));
      row.appendChild(button("Leave the quiz", "linkish", function () { go(0); }));
      body.appendChild(row);
    },

    quizend: function (st, body) {
      var asks = steps.filter(function (s) { return s.t === "ask" && S.seen[s.id]; });
      var missed = Object.keys(S.miss).filter(function (i) { return IDEA[i]; });
      face("cheer");
      body.appendChild(el("h1", "", "That is the quiz"));
      if (asks.length) { body.appendChild(el("p", "", (asks.length - missed.filter(function (m) { return asks.some(function (a) { return a.idea === m; }); }).length) + " of the " + asks.length + " you answered were right first time.")); }
      if (missed.length) {
        var box = el("div", "reply no");
        box.appendChild(el("p", "", "Worth one more look:"));
        var ul = el("ul"); missed.forEach(function (i) { ul.appendChild(el("li", "", IDEA[i])); });
        box.appendChild(ul); body.appendChild(box);
      }
      body.appendChild(goBtn("Back to the start", function () { go(0); }));
    },

    text: function (st, body) {
      pic(st.pic);
      eyebrow(body);
      body.appendChild(el("h1", "", fill(val(st.h))));
      paras(body, st.p);
      var fields = val(st.fields);
      var inputs = [];
      var btn = goBtn("Next", function () {
        fields.forEach(function (f, i) { S.names[f[0]] = inputs[i].value.replace(/[<>{}]/g, "").trim().slice(0, 60); });
        if (st.after) { st.after(); }
        keepNames();
        next();
      });
      function check() { btn.disabled = fields.some(function (f, i) { return !f[3] && !inputs[i].value.trim(); }); }
      fields.forEach(function (f, n) {
        var wrapper = el("div", "field");
        var lab = el("label", "", f[1]);
        var inp = el("input");
        inp.type = "text"; inp.autocomplete = "off"; inp.maxLength = 60; inp.placeholder = f[2];
        inp.id = "in-" + f[0]; lab.htmlFor = inp.id;
        inp.value = S.names[f[0]] || "";
        inp.addEventListener("input", check);
        inp.addEventListener("keydown", function (ev) {
          if (ev.key !== "Enter") { return; }
          if (inputs[n + 1]) { inputs[n + 1].focus(); } else if (!btn.disabled) { btn.click(); }
        });
        inputs.push(inp);
        wrapper.appendChild(lab); wrapper.appendChild(inp);
        body.appendChild(wrapper);
      });
      why(body, st.why);
      body.appendChild(btn);
      check();
    },

    grid: function (st, body) {
      pic(st.pic);
      eyebrow(body);
      body.appendChild(el("h1", "", fill(st.h)));
      body.appendChild(el("p", "", "Tap again to undo. Not sure? Tap it anyway."));
      var d = wbLoad();
      var have = {};
      d.accounts.forEach(function (a) { have[a.name.toLowerCase()] = true; });
      var chosen = {};
      var box = el("div", "gridpick");
      function tile(name, cat, tier) {
        var on = !!have[name.toLowerCase()];
        var b = button(name, "opt" + (on ? " on" : ""), function () {
          if (have[name.toLowerCase()]) { return; }
          chosen[name] = chosen[name] ? null : [cat, tier];
          b.classList.toggle("on", !!chosen[name]);
        });
        box.appendChild(b);
      }
      W.STARTER.filter(function (s) { return s[2] > 1; }).forEach(function (s) { tile(s[0], s[1], s[2]); });
      d.accounts.filter(function (a) { return a.tier > 1 && !W.STARTER.some(function (s) { return s[0].toLowerCase() === a.name.toLowerCase(); }); })
        .forEach(function (a) { tile(a.name, a.cat, a.tier); });
      body.appendChild(box);
      var wrapper = el("div", "field");
      var lab = el("label", "", "Something not shown? Type its name and press Add.");
      var inp = el("input");
      inp.type = "text"; inp.autocomplete = "off"; inp.maxLength = 60; inp.placeholder = "Example: Library card"; inp.id = "in-extra"; lab.htmlFor = "in-extra";
      wrapper.appendChild(lab); wrapper.appendChild(inp);
      var add = button("Add", "go second", function () {
        var name = inp.value.replace(/[<>{}]/g, "").trim();
        if (!name || W.looksSecret(name) || W.looksNumber(name)) { inp.value = ""; return; }
        if (!have[name.toLowerCase()] && !chosen[name]) { tile(name, "Other", 3); chosen[name] = ["Other", 3]; box.lastChild.classList.add("on"); }
        inp.value = "";
      });
      inp.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { add.click(); } });
      wrapper.appendChild(add);
      body.appendChild(wrapper);
      body.appendChild(goBtn("That is all of them", function () {
        var dd = wbLoad(), n = 0;
        Object.keys(chosen).forEach(function (name) { if (chosen[name] && wbAdd(dd, name, chosen[name][0], chosen[name][1])) { n++; } });
        if (n) { wbSave(dd); }
        next();
      }));
    },

    /* one account per screen: three or four numbered actions, one Done, then a single tap about codes */
    loop: function (st, body) {
      var list = pending(st.tier1);
      if (!list.length) {
        S.loop = null; keep();
        var skipped = skippedIn(st.tier1);
        if (!skipped.length) { next(); return; }
        face("kind");
        body.appendChild(el("h1", "", "All done, except " + skipped.length + " you skipped"));
        body.appendChild(goBtn("Carry on without them"));
        body.appendChild(button("Do the skipped ones now", "go second", function () {
          S.skip = S.skip.filter(function (id) { return skipped.indexOf(id) === -1; });
          keep(); show();
        }));
        return;
      }
      var d = wbLoad();
      var all = d.accounts.filter(function (x) { return st.tier1 ? x.tier === 1 : x.tier !== 1; }).filter(function (x) { return x.status !== "closed" && x.status !== "closing"; });
      var a = d.accounts.filter(function (x) { return x.id === list[0].id; })[0];
      if (!S.loop || S.loop.id !== a.id) { S.loop = { id: a.id, stage: 0 }; }
      var device = /passcode/i.test(a.name);
      function commit() { wbSave(d); keep(); show(); window.scrollTo(0, 0); }
      function finish() { a.inVault = true; a.verified = K.today(); a.status = "done"; S.loop = null; commit(); }
      pic(device ? "phone" : "key");
      body.appendChild(el("p", "eyebrow", "Account " + (all.length - list.length + 1) + " of " + all.length));
      body.appendChild(el("h1", "", a.name));

      if (S.loop.stage === 0) {
        numbered(body, device
          ? ["Agree one passcode with {O}. One they can type.", "Save it in the password app.", "Lock the phone. Unlock it with the passcode you saved."]
          : ["Sign in. Two tries at most, then press \"Forgot password\".", "Make a new password in the password app and save it there FIRST.", "Change the password on the website to the new one.", "Sign out. Sign back in from the password app."]);
        rules(body, { dont: device ? "No guessing. Ten wrong tries and the phone wipes itself." : "Do not change it on the website before it is saved in the app." });
        why(body, device ? "The phone counts wrong tries and cannot tell a family from a thief. One agreed passcode, saved in one place, ends the guessing."
          : (st.tier1 ? "These few accounts can reset all the others, so they go first. " : "") + "Saving first means a dropped connection cannot leave you with a new password that is written nowhere. Signing back in proves the saved one really works.");
        body.appendChild(goBtn("Done", function () { if (device) { a.twofa = "other"; a.recovery = "the sealed envelope"; finish(); } else { S.loop.stage = 1; keep(); show(); } }));
        body.appendChild(button("Skip for now", "go second", function () { S.skip.push(a.id); S.loop = null; keep(); show(); }));
        if (!st.tier1) { body.appendChild(el("p")).appendChild(button("Nobody uses this one any more", "linkish", function () { a.status = "closing"; S.loop = null; commit(); })); }
      } else {
        body.appendChild(el("p", "", "One quick tap: when you signed in, did it send a code?"));
        [["No code", "none"], ["Yes, to " + fill("{O}") + "'s phone only", "sms-person"], ["Yes, and I can get the code too", "sms-both"], ["Not sure", "unknown"]].forEach(function (o) {
          body.appendChild(button(o[0], "opt", function () {
            a.twofa = o[1];
            if (o[1] === "sms-person" && a.tier <= 2) { S.warned = S.warned || {}; S.warned[a.id] = a.name; }
            finish();
          }));
        });
      }
    },

    share: function (st, body) {
      pic(st.pic);
      eyebrow(body);
      body.appendChild(el("h1", "", st.h));
      body.appendChild(el("p", "", "One page with the rules and who to ring, with your names on it."));
      var text = "Please keep this page. It says what to do if " + (self() ? "I am" : (S.names.owner || "our relative") + " is") + " ever locked out of a phone or an account, and who to ring: " + familyLink();
      var ta = el("textarea", "out");
      ta.readOnly = true; ta.value = text; ta.id = "famlink";
      body.appendChild(ta);
      var msg = el("p", "quiet", "Anyone with the link can read the names in it. Send it to family only.");
      body.appendChild(button("Send it to the family", "go second act", function () { shareOut(text, msg); }));
      body.appendChild(msg);
      rules(body, { dont: "Never read a code or password to someone who rang you.", doit: "Hang up. Ring the number on the card." });
      why(body, "A caller can know names and addresses and still be a thief. The code is the one thing they are missing. If you ring the number printed on the card yourself, you know who you are talking to.");
      body.appendChild(goBtn("Done"));
    },

    cal: function (st, body) {
      pic(st.pic);
      eyebrow(body);
      body.appendChild(el("h1", "", st.h));
      body.appendChild(el("p", "", "A quick check every three months keeps this working."));
      body.appendChild(button("Add it to my calendar", "go second act", function () {
        var d = new Date(); d.setMonth(d.getMonth() + 3);
        var ymd = function (x) { return x.getFullYear() + ("0" + (x.getMonth() + 1)).slice(-2) + ("0" + x.getDate()).slice(-2); };
        download("password-check-up.ics", ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//One Door//Guide//EN", "BEGIN:VEVENT",
          "UID:" + Date.now() + "@onedoor.local", "DTSTAMP:" + ymd(new Date()) + "T000000Z", "DTSTART;VALUE=DATE:" + ymd(d), "RRULE:FREQ=MONTHLY;INTERVAL=3",
          "SUMMARY:Three-month password check-up", "DESCRIPTION:Twenty minutes. Open the Workbook and use the Review tab.", "END:VEVENT", "END:VCALENDAR"].join("\r\n"), "text/calendar");
      }));
      why(body, "Passwords get changed over the phone, cards expire, helpers move away. A short regular check catches these while they are small. The checklist is in the Workbook, under Review.");
      body.appendChild(goBtn("Done"));
    },

    savefile: function (st, body) {
      pic(st.pic);
      eyebrow(body);
      body.appendChild(el("h1", "", st.h));
      var d = wbLoad();
      numbered(body, ["Tap the button to save your list of " + d.accounts.length + " accounts as a file.", "Put that file in your password app."]);
      body.appendChild(button("Save my list to a file", "go second act", function () {
        var dd = wbLoad();
        dd.unsaved = 0; dd.lastExport = K.today() + " " + new Date().toTimeString().slice(0, 5);
        download("workbook-" + K.today() + ".json", JSON.stringify(dd, null, 2), "application/json");
        K.save("workbook", JSON.stringify(dd));
      }));
      why(body, "This guide remembers things in this one browser on this one device. Nothing is sent anywhere, which keeps it private, and also means a lost phone or a cleared browser takes the list with it. The file has no passwords in it.");
      body.appendChild(goBtn("Finish"));
    },

    end: function (st, body) {
      face("cheer", true);
      body.appendChild(el("h1", "", "All done!"));
      body.appendChild(el("p", "", "Two people can get in, every account has been tried, and the family knows who to ring."));
      var later = steps.filter(function (s) { return S.later[s.id] && !S.done[s.id] && usable(byId[s.id]); });
      var warned = Object.keys(S.warned || {});
      if (later.length || warned.length || S.skip.length) {
        var todo = el("div", "reply yes left");
        todo.appendChild(el("p", "", "Left for another day:"));
        later.forEach(function (s) {
          var row = button("", "rowlink", function () { go(byId[s.id]); });
          row.appendChild(el("span", "", fill(val(s.h))));
          row.appendChild(el("span", "st", "Later"));
          todo.appendChild(row);
        });
        if (S.skip.length) { todo.appendChild(el("p", "", S.skip.length + (S.skip.length === 1 ? " account you skipped." : " accounts you skipped."))); }
        if (warned.length) { todo.appendChild(el("p", "", "Add your own phone number for codes on: " + warned.map(function (id) { return S.warned[id]; }).join(", ") + ". Right now one phone is the only way in.")); }
        body.appendChild(todo);
      }
      var a = el("a", "go", "See my list"); a.href = "workbook.html";
      body.appendChild(el("p")).appendChild(a);
      body.appendChild(button("Take the quick quiz (optional)", "go second", function () { go(byId.q_guess); }));
      if (!S.done.end) { S.done.end = true; keep(); party(); }
    }
  };

  /* ---------------- menu: a pop-up sheet with every level, the settings and the other pages ---------------- */
  var menu = null;
  function closeMenu() { if (menu) { var m = menu; menu = null; m.close(); } }
  $("backbtn").addEventListener("click", back);
  $("menubtn").addEventListener("click", function () {
    stopTalk();
    menu = K.sheet("Menu");
    var m = menu.body;
    var home = button("", "rowlink", function () { go(0); });
    home.appendChild(el("span", "", "Home"));
    m.appendChild(home);
    m.appendChild(el("h3", "", "Go to a level"));
    levelRows(m);
    var quiz = button("", "rowlink", function () { go(byId.q_guess); });
    quiz.appendChild(el("span", "", "Quick quiz"));
    quiz.appendChild(el("span", "st", "Optional"));
    m.appendChild(quiz);
    K.settingsInto(m);
    m.appendChild(el("h3", "", "More pages"));
    [["workbook.html", "Workbook: your list of accounts"], ["family.html", "The family's page"], ["phone.html", "Help with a locked phone"], ["printouts.html", "Things to print"],
     ["why.html", "Why this works"], ["plan.html", "The plan in full"], ["keeper.html", "Keepers' full walkthrough"], ["words.html", "What is...? Plain-word answers"], ["setup.html", "Change the names"]]
      .forEach(function (p) { var a = el("a", "rowlink", p[1]); a.href = p[0]; m.appendChild(a); });
    menu.open();
  });

  window.WIZ = { steps: steps, state: function () { return S; }, go: go, next: next, back: back };
  show();
}());
