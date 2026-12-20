const NahaShared = (() => {
  const repository = "a4623671/cruise-votes";
  const files = ["plan", "votes", "comments"];
  const api = file => `https://api.github.com/repos/${repository}/contents/${file}.json`;
  const raw = file => `https://raw.githubusercontent.com/${repository}/main/${file}.json`;
  const encode = text => String(text ?? "").replace(/[&<>"']/g, char =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]
  );
  const plain = text => String(text ?? "").replace(/&(?:lt|gt|amp|quot|#39);/g, entity =>
    ({ "&lt;": "<", "&gt;": ">", "&amp;": "&", "&quot;": '"', "&#39;": "'" })[entity]
  );
  const list = (value, id) => Array.isArray(value?.[id]) ? value[id] : [];
  const cardOf = id => OKINAWA_CARDS.find(card => card.id === id);

  function validate(file, data) {
    return data && typeof data === "object" && !Array.isArray(data) &&
      (file !== "plan" || NahaPlan.dayOf(data));
  }

  async function readPublic(file) {
    const response = await fetch(raw(file) + "?t=" + Date.now(), { cache: "no-store", signal: AbortSignal.timeout(6500) });
    if (!response.ok) throw new Error("共用資料暫時讀不到");
    const value = await response.json();
    if (!validate(file, value)) throw new Error("共用資料缺少那霸行程或格式不符");
    // 斷線時 sw.js 給的是手機裡存下的資料，記下存的時間
    const cached = Number(response.headers.get("x-okc-cached")) || 0;
    if (cached) Object.defineProperty(value, "okcCached", { value: cached });
    return value;
  }

  function withChanges(file, shared, actions) {
    let value = shared;
    if (file === "plan") {
      const base = NahaPlan.revision(shared);
      for (const action of actions) {
        const card = cardOf(action.card);
        const alreadyAdded = NahaPlan.rows(NahaPlan.dayOf(value)).some(({ stop }) => stop.id === card?.id);
        if (alreadyAdded) continue;
        if (action.base !== base) {
          const error = new Error("共用排程已更新，請重新估算再排入");
          error.plan = shared;
          throw error;
        }
        value = NahaPlan.insert(value, card, action.slot, action.duration, action.name);
      }
      return value;
    }
    for (const action of actions) {
      const current = list(value, action.card);
      if (file === "votes") {
        const names = new Set(current);
        if (names.has(action.name) === action.selected) continue;
        if (action.selected) names.add(action.name);
        else names.delete(action.name);
        value = { ...value, [action.card]: [...names] };
        if (!names.size) delete value[action.card];
      } else if (!current.some(comment => comment?.id === action.token)) {
        value = { ...value, [action.card]: [...current, {
          id: action.token, n: encode(action.name), t: encode(action.text), ts: action.ts,
        }] };
      }
    }
    return value;
  }

  async function writeChanges(file, actions) {
    const url = api(file);
    const read = await TripData.read(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!read.ok && (read.status !== 404 || file === "plan")) throw new Error("讀不到共用版本，請更新後重試");
    const version = read.ok ? await read.json() : null;
    if (version && (!version.sha || typeof version.content !== "string")) throw new Error("版本資料缺少更新資訊");
    const original = version
      ? JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(version.content.replace(/\s/g, "")), char => char.charCodeAt(0))))
      : {};
    if (!validate(file, original)) throw new Error("共用資料格式不符");
    const next = withChanges(file, original, actions);
    if (next === original) return next;
    if (file === "plan") next.updated = new Date().toISOString();
    const bytes = new TextEncoder().encode(JSON.stringify(next));
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    const response = await TripData.write(url, {
      body: JSON.stringify({ sha: version?.sha, message: `naha: ${file} update`, content: btoa(binary) }),
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 409 || response.status === 422) {
      const error = new Error(file === "plan" ? "共用排程已更新，請重新估算再排入" : "資料剛更新，請再試一次");
      if (file === "plan") {
        try { error.plan = await readPublic("plan"); } catch {}
      }
      throw error;
    }
    if (!response.ok) throw new Error("共用同步未完成，請檢查通行碼或連線");
    return next;
  }

  async function writeDiscussion(file, actions, client) {
    // Reuse the discussion page's existing write path without reading its credentials.
    const read = file === "votes" ? client.ghGet : client.chGet;
    const write = file === "votes" ? client.ghPut : client.chPut;
    for (let attempt = 0; attempt < 3; attempt++) {
      const original = await read.call(client);
      const revision = file === "votes" ? client.GH_SHA : client.CMT_SHA;
      if (!revision || !validate(file, original)) throw new Error("共用資料讀取失敗");
      const next = withChanges(file, original, actions);
      if (next === original) return original;
      try { return await write.call(client, next, revision); }
      catch (error) { if (error.message !== "conflict" || attempt === 2) throw error; }
    }
  }

  return { files, encode, plain, list, cardOf, readPublic, withChanges, writeChanges, writeDiscussion };
})();

