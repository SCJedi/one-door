/* The guide: one screen at a time. Real choices fill in the names and the workbook;
   scenario questions ("ask") teach one idea each and note which ideas needed a second try. */
(function () {
  var K = window.CareKit, W = window.WBCore;
  var $ = function (id) { return document.getElementById(id); };
  var el = K.el;

  /* ---------------- saved progress ---------------- */
  var S = { at: "welcome", started: false, mode: "", names: {}, ans: {}, miss: {}, seen: {}, later: {}, done: {}, skip: [], loop: null, reached: 0 };
  try {
    var raw = JSON.parse(K.load("wizard") || "null");
    if (raw && typeof raw === "object" && raw.at) { for (var k in raw) { if (Object.prototype.hasOwnProperty.call(raw, k)) { S[k] = raw[k]; } } }
  } catch (e) { /* start fresh */ }
  if (!S.names || typeof S.names !== "object") { S.names = {}; }
  K.FIELDS.forEach(function (f) { if (!S.names[f] && K.names[f]) { S.names[f] = K.names[f]; } });
  function keep() { K.save("wizard", JSON.stringify(S)); }
  function keepNames() { K.save("names", JSON.stringify(S.names)); }

  function fill(t) {
    return String(t).replace(/\{([OKB])\}/g, function (m, c) {
      return c === "O" ? (S.names.owner || "the Owner") : c === "K" ? (S.names.keeper || "the Keeper") : (S.names.backup || "the Backup keeper");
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

  /* ---------------- what each idea boils down to (shown at the end for any that took two tries) ---------------- */
  var IDEA = {
    saving: "This guide remembers on this device only. Save a copy to a file now and then.",
    guess: "Never guess a password. Each guess uses up a chance. A phone call uses none.",
    two: "Two keepers. One person alone is a single copy.",
    oneplace: "A password lives in the password manager and nowhere else.",
    roots: "The main email and the mobile number can reset everything else. Guard them first.",
    order: "Password manager first, website second, test third.",
    onephone: "If codes go to one phone only, that one phone can lock everybody out.",
    envelope: "One sealed, dated envelope is fine. Loose notes are not.",
    tested: "A password nobody has tried is a belief. Sign in with it and it becomes a fact.",
    permission: "Having the password is not permission. Use the access the bank gives an agent.",
    caller: "Give nothing to anyone who contacted you. Hang up and ring the number you already have.",
    newdevice: "A new phone or tablet is set up by the Keeper, from the backup.",
    rhythm: "Twenty minutes every three months keeps all of this working."
  };

  var CH = ["Hello", "The one big idea", "Your team", "The key cabinet", "The big four", "Find every account",
            "Move them in", "Keys are not permission", "Tell the family", "Keep it alive"];

  /* ---------------- the screens ---------------- */
  var steps = [
    { id: "welcome", ch: 0, t: "welcome" },

    { id: "who", ch: 0, t: "pick", key: "mode", h: "Who are we setting this up for?",
      p: ["Tap one. You can change your mind later."],
      opts: [["Someone I help: a parent, a partner, a friend", "other"], ["Myself, so someone can step in if I ever need them to", "self"]],
      after: function (v) { S.mode = v; } },

    { id: "oname", ch: 0, t: "text",
      h: function () { return self() ? "What is your first name?" : "What does the family call them?"; },
      p: function () { return [self() ? "It goes on the cards and pages, so they are about you." : "Mom, Grandpa Joe, Aunt Pat. Whatever a helper would recognise at a glance."]; },
      fields: [["owner", "Name", "Example: Mom"]],
      after: function () { if (self()) { S.names.keeper = S.names.owner; } } },

    { id: "remember", ch: 0, t: "say", face: "kind", h: "One thing before we begin",
      p: function () {
        return K.works
          ? ["This guide remembers where you are. But only on this device, in this browser.", "So come back on the same phone or computer each time, and stop whenever you like."]
          : ["This browser window will NOT remember anything. It is probably a private or incognito window.", "Please open this page in a normal window and start there. Otherwise your work disappears when you close it."];
      } },

    { id: "q_saving", ch: 0, t: "ask", idea: "saving",
      h: "You do half of this on the kitchen computer. Tomorrow you open the guide on your phone. What will you see?",
      opts: [["Everything I did, ready to carry on", false, "It would be nice. But nothing you type here is sent anywhere, and that is on purpose: no company is holding your family's list. The price is that it lives on one device."],
             ["A fresh start. My work is on the kitchen computer.", true, "Exactly. It is like a paper notebook that lives inside one browser. Later I will show you the button that makes a copy you can move."]] },

    { id: "story", ch: 1, t: "say", face: "think", h: "Here is the whole problem in one picture",
      p: ["A phone cannot see who is holding it. The only thing it can check is the number typed in.",
          "One wrong number is a slip. Ten wrong numbers look like a thief. So after ten, the phone locks for good and has to be wiped clean."] },

    { id: "q_guess", ch: 1, t: "ask", idea: "guess",
      h: "{O}'s phone asks for the passcode. Nobody is quite sure of it. You remember an old one. What is the best move?",
      opts: [["Try the one I remember. It is probably right.", false, "Most people would. Here is the catch: your sister remembers a different one, and so does {O}. Three people, a few tries each, and the phone has counted ten. It cannot tell a family from a thief."],
             ["Try a few until one works.", false, "Each try uses up a chance, and there are only ten. This is the quickest way to a wiped phone."],
             ["Stop, and ring the one person who keeps the current passcode.", true, "Yes. A phone call uses up no chances at all. And waiting is always safe: nothing gets worse while the phone sits on the table."]] },

    { id: "rule", ch: 1, t: "say", face: "cheer", h: "That is the whole idea",
      p: ["One person keeps the current answers. Everybody else asks that person.", "We call that person the Keeper. The rest of this guide just sets that up properly, one small step at a time."] },

    { id: "consent", ch: 2, t: "task", when: function () { return !self(); }, h: "First, ask {O}",
      p: ["These are {O}'s accounts, so this starts with {O} saying yes.",
          "You could say: \"We would like to keep your passwords safe for you, so you never have to remember them. They stay yours.\""] },

    { id: "kname", ch: 2, t: "text", when: function () { return !self(); }, h: "Who will be the Keeper?",
      p: ["The Keeper holds all the passwords and makes every change. It is probably you."],
      fields: [["keeper", "Keeper's first name", "Example: Sam"], ["keeperPhone", "Keeper's phone number (optional)", "Example: 555 010 0123", true]] },

    { id: "q_two", ch: 2, t: "ask", idea: "two",
      h: "{K} keeps every password. One day {K} is on a long flight, and a login is needed. What should already be in place?",
      opts: [["A card in the kitchen drawer with the important passwords, just in case", false, "That card will be out of date within a month, and then people guess from it. That is the problem we started with."],
             ["Nothing. People can wait until {K} lands.", false, "Waiting is safe, and for a flight it is fine. But what about a week in hospital? One keeper alone is one copy."],
             ["A second person who can open the password manager on their own", true, "Right. A Backup keeper. Not a helper who asks you, but someone who can do it all without you."]] },

    { id: "bname", ch: 2, t: "text", h: "Who will be the Backup keeper?",
      p: ["Someone you trust who can use a phone or computer. Ideally they do not live with the Keeper."],
      fields: [["backup", "Backup keeper's first name", "Example: Alex"], ["backupPhone", "Their phone number (optional)", "Example: 555 010 0456", true]] },

    { id: "poa", ch: 2, t: "pick", key: "poa", when: function () { return !self(); }, h: "Has {O} signed a power of attorney?",
      p: ["That is a legal paper naming someone who may act for {O}. It matters later, for banks."],
      opts: [["Yes", "yes"], ["No", "no"], ["I am not sure", "unsure"]] },

    { id: "cab", ch: 3, t: "say", face: "think", h: "Now, where do the passwords live?",
      p: ["Picture a locked key cabinet with one hook for every account, and a date on every hook.", "On a phone or computer, that cabinet is called a password manager. It is an app."] },

    { id: "q_oneplace", ch: 3, t: "ask", idea: "oneplace",
      h: "You have just changed the pharmacy password. Where does the new one go?",
      opts: [["In the password manager, and I tell {O} so they know it too", false, "Kind, but now there are two copies, and {O} may write theirs down. {O} never needs to know a new password. That is the gift."],
             ["In the password manager. Nowhere else.", true, "Yes. One cabinet, one current answer. If it is not in there, it is not the password."],
             ["In the password manager, plus a text to my sister as a spare", false, "A text message sits on two phones for years, where anyone holding either phone can read it. The Backup keeper can already open the cabinet; that is the spare."]] },

    { id: "pm", ch: 3, t: "pick", key: "pm", h: "Do you already use a password manager?",
      p: ["Examples: Bitwarden, 1Password. The one built into a single phone does not count, because two people need to open it."],
      opts: [["Yes, I have one", "yes"], ["No, not yet", "no"]] },

    { id: "t_pm", ch: 3, t: "task", when: function () { return S.ans.pm !== "yes"; }, h: "Get a password manager",
      p: ["This is the only thing you may need to pay for: often a few dollars a month for a family plan."],
      how: ["Pick one that lets two people share a vault and has \"emergency access\". Bitwarden and 1Password both do.",
            "Install it on your phone and your computer.",
            "Make your account. For the main password, use four or more unrelated words. You must be able to type it.",
            "Turn on two-step sign-in when it offers. Write down the recovery code it shows you."] },

    { id: "t_sheet", ch: 3, t: "task", h: "Write your emergency sheet",
      p: ["The password manager company cannot reset your main password. If you forget it, the cabinet is shut for good.", "So write it on paper, once, by hand, and lock it away at home."],
      link: ["printouts.html", "Open the printable sheet (number 5)"] },

    { id: "t_share", ch: 3, t: "task", h: "Let {B} into the cabinet",
      p: ["{B} needs their own account and their own main password. Never share yours."],
      how: ["Ask {B} to install the same password manager and make their own account.",
            "In yours, make a shared vault (it may be called a collection, organization or shared folder) named for {O}.",
            "Invite {B} to it.",
            "Turn on emergency access, each naming the other, with a few days' wait."] },

    { id: "q_roots", ch: 4, t: "ask", idea: "roots",
      h: "A thief can have just one of these. Which one hurts the most?",
      opts: [["The bank password", false, "Bad, but fixable: press \"Forgot password\" and the bank sends a reset to the email. Which means whoever holds the email can get the bank too."],
             ["The password to the main email", true, "Yes. Every account says \"forgot your password? We will email you.\" So the email is the locksmith for every door in the house."],
             ["The shopping account with the saved card", false, "Annoying, and a quick call to the card company sorts it. It does not open anything else."]] },

    { id: "lock", ch: 4, t: "say", face: "happy", h: "So we do the locksmith first",
      p: ["A few things can reset everything else: the main email, the mobile phone number, and the phone itself.", "We will call them the big four. Get these right and every later mistake can be undone."] },

    { id: "phone", ch: 4, t: "pick", key: "phone", h: "What kind of phone does {O} have?",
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

    { id: "q_order", ch: 4, t: "ask", idea: "order",
      h: "You are about to change the email password. What do you do first?",
      opts: [["Change it on the email website, then write it in the password manager", false, "Imagine the wifi drops right after you press Change. The new password is live and written nowhere. Now you are locked out of the locksmith."],
             ["Save the new password in the password manager, then change it on the website", true, "Yes. Cabinet first. If anything interrupts you, the new password is already safe."],
             ["Write it on a sticky note while I do it, then throw the note away", false, "Notes do not get thrown away. They get put in a drawer \"for now\"."]] },

    { id: "loop1", ch: 4, t: "loop", tier1: true, h: "The big four, one at a time" },

    { id: "q_onephone", ch: 4, t: "ask", idea: "onephone",
      h: "The bank texts a security code to {O}'s phone, and only that phone. The phone is in the repair shop. Who can sign in to the bank?",
      opts: [["The Keeper. The password is in the cabinet.", false, "The password gets you to the next screen, which says \"enter the code we just texted\". The code is on a phone in a repair shop."],
             ["Nobody", true, "Right. One phone had become the only way in. Wherever you can, register a keeper's number as well, and keep the backup codes in the cabinet."]] },

    { id: "q_envelope", ch: 4, t: "ask", idea: "envelope",
      h: "Is there any paper in this system at all?",
      opts: [["No. Paper is the enemy.", false, "Nearly. But apps fail and people forget main passwords. On that day you want one piece of paper, done properly."],
             ["Yes: a little card in {O}'s purse or wallet with the main passwords", false, "A purse is the first thing lost or stolen, and that card would open everything."],
             ["Yes: one sealed, signed, dated envelope, locked away", true, "Yes. One copy, a date, and a seal that shows whether anyone has opened it. Paper with the faults taken out."]] },

    { id: "t_env", ch: 4, t: "task", h: "Write and seal the envelope",
      p: ["By hand: the big four, and where your emergency sheet is kept. Seal it, sign across the flap, date it.", "A trusted third person keeps it locked away."],
      link: ["printouts.html", "Open the printable sheet (number 4)"] },

    { id: "detective", ch: 5, t: "say", face: "think", h: "Now the rest of the house",
      p: ["Most people think they have about twenty accounts. It is usually nearer sixty.", "Do not trust memory. On the next screen, tap every kind of account {O} has. Then we will go looking for the forgotten ones."] },

    { id: "grid", ch: 5, t: "grid", h: "Tap everything {O} has" },

    { id: "t_hunt", ch: 5, t: "task", h: "Hunt for the forgotten ones",
      p: ["Every account leaves tracks. Follow them, and add what you find on the last screen (press Back) or in the Workbook."],
      how: ["Email: search the inbox for \"welcome\", \"receipt\", \"statement\", \"your account\".",
            "Money: read three months of bank and card statements. Every regular charge is an account.",
            "Phone: look at every app. Each one with a sign-in is an account.",
            "Post: note who sends letters for a month.",
            "Wallet: insurance cards, membership cards."] },

    { id: "q_tested", ch: 6, t: "ask", idea: "tested",
      h: "You find the old notebook with a password for every account. What now?",
      opts: [["Wonderful. Type them all into the password manager and I am finished.", false, "Then the cabinet is a tidy copy of the notebook, including every password that stopped working years ago. You would not know which until the day it mattered."],
             ["Try each one. Only the ones that actually sign in go into the cabinet.", true, "Yes. A password nobody has tried is a belief. One you just signed in with is a fact. We only hang facts in the cabinet."],
             ["Throw the notebook away and start fresh", false, "Not yet. It is your best list of which accounts exist. Use it as a map, then shred it page by page."]] },

    { id: "loop2", ch: 6, t: "loop", tier1: false, h: "One account at a time" },

    { id: "t_shred", ch: 6, t: "task", h: "Retire the old notes",
      p: ["When an account is done, strike its line through in the old notebook. When a whole page is struck through, shred it.", "Leave an envelope marked \"Found Paper\" where the notebook used to live."],
      link: ["printouts.html", "Open the envelope label (number 6)"] },

    { id: "q_permission", ch: 7, t: "ask", idea: "permission",
      h: function () { return self() ? "Your Backup keeper has your bank password. You are in hospital and a bill needs paying from your account. What is the right way?" : "You have {O}'s bank password. {O} is in hospital and a bill needs paying from {O}'s account. What is the right way?"; },
      opts: [["Sign in as the account owner and pay it. That is what the password is for.", false, "You can. But many banks forbid it, and when they notice someone else signing in they may freeze the account, at the worst moment. A key to your neighbour's house does not make it your house."],
             ["Use the access the bank gives to a legally named agent, or ask the bank how to get it", true, "Yes. Being able to get in and being allowed to act are different things. The bank wants to see the legal paper, and then gives the agent their own way in."],
             ["Text the password to a relative who is good with computers", false, "Now it is on two phones for ever, and the relative has no more permission than you did."]] },

    { id: "t_bank", ch: 7, t: "task", when: function () { return !self() && S.ans.poa === "yes"; }, h: "Show the paper to the bank",
      p: ["The person named in the power of attorney takes it to each bank and asks for their own online access.", "Some offices use their own forms instead: Social Security, Medicare and the tax office each do."],
      link: ["keeper.html", "Open the full list (phase 5)"] },

    { id: "t_poa", ch: 7, t: "task", when: function () { return self() || S.ans.poa !== "yes"; },
      h: function () { return self() ? "Think about a power of attorney" : "Find out about a power of attorney"; },
      p: function () { return [self() ? "If you ever cannot act for yourself, someone will need legal authority, not just your passwords. A lawyer can set that up while you are well."
                                       : "If {O} ever needs someone to act for them, that takes a legal paper which {O} has to sign while able to. A lawyer can advise.",
                               "This guide is general information and not legal advice."]; } },

    { id: "q_caller", ch: 8, t: "ask", idea: "caller",
      h: "The phone rings. \"This is the bank's fraud team. We have seen a strange payment. To stop it, read me the code we just texted.\" They know {O}'s name and address. What do you do?",
      opts: [["Read them the code. They clearly know who we are.", false, "A name and address are in the phone book. The code is the one thing they do not have, and the moment they have it they are inside the account."],
             ["Ask them to prove they are from the bank", false, "They will, very convincingly. That is their job. You cannot test a caller by asking the caller."],
             ["Hang up, and ring the number printed on the bank card", true, "Yes. When they ring you, they chose the moment and the story. When you ring the number on the card, you chose. A real bank loses nothing; a thief loses everything."]] },

    { id: "q_newdevice", ch: 8, t: "ask", idea: "newdevice",
      h: "A grandchild arrives with a brand-new tablet as a present and offers to set it up right now. What is the kind answer?",
      opts: [["\"Lovely, go ahead!\"", false, "A new account gets made on the sofa with a password nobody records, and in a month it is locked. It is also the commonest way contacts and photos go missing."],
             ["\"Lovely! Let us ring the Keeper first. It takes them half an hour to do it properly.\"", true, "Yes. New devices and new accounts go through the Keeper, so they land in the cabinet and on the map from the first minute."],
             ["\"No thank you, we are not allowed new things.\"", false, "New things are very welcome. They just come in through the one door."]] },

    { id: "share", ch: 8, t: "share", h: "Send the family their page" },

    { id: "t_print", ch: 8, t: "task", h: "Put the card on the fridge",
      p: ["One printed page that tells any visitor the two rules and who to ring."],
      link: ["printouts.html", "Open the fridge card (number 2)"] },

    { id: "q_rhythm", ch: 9, t: "ask", idea: "rhythm",
      h: "Everything is set up perfectly. When do you next look at it?",
      opts: [["When something goes wrong", false, "By then it has been going wrong quietly for months: a password changed by phone, a card that expired, a helper who left."],
             ["Every three months, for about twenty minutes", true, "Yes. Like pressing the button on a smoke alarm. Try the important passwords, check the phone is still backing up, look for stray notes."],
             ["Never. It is finished.", false, "A tidy desk does not stay tidy, and nobody has to be careless for that. A small regular check is what makes it last."]] },

    { id: "cal", ch: 9, t: "cal", h: "Put the check-up in your calendar" },
    { id: "savefile", ch: 9, t: "savefile", h: "Make your safety copy" },
    { id: "end", ch: 9, t: "end" }
  ];
  var byId = {};
  steps.forEach(function (s, i) { byId[s.id] = i; });
  if (byId[S.at] === undefined) { S.at = "welcome"; }
  /* opening the page again always starts at the friendly face, with the place kept */
  var resumeAt = S.started && S.at !== "welcome" ? S.at : null;
  if (resumeAt) { S.at = "welcome"; }

  /* ---------------- moving about ---------------- */
  function idx() { return byId[S.at]; }
  function usable(i) { return !steps[i].when || steps[i].when(); }
  function go(i) {
    S.at = steps[i].id;
    if (i > S.reached) { S.reached = i; }
    keep();
    show();
    window.scrollTo(0, 0);
  }
  function next() { var i = idx() + 1; while (i < steps.length - 1 && !usable(i)) { i++; } if (i < steps.length) { go(i); } }
  function back() { var i = idx() - 1; while (i > 0 && !usable(i)) { i--; } if (i >= 0) { go(i); } }

  /* ---------------- drawing ---------------- */
  var MOUTH = {
    happy: '<path d="M30 60 Q50 80 70 60" fill="none" stroke="#3a1d00" stroke-width="5" stroke-linecap="round"/>',
    cheer: '<path d="M28 56 Q50 90 72 56 Z" fill="#7a2e12" stroke="#3a1d00" stroke-width="4" stroke-linejoin="round"/>',
    think: '<path d="M36 68 Q52 60 66 64" fill="none" stroke="#3a1d00" stroke-width="5" stroke-linecap="round"/>',
    kind:  '<path d="M34 64 Q50 72 66 64" fill="none" stroke="#3a1d00" stroke-width="5" stroke-linecap="round"/>'
  };
  function face(mood, big) {
    var f = $("face");
    f.className = big ? "big" : "";
    f.innerHTML = '<svg viewBox="0 0 100 100" role="img" aria-label="A friendly face"><circle cx="50" cy="50" r="46" fill="#ffd23f" stroke="#b7791f" stroke-width="4"/>' +
      '<circle cx="35" cy="40" r="6" fill="#3a1d00"/><circle cx="65" cy="40" r="6" fill="#3a1d00"/>' + (MOUTH[mood] || MOUTH.happy) + '</svg>';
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
  function howto(body, list) {
    if (!list) { return; }
    var d = el("details", "howto");
    d.appendChild(el("summary", "", "Show me how"));
    var ol = el("ol");
    list.forEach(function (t) { ol.appendChild(el("li", "", fill(t))); });
    d.appendChild(ol);
    body.appendChild(d);
  }
  function linkOut(body, link) {
    if (!link) { return; }
    var a = el("a", "go second", link[1]);
    a.href = link[0];
    a.target = "_blank";
    a.rel = "noopener";
    a.style.textDecoration = "none";
    a.style.lineHeight = "1.2";
    body.appendChild(el("p")).appendChild(a);
  }

  function show() {
    var st = steps[idx()];
    var body = $("body");
    body.textContent = "";
    $("menu").classList.add("hide");
    $("backbtn").style.visibility = idx() > 0 ? "visible" : "hidden";
    $("chapter").textContent = st.t === "welcome" ? "" : "Part " + (st.ch + 1) + " of " + CH.length + ": " + CH[st.ch];
    $("prog").firstChild.style.width = Math.round(100 * idx() / (steps.length - 1)) + "%";
    DRAW[st.t](st, body);
  }

  var DRAW = {
    welcome: function (st, body) {
      face("happy", true);
      body.appendChild(el("h1", "", K.APP.name));
      if (S.started) {
        body.appendChild(el("p", "", "Welcome back. Your place has been kept."));
        body.appendChild(goBtn("Carry on", function () { go(resumeAt && byId[resumeAt] !== undefined ? byId[resumeAt] : Math.max(1, S.reached)); })).classList.add("glow");
        var again = button("Start again from the beginning", "linkish", function () {
          if (again.textContent.indexOf("Press again") === -1) { again.textContent = "Press again to wipe the guide's progress (your account list is kept)"; return; }
          S = { at: "welcome", started: false, mode: "", names: S.names, ans: {}, miss: {}, seen: {}, later: {}, done: {}, skip: [], loop: null, reached: 0 };
          resumeAt = null;
          keep(); show();
        });
        body.appendChild(el("p")).appendChild(again);
      } else {
        body.appendChild(el("p", "", "Hello! I will help you set up one simple system for a family's passwords and accounts."));
        body.appendChild(el("p", "", "One small step at a time. Nothing to study. Stop whenever you like."));
        body.appendChild(goBtn("START", function () { S.started = true; next(); })).classList.add("glow");
      }
      body.appendChild(el("p", "quiet", "Free. No sign-up. Nothing you type is sent anywhere. You will never be asked to type a password here."));
    },

    say: function (st, body) {
      face(st.face || "happy");
      body.appendChild(el("h1", "", fill(val(st.h))));
      paras(body, st.p);
      body.appendChild(goBtn());
    },

    /* a real choice: the answer is kept and used */
    pick: function (st, body) {
      face("happy");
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

    /* a scenario: one idea is taught by the replies; the screen moves on only from the sound choice */
    ask: function (st, body) {
      face("think");
      body.appendChild(el("p", "quiet", "What would you do?"));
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
            reply.appendChild(el("div", "reply yes", fill(o[2])));
            reply.appendChild(goBtn());
            S.seen[st.id] = true;
            keep();
          } else {
            b.classList.add("wrong");
            face("kind");
            if (first) { S.miss[st.idea] = true; keep(); }
            reply.appendChild(el("div", "reply no", fill(o[2])));
            reply.appendChild(el("p", "quiet", "Have another look at the choices."));
          }
        });
        b.setAttribute("data-ok", o[1] ? "1" : "0");
        body.appendChild(b);
      });
      body.appendChild(reply);
    },

    text: function (st, body) {
      face("happy");
      body.appendChild(el("h1", "", fill(val(st.h))));
      paras(body, st.p);
      var inputs = [];
      var btn = goBtn("Next", function () {
        st.fields.forEach(function (f, i) { S.names[f[0]] = inputs[i].value.replace(/[<>{}]/g, "").trim().slice(0, 60); });
        if (st.after) { st.after(); }
        keepNames();
        next();
      });
      function check() { btn.disabled = st.fields.some(function (f, i) { return !f[3] && !inputs[i].value.trim(); }); }
      st.fields.forEach(function (f) {
        var wrapper = el("div", "field");
        var lab = el("label", "", f[1]);
        var inp = el("input");
        inp.type = "text"; inp.autocomplete = "off"; inp.maxLength = 60; inp.placeholder = f[2];
        inp.id = "in-" + f[0]; lab.htmlFor = inp.id;
        inp.value = S.names[f[0]] || "";
        inp.addEventListener("input", check);
        inputs.push(inp);
        wrapper.appendChild(lab); wrapper.appendChild(inp);
        body.appendChild(wrapper);
      });
      body.appendChild(el("p", "quiet", "Only put here what you would print on a card for the fridge. Never a password."));
      body.appendChild(btn);
      check();
    },

    task: function (st, body) {
      face("happy");
      body.appendChild(el("p", "quiet", "Something to do"));
      body.appendChild(el("h1", "", fill(val(st.h))));
      paras(body, st.p);
      howto(body, st.how);
      linkOut(body, st.link);
      body.appendChild(goBtn(S.done[st.id] ? "Done already. Next" : "I have done this", function () { S.done[st.id] = true; delete S.later[st.id]; next(); }));
      body.appendChild(button("I will do it later", "go second", function () { if (!S.done[st.id]) { S.later[st.id] = true; } next(); }));
    },

    grid: function (st, body) {
      face("happy");
      body.appendChild(el("h1", "", fill(st.h)));
      body.appendChild(el("p", "", "Tap to choose. Tap again to undo. Not sure? Tap it anyway; you can remove it later."));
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
      wrapper.appendChild(button("Add", "go second", function () {
        var name = inp.value.replace(/[<>{}]/g, "").trim();
        if (!name || W.looksSecret(name) || W.looksNumber(name)) { inp.value = ""; return; }
        if (!have[name.toLowerCase()] && !chosen[name]) { tile(name, "Other", 3); chosen[name] = ["Other", 3]; box.lastChild.classList.add("on"); }
        inp.value = "";
      }));
      body.appendChild(wrapper);
      body.appendChild(goBtn("That is all of them for now", function () {
        var dd = wbLoad(), n = 0;
        Object.keys(chosen).forEach(function (name) { if (chosen[name] && wbAdd(dd, name, chosen[name][0], chosen[name][1])) { n++; } });
        if (n) { wbSave(dd); }
        next();
      }));
    },

    /* one account at a time: do it, then three quick questions that fill in the map */
    loop: function (st, body) {
      var list = pending(st.tier1);
      if (!list.length) {
        S.loop = null; keep();
        face("cheer");
        body.appendChild(el("h1", "", st.tier1 ? "The big four are safe" : "Every account on your list is in the cabinet"));
        body.appendChild(el("p", "", S.skip.length ? "Except the ones you set aside. They are still on your list in the Workbook." : "Each one has been tried, not just written down. That is the difference that matters."));
        body.appendChild(goBtn());
        if (S.skip.length) { body.appendChild(button("Go through the ones I set aside", "go second", function () { S.skip = []; keep(); show(); })); }
        return;
      }
      var d = wbLoad();
      var a = d.accounts.filter(function (x) { return x.id === list[0].id; })[0];
      if (!S.loop || S.loop.id !== a.id) { S.loop = { id: a.id, stage: 0 }; }
      var device = /passcode/i.test(a.name);
      function commit() { wbSave(d); keep(); show(); window.scrollTo(0, 0); }
      function finish() { a.inVault = true; a.verified = K.today(); a.status = "done"; S.loop = null; commit(); }
      face("happy");
      body.appendChild(el("p", "quiet", list.length + (list.length === 1 ? " left to do" : " left to do") + ". Stop whenever you like; your place is kept."));
      body.appendChild(el("h1", "", a.name));

      if (S.loop.stage === 0) {
        var todo = device
          ? ["Agree one passcode with {O}. One they can type.", "Save it in the password manager.", "Lock the device, then unlock it using the passcode you saved."]
          : ["Sign in to it. Two tries at most; after that use \"Forgot password\".", "Make a new long password in the password manager and save it there FIRST.",
             "Now change the password on the website to the new one.", "Sign out. Sign back in using only the password manager."];
        var ul = el("ul", "steps");
        var btn = goBtn("All done", function () { if (device) { a.twofa = "other"; a.recovery = "the sealed envelope"; finish(); } else { S.loop.stage = 1; keep(); show(); } });
        btn.disabled = true;
        var ticks = [];
        todo.forEach(function (t) {
          var lab = el("label");
          var cb = el("input"); cb.type = "checkbox";
          cb.addEventListener("change", function () { lab.classList.toggle("done", cb.checked); btn.disabled = !ticks.every(function (x) { return x.checked; }); });
          ticks.push(cb);
          lab.appendChild(cb); lab.appendChild(el("span", "", fill(t)));
          ul.appendChild(el("li")).appendChild(lab);
        });
        body.appendChild(ul);
        body.appendChild(btn);
        var row = el("p");
        row.appendChild(button("Set this one aside for now", "linkish", function () { S.skip.push(a.id); S.loop = null; keep(); show(); }));
        if (!st.tier1) { row.appendChild(button("Nobody uses this. Mark it to be closed.", "linkish", function () { a.status = "closing"; S.loop = null; commit(); })); }
        body.appendChild(row);
      } else if (S.loop.stage === 1) {
        body.appendChild(el("p", "", "After the password, did it ask for a code?"));
        [["No, just the password", "none"], ["Yes: a text to " + fill("{O}") + "'s phone only", "sms-person"], ["Yes: a text, and a keeper's phone is registered too", "sms-both"],
         ["Yes: a code that the password manager makes", "vault"], ["Yes: a code by email", "email"], ["I did not notice", "unknown"]].forEach(function (o) {
          body.appendChild(button(o[0], "opt", function () {
            a.twofa = o[1]; S.loop.stage = 2;
            S.loop.warn = (o[1] === "sms-person" && a.tier <= 2);
            wbSave(d); keep(); show();
          }));
        });
      } else if (S.loop.stage === 2) {
        if (S.loop.warn) { body.appendChild(el("div", "reply no", "That works, but if that one phone is locked or lost, nobody can get in. Add a keeper's number to this account when you can. I have marked it on your list.")); }
        body.appendChild(el("p", "", "If you pressed \"Forgot password\" on this account, where would the message go?"));
        var wrapper = el("div", "field");
        var inp = el("input");
        inp.type = "text"; inp.autocomplete = "off"; inp.maxLength = 80; inp.placeholder = "Example: the main email"; inp.id = "in-recovery"; inp.value = a.recovery || "";
        var lab = el("label", "", "Which email or phone"); lab.htmlFor = "in-recovery";
        wrapper.appendChild(lab); wrapper.appendChild(inp);
        body.appendChild(wrapper);
        var note = el("p", "quiet", "Not a password. Just where the reset message lands.");
        body.appendChild(note);
        var needsLegal = a.cat === "Money" || a.cat === "Health" || a.cat === "Government";
        var save = function (text) {
          if (W.looksSecret(text) || W.looksNumber(text)) { inp.value = ""; note.textContent = "That looked like a password or a full number. Just say which email or phone."; return; }
          a.recovery = text.replace(/[<>{}]/g, "").trim();
          if (needsLegal && !self()) { S.loop.stage = 3; wbSave(d); keep(); show(); } else { if (a.legal === "needed") { a.legal = "na"; } finish(); }
        };
        body.appendChild(button("The main email", "opt", function () { save("the main email"); }));
        body.appendChild(goBtn("Next", function () { save(inp.value || "not known yet"); }));
      } else {
        body.appendChild(el("p", "", fill("Does someone need to act for {O} on this account: pay, claim, or speak to staff?")));
        [["No", "na"], ["Yes, and the company already has that on record", "done"], ["Yes, and that still needs arranging", "needed"]].forEach(function (o) {
          body.appendChild(button(o[0], "opt", function () { a.legal = o[1]; finish(); }));
        });
      }
    },

    share: function (st, body) {
      face("happy");
      body.appendChild(el("h1", "", st.h));
      body.appendChild(el("p", "", "This link opens a page with the two rules and what to do in every situation, with your family's names on it."));
      var ta = el("textarea", "out");
      ta.readOnly = true; ta.value = familyLink(); ta.id = "famlink";
      body.appendChild(ta);
      var msg = el("p", "quiet", "Anyone with the link can read the names and numbers in it. Send it to family directly.");
      body.appendChild(button("Copy the link", "go second", function () {
        var ok = function () { msg.textContent = "Copied. Paste it into a message to the family."; };
        if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(ta.value).then(ok, function () { ta.select(); }); } else { ta.select(); }
      }));
      body.appendChild(msg);
      body.appendChild(goBtn());
    },

    cal: function (st, body) {
      face("happy");
      body.appendChild(el("h1", "", st.h));
      body.appendChild(el("p", "", "Twenty minutes, every three months. This button makes a repeating reminder you can open in your calendar."));
      body.appendChild(button("Get the calendar reminder", "go second", function () {
        var d = new Date(); d.setMonth(d.getMonth() + 3);
        var ymd = function (x) { return x.getFullYear() + ("0" + (x.getMonth() + 1)).slice(-2) + ("0" + x.getDate()).slice(-2); };
        download("password-check-up.ics", ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//One Door//Guide//EN", "BEGIN:VEVENT",
          "UID:" + Date.now() + "@onedoor.local", "DTSTAMP:" + ymd(new Date()) + "T000000Z", "DTSTART;VALUE=DATE:" + ymd(d), "RRULE:FREQ=MONTHLY;INTERVAL=3",
          "SUMMARY:Three-month password check-up", "DESCRIPTION:Twenty minutes. Open the Workbook and use the Review tab.", "END:VEVENT", "END:VCALENDAR"].join("\r\n"), "text/calendar");
      }));
      body.appendChild(el("p", "quiet", "The list of what to check is in the Workbook, under Review."));
      body.appendChild(goBtn());
    },

    savefile: function (st, body) {
      face("kind");
      body.appendChild(el("h1", "", st.h));
      var d = wbLoad();
      body.appendChild(el("p", "", "Your list of " + d.accounts.length + " accounts lives in this browser only. This button saves a copy as a file."));
      body.appendChild(el("p", "", "Keep the file in your password manager. It has no passwords in it, but it is private."));
      body.appendChild(button("Save my list to a file", "go second", function () {
        var dd = wbLoad();
        dd.unsaved = 0; dd.lastExport = K.today() + " " + new Date().toTimeString().slice(0, 5);
        download("workbook-" + K.today() + ".json", JSON.stringify(dd, null, 2), "application/json");
        K.save("workbook", JSON.stringify(dd));
      }));
      body.appendChild(goBtn("Finish"));
    },

    end: function (st, body) {
      face("cheer", true);
      body.appendChild(el("h1", "", "You have done it"));
      var asks = steps.filter(function (s) { return s.t === "ask" && S.seen[s.id]; });
      var missed = Object.keys(S.miss).filter(function (i) { return IDEA[i]; });
      body.appendChild(el("p", "", "One Keeper, one Backup, one cabinet, and a map of every account."));
      if (asks.length) { body.appendChild(el("p", "", (asks.length - missed.length) + " of the " + asks.length + " questions you got on the first go.")); }
      if (missed.length) {
        var box = el("div", "reply no");
        box.appendChild(el("p", "sans", "Worth one more look:"));
        var ul = el("ul"); missed.forEach(function (i) { ul.appendChild(el("li", "", IDEA[i])); });
        box.appendChild(ul); body.appendChild(box);
      }
      var later = steps.filter(function (s) { return S.later[s.id] && !S.done[s.id] && usable(byId[s.id]); });
      var d = wbLoad(), now = Date.now();
      var open = d.accounts.filter(function (a) { return W.flags(a, now).length; }).length;
      if (later.length || open) {
        var todo = el("div", "reply yes left");
        todo.appendChild(el("p", "sans", "Still to do:"));
        var ul2 = el("ul");
        later.forEach(function (s) { ul2.appendChild(el("li")).appendChild(button(fill(val(s.h)), "linkish", function () { go(byId[s.id]); })); });
        if (open) { ul2.appendChild(el("li", "", open + " accounts in the Workbook still show something in red.")); }
        todo.appendChild(ul2); body.appendChild(todo);
      }
      var a = el("a", "go", "Open the Workbook"); a.href = "workbook.html"; a.style.textDecoration = "none";
      body.appendChild(el("p")).appendChild(a);
      body.appendChild(el("p", "quiet", "Come back to this guide any time. The Menu button lets you revisit any part."));
    }
  };

  /* ---------------- menu ---------------- */
  $("backbtn").addEventListener("click", back);
  $("menubtn").addEventListener("click", function () {
    var m = $("menu");
    if (!m.classList.contains("hide")) { m.classList.add("hide"); return; }
    m.textContent = "";
    m.appendChild(el("h3", "", "Go to a part"));
    CH.forEach(function (name, c) {
      var first = -1;
      steps.forEach(function (s, i) { if (first === -1 && s.ch === c && s.t !== "welcome" && usable(i)) { first = i; } });
      var here = steps[idx()].ch === c && steps[idx()].t !== "welcome";
      var label = (c + 1) + ". " + name + (here ? " (you are here)" : (first !== -1 && first > S.reached ? " (not reached yet)" : ""));
      var b = button(label, "ch", function () { S.started = true; go(first); });
      b.disabled = first === -1;
      m.appendChild(b);
    });
    m.appendChild(el("h3", "", "More pages"));
    [["workbook.html", "Workbook (your list)"], ["family.html", "Family page"], ["phone.html", "Locked phone"], ["printouts.html", "Printouts"],
     ["why.html", "Why this works"], ["plan.html", "The plan in full"], ["keeper.html", "Keepers' full walkthrough"], ["words.html", "What is...?"], ["setup.html", "Names"]]
      .forEach(function (p) { var a = el("a", "", p[1]); a.href = p[0]; m.appendChild(a); });
    m.classList.remove("hide");
    window.scrollTo(0, 0);
  });

  window.WIZ = { steps: steps, state: function () { return S; }, go: go, next: next };
  show();
}());
