const DB_NAME = "couple-life-records";
const DB_VERSION = 1;
const PHOTO_STORE = "photos";
const DIARY_KEY = "couple.diaries";
const SETTINGS_KEY = "couple.settings";
const PRESENCE_KEY = "couple.presence";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const state = {
  viewer: localStorage.getItem("couple.viewer") || "me",
  settings: readJson(SETTINGS_KEY, {
    meName: "我",
    partnerName: "TA",
    anniversaryDate: "",
  }),
  diaries: readJson(DIARY_KEY, []),
  presence: readJson(PRESENCE_KEY, {
    me: { online: true, lastActive: Date.now() },
    partner: { online: false, lastActive: 0 },
  }),
  db: null,
};

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PHOTO_STORE)) {
        db.createObjectStore(PHOTO_STORE, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function getPhotos() {
  return new Promise((resolve, reject) => {
    const transaction = state.db.transaction(PHOTO_STORE, "readonly");
    const store = transaction.objectStore(PHOTO_STORE);
    const request = store.getAll();

    request.onsuccess = () => {
      const photos = request.result.sort((a, b) => b.createdAt - a.createdAt);
      resolve(photos);
    };
    request.onerror = () => reject(request.error);
  });
}

function savePhoto(photo) {
  return new Promise((resolve, reject) => {
    const transaction = state.db.transaction(PHOTO_STORE, "readwrite");
    transaction.objectStore(PHOTO_STORE).put(photo);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}

function deletePhoto(id) {
  return new Promise((resolve, reject) => {
    const transaction = state.db.transaction(PHOTO_STORE, "readwrite");
    transaction.objectStore(PHOTO_STORE).delete(id);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function formatDate(timestamp) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

function statusText(person) {
  const info = state.presence[person];
  if (!info?.online) {
    return info?.lastActive ? `离线，最后活跃 ${formatDate(info.lastActive)}` : "离线";
  }

  const seconds = Math.max(0, Math.floor((Date.now() - info.lastActive) / 1000));
  if (seconds < 90) return "在线中";
  return `在线，${Math.floor(seconds / 60)} 分钟前活跃`;
}

function currentName(person) {
  return person === "me" ? state.settings.meName : state.settings.partnerName;
}

function renderSettings() {
  $("#meName").value = state.settings.meName;
  $("#partnerName").value = state.settings.partnerName;
  $("#anniversaryDate").value = state.settings.anniversaryDate;
  $("#meNameLabel").textContent = state.settings.meName;
  $("#partnerNameLabel").textContent = state.settings.partnerName;
  $(".avatar").textContent = state.settings.meName.slice(0, 2) || "我";
  $(".avatar.partner").textContent = state.settings.partnerName.slice(0, 2) || "TA";

  if (!state.settings.anniversaryDate) {
    $("#daysTogether").textContent = "0 天";
    $("#sinceText").textContent = "设置纪念日后开始计数";
    return;
  }

  const start = new Date(`${state.settings.anniversaryDate}T00:00:00`);
  const today = new Date();
  const diff = today.setHours(0, 0, 0, 0) - start.getTime();
  const days = Math.max(0, Math.floor(diff / 86400000) + 1);
  $("#daysTogether").textContent = `${days} 天`;
  $("#sinceText").textContent = `从 ${state.settings.anniversaryDate} 开始`;
}

function renderPresence() {
  $("#meStatus").textContent = statusText("me");
  $("#partnerStatus").textContent = statusText("partner");

  ["me", "partner"].forEach((person) => {
    const card = document.querySelector(`[data-person-card="${person}"]`);
    card.classList.toggle("online", Boolean(state.presence[person]?.online));
  });

  $$(".segment").forEach((button) => {
    button.classList.toggle("active", button.dataset.viewer === state.viewer);
  });

  const current = state.presence[state.viewer];
  $(".status-dot").classList.toggle("live", Boolean(current?.online));
  $("#toggleCurrentStatus").title = `${currentName(state.viewer)}：${current?.online ? "在线" : "离线"}`;
}

async function renderPhotos() {
  const gallery = $("#gallery");
  const template = $("#photoTemplate");
  const photos = await getPhotos();
  gallery.innerHTML = "";

  photos.forEach((photo) => {
    const node = template.content.firstElementChild.cloneNode(true);
    const image = node.querySelector("img");
    image.src = photo.dataUrl;
    image.alt = photo.name || "上传的生活照片";
    node.querySelector("span").textContent = formatDate(photo.createdAt);
    node.querySelector("button").addEventListener("click", async () => {
      await deletePhoto(photo.id);
      renderPhotos();
    });
    gallery.append(node);
  });
}

function renderDiaries() {
  const list = $("#diaryList");
  const template = $("#diaryTemplate");
  list.innerHTML = "";
  $("#diaryCount").textContent = `${state.diaries.length} 篇`;

  state.diaries
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt)
    .forEach((diary) => {
      const node = template.content.firstElementChild.cloneNode(true);
      node.querySelector("time").dateTime = new Date(diary.createdAt).toISOString();
      node.querySelector("time").textContent = `${formatDate(diary.createdAt)} · ${diary.author}`;
      node.querySelector("h4").textContent = diary.title;
      node.querySelector("p").textContent = diary.content;
      node.querySelector("button").addEventListener("click", () => {
        state.diaries = state.diaries.filter((item) => item.id !== diary.id);
        writeJson(DIARY_KEY, state.diaries);
        renderDiaries();
      });
      list.append(node);
    });
}

async function handlePhotoFiles(files) {
  const imageFiles = [...files].filter((file) => file.type.startsWith("image/"));
  for (const file of imageFiles) {
    const dataUrl = await fileToDataUrl(file);
    await savePhoto({
      id: crypto.randomUUID(),
      name: file.name,
      dataUrl,
      createdAt: Date.now(),
      author: currentName(state.viewer),
    });
  }
  renderPhotos();
}

function markActive() {
  const current = state.presence[state.viewer] || {};
  state.presence[state.viewer] = {
    ...current,
    online: true,
    lastActive: Date.now(),
  };
  writeJson(PRESENCE_KEY, state.presence);
  renderPresence();
}

function bindEvents() {
  $("#openPhotoPicker").addEventListener("click", () => $("#photoInput").click());
  $("#focusDiary").addEventListener("click", () => $("#diaryTitle").focus());
  $("#photoInput").addEventListener("change", (event) => {
    handlePhotoFiles(event.target.files);
    event.target.value = "";
  });

  $("#settingsForm").addEventListener("submit", (event) => {
    event.preventDefault();
    state.settings = {
      meName: $("#meName").value.trim() || "我",
      partnerName: $("#partnerName").value.trim() || "TA",
      anniversaryDate: $("#anniversaryDate").value,
    };
    writeJson(SETTINGS_KEY, state.settings);
    renderSettings();
    renderPresence();
  });

  $("#diaryForm").addEventListener("submit", (event) => {
    event.preventDefault();
    state.diaries.push({
      id: crypto.randomUUID(),
      title: $("#diaryTitle").value.trim(),
      content: $("#diaryContent").value.trim(),
      author: currentName(state.viewer),
      createdAt: Date.now(),
    });
    writeJson(DIARY_KEY, state.diaries);
    event.target.reset();
    renderDiaries();
  });

  $$(".segment").forEach((button) => {
    button.addEventListener("click", () => {
      state.viewer = button.dataset.viewer;
      localStorage.setItem("couple.viewer", state.viewer);
      markActive();
    });
  });

  $("#toggleCurrentStatus").addEventListener("click", () => {
    const info = state.presence[state.viewer] || {};
    state.presence[state.viewer] = {
      ...info,
      online: !info.online,
      lastActive: Date.now(),
    };
    writeJson(PRESENCE_KEY, state.presence);
    renderPresence();
  });

  window.addEventListener("focus", markActive);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") markActive();
  });
}

async function init() {
  state.db = await openDatabase();
  bindEvents();
  renderSettings();
  renderPresence();
  renderDiaries();
  await renderPhotos();
  markActive();
  setInterval(renderPresence, 30000);
  setInterval(markActive, 60000);
}

init().catch((error) => {
  console.error(error);
  alert("页面初始化失败，请检查浏览器是否支持 IndexedDB。");
});
