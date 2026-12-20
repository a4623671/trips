/* 札幌站的排行畫面：從沖繩站 shopping-ranks.js 複製來改。
   改了兩處：分類可以自訂兩個榜單按鈕的名字（sourceLabels），沒有資料的榜單按鈕會藏起來；
   榜單項目第 3 欄是數字才當成 YouTube 影片，否則照「來源網站」顯示。 */
const HokkaidoRankView = ((onRender, catalogPhoto) => {
  const { groups: allGroups, sources, youtube, tags = {} } = OkinawaShoppingRanks;
  // hidden 的分類不顯示在排行，資料仍供「我的採買」辨認舊品項
  const groups = allGroups.filter(entry => !entry.hidden);
  const tagIcons = { ok: "✅", caution: "⚠️", no: "❌", other: "ℹ️", unknown: "❔", meat: "🍖", drink: "🥤", ice: "🍨", candy: "🍬", cake: "🍰", cookie: "🍪" };
  const groupMenu = document.getElementById("rank-groups");
  const sourceMenu = document.getElementById("rank-sources");
  const list = document.getElementById("rank-list");
  const zoneMenu = document.getElementById("rank-zones");
  const zoneNote = document.getElementById("rank-zone-note");
  // 電器依電壓標籤分兩區；沒有標籤的一律歸到有疑慮
  const zoneOf = ([title]) => ["ok", "other"].includes(tags[title]?.[0]) ? "direct" : "check";
  let zone = "direct";
  let group = groups.find(entry => entry.id === new URLSearchParams(location.search).get("category")) || groups[0];
  let source = "video";

  const preview = document.getElementById("rank-photo-dialog");
  const previewTitle = document.getElementById("rank-photo-title");
  const previewImage = document.getElementById("rank-photo-large");
  const previewLabel = document.getElementById("rank-photo-caption");
  const previewSource = document.getElementById("rank-photo-source");
  const previewError = document.getElementById("rank-photo-error");

  function openPhoto(title, photo) {
    previewTitle.textContent = title;
    previewImage.alt = photo.alt || title;
    previewImage.hidden = false;
    previewError.hidden = true;
    previewLabel.textContent = photo.label || "";
    previewLabel.hidden = !photo.label;
    previewSource.hidden = !photo.source;
    if (photo.source) previewSource.href = photo.source;
    else previewSource.removeAttribute("href");
    previewImage.src = photo.url;
    preview.showModal();
  }

  previewImage.addEventListener("error", () => {
    previewImage.hidden = true;
    previewError.hidden = false;
  });

  for (const entry of groups) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = entry.label;
    button.dataset.group = entry.id;
    groupMenu.append(button);
  }

  function render() {
    for (const button of groupMenu.children) button.setAttribute("aria-pressed", String(button.dataset.group === group.id));
    if (!Array.isArray(group[source]) || !group[source].length) source = ["video", "taiwan"].find(key => Array.isArray(group[key]) && group[key].length) || "video";
    const labels = group.sourceLabels || { video: "YouTuber 推薦", taiwan: "網友推薦" };
    for (const button of sourceMenu.children) {
      button.setAttribute("aria-pressed", String(button.dataset.source === source));
      button.textContent = labels[button.dataset.source] || button.textContent;
      button.hidden = !(Array.isArray(group[button.dataset.source]) && group[button.dataset.source].length);
    }
    document.getElementById("rank-focus").textContent = group.focus;
    const split = group.id === "electronics";
    let entries = group[source];
    zoneMenu.hidden = !split;
    zoneNote.hidden = !split || zone !== "check";
    if (split) {
      for (const button of zoneMenu.children) {
        button.setAttribute("aria-pressed", String(button.dataset.zone === zone));
        button.querySelector("span").textContent = "（" + entries.filter(entry => zoneOf(entry) === button.dataset.zone).length + "）";
      }
      entries = entries.filter(entry => zoneOf(entry) === zone);
    }
    list.setAttribute("aria-label", "推薦排行 " + entries.length + " 項");
    list.replaceChildren(...entries.map(([title, key, detail, note]) => {
      const isVideo = source === "video" && typeof detail === "number";
      const item = document.createElement("li");
      const name = document.createElement("h2");
      name.textContent = title;
      const description = document.createElement("p");
      description.textContent = isVideo ? note : detail;
      const link = document.createElement("a");
      link.className = "text-link rank-source";
      link.target = "_blank";
      link.rel = "noopener";
      if (isVideo) {
        const video = youtube(key, detail);
        link.href = "https://www.youtube.com/watch?v=" + video.id + (video.start ? "&t=" + video.start + "s" : "");
        const icon = document.createElement("img");
        icon.src = "images/youtube-icon.png";
        icon.alt = "YouTube";
        icon.width = 22;
        icon.height = 19;
        link.append(icon, video.author, video.taiwan ? " · 台灣創作者" : "");
      } else {
        const [label, url] = sources[key];
        link.href = url;
        link.textContent = label + " ↗";
      }
      const photo = OkinawaShoppingPhotos.get(title) || catalogPhoto(title);
      const media = document.createElement(photo ? "button" : "div");
      media.className = "rank-photo photo-frame";
      if (photo) {
        media.type = "button";
        media.setAttribute("aria-label", "放大" + title + "商品照");
        media.setAttribute("aria-haspopup", "dialog");
        media.addEventListener("click", () => openPhoto(title, photo));
      }
      const missing = document.createElement("span");
      missing.className = "photo-message";
      missing.textContent = "暫無商品照";
      missing.hidden = Boolean(photo);
      if (photo) {
        const image = document.createElement("img");
        image.src = photo.url;
        image.alt = photo.alt || title;
        image.loading = "lazy";
        image.decoding = "async";
        image.addEventListener("error", () => {
          image.hidden = true;
          missing.hidden = false;
          media.disabled = true;
          media.querySelector(".rank-photo-label")?.remove();
        }, { once: true });
        media.append(image);
      }
      media.append(missing);
      if (photo?.label) {
        const label = document.createElement("span");
        label.className = "rank-photo-label";
        label.textContent = photo.label;
        media.append(label);
      }
      const save = document.createElement("button");
      save.type = "button";
      save.className = "shop-save rank-save";
      save.dataset.rankTitle = title;
      save.disabled = true;
      save.textContent = "＋ 加入採買";
      const info = document.createElement("div");
      info.append(name);
      const tag = tags[title];
      if (tag) {
        const badge = document.createElement("p");
        badge.className = "rank-tag rank-tag-" + tag[0];
        badge.textContent = tagIcons[tag[0]] + " " + tag[1];
        info.append(badge);
      }
      info.append(description, link, save);
      item.append(media, info);
      return item;
    }));
    onRender();
  }

  groupMenu.addEventListener("click", event => {
    const button = event.target.closest("[data-group]");
    if (!button) return;
    group = groups.find(entry => entry.id === button.dataset.group);
    render();
  });
  sourceMenu.addEventListener("click", event => {
    const button = event.target.closest("[data-source]");
    if (!button) return;
    source = button.dataset.source;
    render();
  });
  zoneMenu.addEventListener("click", event => {
    const button = event.target.closest("[data-zone]");
    if (!button) return;
    zone = button.dataset.zone;
    render();
  });
  render();
  return render;
});