document.addEventListener("DOMContentLoaded", () => {
  const { encode: e, plain, list, cardOf, files } = NahaShared;
  const $ = id => document.getElementById(id);
  const nameKey = "discuss_name_v1";
  const recentNamesKey = "discuss_names_v1";
  const lastPortKey = "okinawa-last-port-v1";
  const changesKey = "okinawa-naha-pending-v1";
  const cacheKey = "okinawa-naha-public-v1";
  const boughtKey = "okinawa-naha-bought-v1";
  const shoppingKey = identity => "okinawa-shopping-v1:" + identity;
  const slotLabels = { morning: "上午", afternoon: "下午", evening: "晚上" };
  const panels = ["itinerary", "schedule", "discussion", "shopping", "ranks"];
  const scheduleFrame = $("schedule-frame");
  const portLinks = document.querySelectorAll("[data-port]");
  const viewLinks = document.querySelectorAll(".views [data-view]");
  const params = new URLSearchParams(location.search);
  const market = params.get("area") === "shopping" || location.hash === "#shopping";
  const groupNames = { all: "全部", ...NahaCatalog.categories, ...(market && { beauty: "藥妝", supplements: "保健品", cosmetics: "美妝", gift: "伴手禮", liquor: "酒類", conbini: "超商", smallGoods: "小物" }) };
  document.body.classList.toggle("market", market);
  document.body.classList.toggle("shopping-embedded", market && params.get("embed") === "1");
  document.querySelector(".market-nav").hidden = !market;
  if (market) {
    document.title = "我的採買｜沖繩郵輪";
    const videoFilter = $("catalog-yt");
    videoFilter.textContent = "有影片";
    document.querySelector(".catalog-quick").hidden = true;
    document.querySelector(".catalog-options").append(videoFilter);
    $("catalog-ranks").hidden = false;
    $("catalog-products-title").textContent = "商品類別";
    $("catalog-products").setAttribute("aria-label", "商品類別");
  }
  const fullSchedule = new URLSearchParams(location.search).get("full") === "1";
  const canSend = action => action.file === "plan" ? TripData.canWrite() : action.publish === true;
  const portFromAddress = () => {
    const requested = new URLSearchParams(location.search).get("port") || (!market && readStorage(lastPortKey, "naha"));
    return OKINAWA_PORTS.find(item => item.id === requested) || OKINAWA_PORTS.find(item => item.id === "naha");
  };
  let port = portFromAddress();
  const dateFormat = new Intl.DateTimeFormat("zh-TW", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Tokyo" });
  const timeFormat = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Tokyo" });

  function readStorage(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  }
  function writeStorage(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  }
  function readName() {
    try { return localStorage.getItem(nameKey) || ""; } catch { return ""; }
  }
  const validName = text => text && text.length <= 12 && !/[<>\x00-\x1f\x7f]/.test(text);
  let confirmVoteId = "";
  let name = readName();
  if (!validName(name)) name = "";
  let shared = readStorage(cacheKey, {});
  let pending = readStorage(changesKey, []);
  const legacyBought = readStorage(boughtKey, {});
  const shoppingProfiles = new Map();
  // 雲端採買：shopping.json = { lists: { 名字: 個人清單 } }。名單大家共用；清單只載回同名字的手機。
  const shopApi = "https://api.github.com/repos/a4623671/cruise-votes/contents/shopping.json";
  let cloudNames = readStorage("okinawa-shopping-names-v1", []);
  let shopPushTimer = 0;
  const fromB64 = text => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.replace(/\s/g, "")), c => c.charCodeAt(0))));
  function toB64(value) {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    let bin = "";
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(bin);
  }
  async function readCloudShop() {
    const r = await TripData.read(shopApi, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (r.status === 404) return { data: { lists: {} } };
    if (!r.ok) throw new Error("cloud shopping read failed");
    const v = await r.json();
    const data = fromB64(v.content);
    if (!data.lists || typeof data.lists !== "object" || Array.isArray(data.lists)) data.lists = {};
    return { data, sha: v.sha };
  }
  function mergeProfiles(a, b) {
    const out = { ...b, ...a };
    for (const k of Object.keys(out)) {
      if (a?.[k] && b?.[k] && typeof a[k] === "object" && typeof b[k] === "object" && !Array.isArray(a[k])) out[k] = { ...b[k], ...a[k] };
    }
    out.importedVotes = Boolean(a?.importedVotes || b?.importedVotes);
    return out;
  }
  function rememberCloudNames(data) {
    cloudNames = Object.keys(data.lists).filter(validName);
    writeStorage("okinawa-shopping-names-v1", cloudNames);
  }
  function adoptCloudProfile(who, remote) {
    writeStorage(shoppingKey(who), remote);
    shoppingProfiles.set(who, remote);
    if (who === name) { renderShopping(); paintShoppingButtons(); }
  }
  // 比對雲端與本機：較新的那份為準；舊版（沒有 updated）第一次上傳時兩邊合併，不丟資料。
  async function syncCloudShop(who = name) {
    if (!who) return;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data, sha } = await readCloudShop();
      rememberCloudNames(data);
      const local = readStorage(shoppingKey(who), null);
      const remote = data.lists[who];
      let next;
      if (remote && local?.updated && remote.updated >= local.updated) { if (remote.updated > local.updated) adoptCloudProfile(who, remote); return; }
      if (remote && !local) { adoptCloudProfile(who, remote); return; }
      if (remote && !local.updated) next = { ...mergeProfiles(local, remote), updated: Date.now() };
      else next = { ...(local || { items: {}, importedVotes: false }), updated: local?.updated || Date.now() };
      data.lists[who] = next;
      const r = await TripData.write(shopApi, { body: JSON.stringify({ sha, message: "shopping update", content: toB64(data) }), signal: AbortSignal.timeout(10000) });
      if (r.ok) { rememberCloudNames(data); if (next !== local) adoptCloudProfile(who, next); return; }
      if (r.status !== 409 && r.status !== 422) throw new Error("cloud shopping write failed");
    }
  }
  function queueCloudShop() {
    clearTimeout(shopPushTimer);
    const who = name;
    shopPushTimer = setTimeout(() => void syncCloudShop(who).catch(() => {}), 1500);
  }
  let displayStatus = "正在讀取共用資料";
  let syncError = "";
  let loading = false;
  let syncing = false;
  let nameAction;
  let choice;
  let discussion;
  let catalog = [];
  let portCatalog = [];
  let catalogIndex = new Map();
  let rankedIds = new Map();
  let refreshRanks;
  let catalogState = "idle";
  let catalogGroup = "all";
  let typeChoice = "";
  let catalogPage = 0;
  const catalogPageSize = 8;
  if (!Array.isArray(pending)) pending = [];
  const newToken = () => globalThis.crypto?.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2);
  const validCard = id => typeof id === "string" && Boolean(cardOf(id) || catalogIndex.has(NahaCatalog.primaryId(id)) || /^(?:s-naha#\d+|x-naha-[\w-]+)$/.test(id));
  const cleanTitle = text => String(text || "").replace(/\s*✅\s*$/, "");
  const external = (url, label) => `<a class="text-link" href="${e(url)}" target="_blank" rel="noopener">${e(label)} ↗</a>`;
  const videoURL = ({ id, start }) => `https://www.youtube.com/watch?v=${id}${start ? "&t=" + start + "s" : ""}`;
  const google = label => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(label);
  const announce = message => { $("notice").textContent = message; };
  const matchesStop = (card, stop) => card.id === stop.id ||
    Boolean(card.planTitle && cleanTitle(stop.t).startsWith(card.planTitle));

  function routeURL(id, view) {
    const url = new URL(location.href);
    if (!market) url.searchParams.set("port", id);
    if (market) { url.searchParams.set("area", "shopping"); url.searchParams.delete("port"); }
    url.hash = view;
    return url.href;
  }

  function showView(view, scroll = true) {
    if (market && !["discussion", "ranks", "shopping"].includes(view)) view = "shopping";
    if (!market && view === "ranks") view = "discussion";
    if (view === "guide" || (!market && view === "itinerary")) view = "discussion";
    view = panels.includes(view) ? view : "discussion";
    const finalLink = $("final-link");
    if (finalLink) finalLink.href = "itinerary.html?day=" + port.date;
    const page = $("port-page");
    const previous = page.dataset.view;
    page.dataset.view = view;
    document.body.classList.toggle("schedule-full", fullSchedule && view === "schedule");
    for (const pane of panels) $(pane).hidden = pane !== view;
    for (const link of viewLinks) {
      if (link.dataset.view === view) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    for (const link of portLinks) link.href = routeURL(link.dataset.port, view);
    if (view === "schedule" && !scheduleFrame.hasAttribute("src")) scheduleFrame.src = scheduleFrame.dataset.src;
    if (view === "discussion" || view === "shopping" || view === "ranks") void loadCatalog();
    if (view === "discussion") renderCatalog();
    if (previous === "schedule" && previous !== view) {
      if (scheduleFrame.contentDocument?.URL === scheduleFrame.src) scheduleFrame.contentWindow.closePlanMap?.();
      const latestName = readName();
      if (latestName !== name) {
        name = validName(latestName) ? latestName : "";
        render();
      }
      void loadShared();
    }
    if (scroll) {
      const url = routeURL(port.id, view);
      if (url !== location.href) history.pushState(null, "", url);
      window.scrollTo(0, 0);
    }
  }

  function alignSchedule() {
    const page = scheduleFrame.contentDocument;
    if (!page || page.URL !== scheduleFrame.src) return;
    const board = scheduleFrame.contentWindow;
    if (board.curDay === port.date || typeof board.curDay !== "string") return;
    if (board.PLAN && page.querySelector("#days button")) {
      board.MSUB = null;
      board.pickDay(port.date);
    }
    else {
      board.curDay = port.date;
      if (board.MAPBYK !== "all") board.MAPBYK = port.date;
    }
  }

  function updatePortHeader() {
    $("port-date").dateTime = port.date;
    $("port-date").textContent = port.dateLabel;
    $("itinerary-heading").textContent = port.name + "行程";
    $("port-pier").href = google(port.coordinates);
    $("port-pier").textContent = port.pier + "・碼頭地圖 ↗";
    $("depart-time").textContent = port.depart;
    $("schedule-heading").textContent = port.name + "排程";
    const fullLink = $("schedule-full");
    const scheduleURL = new URL(routeURL(port.id, "schedule"));
    if (fullSchedule) scheduleURL.searchParams.delete("full");
    else scheduleURL.searchParams.set("full", "1");
    fullLink.href = scheduleURL.href;
    fullLink.target = fullSchedule ? "_self" : "_blank";
    fullLink.textContent = fullSchedule ? "回整合頁" : "全螢幕排程 ↗";
    $("discussion-heading").textContent = market ? "找商品" : port.name + "完整項目";
    $("final-link").href = `final.html?day=${port.date}`;
    for (const link of portLinks) {
      if (link.dataset.port === port.id) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  }

  function selectPort(next) {
    if (!next || next === port) return;
    port = next;
    if (!market) writeStorage(lastPortKey, next.id);
    updatePortHeader();
    catalogPage = 0;
    updatePortCatalog();
    render();
    if (!$("discussion").hidden) renderCatalog();
    alignSchedule();
  }

  function pendingVote(card, includeDrafts) {
    return pending.find(action => action.file === "votes" && action.card === card && action.name === name &&
      (includeDrafts || action.publish));
  }

  function selectedVote(card, includeDrafts) {
    const action = pendingVote(card, includeDrafts);
    return action ? action.selected : Boolean(name && list(shared.votes, card).includes(name));
  }

  const selected = (id, includeDrafts = true) => NahaCatalog.itemIds(id).some(key => selectedVote(key, includeDrafts));
  const voterNames = id => [...new Set(NahaCatalog.itemIds(id).flatMap(key => list(shared.votes, key)).map(plain))];
  const voteCount = id => voterNames(id).length;
  const openThreads = new Set();
  const commentsOf = id => NahaCatalog.itemIds(id).flatMap(key => list(shared.comments, key));
  function threadHTML(id) {
    const ids = NahaCatalog.itemIds(id);
    const items = commentsOf(id);
    const drafts = pending.filter(action => action.file === "comments" && ids.includes(action.card));
    const rows = items.map(c => `<li><b>${e(plain(c?.n))}</b><span>${e(plain(c?.t))}</span></li>`).join("") +
      drafts.map(c => `<li class="draft"><b>${e(c.name)}</b><span>${e(c.text)}</span><small>${c.publish ? (syncError ? "待送出" : "送出中…") : "草稿"}</small></li>`).join("");
    return `<div class="thread">${rows ? `<ul>${rows}</ul>` : '<p class="muted">還沒有人留言，搶頭香。</p>'}
      <form class="thread-form" data-thread-form="${e(id)}"><input maxlength="140" placeholder="${name ? "以 " + e(name) + " 留言…" : "說點什麼…"}" aria-label="留言" required><button class="button compact" type="submit">送出</button></form></div>`;
  }

  function paintVote(button) {
    const id = button.dataset.vote;
    const action = NahaCatalog.itemIds(id).some(key => pendingVote(key, false));
    const active = selected(id, false);
    const who = voterNames(id);
    const faces = who.length ? `<span class="faces">${who.slice(0, 3).map(n => `<i>${e([...n][0] || "?")}</i>`).join("")}</span>` : "";
    const label = action ? (syncError ? "待送出" : active ? "投票中…" : "取消中…") :
      who.length ? `${who.length}` : "投票";
    button.innerHTML = `👍 ${faces}<span>${label}</span>`;
    button.disabled = Boolean(action);
    button.setAttribute("aria-pressed", String(active));
    button.classList.toggle("selected", active);
    button.title = (who.length ? "已投：" + who.join("、") + "。" : "") + (active ? "再按一次取消投票" : "按一下投票");
    button.setAttribute("aria-label", button.title);
  }

  function scheduleState(id) {
    const day = NahaPlan.dayOf(shared.plan);
    const row = day && NahaPlan.rows(day).find(({ stop }) => stop.id === id);
    if (row) return row.stop.skip ? "行程已略過" : shared.plan.finalized ? "行程已定案" : "已排進共用草稿";
    const action = pending.find(action => action.file === "plan" && action.card === id);
    if (action) return action.base === NahaPlan.revision(shared.plan) ? "已排入本機草稿" : "草稿待重新估算";
    return "";
  }

  let storeCounts = new Map();

  function selectStore(value) {
    const control = $("catalog-store");
    control.value = value;
    control.textContent = value || "所有店家";
    control.setAttribute("aria-label", "篩選店家，目前為" + control.textContent);
  }

  function storeItems() {
    return portCatalog.filter(item => (catalogGroup === "all" || item.group === catalogGroup) &&
      (catalogGroup === "all" || !typeChoice || item.catalogType === typeChoice));
  }

  function renderTypeChoices() {
    const section = $("catalog-types");
    section.hidden = catalogGroup === "all";
    if (section.hidden) return;
    const available = new Set(portCatalog.filter(item => item.group === catalogGroup).map(item => item.catalogType));
    if (!available.has(typeChoice)) typeChoice = "";
    const types = catalogGroup === "beauty" ? ["", "貼布", "感冒藥・漢方", "眼藥水", "止痛藥", "腸胃藥", "鼻炎・過敏",
      "外用藥", "暈車暈船", "防曬", "面膜", "清潔保養", "彩妝", "保健品", "其他藥妝"] : ["", ...available];
    $("catalog-type-choices").innerHTML = types.filter(type => !type || available.has(type)).map(type =>
      `<button type="button" data-item-type="${e(type)}" aria-pressed="${type === typeChoice}">${e(type || "全部" + groupNames[catalogGroup])}</button>`).join("");
  }

  function updateCatalogStores() {
    storeCounts = new Map();
    for (const { store } of storeItems()) {
      if (store) storeCounts.set(store, (storeCounts.get(store) || 0) + 1);
    }
    const previous = $("catalog-store").value;
    selectStore(storeCounts.has(previous) ? previous : "");
  }

  function renderStoreOptions() {
    const normalize = text => text.normalize("NFKC").toLocaleLowerCase().replace(/\s+/g, "");
    const query = normalize($("store-query").value);
    const stores = [...storeCounts.keys()].sort((a, b) => a.localeCompare(b, "zh-TW"));
    const choices = ["", ...stores].filter(store => normalize(store || "所有店家").includes(query));
    $("store-options").innerHTML = choices.length ? choices.map(store => {
      const active = $("catalog-store").value === store;
      return `<button type="button" class="store-choice" data-store-choice="${e(store)}" aria-pressed="${active}">
        <span>${e(store || "所有店家")}</span><small>${store ? storeCounts.get(store) : storeItems().length} 項</small>
        <span class="store-tick" aria-hidden="true">${active ? "✓" : ""}</span>
      </button>`;
    }).join("") : '<p class="store-empty" role="status">找不到這家店，試試較短的店名。</p>';
    $("store-options").scrollTop = 0;
  }

  function updatePortCatalog() {
    if (market) {
      const products = new Map();
      for (const island of OKINAWA_PORTS) {
        for (const item of NahaCatalog.itemsForPort(catalog, island)) {
          if (!item.shopping) continue;
          const existing = products.get(item.id);
          if (existing && !item.recommendation && (existing.recommendation || item.port !== island.id)) continue;
          const cosmetics = ["防曬", "面膜", "清潔保養", "彩妝"].includes(item.catalogType);
          const smallGoods = item.group === "gift" && (["3COINS", "紀念品"].includes(item.category) ||
            ["生活小物", "旅行・收納", "紀念品・工藝"].includes(item.catalogType));
          const supplements = item.group === "beauty" && item.catalogType === "保健品";
          const liquor = item.group === "gift" && item.catalogType === "酒類";
          const snacks = item.group === "gift" && ["鹹味零食", "調味・食材"].includes(item.catalogType);
          products.set(item.id, { ...item, group: cosmetics ? "cosmetics" : supplements ? "supplements" : smallGoods ? "smallGoods" :
            liquor ? "liquor" : snacks ? "snacks" : item.group });
        }
      }
      for (const item of NahaCatalog.coldProducts()) products.set(item.id, item);
      const ranked = NahaCatalog.withShoppingRanks(products);
      // 超市零食分類已併回伴手禮；比對完才改，已儲存的採買 ID 不變
      portCatalog = ranked.items.map(item => item.group === "snacks" ? { ...item, group: "gift", category: "伴手禮", shopCategory: "零食" } : item);
      rankedIds = ranked.rankedIds;
      portCatalog.sort((a, b) => Number(Boolean(b.videos[0]?.taiwan)) - Number(Boolean(a.videos[0]?.taiwan)));
    } else {
      portCatalog = NahaCatalog.itemsForPort(catalog, port).filter(item =>
        item.group !== "beauty" && item.group !== "electronics" && item.category !== "3COINS");
    }
    catalogIndex = new Map(portCatalog.map(item => [item.id, item]));
    updateCatalogStores();
  }

  async function loadCatalog() {
    if (catalogState === "ready" || catalogState === "loading") return;
    catalogState = "loading";
    $("catalog-status").textContent = "正在讀取完整項目…";
    $("catalog-retry").hidden = true;
    paintShoppingButtons();
    try {
      catalog = NahaCatalog.read(await discussionClient());
      if (!catalog.length) throw new Error("缺少項目");
      catalogState = "ready";
    } catch {
      catalogState = "error";
      $("catalog-status").textContent = "完整項目暫時讀不到。";
      $("catalog-retry").hidden = false;
      paintShoppingButtons();
      renderShopping();
      return;
    }
    $("catalog-tools").hidden = false;
    const filters = groups => groups.map(group =>
      `<button type="button" data-catalog-filter="${e(group)}" aria-pressed="false">${e(groupNames[group])}</button>`
    ).join("");
    $("catalog-places").innerHTML = filters(NahaCatalog.placeGroups);
    $("catalog-products").innerHTML = filters(market ? ["all", "beauty", "supplements", "cosmetics", "electronics", "gift", "liquor", "conbini", "smallGoods"] : ["gift"]);
    updatePortCatalog();
    refreshRanks?.();
    renderCatalog();
    renderShopping();
    renderNoteMatches();
  }

  function catalogVote(id, inline = true) {
    const n = commentsOf(id).length;
    const pill = `<button class="vote-pill" type="button" data-vote="${e(id)}" aria-pressed="false">👍 投票</button>`;
    if (!inline) return pill;
    return `${pill}<button type="button" class="thread-btn" data-thread="${e(id)}" aria-expanded="${openThreads.has(id)}">💬 ${n ? n + " 則" : "留言"}</button>
      ${openThreads.has(id) ? threadHTML(id) : ""}`;
  }

  function photoSlot(item, className) {
    const image = market && item.imageIsCover ? "" : item.image;
    const cover = market ? "" : NahaCatalog.videoCover(item);
    const fallback = image && cover && cover !== image ? cover : "";
    return `<span class="photo-frame ${className}" aria-hidden="true">
      ${image ? `<img data-photo-url="${e(image)}"${fallback ? ` data-photo-fallback="${e(fallback)}"` : ""} alt="" loading="lazy" decoding="async">` : ""}
      ${className === "catalog-photo" && (!market && item.imageIsCover || fallback) ? `<span class="photo-cover"${item.imageIsCover ? "" : " hidden"}>影片封面</span>` : ""}
      ${className === "catalog-photo" && item.photo?.label ? `<span class="photo-cover photo-example">${e(item.photo.label)}</span>` : ""}
      <span class="photo-message"${image ? " hidden" : ""}>暫無照片</span>
    </span>`;
  }

  function loadPhotos(container) {
    for (const image of container.querySelectorAll("img[data-photo-url]")) {
      const frame = image.parentElement;
      const coverLabel = frame.querySelector(".photo-cover");
      const message = frame.querySelector(".photo-message");
      image.addEventListener("error", () => {
        if (image.dataset.photoFallback) {
          const fallback = image.dataset.photoFallback;
          delete image.dataset.photoFallback;
          if (coverLabel) coverLabel.hidden = false;
          image.src = fallback;
          return;
        }
        image.hidden = true;
        if (coverLabel) coverLabel.hidden = true;
        message.textContent = "載入失敗";
        message.hidden = false;
      });
      image.src = image.dataset.photoUrl;
    }
  }

  function renderCatalog() {
    if (catalogState !== "ready") return;
    renderTypeChoices();
    updateCatalogStores();
    const showMine = $("catalog-mine").checked;
    const recommendedOnly = $("catalog-yt").getAttribute("aria-pressed") === "true";
    const choices = { query: $("catalog-query").value, group: catalogGroup, store: $("catalog-store").value, selected: showMine, recommendedOnly };
    const found = NahaCatalog.match(storeItems(), choices, id => selected(id, false));
    if ($("catalog-sort").checked) found.sort((a, b) => voteCount(b.id) - voteCount(a.id));
    const pages = Math.max(1, Math.ceil(found.length / catalogPageSize));
    catalogPage = Math.min(catalogPage, pages - 1);
    const first = 0;
    const visible = found.slice(0, (catalogPage + 1) * catalogPageSize);
    const planDay = NahaPlan.dayOf(shared.plan, port.date);
    const planStops = planDay ? NahaPlan.rows(planDay).filter(({ stop }) => !stop.skip).map(({ stop }) => stop) : [];
    const planIds = new Set(planStops.filter(stop => stop.id).map(stop => NahaCatalog.primaryId(stop.id)));
    const planText = planStops.map(stop => String(stop.t || "").replace(/\s/g, "")).join("|");
    const inPlan = item => {
      if (planIds.has(NahaCatalog.primaryId(item.id))) return true;
      const { title, original } = NahaCatalog.names(item);
      return [title, original].some(n => { const k = String(n || "").replace(/\s/g, ""); return k.length >= 3 && planText.includes(k); });
    };
    const dayNo = ["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"].indexOf(port.date) + 1;
    for (const button of $("catalog-tools").querySelectorAll("[data-catalog-filter]")) {
      const active = button.dataset.catalogFilter === catalogGroup && (market || catalogGroup !== "all" || !recommendedOnly);
      button.setAttribute("aria-pressed", String(active));
    }
    $("catalog-status").textContent = found.length ? `共 ${found.length} 項 · 顯示 ${first + 1}–${first + visible.length} 項` :
      showMine ? "這組條件下還沒有你投票的項目。" : "沒有符合的項目，換個關鍵字或選「全部」。";
    $("catalog-items").innerHTML = visible.map(item => {
      const { title, original } = NahaCatalog.names(item);
      const video = item.videos[0];
      const cover = market ? NahaCatalog.videoCover(item) : "";
      const hasComparison = item.shopping && OkinawaShoppingPrices.forItem(item, title, original).offers.length;
      return `<article class="card catalog-item">
        <div>
          <button class="catalog-preview" type="button" data-catalog-item="${e(item.id)}" aria-label="看${e(title)}詳細資料">
            ${photoSlot(item, "catalog-photo")}
            <strong>${e(title)}</strong>
            ${original ? `<span lang="ja">${e(original)}</span>` : ""}
            <span>${e([item.category, item.store].filter(Boolean).join(" · "))}</span>
            ${item.price && !hasComparison ? `<span class="catalog-price">${e(item.price)}</span>` : ""}
          </button>
          ${inPlan(item) ? `<a class="catalog-inplan" href="final.html?day=${e(port.date)}">✓ 已排進第 ${dayNo} 天行程 ›</a>` : ""}
          ${video ? `<a class="catalog-yt-link" href="${e(videoURL(video))}" target="_blank" rel="noopener" aria-label="${e(video.author)}，在 YouTube 看${e(title)}">
            ${cover ? `<span class="catalog-video-cover">
              <img src="${e(cover)}" width="48" height="32" alt="" loading="lazy">
            </span>` : `<img src="images/youtube-icon.png" width="29" height="25" alt="">`}
            <span>${e(video.author)}</span>
          </a>` : ""}
        </div>
        <div class="card-actions">${market ? "" : catalogVote(item.id)}
          ${market && item.shopping ? `<button type="button" class="shop-save" data-shop-save="${e(item.id)}" aria-pressed="false">＋ 加入採買</button>` : ""}
        </div>
      </article>`;
    }).join("");
    loadPhotos($("catalog-items"));
    paintShoppingButtons();
    for (const button of $("catalog-items").querySelectorAll("[data-vote]")) paintVote(button);
    const rest = found.length - visible.length;
    $("catalog-pages").hidden = rest <= 0;
    $("catalog-page").textContent = "";
    $("catalog-prev").hidden = true;
    $("catalog-next").textContent = `顯示更多（還有 ${rest} 項）`;
    $("catalog-next").disabled = rest <= 0;
  }

  function showCatalogItem(id) {
    const primary = NahaCatalog.primaryId(id);
    const fallback = port.cards.find(card => NahaCatalog.primaryId(card.id) === primary);
    const item = catalogIndex.get(primary) || (fallback && NahaCatalog.recommended(fallback));
    if (!item) return;
    const { title, original } = NahaCatalog.names(item);
    $("catalog-title").textContent = title;
    const shoppingButton = $("catalog-shopping-toggle");
    shoppingButton.hidden = !item.shopping;
    shoppingButton.dataset.shoppingItem = item.id;
    const content = $("catalog-detail");
    content.replaceChildren();
    if (original) {
      const subtitle = document.createElement("p");
      subtitle.className = "shop-original";
      subtitle.lang = "ja";
      subtitle.textContent = original;
      content.append(subtitle);
    }
    const summary = document.createElement("p");
    summary.className = "muted";
    const pricing = item.shopping ? OkinawaShoppingPrices.forItem(item, title, original) : null;
    const hasComparison = Boolean(pricing?.offers.length);
    summary.textContent = [item.category, item.store, hasComparison ? "" : item.price].filter(Boolean).join(" · ");
    content.append(summary);
    if (pricing && (hasComparison || market)) content.insertAdjacentHTML("beforeend", shoppingPrices(pricing));
    const detail = NahaCatalog.detail(market && item.imageIsCover ? { ...item, image: "" } : item, { hideLegacyPrice: hasComparison });
    if (market) content.append(detail);
    const card = item.recommendation;
    if (item.videos.length) {
      const note = document.createElement("section");
      note.className = "catalog-recommendation";
      note.innerHTML = `<h3>影片介紹</h3>
        ${card ? `<p class="venue">${e(card.venue)}</p>
          <p>${e(card.description)}</p><p class="tip">${e(card.tip)}</p>` : ""}
        <div class="link-list">${item.videos.map(video => external(videoURL(video), `${video.author} · ${video.label}`)).join("")}</div>
        ${item.shoppingNote ? `<p>${e(item.shoppingNote)}</p>` : ""}
        ${item.videoDisclosure ? `<p class="muted">${e(item.videoDisclosure)}</p>` : ""}
        ${card ? `<div class="link-list">${external(google(card.mapQuery || card.venue), "推薦地點")}
          ${card.sources.map(source => external(source.url, source.label)).join("")}</div>` : ""}
        ${card?.disclosure ? `<p class="muted">${e(card.disclosure)}</p>` : ""}`;
      content.append(note);
    }
    if (item.rankSource) {
      const source = document.createElement("div");
      source.className = "catalog-recommendation";
      source.innerHTML = `<p>${e(item.shoppingNote)}</p>${external(item.rankSource[1], item.rankSource[0])}`;
      content.append(source);
    }
    if (item.productSource) {
      const sources = document.createElement("p");
      sources.innerHTML = external(item.productSource, "原廠產品說明");
      content.append(sources);
    }
    if (!market) content.append(detail);
    const votes = $("catalog-detail-actions");
    votes.innerHTML = market ? "" : `${catalogVote(item.id, false)}
      <button class="quiet" type="button" data-discuss="${e(item.id)}" data-title="${e(title)}">留言</button>
      ${card?.stop ? `<button class="quiet" type="button" data-schedule="${e(card.id)}">試排時間</button>` : ""}`;
    updateCatalogDetail();
    $("catalog-dialog").showModal();
  }

  function updateCatalogDetail() {
    const details = $("catalog-detail-actions");
    if (!market) paintVote(details.querySelector("[data-vote]"));
    const shoppingButton = $("catalog-shopping-toggle");
    if (!shoppingButton.hidden) {
      const added = hasShoppingItem(shoppingProfile(), shoppingButton.dataset.shoppingItem);
      shoppingButton.textContent = added ? "從採買移除" : "加入採買";
      shoppingButton.classList.toggle("secondary", added);
    }
    const schedule = details.querySelector("[data-schedule]");
    if (!schedule) return;
    const state = scheduleState(schedule.dataset.schedule);
    const final = state.startsWith("已排進共用") || state === "行程已定案" || state === "行程已略過";
    const blocked = NahaPlan.lockMessage(shared.plan);
    schedule.disabled = Boolean(blocked || final);
    schedule.textContent = final ? state : blocked || (state ? "編輯本機草稿" : "試排時間");
  }

  function pendingPlan(exceptId) {
    const base = NahaPlan.revision(shared.plan);
    if (NahaPlan.lockMessage(shared.plan)) return shared.plan;
    const actions = pending.filter(action =>
      action.file === "plan" && action.base === base && action.card !== exceptId && cardOf(action.card)
    );
    try { return NahaShared.withChanges("plan", shared.plan, actions); } catch { return shared.plan; }
  }

  function marginText(margin) {
    if (margin === null) return "交通資料不足，回船時間待估";
    if (margin < 0) return `預估晚於回船時間 ${Math.ceil(-margin)} 分鐘`;
    return `預估回船前約 ${Math.floor(margin)} 分鐘`;
  }

  function renderForecast(forecast) {
    const highlights = $("plan-highlights");
    const upcoming = forecast?.rows.filter(({ stop }) => !stop.skip && !stop.gap) || [];
    highlights.hidden = !upcoming.length;
    if (!upcoming.length) return;
    const today = timeFormat.format(new Date());
    const nowParts = today.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}):(\d{2})/);
    let first = upcoming[0], firstLabel = "首站";
    if (nowParts?.[1] === NahaPlan.date && upcoming.every(row => row.end !== null)) {
      const now = Number(nowParts[2]) * 60 + Number(nowParts[3]);
      first = upcoming.find(row => row.end > now);
      firstLabel = first && first.start <= now ? "這一站" : "下一站";
    }
    highlights.classList.toggle("over", forecast.margin < 0);
    const lead = document.createElement("b");
    lead.textContent = first ? firstLabel + " · " + cleanTitle(first.stop.t) : "回船";
    const timing = document.createElement("span");
    timing.textContent = marginText(forecast.margin);
    highlights.replaceChildren(lead, timing);
  }

  function renderItinerary() {
    const isNaha = port.id === "naha";
    const planned = isNaha ? pendingPlan() : shared.plan;
    const day = NahaPlan.dayOf(planned, port.date);
    const clock = isNaha && day ? NahaPlan.clock(day) : null;
    $("off-time").textContent = clock?.off || day?.off || day?.arr || port.arrive || "—";
    $("return-time").textContent = clock?.board || day?.board || day?.by || port.boardBy || "—";
    $("plan-stage").textContent = !day ? (loading ? "行程載入中" : "行程待載入") :
      shared.plan.finalized ? "已定案" : planned === shared.plan ? "共用草稿" : "含本機草稿";
    const forecast = isNaha && day ? NahaPlan.forecast(day) : null;
    renderForecast(forecast);
    const rows = forecast?.rows || (day ? NahaPlan.rows(day).filter(({ stop }) => !stop.skip) : []);
    const status = $("plan-status");
    const stamp = Date.parse(shared.plan?.updated);
    status.hidden = rows.length > 0 && !forecast;
    status.textContent = rows.length ? `時間含交通與預留用餐概算${Number.isFinite(stamp) ? " · 資料版本 " + dateFormat.format(stamp) : ""}` :
      day ? "當天還沒有排入停靠站。" : loading ? "正在讀取行程…" : "暫時讀不到行程，可開啟岸上觀光定稿。";
    const timeline = $("timeline");
    const opened = new Set(Array.from(timeline.querySelectorAll("details[open]"), node => node.dataset.stop));
    const sharedDay = NahaPlan.dayOf(shared.plan, port.date);
    const sharedStops = new Set(sharedDay ? NahaPlan.rows(sharedDay).map(({ stop }) => stop.id) : []);
    const groups = { morning: [], afternoon: [], evening: [] };
    for (const [index, { slot, stop, start }] of rows.entries()) {
      const id = validCard(stop.id) ? stop.id : "";
      const key = `${port.id}-${id || index}`;
      const title = cleanTitle(stop.t);
      const subStops = Array.isArray(stop.sub) ? stop.sub.filter(child => child?.t && !child.skip) : [];
      const linkedCard = port.cards.find(card => matchesStop(card, stop));
      const navigation = !stop.gap && title
        ? external(google(Number.isFinite(stop.lat) && Number.isFinite(stop.lng) ? `${stop.lat},${stop.lng}` : `${title} ${port.name}`), "地圖")
        : "";
      const when = Number.isFinite(start) ? NahaPlan.format(start) : stop.from || "";
      const meta = stop.skip ? "略過" : [when, Number(stop.min) > 0 ? `停留 ${stop.min} 分` : "",
        id && !sharedStops.has(id) ? "本機草稿" : ""].filter(Boolean).join(" · ");
      const details = navigation || id || subStops.length ? `<details class="stop-details" data-stop="${e(key)}" ${opened.has(key) ? "open" : ""}>
        <summary>站點詳情</summary>
        ${stop.from && forecast ? `<p class="muted">原定時間 ${e(stop.from)}${stop.to ? "–" + e(stop.to) : " 起"}</p>` : ""}
        ${subStops.length ? `<ul>${subStops.map(child => `<li>${e(cleanTitle(child.t))}</li>`).join("")}</ul>` : ""}
        <div class="link-list">${navigation}
          ${id ? `<button class="quiet" type="button" data-discuss="${e(id)}" data-title="${e(title)}">留言 ${list(shared.comments, id).length || ""}</button>` : ""}
        </div>
      </details>` : "";
      const guide = linkedCard ? `<button class="quiet" type="button" data-open-card="${e(linkedCard.id)}">看攻略與影片</button>` : "";
      groups[slot].push(`<li class="item${stop.skip ? " skipped" : ""}">
        <div class="nm">${e(title)}</div>
        ${meta ? `<p class="meta">${e(meta)}</p>` : ""}
        ${guide || details ? `<div class="stop-actions">${guide}${details}</div>` : ""}
      </li>`);
    }
    timeline.innerHTML = Object.entries(groups).filter(([, items]) => items.length).map(([slot, items]) =>
      `<section class="slot" data-slot="${slot}">
        <h3>${slotLabels[slot]} <span class="cnt">(${items.length})</span></h3>
        <ol class="board-stops">${items.join("")}</ol>
      </section>`).join("");
  }

  function saveShoppingProfile(profile, touch = true) {
    if (touch) profile = { ...profile, updated: Date.now() };
    shoppingProfiles.set(name, profile);
    const ok = writeStorage(shoppingKey(name), profile);
    if (touch) queueCloudShop();
    return ok;
  }

  function shoppingProfile() {
    if (!name) return null;
    let profile = shoppingProfiles.get(name);
    if (!profile) {
      const saved = readStorage(shoppingKey(name), null);
      if (saved?.items && typeof saved.items === "object" && !Array.isArray(saved.items)) {
        profile = saved;
      } else {
        const previous = Object.hasOwn(legacyBought, name) ? legacyBought[name] : {};
        const items = Object.fromEntries(Object.entries(previous || {})
          .filter(([, checked]) => checked === true)
          .map(([id]) => [NahaCatalog.primaryId(id), true]));
        profile = { items, importedVotes: false };
      }
      shoppingProfiles.set(name, profile);
    }
    if (profile.importedVotes || catalogState !== "ready" || loading || !shared.votes) return profile;
    const products = new Set([...catalog, ...OKINAWA_CARDS.map(NahaCatalog.recommended)]
      .filter(item => item.shopping).map(item => NahaCatalog.primaryId(item.id)));
    const items = { ...profile.items };
    for (const id of products) if (!Object.hasOwn(items, id) && selected(id)) items[id] = false;
    // A removal made before votes loaded must also survive the one-time import.
    for (const id of Object.keys(items)) if (items[id] === null) delete items[id];
    profile = { ...profile, items, importedVotes: true };
    saveShoppingProfile(profile, false);
    return profile;
  }

  const hasShoppingItem = (profile, id) => typeof profile?.items[id] === "boolean";

  const noteName = value => value.normalize("NFKC").toLocaleLowerCase("zh-TW").replace(/[^\p{L}\p{N}]+/gu, "");
  const noteWithoutQuantity = value => value.normalize("NFKC")
    .replace(/\s*\d+(?:\.\d+)?\s*(?:盒|瓶|罐|包|個|件|組|套|條|支|片|台|份|杯|雙|袋|顆)\s*$/u, "").trim();
  const canAttachPhoto = item => item?.shopping && item.image && !item.imageIsCover;

  function notePhotoMatches(value) {
    const exactName = noteName(value);
    const query = noteName(noteWithoutQuantity(value));
    if (query.length < 2) return { exact: null, choices: [] };
    const exact = new Map();
    const choices = new Map();
    for (const item of portCatalog) {
      if (!canAttachPhoto(item)) continue;
      const { title, original } = NahaCatalog.names(item);
      const names = [title, original].filter(Boolean).map(noteName);
      const key = names[0] + "\n" + item.image;
      if (names.includes(exactName) || names.includes(query)) exact.set(key, item);
      else if (choices.size < 3 && names.some(name => name.includes(query))) choices.set(key, item);
    }
    return {
      exact: exact.size === 1 ? exact.values().next().value : null,
      choices: [...exact.values(), ...choices.values()].slice(0, 3),
    };
  }

  function renderNoteMatches() {
    const target = $("shop-note-matches");
    const { exact, choices } = notePhotoMatches($("shop-note").value);
    target.hidden = !choices.length;
    if (!choices.length) {
      target.replaceChildren();
      return;
    }
    target.innerHTML = `<p class="muted">${exact ? "記一筆會帶入商品照" : "點商品即可記一筆並帶入照片"}</p>` +
      choices.map(item => {
        const { title } = NahaCatalog.names(item);
        return `<button type="button" data-note-product="${e(item.id)}">${photoSlot(item, "shop-thumb")}<span>${e(title)}</span></button>`;
      }).join("");
    loadPhotos(target);
  }

  function addShoppingNote(product) {
    const input = $("shop-note");
    const title = input.value.trim();
    if (!title) return input.focus();
    askName(() => {
      const profile = shoppingProfile();
      const id = "note:" + newToken();
      const note = { port: market ? "" : port.id, title };
      if (canAttachPhoto(product)) note.productId = product.id;
      const notes = { ...profile.notes, [id]: note };
      const saved = saveShoppingProfile({ ...profile, notes, items: { ...profile.items, [id]: false } });
      input.value = "";
      renderNoteMatches();
      render();
      announce(saved ? "已記下品項" : "這次變更只保留在目前頁面");
    }, "儲存並記下品項");
  }

  function toggleShoppingItem(id) {
    const primary = NahaCatalog.primaryId(id);
    if (!catalogIndex.get(primary)?.shopping) return;
    askName(() => {
      const profile = shoppingProfile();
      const items = { ...profile.items };
      const added = hasShoppingItem(profile, primary);
      if (!added) items[primary] = false;
      else if (profile.importedVotes) delete items[primary];
      else items[primary] = null;
      const saved = saveShoppingProfile({ ...profile, items });
      render();
      announce(saved ? (added ? "已移除商品" : "已加入採買") : "這次變更只保留在目前頁面");
    }, "儲存並加入採買");
  }

  function paintShoppingButtons() {
    const profile = shoppingProfile();
    if (market) {
      const status = $("ranks-load-status");
      status.hidden = catalogState === "ready";
      status.textContent = catalogState === "error" ? "暫時不能加入採買，稍後重新整理頁面。" : "正在載入採買資料…";
      for (const button of $("rank-list").querySelectorAll("[data-rank-title]")) {
        const id = rankedIds.get(button.dataset.rankTitle);
        button.disabled = catalogState !== "ready" || !id;
        if (id) button.dataset.shopSave = id;
      }
    }
    for (const button of document.querySelectorAll("[data-shop-save]")) {
      const saved = hasShoppingItem(profile, button.dataset.shopSave);
      button.setAttribute("aria-pressed", String(saved));
      button.textContent = saved ? "✓ 已加入採買" : "＋ 加入採買";
    }
  }

  function shoppingPrices({ spec, offers, stores, search, sellerCount }) {
    const byPrice = (a, b) => a[1] - b[1];
    const localOffers = offers.filter(([, , kind]) => kind === "store").sort(byPrice);
    const onlineOffers = offers.filter(([, , kind]) => kind === "online").sort(byPrice);
    const yen = amount => "¥" + amount.toLocaleString("ja-JP");
    const labels = { store: "門市刊登", history: "歷史門市價", online: "網路售價", reference: "參考價" };
    const onlineAmounts = [...new Set(onlineOffers.map(([, amount]) => amount))];
    const reference = offers.find(([, , kind]) => kind === "reference");
    const summary = localOffers.length ? labels.store + " " + yen(localOffers[0][1]) :
      onlineAmounts.length ? labels.online + " " + yen(onlineAmounts[0]) + (onlineAmounts.length > 1 ? " 起" : "") :
      reference ? labels.reference + " " + yen(reference[1]) : "價格待確認";
    const showOffers = list => list.map(([store, amount, kind, url, note]) => `<div class="shop-price-row">
      <div>${external(url, store)}<small>${labels[kind]}${note ? " · " + e(note) : ""}</small></div>
      <strong>${yen(amount)}</strong>
    </div>`).join("");
    const unknown = stores.filter(([store]) => !localOffers.some(([quotedStore]) => store === quotedStore));
    return `<details class="shop-prices">
      <summary><span>${sellerCount > 1 ? "店家比價" : offers.length ? "查看報價" : "查商品價格"}</span><small>${summary}</small></summary>
      <div class="shop-price-body">
        ${spec ? `<p class="shop-price-spec">${e(spec)} <small>日圓含稅 · 查閱 ${OkinawaShoppingPrices.checked}</small></p>` : ""}
        ${showOffers(localOffers)}
        ${showOffers(onlineOffers)}
        ${showOffers(offers.filter(([, , kind]) => kind === "history" || kind === "reference"))}
        ${search.length ? `<div class="shop-price-links">
          <p>${sellerCount ? "目前只有 1 個通路有可核對的報價" : "目前缺少可核對的報價"}，可開啟店家頁查詢。</p>
          <div class="link-list">${search.map(([label, url]) => external(url, label)).join("")}</div>
        </div>` : ""}
        ${unknown.length ? `<div class="shop-price-links">
          <p>以下分店的門市價與庫存待確認</p>
          <div class="link-list">${unknown.map(([store, url]) => external(url, store)).join("")}</div>
        </div>` : ""}
        ${offers.length ? '<p class="shop-price-note">到店以當天標價為準。網路運費、點數和折扣券依來源頁。</p>' : ""}
      </div>
    </details>`;
  }

  let twdOn = false, twdRate = 0.21;
  try { twdOn = localStorage.getItem("okinawa-shop-twd") === "1"; twdRate = +localStorage.getItem("okinawa-shop-rate") || 0.21; } catch {}
  const yen = n => "¥" + Math.round(n).toLocaleString("en-US") + (twdOn ? `<small class="twd">≈NT$${Math.round(n * twdRate).toLocaleString("en-US")}</small>` : "");
  function itemQty(profile, item) {
    const saved = profile?.qty?.[item.id];
    if (saved > 0) return saved;
    const m = item.note && String(item.note).normalize("NFKC").match(/(\d+)\s*(?:盒|瓶|罐|包|個|件|組|套|條|支|片|台|份|杯|雙|袋|顆)\s*$/u);
    return m ? Math.max(1, +m[1]) : 1;
  }
  function unitPrice(profile, item, pricing, legacy) {
    const own = profile?.price?.[item.id];
    if (own > 0) return { yen: own, own: true };
    const nums = (pricing?.offers || []).map(offer => +offer[1]).filter(n => n > 0);
    if (nums.length) return { yen: Math.min(...nums) };
    const m = String(legacy || "").replace(/,/g, "").match(/(\d{2,})/);
    return m ? { yen: +m[1] } : null;
  }
  function setShopField(field, id, value) {
    const profile = shoppingProfile();
    if (!profile || !hasShoppingItem(profile, id)) return;
    const map = { ...(profile[field] || {}) };
    if (value > 0) map[id] = value; else delete map[id];
    if (!saveShoppingProfile({ ...profile, [field]: map })) announce("這次修改只保留在目前頁面");
    renderShopping();
  }

  // 採買依類別分組：藥妝、零食、伴手禮、電器，其餘放「其他」。
  const SHOP_CATEGORY_ORDER = ["藥妝", "零食", "伴手禮", "電器", "其他"];
  function shopCategory(item) {
    if (item.note) return "其他";
    if (item.shopCategory) return item.shopCategory;
    if (["beauty", "supplements", "cosmetics"].includes(item.group)) return "藥妝";
    if (["snacks", "conbini"].includes(item.group)) return "零食";
    if (["gift", "liquor", "food"].includes(item.group)) return "伴手禮";
    if (item.group === "electronics") return "電器";
    return "其他";
  }

  function renderShopping() {
    const profile = shoppingProfile();
    const cards = portCatalog.filter(item => item.shopping && hasShoppingItem(profile, item.id));
    for (const [id, note] of Object.entries(profile?.notes || {})) {
      if ((market || note.port === port.id) && hasShoppingItem(profile, id)) {
        const match = note.productId ? catalogIndex.get(note.productId) : notePhotoMatches(note.title).exact;
        cards.push({ id, note: note.title, product: canAttachPhoto(match) ? match : null });
      }
    }
    const remaining = cards.filter(item => !profile.items[item.id]).length;
    $("shop-progress").hidden = !cards.length;
    let total = 0, bought = 0, unpriced = 0;
    for (const item of cards) {
      const names = item.note ? { title: item.note } : NahaCatalog.names(item);
      const pricing = item.note ? null : OkinawaShoppingPrices.forItem(item, names.title, names.original);
      const unit = unitPrice(profile, item, pricing, item.price);
      if (!unit) { unpriced++; continue; }
      const sub = unit.yen * itemQty(profile, item);
      total += sub;
      if (profile.items[item.id]) bought += sub;
    }
    $("shop-summary").innerHTML = `待買 ${remaining}／${cards.length} 件<span class="shop-money">預估 <b>${yen(total)}</b>・已採買 <b>${yen(bought)}</b>・待買 ${yen(total - bought)}${unpriced ? `・${unpriced} 件未估價` : ""}</span><span class="twd-bar"><button type="button" id="twd-toggle" class="twd-btn${twdOn ? " on" : ""}" aria-pressed="${twdOn}">💱 ${twdOn ? "隱藏台幣" : "台幣換算"}</button>${twdOn ? `<button type="button" id="twd-rate" class="twd-rate">匯率 1 日圓 ≈ ${twdRate} 台幣（點改）</button>` : ""}</span>`;
    const count = $("shop-count");
    count.textContent = String(remaining);
    count.setAttribute("aria-label", `待買 ${remaining} 件`);
    count.hidden = !remaining;
    /* 第 16 點：選名字只留頁首一顆「目前身分」，採買區不再放第二顆 */
    const target = $("shopping-list");
    if (!cards.length) {
      const message = !name ? "選擇名字後，就能建立自己的採買清單。" :
        catalogState === "error" ? "商品資料暫時讀不到，請到「選商品」重新讀取。" :
        catalogState !== "ready" ? "正在讀取商品…" : "清單還沒有採買項目。可以直接記一筆，或從「選商品」加入。";
      const box = Object.assign(document.createElement("div"), { className: "empty-shop" });
      box.append(Object.assign(document.createElement("div"), { className: "empty-ico", textContent: name ? "🧺" : "👋" }),
        Object.assign(document.createElement("p"), { textContent: name ? message : "先選你的名字，就能記自己的採買、估金額和台幣換算。" }));
      const go = Object.assign(document.createElement("button"), { type: "button", className: "empty-go",
        textContent: name ? "🛍 去選商品" : "選我的名字" });
      go.addEventListener("click", () => name ? (location.hash = "#discussion") : askName(() => render(), "開始記採買"));
      if (!name || catalogState === "ready") box.append(go);
      target.replaceChildren(box);
      return;
    }
    const groups = new Map(SHOP_CATEGORY_ORDER.map(category => [category, []]));
    for (const item of cards) {
      if ($("shop-pending").checked && profile.items[item.id]) continue;
      groups.get(shopCategory(item)).push(item);
    }
    for (const [category, items] of [...groups]) if (!items.length) groups.delete(category);
    if (!groups.size) {
      target.textContent = "清單上的東西都買齊了。取消「只看待買」就能查看已買品項。";
      return;
    }
    target.innerHTML = [...groups].map(([category, items]) => `<section class="shop-group">
      <div class="shop-heading"><h3>${e(category)}</h3></div>
      <ul>${items.map(item => {
        const { title, original } = item.note ? { title: item.note } : NahaCatalog.names(item);
        const productTitle = item.product ? NahaCatalog.names(item.product).title : "";
        const linkedTitle = productTitle && noteName(noteWithoutQuantity(title)) !== noteName(productTitle) ? productTitle : "";
        const checked = profile.items[item.id];
        const pricing = item.note ? null : OkinawaShoppingPrices.forItem(item, title, original);
        const legacyPrice = !pricing?.offers.length && /\d/.test(item.price || "") ? item.price : "";
        return `<li>
          <label class="shop-item${item.note && !item.product ? " shop-note-item" : ""}">
            <input class="shop-check" type="checkbox" aria-label="已買 ${e(title)}" data-bought="${e(item.id)}" ${checked ? "checked" : ""}>
            ${item.note && !item.product ? "" : photoSlot(item.product || item, "shop-thumb")}
            <span class="shop-names"><strong>${e(title)}</strong>${linkedTitle ? `<small class="shop-original">${e(linkedTitle)}</small>` : ""}${original ? `<small class="shop-original" lang="ja">${e(original)}</small>` : ""}${legacyPrice ? `<small class="shop-original">原清單參考 ${e(legacyPrice)}</small>` : ""}</span>
          </label>
          <div class="shop-side">
            ${item.note ? `<button class="quiet shop-detail" type="button" data-remove-note="${e(item.id)}" aria-label="移除${e(title)}">移除</button>` :
              `<button class="quiet shop-detail shop-info" type="button" data-catalog-item="${e(item.id)}" aria-label="查看${e(title)}詳情" title="詳情">ⓘ</button>`}
            ${(() => {
              const qty = itemQty(profile, item);
              return `<span class="qty-step"><button type="button" data-qty="${e(item.id)}" data-step="-1" aria-label="減少${e(title)}數量" ${qty <= 1 ? "disabled" : ""}>−</button><b aria-label="數量">${qty}</b><button type="button" data-qty="${e(item.id)}" data-step="1" aria-label="增加${e(title)}數量">＋</button></span>`;
            })()}
          </div>
          <div class="shop-price-line">${(() => {
            const qty = itemQty(profile, item), unit = unitPrice(profile, item, pricing, legacyPrice);
            return `<button type="button" class="qty-price${unit ? "" : " none"}" data-uprice="${e(item.id)}" data-current="${unit ? unit.yen : ""}">${unit ? `${unit.own ? "自訂" : "約"} ${yen(unit.yen)}${qty > 1 ? ` × ${qty} = <b>${yen(unit.yen * qty)}</b>` : ""}` : "＋ 填價格"}</button>`;
          })()}</div>
          ${pricing ? shoppingPrices(pricing) : ""}
        </li>`;
      }).join("")}</ul>
    </section>`).join("");
    loadPhotos(target);
  }

  function renderSync() {
    $("identity-button").textContent = name ? "👤 " + name : "👤 設定名字";
    $("identity-button").setAttribute("aria-label", name ? "切換名字，目前是 " + name : "設定我的名字");
    $("data-status").textContent = displayStatus;
    $("reload-data").disabled = loading || syncing;
    $("sync-banner").hidden = market || !syncError;
    $("sync-button").hidden = !pending.some(canSend);
    $("sync-button").disabled = syncing || loading;
    $("sync-message").textContent = syncError;
  }

  function render() {
    if (!market) renderItinerary();
    renderShopping();
    paintShoppingButtons();
    renderSync();
    if (!$("discussion").hidden && ($("catalog-mine").checked || $("catalog-sort").checked)) renderCatalog();
    else for (const button of $("catalog-items").querySelectorAll("[data-vote]")) paintVote(button);
    if ($("catalog-dialog").open) updateCatalogDetail();
    if ($("comment-dialog").open && discussion) renderComments();
  }

  async function loadShared() {
    if (syncing || loading) return;
    loading = true;
    renderSync();
    const requestedFiles = market ? ["votes"] : files;
    const results = await Promise.allSettled(requestedFiles.map(file => NahaShared.readPublic(file)));
    results.forEach((result, idx) => {
      if (result.status === "fulfilled") shared[requestedFiles[idx]] = result.value;
    });
    const count = results.filter(result => result.status === "fulfilled").length;
    const offline = results.some(result => result.status === "fulfilled" && result.value.okcCached);
    if (count) writeStorage(cacheKey, shared);
    displayStatus = offline ? "離線中，顯示手機裡存下的共用資料" : count === files.length ? "共用資料已載入" : count || Object.keys(shared).length
      ? "部分共用資料暫無法更新" : "目前無法連線讀取共用資料";
    loading = false;
    render();
    void syncPending();
    void syncCloudShop().catch(() => {});
  }

  function discussionClient() {
    const frame = $("discussion-frame");
    const ready = () => frame.contentDocument?.URL === frame.src && typeof frame.contentWindow.ghGet === "function";
    if (ready()) return Promise.resolve(frame.contentWindow);
    return new Promise((resolve, reject) => {
      const loaded = () => {
        clearTimeout(timer);
        if (ready()) resolve(frame.contentWindow);
        else {
          frame.removeAttribute("src");
          reject(new Error("無法開啟投票"));
        }
      };
      const timer = setTimeout(() => {
        frame.removeEventListener("load", loaded);
        frame.removeAttribute("src");
        reject(new Error("連線逾時"));
      }, 12000);
      frame.addEventListener("load", loaded, { once: true });
      if (!frame.hasAttribute("src")) frame.src = frame.dataset.src;
    });
  }

  async function syncPending() {
    if (market || syncing || loading) return;
    const batch = pending.filter(canSend);
    if (!batch.length) return;
    syncing = true;
    syncError = "";
    renderSync();
    for (const file of files) {
      const actions = batch.filter(action => action.file === file);
      if (!actions.length) continue;
      try {
        if (TripData.canWrite()) shared[file] = await NahaShared.writeChanges(file, actions);
        else shared[file] = await NahaShared.writeDiscussion(file, actions, await discussionClient());
        const finished = new Set(actions.map(action => action.token));
        pending = pending.filter(action => !finished.has(action.token));
        writeStorage(changesKey, pending);
        writeStorage(cacheKey, shared);
      } catch (error) {
        if (error.plan) {
          shared.plan = error.plan;
          writeStorage(cacheKey, shared);
        }
        syncError ||= file === "plan" ? error.message :
          file === "votes" ? "投票還沒送出，請再試一次。" : "留言還沒送出，請再試一次。";
      }
    }
    syncing = false;
    if (!syncError) {
      displayStatus = "已送出";
      announce(batch.every(action => action.file === "votes") ? "投票已更新" : "已送出");
    } else announce(syncError);
    render();
    if (!syncError && pending.length) void syncPending();
  }

  function queue(...changes) {
    for (const change of changes) {
      if (change.file !== "comments") {
        pending = pending.filter(action => action.file !== change.file || action.card !== change.card ||
          (change.file === "votes" && action.name !== change.name));
      }
      pending.push({ ...change, publish: change.file !== "plan", token: newToken() });
    }
    const saved = writeStorage(changesKey, pending);
    syncError = "";
    render();
    announce(changes[0].file === "plan" ? (saved ? "本機草稿已儲存" : "草稿只保留在這個頁面") : "正在送出");
    void syncPending();
  }

  function askName(action, submitLabel = "儲存名字") {
    if (name && action) return action();
    nameAction = action;
    $("name-submit").textContent = submitLabel;
    const input = $("member-name");
    input.setCustomValidity("");
    input.value = name;
    const recent = $("recent-names");
    const storedNames = readStorage(recentNamesKey, []);
    const names = [...new Set([name, ...(Array.isArray(storedNames) ? storedNames : []), ...(Array.isArray(cloudNames) ? cloudNames : [])])].filter(value =>
      typeof value === "string" && validName(value)).slice(0, 30);
    // 這支手機已綁定名字：不列出其他名字，避免點錯變成別人
    recent.hidden = !names.length || Boolean(name);
    recent.replaceChildren(...names.map(identity => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.identity = identity;
      button.textContent = identity;
      button.setAttribute("aria-pressed", String(name === identity));
      return button;
    }));
    $("name-rename").hidden = !name;
    $("name-rename").textContent = name ? "把「" + name + "」改成這個名字" : "改名";
    $("name-dialog").showModal();
    (recent.firstElementChild || input).focus();
  }

  function submitVote(id) {
    const ids = NahaCatalog.itemIds(id);
    const active = ids.filter(key => selectedVote(key, false));
    const targets = active.length ? active : [ids[0]];
    queue(...targets.map(card => ({ file: "votes", card, name, selected: !active.length })));
  }

  function vote(id) {
    const item = catalogIndex.get(NahaCatalog.primaryId(id));
    const card = cardOf(id);
    if (!item && !card) return;
    if (name) return submitVote(id);
    askName(() => { submitVote(id); render(); }, "儲存並投票");
  }

  $("vote-confirm-dialog").addEventListener("close", () => { confirmVoteId = ""; });
  $("vote-confirm-form").addEventListener("submit", event => {
    event.preventDefault();
    const id = confirmVoteId;
    $("vote-confirm-dialog").close();
    if (id && name) submitVote(id);
  });

  function renderComments() {
    const ids = NahaCatalog.itemIds(discussion.id);
    const items = ids.flatMap(id => list(shared.comments, id));
    const drafts = pending.filter(action => action.file === "comments" && ids.includes(action.card));
    $("comments-list").innerHTML = items.length || drafts.length
      ? items.map(comment => {
        const time = Date.parse(comment?.ts);
        return `<div class="comment"><b>${e(plain(comment?.n))}</b>${Number.isFinite(time) ? `<time>${e(dateFormat.format(time))}</time>` : ""}<p>${e(plain(comment?.t))}</p></div>`;
      }).join("") + drafts.map(comment =>
        `<div class="comment"><b>${e(comment.name)}</b><time>${comment.publish ? (syncError ? "待送出" : "送出中…") : "本機草稿"}</time><p>${e(comment.text)}</p></div>`
      ).join("")
      : '<p class="muted">這裡目前沒有留言。</p>';
  }

  function openDiscussion(id, title) {
    if (!validCard(id)) return;
    discussion = { id, title };
    $("comment-title").textContent = title + "・留言";
    $("comment-input").value = "";
    renderComments();
    $("comment-dialog").showModal();
  }

  function previewSchedule() {
    if (!choice) return null;
    const data = new FormData($("schedule-form"));
    const slot = data.get("slot");
    const duration = Number(data.get("duration"));
    const message = $("schedule-preview");
    let output = null;
    try {
      const base = pendingPlan(choice.id);
      const result = NahaPlan.insert(base, choice, slot, duration, name);
      if (result === base) throw new Error("這一站已在行程");
      const { margin, returnAt } = NahaPlan.forecast(NahaPlan.dayOf(result));
      const before = NahaPlan.forecast(NahaPlan.dayOf(base)).returnAt;
      message.textContent = returnAt === null ? marginText(margin)
        : `${before === null ? "" : "原估 " + NahaPlan.format(before) + "，"}加入後估計回港 ${NahaPlan.format(returnAt)} · ${marginText(margin)}`;
      message.classList.toggle("over", margin !== null && margin < 0);
      output = { slot, duration };
    } catch (error) {
      message.textContent = error.message;
      message.classList.remove("over");
    }
    $("schedule-submit").disabled = !output;
    return output;
  }

  function openSchedule(id) {
    const card = cardOf(id);
    if (!card?.stop) return;
    choice = card;
    const action = pending.find(action => action.file === "plan" && action.card === id);
    $("schedule-venue").textContent = card.venue;
    $("schedule-form").elements.slot.value = action?.slot || "afternoon";
    $("schedule-form").elements.duration.value = action?.duration || card.stop.min;
    previewSchedule();
    $("schedule-dialog").showModal();
  }

  $("name-dialog").addEventListener("close", () => { nameAction = null; });
  $("name-form").addEventListener("submit", event => {
    event.preventDefault();
    const input = $("member-name");
    const value = input.value.trim();
    if (!validName(value)) {
      input.setCustomValidity("請填 1–12 個字，尖括號請省略");
      input.reportValidity();
      return;
    }
    if (name && value !== name && !confirm(`這支手機綁定的是「${name}」。\n要改自己的名字請按「改名」。\n確定要換成「${value}」的身分嗎？`)) return;
    name = value;
    try { localStorage.setItem(nameKey, name); } catch {}
    const previousNames = readStorage(recentNamesKey, []);
    writeStorage(recentNamesKey, [...new Set([name, ...(Array.isArray(previousNames) ? previousNames : [])])]);
    shoppingProfiles.delete(name);
    void syncCloudShop(name).catch(() => {});
    const action = nameAction;
    nameAction = null;
    $("name-dialog").close();
    if (action) action();
    else render();
  });
  $("name-rename").addEventListener("click", async () => {
    const input = $("member-name"), button = $("name-rename");
    const next = input.value.trim();
    if (!name || next === name) { input.focus(); return; }
    if (!validName(next)) {
      input.setCustomValidity("請填 1–12 個字，尖括號請省略");
      input.reportValidity();
      return;
    }
    const taken = [...cloudNames, ...readStorage(recentNamesKey, [])].includes(next);
    const message = taken
      ? `「${next}」已經有人用了。改名後「${name}」的投票、留言、分帳、採買清單會併進「${next}」，確定嗎？`
      : `把「${name}」改成「${next}」？投票、留言、分帳、採買清單都會一起改。`;
    if (!confirm(message)) return;
    button.disabled = true;
    button.textContent = "改名中…";
    try {
      await RenameUser.run(name, next);
      name = next;
      shoppingProfiles.clear();
      cloudNames = cloudNames.filter(value => value !== next).concat(next);
      $("name-dialog").close();
      announce(`已改名為「${next}」`);
      void loadShared();
    } catch (error) {
      alert("改名沒有完成：" + (error.message || "連線失敗") + "。可以再按一次重試。");
    } finally {
      button.disabled = false;
    }
  });
  $("recent-names").addEventListener("click", event => {
    const identity = event.target.closest("[data-identity]")?.dataset.identity;
    if (!identity) return;
    $("member-name").setCustomValidity("");
    $("member-name").value = identity;
    $("name-form").requestSubmit();
  });
  $("member-name").addEventListener("input", () => $("member-name").setCustomValidity(""));
  document.addEventListener("submit", event => {
    const form = event.target.closest("[data-thread-form]");
    if (!form) return;
    event.preventDefault();
    const input = form.querySelector("input"), text = input.value.trim(), id = NahaCatalog.primaryId(form.dataset.threadForm);
    if (!text) return;
    askName(() => {
      queue({ file: "comments", card: id, name, text, ts: new Date().toISOString() });
      openThreads.add(form.dataset.threadForm);
      renderCatalog();
    }, "儲存並留言");
  });
  $("comment-form").addEventListener("submit", event => {
    event.preventDefault();
    const text = $("comment-input").value.trim();
    if (!text || !discussion) return;
    const id = NahaCatalog.primaryId(discussion.id);
    askName(() => {
      queue({ file: "comments", card: id, name, text, ts: new Date().toISOString() });
      $("comment-input").value = "";
    }, "儲存並留言");
  });
  $("schedule-form").addEventListener("input", previewSchedule);
  $("schedule-form").addEventListener("submit", event => {
    event.preventDefault();
    const preview = previewSchedule();
    if (!preview || !choice) return;
    const id = choice.id;
    const base = NahaPlan.revision(shared.plan);
    askName(() => {
      queue({ file: "plan", card: id, name, base, ...preview });
      $("schedule-dialog").close();
      if ($("catalog-dialog").open) $("catalog-dialog").close();
      showView("itinerary");
      $("itinerary-heading").focus();
    });
  });
  $("sync-button").addEventListener("click", () => void syncPending());
  $("identity-button").addEventListener("click", () => askName());
  $("catalog-shopping-toggle").addEventListener("click", event => toggleShoppingItem(event.currentTarget.dataset.shoppingItem));
  window.addEventListener("storage", event => {
    if (!name || event.key !== shoppingKey(name)) return;
    shoppingProfiles.delete(name);
    paintShoppingButtons();
    renderShopping();
    if ($("catalog-dialog").open) updateCatalogDetail();
  });
  $("reload-data").addEventListener("click", () => void loadShared());
  window.addEventListener("online", () => void syncPending());
  window.addEventListener("trip-sync-settings-changed", () => { renderSync(); void syncPending(); });
  function restoreRoute() {
    selectPort(portFromAddress());
    showView(location.hash.slice(1), false);
  }
  window.addEventListener("hashchange", restoreRoute);
  window.addEventListener("popstate", restoreRoute);

  document.addEventListener("click", event => {
    const target = event.target.closest("button, a");
    if (!target) return;
    const alternateClick = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (target.dataset.port && !alternateClick) {
      event.preventDefault();
      selectPort(OKINAWA_PORTS.find(item => item.id === target.dataset.port));
      showView($("port-page").dataset.view);
    } else if (target.matches("[data-close]")) target.closest("dialog").close();
    else if (target.hasAttribute("data-item-type")) {
      typeChoice = target.dataset.itemType;
      catalogPage = 0;
      renderCatalog();
      $("catalog-type-choices").querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    }
    else if (target.dataset.catalogFilter) {
      typeChoice = "";
      catalogGroup = target.dataset.catalogFilter;
      if (!market && catalogGroup === "all") $("catalog-yt").setAttribute("aria-pressed", "false");
      catalogPage = 0;
      renderCatalog();
    } else if (target.dataset.catalogItem) showCatalogItem(target.dataset.catalogItem);
    else if (target.dataset.shopSave) toggleShoppingItem(target.dataset.shopSave);
    else if (target.dataset.removeNote && name) {
      const profile = shoppingProfile();
      const id = target.dataset.removeNote;
      if (!profile.notes?.[id] || (!market && profile.notes[id].port !== port.id)) return;
      const notes = { ...profile.notes };
      const items = { ...profile.items };
      delete notes[id];
      delete items[id];
      const saved = saveShoppingProfile({ ...profile, notes, items });
      renderShopping();
      announce(saved ? "已移除品項" : "這次變更只保留在目前頁面");
    }
    else if (target.dataset.vote) vote(target.dataset.vote);
    else if (target.dataset.thread) {
      const id = target.dataset.thread;
      openThreads.has(id) ? openThreads.delete(id) : openThreads.add(id);
      renderCatalog();
      if (openThreads.has(id)) document.querySelector(`[data-thread-form="${CSS.escape(id)}"] input`)?.focus({ preventScroll: true });
    }
    else if (target.dataset.discuss) openDiscussion(target.dataset.discuss, target.dataset.title);
    else if (target.dataset.schedule) openSchedule(target.dataset.schedule);
    else if (target.dataset.openCard) showCatalogItem(target.dataset.openCard);
    else if (target.id === "shop-browse" && !alternateClick) {
      event.preventDefault();
      catalogGroup = market ? "all" : "gift";
      typeChoice = "";
      catalogPage = 0;
      $("catalog-query").value = "";
      selectStore("");
      $("catalog-mine").checked = false;
      $("catalog-yt").setAttribute("aria-pressed", "false");
      showView("discussion");
    }
    else if ((target.dataset.view || target.matches("a[href^='#']")) && panels.includes(target.hash.slice(1)) && !alternateClick) {
      event.preventDefault();
      showView(target.hash.slice(1));
    }
  });
  $("catalog-yt").addEventListener("click", event => {
    const button = event.currentTarget;
    button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true"));
    catalogPage = 0;
    renderCatalog();
  });
  $("catalog-query").addEventListener("input", () => {
    catalogPage = 0;
    renderCatalog();
  });
  $("catalog-store").addEventListener("click", () => {
    $("store-query").value = "";
    renderStoreOptions();
    $("store-dialog").showModal();
    $("store-title").focus();
  });
  $("store-query").addEventListener("input", renderStoreOptions);
  $("store-options").addEventListener("click", event => {
    const button = event.target.closest("[data-store-choice]");
    if (!button) return;
    selectStore(button.dataset.storeChoice);
    catalogPage = 0;
    renderCatalog();
    $("store-dialog").close();
  });
  for (const id of ["catalog-mine", "catalog-sort"]) {
    $(id).addEventListener("change", () => { catalogPage = 0; renderCatalog(); });
  }
  $("catalog-retry").addEventListener("click", () => void loadCatalog());
  for (const [id, offset] of [["catalog-prev", -1], ["catalog-next", 1]]) {
    $(id).addEventListener("click", () => {
      catalogPage += offset;
      renderCatalog();
    });
  }
  $("shop-pending").addEventListener("change", renderShopping);
  $("shop-note").addEventListener("input", renderNoteMatches);
  $("shop-note-matches").addEventListener("click", event => {
    const button = event.target.closest("[data-note-product]");
    if (button) addShoppingNote(catalogIndex.get(button.dataset.noteProduct));
  });
  $("shop-note-form").addEventListener("submit", event => {
    event.preventDefault();
    addShoppingNote(notePhotoMatches($("shop-note").value).exact);
  });
  $("shop-summary").addEventListener("click", event => {
    if (event.target.closest("#twd-toggle")) {
      twdOn = !twdOn;
      try { localStorage.setItem("okinawa-shop-twd", twdOn ? "1" : "0"); } catch {}
      renderShopping();
    } else if (event.target.closest("#twd-rate")) {
      const v = prompt("1 日圓等於多少台幣？", String(twdRate));
      const n = parseFloat(v);
      if (n > 0 && n < 5) { twdRate = n; try { localStorage.setItem("okinawa-shop-rate", String(n)); } catch {} renderShopping(); }
    }
  });
  $("shopping-list").addEventListener("click", event => {
    const step = event.target.closest("[data-qty]");
    if (step) {
      event.preventDefault();
      const profile = shoppingProfile(), id = step.dataset.qty;
      const card = { id, note: profile?.notes?.[id]?.title };
      setShopField("qty", id, Math.max(1, itemQty(profile, card) + +step.dataset.step));
      return;
    }
    const price = event.target.closest("[data-uprice]");
    if (price) {
      event.preventDefault();
      const value = prompt("單價（日圓），留空＝改回參考價", price.dataset.current || "");
      if (value === null) return;
      const n = +String(value).replace(/[^\d]/g, "");
      setShopField("price", price.dataset.uprice, n);
    }
  });
  $("shopping-list").addEventListener("change", event => {
    const id = event.target.dataset.bought;
    if (!id || !name) return;
    const profile = shoppingProfile();
    if (!hasShoppingItem(profile, id)) return;
    const items = { ...profile.items, [id]: event.target.checked };
    if (!saveShoppingProfile({ ...profile, items })) announce("這次勾選只保留在目前頁面");
    renderShopping();
    const next = Array.from($("shopping-list").querySelectorAll("[data-bought]"));
    (next.find(input => input.dataset.bought === id) || next[0] || $("shop-pending")).focus({ preventScroll: true });
  });

  $("itinerary-heading").tabIndex = -1;
  scheduleFrame.addEventListener("load", () => {
    const page = scheduleFrame.contentDocument;
    if (!page || page.URL !== scheduleFrame.src) return;
    const stylesheet = page.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = $("board-style").href;
    page.head.append(stylesheet);
    page.body.classList.add("board-theme", "embedded-board");
    page.getElementById("dayinfo")?.classList.add("dayinfo");
    for (const link of page.querySelectorAll('.topbar > a[href="index.html"], .topbar > a[href="guide.html"], .topbar > a[href="plan.html"]')) {
      link.style.display = "none";
    }
    TripBoardUI.mount(scheduleFrame);
    const matchBoardDate = event => {
      if (!event.target.closest(".day")) return;
      const next = OKINAWA_PORTS.find(item => item.date === scheduleFrame.contentWindow.curDay);
      if (!next || next === port) return;
      selectPort(next);
      showView("schedule", false);
      history.pushState(null, "", routeURL(port.id, "schedule"));
    };
    for (const id of ["days", "mapdays"]) page.getElementById(id)?.addEventListener("click", matchBoardDate);
    alignSchedule();
  });
  if (market) refreshRanks = OkinawaRankView(paintShoppingButtons, title => {
    const item = catalogIndex.get(rankedIds.get(title));
    return item?.photo || (item?.image && !item.imageIsCover ? { url: item.image } : undefined);
  });
  if (!market && new URLSearchParams(location.search).has("port")) writeStorage(lastPortKey, port.id);
  updatePortHeader();
  updatePortCatalog();
  const initialView = location.hash.slice(1) || new URLSearchParams(location.search).get("view") || "";
  showView(initialView, false);
  if (!market && initialView === "discussion") {
    window.addEventListener("load", () => window.scrollTo(0, 0), { once: true });
  }
  void loadShared();
  render();
});
