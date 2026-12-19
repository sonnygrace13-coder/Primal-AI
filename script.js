/* Primal AI — chat interface (vanilla JavaScript, no frameworks) */
(function () {
  "use strict";

  // ===== Settings =====
  const CONFIG = {
    name: "Primal AI",
    maker: "Primal VR",
    image: "/primal-ai.png",
    apiUrl: "/api/chat",
    storageKey: "primalai_chats_v1",
    currentKey: "primalai_current_v1",
    ownerKey: "primalai_owner_v1",
    ownerGuideKey: "primalai_owner_guide_v1",
    draftKey: "primalai_draft_v1",
    modelKey: "primalai_model_v1",
    settingsKey: "primalai_settings_v1",
    maxChats: 50,
    maxHistory: 20
  };

  // ===== Page elements =====
  const $ = (selector) => document.querySelector(selector);
  const els = {
    sidebar: $("#sidebar"),
    overlay: $("#overlay"),
    menuBtn: $("#menuBtn"),
    closeSidebar: $("#closeSidebar"),
    newChatBtn: $("#newChatBtn"),
    topNewChat: $("#topNewChat"),
    chatList: $("#chatList"),
    chat: $("#chat"),
    welcome: $("#welcome"),
    messages: $("#messages"),
    form: $("#composer"),
    input: $("#input"),
    sendBtn: $("#sendBtn"),
    ownerBadge: $("#ownerBadge"),
    ownerModal: $("#ownerModal"),
    ownerGuideBtn: $("#ownerGuideBtn"),
    ownerGuideSearch: $("#ownerGuideSearch"),
    ownerGuideRead: $("#ownerGuideRead"),
    toast: $("#toast"),
    usagePill: $("#usagePill"),
    accountBox: $("#accountBox"),
    welcomeSignin: $("#welcomeSignin"),
    welcomeSigninText: $("#welcomeSigninText"),
    welcomeGreeting: $("#welcomeGreeting"),
    signinModal: $("#signinModal"),
    signinSub: $("#signinSub"),
    plansModal: $("#plansModal"),
    plansGrid: $("#plansGrid"),
    plansFoot: $("#plansFoot"),
    ownerNote: $("#ownerNote"),
    modelBtn: $("#modelBtn"),
    modelBtnName: $("#modelBtnName"),
    modelMenu: $("#modelMenu"),
    attachBtn: $("#attachBtn"),
    fileInput: $("#fileInput"),
    imgPreviews: $("#imgPreviews"),
    settingsBtn: $("#settingsBtn"),
    settingsModal: $("#settingsModal"),
    themeGrid: $("#themeGrid"),
    accentRow: $("#accentRow"),
    textSizeSeg: $("#textSizeSeg"),
    fontRow: $("#fontRow"),
    naturalVoice: $("#naturalVoice"),
    voiceRate: $("#voiceRate"),
    clearChats: $("#clearChats"),
    voiceBtn: $("#voiceBtn"),
    callOverlay: $("#callOverlay"),
    callAvatar: $("#callAvatar"),
    callStatus: $("#callStatus"),
    callTranscript: $("#callTranscript"),
    callMic: $("#callMic"),
    callNote: $("#callNote"),
    callLang: $("#callLang"),
    callVoice: $("#callVoice"),
    callHangup: $("#callHangup")
  };

  const PLAN_RANK = { free: 0, basic: 1, pro: 2, ultra: 3 };
  const PLAN_NAMES = { free: "Free", basic: "Basic", pro: "Pro", ultra: "Ultra" };

  // ===== State =====
  let chats = loadChats();
  let current = null;      // the open chat (null = welcome screen)
  let busy = false;        // waiting for a reply
  let pendingChat = null;  // the chat that is waiting for a reply
  let typingEl = null;
  let imageFailed = false;
  let ownerCode = "";      // saved owner code (checked by the server every time)
  let toastTimer = null;
  let selectedModel = "";
  let pendingImages = []; // images attached but not sent yet (data URLs)
  let pendingFiles = []; // text/code files attached but not sent yet ({name, text})
  const MAX_FILES = 5;
  const MAX_FILE_CHARS = 100000; // ~100 KB of text per file
  const TEXT_EXTS = ["txt","text","md","markdown","js","mjs","cjs","jsx","ts","tsx","json","css","scss","less","html","htm","xml","yml","yaml","csv","tsv","py","rb","php","java","c","h","cpp","cc","hpp","cs","go","rs","swift","kt","kts","sh","bash","zsh","bat","ps1","sql","ini","cfg","conf","env","toml","log","gradle","dart","lua","r","pl","vue","svelte","gitignore","dockerfile","makefile"];
  function fileExt(name) { const m = /\.([a-z0-9]+)$/i.exec(name || ""); return m ? m[1].toLowerCase() : ""; }
  function isTextFile(f) {
    const t = (f.type || "").toLowerCase();
    if (t.startsWith("text/")) return true;
    if (/(json|xml|javascript|ecmascript|x-sh|yaml|csv)/.test(t)) return true;
    return TEXT_EXTS.indexOf(fileExt(f.name)) >= 0;
  }
  const MAX_IMG_DIM = 1024;
  const settings = loadSettings();
  try { selectedModel = localStorage.getItem(CONFIG.modelKey) || ""; } catch (_) { selectedModel = ""; }
  const account = {
    config: null,   // public settings from the server (GET /api/chat)
    client: null,   // Supabase sign-in client
    session: null,  // the signed-in session (null = signed out)
    usage: null     // { plan, planName, used, limit, resetsOn }
  };
  try { ownerCode = localStorage.getItem(CONFIG.ownerKey) || ""; } catch (_) { ownerCode = ""; }

  const isTouch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;

  // ===== Helpers =====
  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function formatTime(timestamp) {
    return new Date(timestamp || Date.now()).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }

  function makeTitle(text) {
    const clean = text.replace(/\s+/g, " ").trim();
    return clean.length > 42 ? clean.slice(0, 42).trim() + "…" : clean || "New chat";
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (_) { ok = false; }
      area.remove();
      return ok;
    }
  }

  // ===== Avatar (falls back to a colored letter circle) =====
  function setFallback(wrap) {
    wrap.classList.add("fallback");
    wrap.textContent = CONFIG.name.charAt(0).toUpperCase();
    wrap.setAttribute("role", "img");
    wrap.setAttribute("aria-label", CONFIG.name);
  }

  function createAvatar(sizeClass) {
    const wrap = document.createElement("div");
    wrap.className = "avatar " + sizeClass;
    if (imageFailed) {
      setFallback(wrap);
      return wrap;
    }
    const img = document.createElement("img");
    img.alt = CONFIG.name;
    img.decoding = "async";
    img.addEventListener("error", () => {
      imageFailed = true;
      setFallback(wrap);
    });
    img.src = CONFIG.image;
    wrap.appendChild(img);
    return wrap;
  }

  function fillStaticAvatars() {
    document.querySelectorAll("[data-avatar]").forEach((spot) => {
      spot.replaceWith(createAvatar(spot.getAttribute("data-avatar")));
    });
  }

  // ===== Saving chats (localStorage) =====
  function loadChats() {
    try {
      const data = JSON.parse(localStorage.getItem(CONFIG.storageKey) || "[]");
      return Array.isArray(data) ? data.filter((c) => c && c.id && Array.isArray(c.messages)) : [];
    } catch (_) {
      return [];
    }
  }

  // Images (big base64) are kept in memory for this session but never written to
  // localStorage, which would quickly fill up. Saved messages just note an image was there.
  function slimChats() {
    return chats.map((c) => ({
      ...c,
      messages: c.messages.map((m) => {
        let out = m;
        if (out.images && out.images.length) {
          const { images, ...rest } = out;
          out = { ...rest, hadImage: true };
        }
        if (out.files && out.files.length) {
          out = { ...out, files: out.files.map((f) => ({ name: f.name })) };
        }
        return out;
      })
    }));
  }

  function saveChats() {
    chats.sort((a, b) => (b.updated || 0) - (a.updated || 0));
    if (chats.length > CONFIG.maxChats) chats.length = CONFIG.maxChats;
    const slim = slimChats();
    for (let tries = 0; tries < 10; tries++) {
      try {
        localStorage.setItem(CONFIG.storageKey, JSON.stringify(slim));
        localStorage.setItem(CONFIG.currentKey, current ? current.id : "");
        return;
      } catch (_) {
        // Storage full: drop the oldest chat and try again.
        if (slim.length <= 1) return;
        slim.pop();
        chats.pop();
      }
    }
  }

  // ===== Simple, safe Markdown =====
  const LIST_RE = /^([ \t]*)([-*+]|\d{1,9}[.)])\s+(.*)$/;

  function indentOf(line) {
    return line.match(/^[ \t]*/)[0].replace(/\t/g, "    ").length;
  }

  function inline(text) {
    const codes = [];
    let s = String(text).replace(/`([^`]+)`/g, (_, code) => {
      codes.push(code);
      return "\uE000" + (codes.length - 1) + "\uE001";
    });
    s = escapeHtml(s);
    s = s.replace(/\*\*(?=\S)([\s\S]+?)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|[^*\w])\*(?=\S)([^*\n]+?)\*(?!\*)/g, "$1<em>$2</em>");
    s = s.replace(/~~(?=\S)(.+?)~~/g, "<del>$1</del>");
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    s = s.replace(/(^|\s)(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
    s = s.replace(/\uE000(\d+)\uE001/g, (_, n) => "<code>" + escapeHtml(codes[Number(n)]) + "</code>");
    return s;
  }

  function codeBlock(code, lang) {
    return (
      '<div class="code-block"><div class="code-head"><span class="code-lang">' +
      escapeHtml(lang || "code") +
      '</span><button type="button" class="copy-code" aria-label="Copy code"><i class="fa-regular fa-copy"></i><span>Copy code</span></button></div>' +
      "<pre><code>" + escapeHtml(code) + "</code></pre></div>"
    );
  }

  function splitRow(row) {
    let s = row.trim();
    if (s.startsWith("|")) s = s.slice(1);
    if (s.endsWith("|")) s = s.slice(0, -1);
    return s.split("|").map((cell) => cell.trim());
  }

  function renderMarkdown(source) {
    const lines = String(source || "").replace(/\r\n?/g, "\n").split("\n");
    const out = [];
    const stack = []; // open lists: { type, indent }
    let para = [];

    const flushPara = () => {
      if (para.length) {
        out.push("<p>" + para.map(inline).join("<br>") + "</p>");
        para = [];
      }
    };
    const closeLists = () => {
      while (stack.length) out.push("</li></" + stack.pop().type + ">");
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      // Code fences ``` or ~~~
      const fence = line.match(/^([ \t]*)(`{3,}|~{3,})\s*([^\s`]*)/);
      if (fence && !line.slice(fence[0].length).includes(fence[2].slice(0, 3))) {
        flushPara();
        const fenceIndent = indentOf(fence[1]);
        if (!(stack.length && fenceIndent > 0)) closeLists();
        const marker = fence[2];
        const closeRe = new RegExp("^\\s*" + (marker[0] === "`" ? "`" : "~") + "{" + marker.length + ",}\\s*$");
        const stripRe = new RegExp("^ {0," + fenceIndent + "}");
        const code = [];
        i++;
        while (i < lines.length && !closeRe.test(lines[i])) {
          code.push(lines[i].replace(stripRe, ""));
          i++;
        }
        out.push(codeBlock(code.join("\n"), fence[3].replace(/[^\w#+.-]/g, "")));
        continue;
      }

      // Blank line
      if (!trimmed) {
        flushPara();
        if (stack.length) {
          let j = i + 1;
          while (j < lines.length && !lines[j].trim()) j++;
          const next = lines[j];
          if (next === undefined || !(LIST_RE.test(next) || indentOf(next) > 0)) closeLists();
        }
        continue;
      }

      // Tables
      if (
        trimmed.includes("|") &&
        i + 1 < lines.length &&
        /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/.test(lines[i + 1])
      ) {
        flushPara();
        closeLists();
        const head = splitRow(line);
        const aligns = splitRow(lines[i + 1]).map((c) =>
          c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : ""
        );
        const cellAttr = (k) => (aligns[k] ? ' style="text-align:' + aligns[k] + '"' : "");
        let html = '<div class="table-wrap"><table><thead><tr>';
        head.forEach((cell, k) => { html += "<th" + cellAttr(k) + ">" + inline(cell) + "</th>"; });
        html += "</tr></thead><tbody>";
        i += 2;
        while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
          const cells = splitRow(lines[i]);
          html += "<tr>";
          head.forEach((_, k) => { html += "<td" + cellAttr(k) + ">" + inline(cells[k] || "") + "</td>"; });
          html += "</tr>";
          i++;
        }
        i--;
        out.push(html + "</tbody></table></div>");
        continue;
      }

      // Headings
      const heading = line.match(/^ {0,3}(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/);
      if (heading) {
        flushPara();
        closeLists();
        const level = heading[1].length;
        out.push("<h" + level + ">" + inline(heading[2]) + "</h" + level + ">");
        continue;
      }

      // Horizontal line
      if (/^ {0,3}([-*_])( *\1){2,} *$/.test(line)) {
        flushPara();
        closeLists();
        out.push("<hr>");
        continue;
      }

      // Quotes
      const quote = line.match(/^ {0,3}>\s?(.*)$/);
      if (quote) {
        flushPara();
        closeLists();
        const quoted = [quote[1]];
        while (i + 1 < lines.length && /^ {0,3}>/.test(lines[i + 1])) {
          i++;
          quoted.push(lines[i].replace(/^ {0,3}>\s?/, ""));
        }
        out.push("<blockquote>" + quoted.map(inline).join("<br>") + "</blockquote>");
        continue;
      }

      // Bullet and numbered lists (with nesting)
      const item = line.match(LIST_RE);
      if (item) {
        flushPara();
        const indent = indentOf(item[1]);
        const ordered = /\d/.test(item[2]);
        const type = ordered ? "ol" : "ul";
        while (stack.length && stack[stack.length - 1].indent > indent) {
          out.push("</li></" + stack.pop().type + ">");
        }
        const top = stack[stack.length - 1];
        if (top && top.indent === indent && top.type === type) {
          out.push("</li><li>");
        } else {
          if (top && top.indent === indent) out.push("</li></" + stack.pop().type + ">");
          const startNum = ordered ? parseInt(item[2], 10) : 1;
          out.push("<" + type + (ordered && startNum !== 1 ? ' start="' + startNum + '"' : "") + "><li>");
          stack.push({ type: type, indent: indent });
        }
        out.push(inline(item[3]));
        continue;
      }

      // Extra lines inside a list item
      if (stack.length) {
        out.push("<br>" + inline(trimmed));
        continue;
      }

      // Normal text
      para.push(trimmed);
    }

    flushPara();
    closeLists();
    return out.join("");
  }

  // ===== Building messages =====
  function userEl(message) {
    const row = document.createElement("div");
    row.className = "msg user";
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    const imgs = message.images || [];
    if (imgs.length) {
      const wrap = document.createElement("div");
      wrap.className = "msg-images";
      imgs.forEach((src) => {
        const im = document.createElement("img");
        im.src = src;
        im.alt = "attached image";
        wrap.appendChild(im);
      });
      bubble.appendChild(wrap);
    } else if (message.hadImage) {
      const note = document.createElement("div");
      note.className = "msg-img-note";
      note.textContent = "\uD83D\uDCF7 image";
      bubble.appendChild(note);
    }
    const files = message.files || [];
    if (files.length) {
      const fwrap = document.createElement("div");
      fwrap.className = "msg-files";
      files.forEach((f) => {
        const chip = document.createElement("span");
        chip.className = "msg-file";
        chip.innerHTML = '<i class="fa-solid fa-file-lines"></i> ';
        chip.appendChild(document.createTextNode(f.name || "file"));
        fwrap.appendChild(chip);
      });
      bubble.appendChild(fwrap);
    }
    const txt = document.createElement("span");
    txt.textContent = message.content || "";
    bubble.appendChild(txt);
    return row.appendChild(bubble), row;
  }

  function feedbackButton(kind, active) {
    const label = kind === "up" ? "Good reply" : "Bad reply";
    return (
      '<button type="button" class="act ' + kind + (active ? " active" : "") + '" data-action="' + kind +
      '" title="' + label + '" aria-label="' + label + '" aria-pressed="' + (active ? "true" : "false") + '">' +
      '<i class="fa-' + (active ? "solid" : "regular") + " fa-thumbs-" + kind + '"></i></button>'
    );
  }

  function aiEl(message, index) {
    const row = document.createElement("div");
    row.className = "msg ai";
    row.dataset.index = String(index);

    const body = document.createElement("div");
    body.className = "ai-body";

    const card = document.createElement("div");
    card.className = "ai-card md";
    card.innerHTML = renderMarkdown(message.content);

    const actions = document.createElement("div");
    actions.className = "actions";
    actions.innerHTML =
      '<button type="button" class="act copy" data-action="copy" title="Copy reply" aria-label="Copy reply">' +
      '<i class="fa-regular fa-copy"></i><span class="label"></span></button>' +
      '<span class="time">' + escapeHtml(formatTime(message.time)) + "</span>" +
      feedbackButton("up", message.feedback === "up") +
      feedbackButton("down", message.feedback === "down");

    body.append(card, actions);
    row.append(createAvatar("avatar-msg"), body);
    return row;
  }

  function showTyping() {
    removeTyping();
    const row = document.createElement("div");
    row.className = "msg ai typing";
    const body = document.createElement("div");
    body.className = "ai-body";
    body.innerHTML = '<div class="typing-card" aria-label="Primal AI is typing"><span></span><span></span><span></span></div>';
    row.append(createAvatar("avatar-msg"), body);
    els.messages.appendChild(row);
    typingEl = row;
    scrollToBottom(true);
  }

  function removeTyping() {
    if (typingEl) typingEl.remove();
    typingEl = null;
  }

  function showError(text, kind) {
    const row = document.createElement("div");
    row.className = "msg ai error";
    const body = document.createElement("div");
    body.className = "ai-body";
    const card = document.createElement("div");
    card.className = "error-card";
    card.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i>';
    const wrap = document.createElement("div");
    const p = document.createElement("p");
    p.textContent = text;
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "retry-btn";
    if (kind === "signin") {
      retry.setAttribute("data-open", "signin");
      retry.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Sign in';
    } else if (kind === "plans") {
      retry.setAttribute("data-open", "plans");
      retry.innerHTML = '<i class="fa-solid fa-arrow-up"></i> See plans';
    } else {
      retry.innerHTML = '<i class="fa-solid fa-rotate-right"></i> Try again';
    }
    wrap.append(p, retry);
    card.appendChild(wrap);
    body.appendChild(card);
    row.append(createAvatar("avatar-msg"), body);
    els.messages.appendChild(row);
    scrollToBottom(true);
  }

  function clearErrors() {
    els.messages.querySelectorAll(".msg.error").forEach((node) => node.remove());
  }

  // ===== Scrolling =====
  function scrollToBottom(smooth) {
    els.chat.scrollTo({ top: els.chat.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }

  function scrollToReply(el) {
    if (el.offsetHeight > els.chat.clientHeight * 0.7) {
      els.chat.scrollTo({ top: Math.max(el.offsetTop - 16, 0), behavior: "smooth" });
    } else {
      scrollToBottom(true);
    }
  }

  // ===== Rendering =====
  function renderMessages() {
    els.messages.innerHTML = "";
    typingEl = null;
    const list = current ? current.messages : [];
    els.welcome.classList.toggle("hidden", list.length > 0);

    list.forEach((message, index) => {
      els.messages.appendChild(message.role === "user" ? userEl(message) : aiEl(message, index));
    });

    if (current && pendingChat === current) {
      showTyping();
    } else if (list.length && list[list.length - 1].role === "user") {
      showError("This message didn't get a reply yet.");
    }
    scrollToBottom(false);
  }

  function renderChatList() {
    els.chatList.innerHTML = "";
    if (!chats.length) {
      const empty = document.createElement("li");
      empty.className = "empty-list";
      empty.textContent = "No chats yet. Ask your first question!";
      els.chatList.appendChild(empty);
      return;
    }
    chats.forEach((chat) => {
      const li = document.createElement("li");
      li.className = "chat-item" + (current && current.id === chat.id ? " active" : "");

      const open = document.createElement("button");
      open.type = "button";
      open.className = "chat-open";
      open.title = chat.title;
      open.innerHTML = '<i class="fa-regular fa-message"></i>';
      const title = document.createElement("span");
      title.className = "chat-title";
      title.textContent = chat.title;
      open.appendChild(title);
      open.addEventListener("click", () => openChat(chat.id));

      const del = document.createElement("button");
      del.type = "button";
      del.className = "delete-chat";
      del.title = "Delete chat";
      del.setAttribute("aria-label", "Delete chat: " + chat.title);
      del.innerHTML = '<i class="fa-regular fa-trash-can"></i>';
      del.addEventListener("click", (event) => {
        event.stopPropagation();
        deleteChat(chat.id);
      });

      li.append(open, del);
      els.chatList.appendChild(li);
    });
  }

  function updateSendState() {
    els.sendBtn.disabled = busy || (!els.input.value.trim() && !pendingImages.length && !pendingFiles.length);
  }

  function autoGrow() {
    els.input.style.height = "auto";
    els.input.style.height = Math.min(els.input.scrollHeight, 200) + "px";
  }

  // ===== Chats: open / new / delete =====
  function openChat(id) {
    current = chats.find((c) => c.id === id) || null;
    saveChats();
    renderChatList();
    renderMessages();
    closeSidebar();
  }

  function newChat() {
    current = null;
    saveChats();
    renderChatList();
    renderMessages();
    closeSidebar();
    if (!isTouch) els.input.focus();
  }

  function deleteChat(id) {
    if (!window.confirm("Delete this chat? This can't be undone.")) return;
    chats = chats.filter((c) => c.id !== id);
    if (current && current.id === id) current = null;
    saveChats();
    renderChatList();
    renderMessages();
  }

  // ===== Owner mode =====
  function toast(text, kind) {
    els.toast.textContent = text;
    els.toast.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 3500);
  }

  function setOwner(code) {
    ownerCode = code || "";
    try {
      if (ownerCode) localStorage.setItem(CONFIG.ownerKey, ownerCode);
      else localStorage.removeItem(CONFIG.ownerKey);
    } catch (_) { /* storage not available */ }
    els.ownerBadge.classList.toggle("hidden", !ownerCode);
    if (els.ownerGuideBtn) els.ownerGuideBtn.classList.toggle("hidden", !ownerCode);
    if (els.welcomeGreeting) {
      els.welcomeGreeting.innerHTML = ownerCode
        ? 'Hi, <span>KING</span> \uD83D\uDC51'
        : 'Hi, I\'m <span>Primal AI</span> \uD83D\uDC4B';
    }
    renderAccount();
  }

  // "/owner YOUR_CODE" turns owner mode on, "/owner off" turns it off.
  async function handleOwnerCommand(text) {
    const code = text.replace(/^\/owner\b/i, "").trim();
    els.input.value = "";
    autoGrow();
    updateSendState();

    if (!code) {
      if (ownerCode) { openOwnerGuide(); return; }
      toast("Type /owner and then your owner code.");
      return;
    }
    if (/^(off|logout|exit)$/i.test(code)) {
      setOwner("");
      toast("Owner mode is off.");
      return;
    }

    toast("Checking your code…");
    try {
      const res = await fetch(CONFIG.apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkOwner: true, ownerCode: code })
      });
      let data = null;
      try { data = await res.json(); } catch (_) { data = null; }
      if (res.ok && data && data.owner) {
        setOwner(code);
        toast("👑 Owner mode is on.", "good");
        let firstTime = true;
        try { firstTime = !localStorage.getItem(CONFIG.ownerGuideKey); if (firstTime) localStorage.setItem(CONFIG.ownerGuideKey, "1"); } catch (_) {}
        if (firstTime) openOwnerGuide();
      } else {
        toast((data && data.error) || "That owner code didn't work.", "bad");
      }
    } catch (_) {
      toast("Couldn't check the code. Please try again.", "bad");
    }
  }

  // ===== Images =====
  // Shrinks a picked image so it is small enough to send fast.
  function downscaleImage(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        let w = img.width;
        let h = img.height;
        const scale = Math.min(1, MAX_IMG_DIM / Math.max(w, h || 1));
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL("image/jpeg", 0.82));
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("bad image"));
      };
      img.src = url;
    });
  }

  async function addFiles(files) {
    for (const f of Array.from(files || [])) {
      if (f.type && f.type.startsWith("image/")) {
        if (pendingImages.length >= 4) { toast("You can attach up to 4 images at a time."); continue; }
        try { pendingImages.push(await downscaleImage(f)); }
        catch (_) { toast("Couldn't read that image.", "bad"); }
      } else if (isTextFile(f)) {
        if (pendingFiles.length >= MAX_FILES) { toast("You can attach up to " + MAX_FILES + " files at a time."); continue; }
        try {
          let text = await f.text();
          let truncated = false;
          if (text.length > MAX_FILE_CHARS) { text = text.slice(0, MAX_FILE_CHARS); truncated = true; }
          pendingFiles.push({ name: f.name || "file.txt", text: text });
          if (truncated) toast('"' + (f.name || "file") + '" was long, so only the first part was attached.');
        } catch (_) { toast("Couldn't read that file.", "bad"); }
      } else {
        toast("Can't read that file type yet. Try an image, text, or code file.", "bad");
      }
    }
    renderImgPreviews();
    updateSendState();
  }

  function renderImgPreviews() {
    if (!pendingImages.length && !pendingFiles.length) {
      els.imgPreviews.classList.add("hidden");
      els.imgPreviews.innerHTML = "";
      return;
    }
    els.imgPreviews.classList.remove("hidden");
    const imgHtml = pendingImages
      .map(
        (src, i) =>
          '<div class="img-chip"><img src="' + src + '" alt="attached image">' +
          '<button type="button" class="rm" data-rm="' + i + '" aria-label="Remove image"><i class="fa-solid fa-xmark"></i></button></div>'
      )
      .join("");
    const fileHtml = pendingFiles
      .map(
        (f, i) =>
          '<div class="file-chip"><i class="fa-solid fa-file-lines"></i>' +
          '<span class="fname">' + escapeHtml(f.name) + '</span>' +
          '<button type="button" class="rm" data-rmf="' + i + '" aria-label="Remove file"><i class="fa-solid fa-xmark"></i></button></div>'
      )
      .join("");
    els.imgPreviews.innerHTML = imgHtml + fileHtml;
  }

  // ===== Settings (themes, accent, text size, voice) =====
  const THEMES = [
    { id: "cream", name: "Cream", sw: "linear-gradient(135deg,#faf6ee,#f3ede1)" },
    { id: "light", name: "Light", sw: "linear-gradient(135deg,#ffffff,#eef1f8)" },
    { id: "dark", name: "Dark", sw: "linear-gradient(135deg,#1a2133,#0f1320)" },
    { id: "aurora", name: "Aurora", sw: "linear-gradient(135deg,#7c3aed,#3b82f6 60%,#2dd4bf)" },
    { id: "ocean", name: "Ocean", sw: "linear-gradient(135deg,#22d3ee,#2563eb)" },
    { id: "sunset", name: "Sunset", sw: "linear-gradient(135deg,#fb923c,#db2777 70%,#a855f7)" }
  ];
  const ACCENTS = [
    { id: "blue", c: "#4169e1" }, { id: "purple", c: "#7c3aed" }, { id: "green", c: "#16a34a" },
    { id: "pink", c: "#db2777" }, { id: "orange", c: "#ea580c" }, { id: "teal", c: "#0d9488" }
  ];
  const FX_THEMES = ["aurora", "ocean", "sunset"];
  const THEME_CLASSES = ["theme-light", "theme-dark", "theme-aurora", "theme-ocean", "theme-sunset", "fx"];
  const ACCENT_CLASSES = ["accent-purple", "accent-green", "accent-pink", "accent-orange", "accent-teal"];
  const FONTS = [
    { id: "default", name: "Default", css: '"Inter", system-ui, sans-serif' },
    { id: "system", name: "System", css: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
    { id: "rounded", name: "Rounded", css: '"Nunito", system-ui, sans-serif' },
    { id: "serif", name: "Serif", css: 'Georgia, "Times New Roman", serif' },
    { id: "mono", name: "Mono", css: 'ui-monospace, Consolas, monospace' },
    { id: "playful", name: "Playful", css: '"Fredoka", "Comic Sans MS", system-ui, sans-serif' }
  ];
  const FONT_CLASSES = ["font-system", "font-rounded", "font-serif", "font-mono", "font-playful"];
  // Load the Google webfonts for rounded/playful only when first used.
  const loadedFonts = {};
  const FONT_URLS = {
    rounded: "https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800&display=swap",
    playful: "https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&display=swap"
  };
  function ensureFont(id) {
    const url = FONT_URLS[id];
    if (!url || loadedFonts[id]) return;
    loadedFonts[id] = true;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = url;
    document.head.appendChild(link);
  }

  function loadSettings() {
    const base = { theme: "cream", accent: "blue", textSize: "md", font: "default", voiceRate: 1, naturalVoice: true, voiceName: "", elevenVoice: "" };
    try {
      return Object.assign(base, JSON.parse(localStorage.getItem(CONFIG.settingsKey) || "{}"));
    } catch (_) {
      return base;
    }
  }

  function saveSettings() {
    try { localStorage.setItem(CONFIG.settingsKey, JSON.stringify(settings)); } catch (_) { /* ignore */ }
  }

  function applySettings() {
    const b = document.body;
    THEME_CLASSES.concat(ACCENT_CLASSES, ["text-sm", "text-lg"]).forEach((c) => b.classList.remove(c));
    if (settings.theme && settings.theme !== "cream") b.classList.add("theme-" + settings.theme);
    if (FX_THEMES.indexOf(settings.theme) >= 0) b.classList.add("fx");
    if (settings.accent && settings.accent !== "blue") b.classList.add("accent-" + settings.accent);
    if (settings.textSize === "sm") b.classList.add("text-sm");
    if (settings.textSize === "lg") b.classList.add("text-lg");
    FONT_CLASSES.forEach((c) => b.classList.remove(c));
    if (settings.font && settings.font !== "default") { b.classList.add("font-" + settings.font); ensureFont(settings.font); }
  }

  // Appearance changes the AI makes when you ask it to (e.g. "change the background to dark").
  function applyActions(actions) {
    actions.forEach((a) => {
      if (!a || a.type !== "appearance") return;
      if (a.theme) settings.theme = a.theme;
      if (a.accent) settings.accent = a.accent;
      if (a.textSize) settings.textSize = a.textSize;
      if (a.font) settings.font = a.font;
      applySettings();
      saveSettings();
      if (!els.settingsModal.classList.contains("hidden")) renderSettings();
    });
  }

  function renderSettings() {
    els.themeGrid.innerHTML = THEMES.map(
      (t) =>
        '<button type="button" class="theme-opt' + (settings.theme === t.id ? " active" : "") + '" data-theme="' + t.id + '">' +
        '<span class="theme-swatch" style="background:' + t.sw + '"></span><span>' + escapeHtml(t.name) + "</span></button>"
    ).join("");
    els.accentRow.innerHTML = ACCENTS.map(
      (a) =>
        '<button type="button" class="accent-dot' + (settings.accent === a.id ? " active" : "") + '" data-accent="' + a.id +
        '" style="background:' + a.c + ";color:" + a.c + '" aria-label="' + a.id + '"></button>'
    ).join("");
    els.textSizeSeg.querySelectorAll("[data-size]").forEach((btn) =>
      btn.classList.toggle("active", btn.getAttribute("data-size") === settings.textSize)
    );
    els.fontRow.innerHTML = FONTS.map(
      (f) =>
        '<button type="button" class="font-opt' + ((settings.font || "default") === f.id ? " active" : "") +
        '" data-font="' + f.id + '" style="font-family:' + f.css + '">' + escapeHtml(f.name) + "</button>"
    ).join("");
    FONTS.forEach((f) => { if (f.id !== "default") ensureFont(f.id); }); // so previews show their real font
    els.naturalVoice.checked = Boolean(settings.naturalVoice);
    els.voiceRate.value = settings.voiceRate;
  }

  function openSettings() {
    renderSettings();
    closeModals();
    closeSidebar();
    els.settingsModal.classList.remove("hidden");
  }

  // ===== Voice call =====
  const VOICE_LANGS = [
    { code: "en-US", name: "English (US)" }, { code: "en-GB", name: "English (UK)" },
    { code: "es-ES", name: "Spanish (Spain)" }, { code: "es-MX", name: "Spanish (Mexico)" },
    { code: "fr-FR", name: "French" }, { code: "de-DE", name: "German" }, { code: "it-IT", name: "Italian" },
    { code: "pt-BR", name: "Portuguese (Brazil)" }, { code: "pt-PT", name: "Portuguese" }, { code: "nl-NL", name: "Dutch" },
    { code: "ru-RU", name: "Russian" }, { code: "pl-PL", name: "Polish" }, { code: "tr-TR", name: "Turkish" },
    { code: "sv-SE", name: "Swedish" }, { code: "hi-IN", name: "Hindi" }, { code: "ja-JP", name: "Japanese" },
    { code: "ko-KR", name: "Korean" }, { code: "zh-CN", name: "Chinese (Mandarin)" }, { code: "ar-SA", name: "Arabic" },
    { code: "id-ID", name: "Indonesian" }, { code: "vi-VN", name: "Vietnamese" }
  ];
  const voice = { on: false, listening: false, speaking: false, muted: false, rec: null, lang: "", voiceName: "", voices: [], audio: null };
  // A few of ElevenLabs' built-in voices you can switch to with /voice when neural TTS is on.
  const ELEVEN_VOICES = { rachel: "21m00Tcm4TlvDq8ikWAM", bella: "EXAVITQu4vr4xnSDxMaL", elli: "MF3mGyEYCl7XYWbV9V6O", domi: "AZnzlk1XvdvUeBnXmlld", sarah: "EXAVITQu4vr4xnSDxMaL", adam: "pNInz6obpgDQGcFmaJgB", antoni: "ErXwobaYiN019PkySvjV", josh: "TxGEqnHWrfWFTfGW9XjX", arnold: "VR6AewLTigWG4xSOukaG", sam: "yoZ06aMxZJJ28mfd3POQ" };
  function neuralTTS() { return Boolean(account.config && account.config.tts); }
  function stopSpeaking() {
    if (ttsSupported) { try { window.speechSynthesis.cancel(); } catch (_) { /* ignore */ } }
    if (voice.audio) {
      // Detach handlers first so intentionally stopping doesn't trigger the error/fallback path.
      try { voice.audio.onended = null; voice.audio.onerror = null; } catch (_) {}
      try { voice.audio.pause(); } catch (_) {}
      try { voice.audio.src = ""; } catch (_) {}
      voice.audio = null;
    }
  }
  const sttSupported = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const ttsSupported = "speechSynthesis" in window;

  function pickDefaultLang() {
    const nav = navigator.language || "en-US";
    if (VOICE_LANGS.some((l) => l.code === nav)) return nav;
    const pre = nav.split("-")[0];
    const m = VOICE_LANGS.find((l) => l.code.split("-")[0] === pre);
    return m ? m.code : "en-US";
  }

  function loadVoiceList() {
    if (!ttsSupported) return;
    voice.voices = window.speechSynthesis.getVoices() || [];
    populateVoiceSelect();
  }

  function populateLangSelect() {
    els.callLang.innerHTML = VOICE_LANGS.map(
      (l) => '<option value="' + l.code + '">' + escapeHtml(l.name) + "</option>"
    ).join("");
    els.callLang.value = voice.lang;
  }

  function rankVoice(v) {
    const n = (v.name || "").toLowerCase();
    let score = 0;
    if (/natural|neural|online/.test(n)) score += 6;
    if (/google|premium|enhanced/.test(n)) score += 4;
    if (/siri|samantha|aria|jenny|guy|libby|sonia/.test(n)) score += 2;
    return score;
  }

  function populateVoiceSelect() {
    const pre = (voice.lang || "en").split("-")[0];
    const matches = voice.voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(pre));
    let list = (matches.length ? matches : voice.voices).slice();
    if (settings.naturalVoice) list.sort((a, b) => rankVoice(b) - rankVoice(a));
    if (!list.length) {
      els.callVoice.innerHTML = '<option value="">Default</option>';
      voice.voiceName = "";
      return;
    }
    els.callVoice.innerHTML = list
      .map((v) => '<option value="' + escapeHtml(v.name) + '">' + escapeHtml(v.name) + (v.lang ? " (" + v.lang + ")" : "") + "</option>")
      .join("");
    if (settings.voiceName && list.some((v) => v.name === settings.voiceName)) voice.voiceName = settings.voiceName;
    if (!list.some((v) => v.name === voice.voiceName)) voice.voiceName = list[0].name;
    els.callVoice.value = voice.voiceName;
  }

  function setCallStatus(t) { els.callStatus.textContent = t; }
  function setCallMic(on) { els.callMic.classList.toggle("on", on); }
  function setCallAvatar(state) {
    els.callAvatar.classList.remove("speaking", "listening");
    if (state) els.callAvatar.classList.add(state);
  }

  function startCall() {
    if (!canChat()) { openModal("signin"); return; }
    voice.lang = voice.lang || pickDefaultLang();
    populateLangSelect();
    loadVoiceList();
    els.callOverlay.classList.remove("hidden");
    voice.on = true;
    els.callTranscript.textContent = "";
    if (!sttSupported) {
      els.callNote.textContent = "Voice input isn't supported in this browser — try Chrome or Edge. Replies can still be read aloud if you type.";
      els.callNote.classList.remove("hidden");
      els.callMic.disabled = true;
      setCallStatus("Voice input not available here");
      return;
    }
    els.callNote.textContent = "Hands-free \u2014 just talk, no need to hold anything. Tap the mic to mute.";
    els.callNote.classList.remove("hidden");
    els.callMic.disabled = false;
    voice.muted = false;
    startListening();
  }

  function startListening() {
    if (!sttSupported || !voice.on || voice.muted || voice.listening || voice.speaking) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SR();
    voice.rec = rec;
    rec.lang = voice.lang;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.continuous = false;
    let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t;
        else interim += t;
      }
      els.callTranscript.textContent = finalText || interim;
    };
    rec.onerror = (e) => {
      const err = e && e.error;
      if (err === "not-allowed" || err === "service-not-allowed") {
        voice.muted = true;
        setCallStatus("Microphone blocked \u2014 allow mic access, then tap the mic");
      }
    };
    rec.onend = () => {
      voice.listening = false;
      setCallMic(false);
      setCallAvatar("");
      const said = finalText.trim();
      if (said && voice.on) {
        setCallStatus("Thinking\u2026");
        sendVoice(said);
      } else if (voice.on && !voice.muted) {
        // Hands-free: no speech this round, so quietly start listening again.
        setCallStatus("Listening\u2026");
        setTimeout(() => startListening(), 250);
      } else if (voice.on) {
        setCallStatus("Mic off \u2014 tap to talk");
      }
    };
    try {
      rec.start();
      voice.listening = true;
      setCallMic(true);
      setCallAvatar("listening");
      setCallStatus("Listening\u2026");
      els.callTranscript.textContent = "";
    } catch (_) {
      voice.listening = false;
    }
  }

  function stopListening() {
    if (voice.rec) {
      try { voice.rec.stop(); } catch (_) { /* ignore */ }
    }
  }

  function sendVoice(text) {
    if (outOfPrompts()) {
      hangUp();
      openModal("plans");
      toast("You've used all your prompts for this month.", "bad");
      return;
    }
    send(text); // requestReply speaks the answer because voice.on is true
  }

  function cleanForSpeech(text) {
    return String(text || "")
      .replace(/```[\s\S]*?```/g, " (code shown on screen) ")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/[*#>_~`]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 700);
  }

  function speakReply(text) {
    if (!voice.on) return;
    const clean = cleanForSpeech(text) || "Done.";
    if (neuralTTS()) { speakNeural(clean); return; }
    if (!ttsSupported) { startListening(); return; }
    speakBrowser(clean);
  }

  // Built-in browser voices (the robotic ones) — used as a fallback.
  function speakBrowser(clean) {
    if (!ttsSupported) { if (voice.on) startListening(); return; }
    try { window.speechSynthesis.cancel(); } catch (_) { /* ignore */ }
    const u = new SpeechSynthesisUtterance(clean || "Done.");
    u.lang = voice.lang;
    u.rate = Number(settings.voiceRate) || 1;
    const v = voice.voices.find((x) => x.name === voice.voiceName);
    if (v) u.voice = v;
    u.onstart = () => { voice.speaking = true; setCallAvatar("speaking"); setCallStatus("Speaking\u2026"); };
    u.onend = () => { voice.speaking = false; setCallAvatar(""); if (voice.on) startListening(); };
    u.onerror = () => { voice.speaking = false; setCallAvatar(""); if (voice.on) startListening(); };
    try { window.speechSynthesis.speak(u); } catch (_) { if (voice.on) startListening(); }
  }

  // Realistic neural voice via the server (ElevenLabs). Falls back to the browser voice on any error.
  async function speakNeural(clean) {
    voice.speaking = true; setCallAvatar("speaking"); setCallStatus("Speaking\u2026");
    const finish = () => { voice.speaking = false; setCallAvatar(""); voice.audio = null; if (voice.on) startListening(); };
    const fallback = () => { voice.speaking = false; if (voice.on && ttsSupported) speakBrowser(clean); else finish(); };
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, lang: voice.lang, voiceId: settings.elevenVoice || "" })
      });
      if (!voice.on) return;
      if (!res.ok) { fallback(); return; }
      const blob = await res.blob();
      if (!voice.on) return;
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      voice.audio = audio;
      audio.playbackRate = Number(settings.voiceRate) || 1;
      audio.onended = () => { URL.revokeObjectURL(url); finish(); };
      audio.onerror = () => { URL.revokeObjectURL(url); fallback(); };
      audio.play().catch(() => { URL.revokeObjectURL(url); fallback(); });
    } catch (_) {
      fallback();
    }
  }

  function hangUp() {
    voice.on = false;
    voice.listening = false;
    voice.speaking = false;
    voice.muted = false;
    stopListening();
    stopSpeaking();
    setCallAvatar("");
    setCallMic(false);
    els.callOverlay.classList.add("hidden");
  }

  // ===== Model picker ("modes") =====
  function modelList() {
    return (account.config && Array.isArray(account.config.models) && account.config.models) || [];
  }

  function currentPlanRank() {
    if (ownerCode) return PLAN_RANK.ultra;
    if (!accountsOn()) return PLAN_RANK.ultra;
    const plan = account.usage ? account.usage.plan : "free";
    return PLAN_RANK[plan] != null ? PLAN_RANK[plan] : 0;
  }

  function canUseModel(m) {
    return currentPlanRank() >= (PLAN_RANK[m.minPlan] != null ? PLAN_RANK[m.minPlan] : 0);
  }

  function saveModel() {
    try { localStorage.setItem(CONFIG.modelKey, selectedModel); } catch (_) { /* ignore */ }
  }

  function indexOfSelected(list) {
    let i = list.findIndex((m) => m.id === selectedModel && canUseModel(m));
    if (i >= 0) return i;
    const allowed = list.map((m, k) => (canUseModel(m) ? k : -1)).filter((k) => k >= 0);
    return allowed.length ? allowed[allowed.length - 1] : 0;
  }

  let cardEls = null;
  let sliderDrag = null;

  function renderModelPicker() {
    const list = modelList();
    if (!list.length) {
      els.modelBtn.classList.add("hidden");
      return;
    }
    const idx = indexOfSelected(list);
    if (list[idx].id !== selectedModel) {
      selectedModel = list[idx].id;
      saveModel();
    }
    els.modelBtn.classList.remove("hidden");
    els.modelBtnName.textContent = list[idx].name;
    buildModeCard(list, idx);
  }

  function buildModeCard(list, idx) {
    els.modelMenu.innerHTML =
      '<div class="mode-card">' +
      '<div class="mode-row">' +
      '<span class="mode-icon"><i class="fa-solid fa-bolt"></i></span>' +
      '<div class="mode-center"><div class="mode-level" id="mcLevel"></div>' +
      '<div class="mode-sub" id="mcSub"></div></div>' +
      '<button type="button" class="mode-reset" id="mcReset" title="Reset to the fast mode" aria-label="Reset"><i class="fa-solid fa-rotate-right"></i></button>' +
      "</div>" +
      '<div class="mode-track" id="mcTrack" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="' + (list.length - 1) + '">' +
      '<div class="mode-fill"></div><div class="mode-knob"></div>' +
      "</div></div>";
    cardEls = { level: $("#mcLevel"), sub: $("#mcSub"), track: $("#mcTrack"), reset: $("#mcReset") };
    updateCard(list, idx);
    wireSlider(list);
  }

  function updateCard(list, idx) {
    const m = list[idx];
    const allowed = canUseModel(m);
    const frac = list.length > 1 ? idx / (list.length - 1) : 1;
    cardEls.level.textContent = m.name;
    cardEls.sub.innerHTML =
      (allowed
        ? escapeHtml(m.tagline || "")
        : '<span class="mode-lock"><i class="fa-solid fa-lock"></i> Needs ' + escapeHtml(PLAN_NAMES[m.minPlan] || m.minPlan) + "</span>") +
      ' <i class="fa-solid fa-chevron-right chev"></i>';
    cardEls.track.style.setProperty("--pct", frac);
    cardEls.track.classList.toggle("locked", !allowed);
    cardEls.track.setAttribute("aria-valuenow", String(idx));
    cardEls.track.setAttribute("aria-valuetext", m.name);
  }

  function commitModel(list, idx) {
    const m = list[idx];
    if (!canUseModel(m)) {
      closeModelMenu();
      openModal("plans");
      toast(m.name + " needs the " + (PLAN_NAMES[m.minPlan] || m.minPlan) + " plan.");
      return;
    }
    selectedModel = m.id;
    saveModel();
    els.modelBtnName.textContent = m.name;
    updateCard(list, idx);
  }

  function wireSlider(list) {
    const track = cardEls.track;
    const stops = list.length;
    function idxFromX(clientX) {
      const r = track.getBoundingClientRect();
      const pct = r.width ? Math.min(1, Math.max(0, (clientX - r.left) / r.width)) : 0;
      return Math.round(pct * (stops - 1));
    }
    function onMove(e) {
      if (!sliderDrag) return;
      const x = e.clientX != null ? e.clientX : e.touches && e.touches[0] ? e.touches[0].clientX : 0;
      sliderDrag.idx = idxFromX(x);
      updateCard(list, sliderDrag.idx);
      e.preventDefault();
    }
    function onUp() {
      if (!sliderDrag) return;
      const idx = sliderDrag.idx;
      sliderDrag = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      commitModel(list, idx);
    }
    track.addEventListener("pointerdown", (e) => {
      sliderDrag = { idx: idxFromX(e.clientX) };
      updateCard(list, sliderDrag.idx);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      e.preventDefault();
    });
    track.addEventListener("keydown", (e) => {
      const i = indexOfSelected(list);
      if (e.key === "ArrowLeft") {
        commitModel(list, Math.max(0, i - 1));
        e.preventDefault();
      } else if (e.key === "ArrowRight") {
        commitModel(list, Math.min(stops - 1, i + 1));
        e.preventDefault();
      }
    });
    cardEls.reset.addEventListener("click", () => commitModel(list, 0));
  }

  function openModelMenu() {
    renderModelPicker();
    els.modelMenu.classList.remove("hidden");
    const r = els.modelBtn.getBoundingClientRect();
    const mh = els.modelMenu.offsetHeight;
    els.modelMenu.style.left = Math.max(8, r.left) + "px";
    els.modelMenu.style.top = Math.max(8, r.top - mh - 8) + "px";
    els.modelBtn.setAttribute("aria-expanded", "true");
  }

  function closeModelMenu() {
    els.modelMenu.classList.add("hidden");
    els.modelBtn.setAttribute("aria-expanded", "false");
  }

  // ===== Accounts & plans =====
  function accountsOn() {
    return Boolean(account.config && account.config.accounts && account.client);
  }

  function signedIn() {
    return Boolean(account.session);
  }

  function canChat() {
    return Boolean(ownerCode) || !accountsOn() || signedIn();
  }

  function limitText(limit) {
    return limit < 0 ? "Unlimited" : String(limit);
  }

  function freeLimit() {
    return account.config && account.config.plans ? account.config.plans.free.limit : 40;
  }

  function outOfPrompts() {
    const u = account.usage;
    return Boolean(!ownerCode && accountsOn() && signedIn() && u && u.limit >= 0 && u.used >= u.limit);
  }

  async function authHeaders() {
    const headers = { "Content-Type": "application/json" };
    if (account.client) {
      try {
        const result = await account.client.auth.getSession();
        account.session = result && result.data ? result.data.session : null;
      } catch (_) { /* keep the last session */ }
      if (account.session && account.session.access_token) {
        headers.Authorization = "Bearer " + account.session.access_token;
      }
    }
    return headers;
  }

  let statusBusy = false;
  async function refreshStatus() {
    if (!accountsOn() || !signedIn() || statusBusy) return;
    statusBusy = true;
    try {
      const res = await fetch(CONFIG.apiUrl, {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ action: "status" })
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data && data.usage) {
        account.usage = data.usage;
        renderAccount();
      }
    } catch (_) { /* try again later */ }
    statusBusy = false;
  }

  async function loadAccounts() {
    try {
      const res = await fetch(CONFIG.apiUrl, { method: "GET" });
      account.config = res.ok ? await res.json() : null;
    } catch (_) {
      account.config = null;
    }

    if (account.config && account.config.accounts) {
      const lib = window.supabase;
      if (lib && typeof lib.createClient === "function") {
        account.client = lib.createClient(account.config.supabaseUrl, account.config.supabaseKey, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
        });
        try {
          const result = await account.client.auth.getSession();
          account.session = result && result.data ? result.data.session : null;
        } catch (_) {
          account.session = null;
        }
        account.client.auth.onAuthStateChange((event, session) => {
          account.session = session || null;
          if (!session) account.usage = null;
          renderAccount();
          // Supabase asks us not to call it again inside this callback, so wait a moment.
          if (session && event === "SIGNED_IN") setTimeout(refreshStatus, 0);
        });
      } else {
        toast("Sign-in couldn't load. Please refresh the page.", "bad");
      }
    }

    renderAccount();
    if (signedIn()) refreshStatus();
  }

  async function signIn(provider) {
    if (!account.client) {
      toast("Sign-in isn't ready yet. Please refresh the page.", "bad");
      return;
    }
    // Keep whatever they typed so it's still there after signing in.
    try { sessionStorage.setItem(CONFIG.draftKey, els.input.value); } catch (_) { /* ignore */ }
    const result = await account.client.auth.signInWithOAuth({
      provider: provider,
      options: { redirectTo: location.origin + location.pathname }
    });
    if (result && result.error) toast("Couldn't start sign-in: " + result.error.message, "bad");
  }

  async function signOut() {
    if (account.client) {
      try { await account.client.auth.signOut(); } catch (_) { /* ignore */ }
    }
    account.session = null;
    account.usage = null;
    renderAccount();
    toast("You're signed out.");
  }

  async function billingRequest(action, plan, button) {
    if (!signedIn()) {
      openModal("signin");
      return;
    }
    const oldHtml = button ? button.innerHTML : "";
    if (button) {
      button.disabled = true;
      button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Opening…';
    }
    try {
      const res = await fetch(CONFIG.apiUrl, {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ action: action, plan: plan })
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data && data.url) {
        location.href = data.url;
        return;
      }
      toast((data && data.error) || "Couldn't open the payment page. Please try again.", "bad");
    } catch (_) {
      toast("Couldn't reach the server. Please try again.", "bad");
    }
    if (button) {
      button.disabled = false;
      button.innerHTML = oldHtml;
    }
  }

  function renderAccount() {
    const on = accountsOn();
    const u = account.usage;
    const free = freeLimit();

    // Top bar pill
    let pill = "";
    let low = false;
    if (ownerCode) pill = "👑 Unlimited";
    else if (on && !signedIn()) pill = '<i class="fa-solid fa-right-to-bracket"></i> Sign in';
    else if (on && u) {
      if (u.limit < 0) pill = '<i class="fa-solid fa-infinity"></i> ' + escapeHtml(u.planName);
      else {
        const left = Math.max(u.limit - u.used, 0);
        low = left <= Math.max(3, Math.round(u.limit * 0.1));
        pill = '<i class="fa-solid fa-bolt"></i> ' + left + " left";
      }
    }
    els.usagePill.innerHTML = pill;
    els.usagePill.classList.toggle("hidden", !pill);
    els.usagePill.classList.toggle("low", low);
    els.usagePill.title = on && !signedIn() && !ownerCode ? "Sign in" : "See plans";

    // Welcome screen
    const showWelcomeSignin = on && !signedIn() && !ownerCode;
    els.welcomeSignin.classList.toggle("hidden", !showWelcomeSignin);
    els.welcomeSigninText.textContent = free + " free prompts every month";
    els.signinSub.textContent = "Get " + free + " free prompts every month.";

    // Sidebar account box
    if (!on) {
      els.accountBox.classList.add("hidden");
      els.accountBox.innerHTML = "";
    } else if (!signedIn()) {
      els.accountBox.classList.remove("hidden");
      els.accountBox.innerHTML =
        '<button type="button" class="btn-primary" data-open="signin"><i class="fa-solid fa-right-to-bracket"></i> Sign in</button>' +
        '<p class="account-hint">' + free + " free prompts every month</p>";
    } else {
      const user = account.session.user || {};
      const email = user.email || "Signed in";
      const plan = u ? u.plan : "free";
      let usageHtml = '<div class="usage-text"><span>Loading your plan…</span></div>';
      if (ownerCode) {
        usageHtml = '<div class="usage-text"><span>👑 Owner: unlimited prompts</span></div>';
      } else if (u) {
        const pct = u.limit < 0 ? 100 : Math.min(100, Math.round((u.used / Math.max(u.limit, 1)) * 100));
        const left = u.limit < 0 ? Infinity : u.limit - u.used;
        usageHtml =
          '<div class="usage-bar' + (left <= 3 ? " low" : "") + '"><span style="width:' + pct + '%"></span></div>' +
          '<div class="usage-text"><span>' + (u.limit < 0 ? "Unlimited prompts" : u.used + " / " + u.limit + " prompts") +
          "</span><span>this month</span></div>";
      }
      const button =
        plan === "free"
          ? '<button type="button" class="btn-primary" data-open="plans"><i class="fa-solid fa-arrow-up"></i> Upgrade</button>'
          : '<button type="button" class="btn-soft" data-open="plans"><i class="fa-regular fa-credit-card"></i> Manage plan</button>';
      els.accountBox.classList.remove("hidden");
      els.accountBox.innerHTML =
        '<div class="account-row"><div class="account-initial">' + escapeHtml(email.charAt(0).toUpperCase()) + "</div>" +
        '<div class="account-email">' + escapeHtml(email) +
        '<small><span class="plan-tag ' + escapeHtml(plan) + '">' + escapeHtml(u ? u.planName : "Free") + "</span> plan</small></div>" +
        '<button type="button" class="icon-btn" data-action="signout" title="Sign out" aria-label="Sign out"><i class="fa-solid fa-right-from-bracket"></i></button></div>' +
        usageHtml + (ownerCode ? "" : button);
    }

    renderModelPicker();
    if (!els.plansModal.classList.contains("hidden")) renderPlans();
  }

  function renderPlans() {
    const plans = account.config && account.config.plans;
    const billing = Boolean(account.config && account.config.billing);
    const current = signedIn() ? (account.usage ? account.usage.plan : "free") : "";
    els.ownerNote.classList.toggle("hidden", !ownerCode);
    if (!plans) {
      els.plansGrid.innerHTML = '<p class="account-hint">Plans aren\'t available right now.</p>';
      els.plansFoot.innerHTML = "";
      return;
    }

    const cards = [
      { id: "free", features: [limitText(plans.free.limit) + " prompts a month", "Speedy mode", "Chats saved on your device"] },
      { id: "basic", features: [limitText(plans.basic.limit) + " prompts a month", "Speedy mode", "Cancel anytime"] },
      { id: "pro", badge: "Popular", features: [limitText(plans.pro.limit) + " prompts a month", "Unlocks Maple 5.2 mode", "Cancel anytime"] },
      { id: "ultra", badge: "Best AI", features: [limitText(plans.ultra.limit) + " prompts a month", "Unlocks every mode incl. Ultra", "Cancel anytime"] }
    ];

    els.plansGrid.innerHTML = cards
      .map((card) => {
        const plan = plans[card.id];
        const isCurrent = current === card.id;
        let button;
        if (isCurrent) {
          button = '<button type="button" class="btn-soft" disabled>Your current plan</button>';
        } else if (card.id === "free") {
          button = current && current !== "free"
            ? '<button type="button" class="btn-soft" data-action="portal">Manage or cancel</button>'
            : '<button type="button" class="btn-soft" data-open="signin">Start free</button>';
        } else if (!plan.purchasable) {
          button = '<button type="button" class="btn-soft" disabled>Coming soon</button>';
        } else {
          const verb = current && current !== "free" ? "Switch to " : "Get ";
          button =
            '<button type="button" class="' + (card.id === "pro" ? "btn-primary" : "btn-soft") +
            '" data-action="checkout" data-plan="' + card.id + '">' + verb + escapeHtml(plan.name) + "</button>";
        }
        return (
          '<div class="plan-card' + (card.badge ? " featured" : "") + (isCurrent ? " current" : "") + '">' +
          (card.badge ? '<span class="plan-badge">' + card.badge + "</span>" : "") +
          '<div class="plan-name">' + escapeHtml(plan.name) + "</div>" +
          '<div class="plan-price">' + escapeHtml(plan.price) + (card.id === "free" ? "" : " <small>/ month</small>") + "</div>" +
          "<ul>" + card.features.map((f) => '<li><i class="fa-solid fa-check"></i><span>' + escapeHtml(f) + "</span></li>").join("") + "</ul>" +
          button + "</div>"
        );
      })
      .join("");

    els.plansFoot.innerHTML = current && current !== "free" && billing
      ? '<button type="button" data-action="portal">Manage billing or cancel</button>'
      : "Payments are handled safely by Stripe.";
  }

  function openModal(name) {
    if (name === "signin" && signedIn()) name = "plans";
    const modal = name === "plans" ? els.plansModal : els.signinModal;
    if (name === "plans") renderPlans();
    if (name === "signin") {
      const providers = (account.config && account.config.providers) || [];
      modal.querySelectorAll("[data-provider]").forEach((btn) => {
        btn.classList.toggle("hidden", providers.indexOf(btn.getAttribute("data-provider")) === -1);
      });
    }
    closeModals();
    closeSidebar();
    modal.classList.remove("hidden");
  }

  function closeModals() {
    els.signinModal.classList.add("hidden");
    els.plansModal.classList.add("hidden");
    els.settingsModal.classList.add("hidden");
    if (els.ownerModal) els.ownerModal.classList.add("hidden");
  }

  // The "everything you can do" screen for the owner.
  function openOwnerGuide() {
    if (!els.ownerModal) return;
    if (els.ownerGuideSearch) {
      const hasSearch = Boolean(account.config && account.config.webSearch);
      els.ownerGuideSearch.classList.toggle("hidden", !hasSearch);
    }
    if (els.ownerGuideRead) {
      const hasRead = Boolean(account.config && account.config.readUrl);
      els.ownerGuideRead.classList.toggle("hidden", !hasRead);
    }
    closeModals();
    closeSidebar();
    els.ownerModal.classList.remove("hidden");
  }

  // Coming back from Stripe or a sign-in page
  function handleReturnFromCheckout() {
    const params = new URLSearchParams(location.search);
    const result = params.get("checkout");
    if (!result) return;
    params.delete("checkout");
    const rest = params.toString();
    history.replaceState(null, "", location.pathname + (rest ? "?" + rest : "") + location.hash);
    if (result === "success") {
      toast("🎉 Thanks! Your plan will be ready in a few seconds.", "good");
      let tries = 0;
      const timer = setInterval(() => {
        tries++;
        refreshStatus();
        if (tries >= 6 || (account.usage && account.usage.plan !== "free")) clearInterval(timer);
      }, 2500);
    } else {
      toast("Checkout canceled. No money was taken.");
    }
  }

  function restoreDraft() {
    try {
      const draft = sessionStorage.getItem(CONFIG.draftKey);
      if (draft) {
        els.input.value = draft;
        autoGrow();
        updateSendState();
      }
      sessionStorage.removeItem(CONFIG.draftKey);
    } catch (_) { /* ignore */ }
  }

  // "/voice NAME" changes the spoken voice; "/voice list" shows what's available.
  function handleVoiceCommand(text) {
    const arg = text.replace(/^\/voice\b/i, "").trim();
    els.input.value = "";
    autoGrow();
    updateSendState();
    // When the realistic neural voice is on, /voice switches between the ElevenLabs voices.
    if (neuralTTS()) {
      const names = Object.keys(ELEVEN_VOICES);
      if (!arg || /^list$/i.test(arg)) { toast("Realistic voices: " + names.join(", ") + ". Type /voice NAME to switch."); return; }
      const key = names.find((k) => k.indexOf(arg.toLowerCase()) >= 0);
      if (!key) { toast('No realistic voice called "' + arg + '". Type /voice list to see them.', "bad"); return; }
      settings.elevenVoice = ELEVEN_VOICES[key];
      saveSettings();
      toast("Voice set to " + key.charAt(0).toUpperCase() + key.slice(1) + ".", "good");
      return;
    }
    if (!ttsSupported) { toast("Voice isn't supported in this browser.", "bad"); return; }
    let list = (voice.voices && voice.voices.length ? voice.voices : (window.speechSynthesis.getVoices() || []));
    if (!list.length) { toast("No voices loaded yet \u2014 open the voice call once, then try again."); return; }
    if (!arg || /^list$/i.test(arg)) {
      toast("Voices on this device: " + list.slice(0, 12).map((v) => v.name).join(", "));
      return;
    }
    const match = list.find((v) => v.name.toLowerCase().indexOf(arg.toLowerCase()) >= 0);
    if (!match) { toast('No voice matching "' + arg + '" here. Type /voice list to see options.', "bad"); return; }
    voice.voiceName = match.name;
    voice.lang = match.lang || voice.lang;
    settings.voiceName = match.name;
    saveSettings();
    toast("Voice set to " + match.name + ".", "good");
  }

  // ===== Sending messages =====
  function send(rawText) {
    const text = String(rawText || "").trim();
    if (/^\/owner\b/i.test(text)) {
      handleOwnerCommand(text);
      return;
    }
    if (/^\/voice\b/i.test(text)) {
      handleVoiceCommand(text);
      return;
    }
    if (busy) return;
    const imgs = pendingImages.slice();
    const files = pendingFiles.slice();
    if (!text && !imgs.length && !files.length) return;

    if (!canChat()) {
      openModal("signin");
      return;
    }
    if (outOfPrompts()) {
      openModal("plans");
      toast("You've used all your prompts for this month.", "bad");
      return;
    }

    if (!current) {
      current = { id: uid(), title: makeTitle(text || (imgs.length ? "Image" : (files[0] && files[0].name) || "File")), created: Date.now(), updated: Date.now(), messages: [] };
      chats.unshift(current);
    }
    const msg = { role: "user", content: text, time: Date.now() };
    if (imgs.length) msg.images = imgs;
    if (files.length) msg.files = files;
    current.messages.push(msg);
    current.updated = Date.now();
    pendingImages = [];
    pendingFiles = [];
    renderImgPreviews();
    saveChats();
    renderChatList();

    els.welcome.classList.add("hidden");
    clearErrors();
    els.messages.appendChild(userEl(msg));
    els.input.value = "";
    autoGrow();
    updateSendState();
    requestReply();
  }

  function friendlyError(err) {
    if (err && err.isChatError) {
      if (err.status === 404) {
        return "I couldn't find the chat server (/api/chat). Primal AI needs to be deployed on Vercel for replies to work.";
      }
      if (err.message) return err.message;
      if (err.status === 429) return "Primal AI is getting a lot of questions right now. Please wait a few seconds and try again.";
      if (err.status >= 500) return "Something went wrong on the server. Please try again in a moment.";
      return "Something went wrong. Please try again.";
    }
    if (location.protocol === "file:") {
      return "Replies only work when the site runs on Vercel. Open your Vercel link instead of the file on your computer.";
    }
    if (navigator.onLine === false) return "You seem to be offline. Check your internet connection and try again.";
    return "I couldn't connect to the server. Please check your connection and try again.";
  }

  async function requestReply() {
    if (busy || !current) return;
    const chat = current;
    busy = true;
    pendingChat = chat;
    updateSendState();
    showTyping();

    let errorText = null;
    let errorKind = "retry";
    try {
      const history = chat.messages
        .filter(
          (m) =>
            (m.role === "user" || m.role === "assistant") &&
            typeof m.content === "string" &&
            (m.content.trim() || (m.images && m.images.length) || (m.files && m.files.length))
        )
        .slice(-CONFIG.maxHistory)
        .map((m) => {
          let content = m.content;
          if (m.files && m.files.length) {
            const blocks = m.files
              .filter((f) => f && f.text)
              .map((f) => "File: " + f.name + "\n```\n" + f.text + "\n```")
              .join("\n\n");
            if (blocks) content = (content ? content + "\n\n" : "") + blocks;
          }
          return (m.images && m.images.length) ? { role: m.role, content: content, images: m.images } : { role: m.role, content: content };
        });

      const res = await fetch(CONFIG.apiUrl, {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify(
          ownerCode
            ? { messages: history, model: selectedModel, ownerCode: ownerCode }
            : { messages: history, model: selectedModel }
        )
      });

      let data = null;
      try { data = await res.json(); } catch (_) { data = null; }

      if (data && data.usage) {
        account.usage = data.usage;
        renderAccount();
      }
      if (data && Array.isArray(data.actions) && data.actions.length) applyActions(data.actions);

      if (!res.ok || !data || typeof data.reply !== "string" || !data.reply.trim()) {
        const error = new Error((data && data.error) || "");
        error.isChatError = true;
        error.status = res.ok ? 502 : res.status;
        if (data && data.needSignIn) error.kind = "signin";
        if (data && (data.limitReached || data.upgrade)) error.kind = "plans";
        throw error;
      }

      if (ownerCode && data.owner === false) {
        setOwner("");
        toast("Your owner code no longer works, so owner mode is off.", "bad");
      }

      const message = { role: "assistant", content: data.reply, time: Date.now(), feedback: null };
      chat.messages.push(message);
      chat.updated = Date.now();
      saveChats();
      renderChatList();

      if (current === chat) {
        removeTyping();
        const el = aiEl(message, chat.messages.length - 1);
        els.messages.appendChild(el);
        scrollToReply(el);
      }
      if (voice.on && current === chat) speakReply(message.content);
    } catch (err) {
      errorText = friendlyError(err);
      if (err && err.kind) errorKind = err.kind;
    } finally {
      busy = false;
      pendingChat = null;
      removeTyping();
      if (errorText && current === chat) showError(errorText, errorKind);
      if (voice.on && errorText) { setCallStatus("Sorry, let's try again"); startListening(); }
      updateSendState();
      if (errorKind === "signin") openModal("signin");
      if (errorKind === "plans") openModal("plans");
    }
  }

  // ===== Clicks inside messages (copy, thumbs, retry, copy code) =====
  function flash(button, iconHtml, labelEl, labelText, cls) {
    const icon = button.querySelector("i");
    const oldIcon = icon ? icon.className : "";
    const oldLabel = labelEl ? labelEl.textContent : "";
    if (icon) icon.className = iconHtml;
    if (labelEl) labelEl.textContent = labelText;
    button.classList.add(cls);
    clearTimeout(button._flashTimer);
    button._flashTimer = setTimeout(() => {
      if (icon) icon.className = oldIcon;
      if (labelEl) labelEl.textContent = oldLabel;
      button.classList.remove(cls);
    }, 1600);
  }

  els.messages.addEventListener("click", async (event) => {
    const codeBtn = event.target.closest(".copy-code");
    if (codeBtn) {
      const code = codeBtn.closest(".code-block").querySelector("pre code").textContent;
      const ok = await copyText(code);
      flash(codeBtn, ok ? "fa-solid fa-check" : "fa-solid fa-xmark", codeBtn.querySelector("span"), ok ? "Copied!" : "Failed", "copied");
      return;
    }

    const retry = event.target.closest(".retry-btn");
    if (retry && !retry.hasAttribute("data-open")) {
      if (busy) return;
      retry.closest(".msg").remove();
      requestReply();
      return;
    }

    const act = event.target.closest(".act");
    if (!act || !current) return;
    const row = act.closest(".msg.ai");
    const message = current.messages[Number(row.dataset.index)];
    if (!message) return;

    const action = act.dataset.action;
    if (action === "copy") {
      const ok = await copyText(message.content);
      flash(act, ok ? "fa-solid fa-check" : "fa-solid fa-xmark", act.querySelector(".label"), ok ? "Copied" : "Failed", "copied");
      return;
    }

    if (action === "up" || action === "down") {
      message.feedback = message.feedback === action ? null : action;
      saveChats();
      ["up", "down"].forEach((kind) => {
        const btn = row.querySelector('.act[data-action="' + kind + '"]');
        const on = message.feedback === kind;
        btn.classList.toggle("active", on);
        btn.setAttribute("aria-pressed", on ? "true" : "false");
        btn.querySelector("i").className = "fa-" + (on ? "solid" : "regular") + " fa-thumbs-" + kind;
      });
    }
  });

  // ===== Sidebar (slides in on phones) =====
  function openSidebar() {
    els.sidebar.classList.add("open");
    els.overlay.classList.add("show");
  }

  function closeSidebar() {
    els.sidebar.classList.remove("open");
    els.overlay.classList.remove("show");
  }

  // ===== Events =====
  document.addEventListener("click", (event) => {
    if (!event.target.closest("#modelMenu") && !event.target.closest("#modelBtn")) closeModelMenu();
    const opener = event.target.closest("[data-open]");
    if (opener) {
      openModal(opener.getAttribute("data-open"));
      return;
    }
    const provider = event.target.closest("[data-provider]");
    if (provider) {
      signIn(provider.getAttribute("data-provider"));
      return;
    }
    if (event.target.closest("[data-close]") || event.target.classList.contains("modal-backdrop")) {
      closeModals();
      return;
    }
    const action = event.target.closest("[data-action]");
    if (!action || action.closest(".actions")) return;
    const name = action.getAttribute("data-action");
    if (name === "signout") signOut();
    if (name === "checkout") billingRequest("checkout", action.getAttribute("data-plan"), action);
    if (name === "portal") billingRequest("portal", null, action);
  });

  els.settingsBtn.addEventListener("click", openSettings);
  if (els.ownerBadge) els.ownerBadge.addEventListener("click", () => { if (ownerCode) openOwnerGuide(); });
  if (els.ownerGuideBtn) els.ownerGuideBtn.addEventListener("click", () => { if (ownerCode) openOwnerGuide(); });
  els.settingsModal.addEventListener("click", (event) => {
    const t = event.target.closest("[data-theme]");
    if (t) { settings.theme = t.getAttribute("data-theme"); applySettings(); saveSettings(); renderSettings(); return; }
    const a = event.target.closest("[data-accent]");
    if (a) { settings.accent = a.getAttribute("data-accent"); applySettings(); saveSettings(); renderSettings(); return; }
    const sz = event.target.closest("[data-size]");
    if (sz) { settings.textSize = sz.getAttribute("data-size"); applySettings(); saveSettings(); renderSettings(); return; }
    const fo = event.target.closest("[data-font]");
    if (fo) { settings.font = fo.getAttribute("data-font"); applySettings(); saveSettings(); renderSettings(); return; }
  });
  els.naturalVoice.addEventListener("change", () => { settings.naturalVoice = els.naturalVoice.checked; saveSettings(); loadVoiceList(); });
  els.voiceRate.addEventListener("change", () => { settings.voiceRate = Number(els.voiceRate.value) || 1; saveSettings(); });
  els.clearChats.addEventListener("click", () => {
    if (!window.confirm("Delete ALL chats on this device? This can't be undone.")) return;
    chats = [];
    current = null;
    saveChats();
    renderChatList();
    renderMessages();
    closeModals();
    toast("All chats cleared.");
  });
  els.voiceBtn.addEventListener("click", startCall);
  els.callHangup.addEventListener("click", hangUp);
  els.callMic.addEventListener("click", () => {
    voice.muted = !voice.muted;
    if (voice.muted) {
      stopListening();
      stopSpeaking();
      voice.speaking = false;
      setCallMic(false);
      setCallAvatar("");
      setCallStatus("Mic off \u2014 tap to talk");
    } else {
      setCallStatus("Listening\u2026");
      startListening();
    }
  });
  els.callLang.addEventListener("change", () => {
    voice.lang = els.callLang.value;
    populateVoiceSelect();
    if (voice.listening) { stopListening(); }
  });
  els.callVoice.addEventListener("change", () => { voice.voiceName = els.callVoice.value; settings.voiceName = voice.voiceName; saveSettings(); });
  if (ttsSupported && typeof window.speechSynthesis.addEventListener === "function") {
    window.speechSynthesis.addEventListener("voiceschanged", loadVoiceList);
  } else if (ttsSupported) {
    window.speechSynthesis.onvoiceschanged = loadVoiceList;
  }

  els.attachBtn.addEventListener("click", () => els.fileInput.click());
  els.fileInput.addEventListener("change", (event) => {
    addFiles(event.target.files);
    event.target.value = "";
  });
  els.imgPreviews.addEventListener("click", (event) => {
    const rmf = event.target.closest("[data-rmf]");
    if (rmf) {
      pendingFiles.splice(Number(rmf.getAttribute("data-rmf")), 1);
      renderImgPreviews(); updateSendState(); return;
    }
    const rm = event.target.closest("[data-rm]");
    if (!rm) return;
    pendingImages.splice(Number(rm.getAttribute("data-rm")), 1);
    renderImgPreviews();
    updateSendState();
  });
  els.input.addEventListener("paste", (event) => {
    const items = event.clipboardData && event.clipboardData.items;
    if (!items) return;
    const files = [];
    for (const it of items) if (it.kind === "file") { const f = it.getAsFile(); if (f) files.push(f); }
    if (files.length) {
      event.preventDefault();
      addFiles(files);
    }
  });

  // Drag and drop photos or files anywhere over the app.
  (function setupDragDrop() {
    const main = document.querySelector(".main");
    if (!main) return;
    let depth = 0;
    const hasFiles = (e) => e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") >= 0;
    window.addEventListener("dragenter", (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; main.classList.add("dragging"); });
    window.addEventListener("dragover", (e) => { if (!hasFiles(e)) return; e.preventDefault(); try { e.dataTransfer.dropEffect = "copy"; } catch (_) {} });
    window.addEventListener("dragleave", (e) => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (depth === 0) main.classList.remove("dragging"); });
    window.addEventListener("drop", (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); depth = 0; main.classList.remove("dragging");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
    });
  })();

  els.modelBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    if (els.modelMenu.classList.contains("hidden")) openModelMenu();
    else closeModelMenu();
  });
  els.chat.addEventListener("scroll", closeModelMenu);
  window.addEventListener("resize", closeModelMenu);

  els.usagePill.addEventListener("click", () => {
    openModal(accountsOn() && !signedIn() && !ownerCode ? "signin" : "plans");
  });

  els.menuBtn.addEventListener("click", openSidebar);
  els.closeSidebar.addEventListener("click", closeSidebar);
  els.overlay.addEventListener("click", closeSidebar);
  els.newChatBtn.addEventListener("click", newChat);
  els.topNewChat.addEventListener("click", newChat);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeSidebar();
      closeModals();
      closeModelMenu();
      if (!els.callOverlay.classList.contains("hidden")) hangUp();
    }
  });

  document.querySelectorAll(".suggestion").forEach((card) => {
    card.addEventListener("click", () => send(card.getAttribute("data-prompt")));
  });

  els.form.addEventListener("submit", (event) => {
    event.preventDefault();
    send(els.input.value);
  });

  els.input.addEventListener("input", () => {
    autoGrow();
    updateSendState();
  });

  // Enter sends on desktop; Shift+Enter makes a new line. On phones, Enter is a new line.
  els.input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing && !isTouch) {
      event.preventDefault();
      if (!els.sendBtn.disabled) send(els.input.value);
    }
  });

  // ===== Start =====
  function init() {
    applySettings();
    fillStaticAvatars();
    setOwner(ownerCode);
    voice.lang = pickDefaultLang();
    voice.voiceName = settings.voiceName || "";
    loadVoiceList();
    restoreDraft();
    loadAccounts().then(handleReturnFromCheckout);
    let savedId = "";
    try { savedId = localStorage.getItem(CONFIG.currentKey) || ""; } catch (_) { savedId = ""; }
    current = chats.find((c) => c.id === savedId) || null;
    renderChatList();
    renderMessages();
    updateSendState();
    if (!isTouch) els.input.focus();
  }

  init();
})();
