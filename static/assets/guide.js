"use strict";

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const root = document.documentElement;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

/* ---------- Small helpers ---------- */

const toastEl = $("#toast");
let toastTimer;
function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
}

function setCount(name, value) {
  for (const el of $$(`[data-count="${name}"]`)) el.textContent = value;
}

function readStore(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/* ---------- Scroll scenes ---------- */

const liveScenes = new Set();
let framePending = false;

const routeSvg = $(".route-map");
const routeLine = $("#route-line");
const routeYou = $("#route-you");
const routeLength = routeLine.getTotalLength();
const routeSamples = Array.from({ length: 321 }, (_, i) => routeLine.getPointAtLength(routeLength * i / 320));
const routeStops = $$(".route-stop").map(el => {
  const x = Number(el.dataset.x);
  const y = Number(el.dataset.y);
  let best = 0;
  let distance = Infinity;
  routeSamples.forEach((point, i) => {
    const d = (point.x - x) ** 2 + (point.y - y) ** 2;
    if (d < distance) { distance = d; best = i / 320; }
  });
  return { el, at: best };
});

function drawRoute(viewport) {
  const box = routeSvg.getBoundingClientRect();
  // Keep the pen tip a little below the middle of the screen, so the line draws at reading pace.
  const targetY = clamp((viewport * 0.6 - box.top) / box.height) * 680;
  let index = routeSamples.findIndex(point => point.y >= targetY);
  if (index < 0) index = 320;
  if (targetY <= routeSamples[0].y) index = 0;
  const drawn = index / 320;
  const point = routeSamples[index];
  routeSvg.style.setProperty("--d", drawn.toFixed(4));
  routeSvg.style.setProperty("--you", drawn > 0.004 && drawn < 0.996 ? 1 : 0);
  routeYou.setAttribute("transform", `translate(${point.x.toFixed(1)} ${point.y.toFixed(1)})`);
  for (const stop of routeStops) stop.el.style.setProperty("--on", drawn >= stop.at - 0.006 ? 1 : 0);
}

function frame() {
  framePending = false;
  const viewport = innerHeight;
  const range = root.scrollHeight - viewport;
  root.style.setProperty("--scroll", range > 0 ? clamp(scrollY / range).toFixed(4) : "0");
  root.classList.toggle("past-cover", scrollY > viewport * 0.5);
  if (reduceMotion) return;
  for (const el of liveScenes) {
    const kind = el.dataset.scene;
    if (kind === "pin") {
      const top = el.parentElement.getBoundingClientRect().top;
      el.style.setProperty("--p", clamp(-top / viewport).toFixed(4));
      el.style.setProperty("--e", clamp((viewport - top) / viewport).toFixed(4));
    } else if (kind === "route") {
      drawRoute(viewport);
    } else {
      const box = el.getBoundingClientRect();
      el.style.setProperty("--p", clamp((viewport - box.top) / (viewport + box.height)).toFixed(4));
    }
  }
}

function queueFrame() {
  if (framePending) return;
  framePending = true;
  requestAnimationFrame(frame);
}

if (reduceMotion) {
  routeSvg.style.setProperty("--d", 1);
  for (const stop of routeStops) stop.el.style.setProperty("--on", 1);
}

const sceneObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) liveScenes.add(entry.target);
    else liveScenes.delete(entry.target);
  }
  queueFrame();
}, { rootMargin: "15% 0px" });
for (const scene of $$("[data-scene]")) sceneObserver.observe(scene);
addEventListener("scroll", queueFrame, { passive: true });
addEventListener("resize", queueFrame);
queueFrame();

const riseObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add("in");
    riseObserver.unobserve(entry.target);
  }
}, { rootMargin: "0px 0px -6% 0px", threshold: 0.05 });
for (const el of $$(".rise")) riseObserver.observe(el);

/* ---------- Where am I ---------- */

const nowEl = $("#now");
let currentStop = null;
const nowObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const section = entry.target;
    if (section.dataset.stop) currentStop = section.dataset.stop;
    if (nowEl.textContent === section.dataset.now) continue;
    nowEl.textContent = section.dataset.now;
    nowEl.classList.remove("swap");
    void nowEl.offsetWidth;
    nowEl.classList.add("swap");
  }
}, { rootMargin: "-45% 0px -45% 0px" });
for (const section of $$("[data-now]")) nowObserver.observe(section);

const veil = document.createElement("div");
veil.className = "veil";
document.body.append(veil);

function jumpTo(target) {
  const el = typeof target === "string" ? document.getElementById(target) : target;
  if (!el) return;
  const y = el.id === "top" ? 0 : el.getBoundingClientRect().top + scrollY;
  history.replaceState(null, "", el.id === "top" ? location.pathname : "#" + el.id);
  if (reduceMotion) return scrollTo(0, y);
  if (Math.abs(y - scrollY) < innerHeight * 2.2) return scrollTo({ top: y, behavior: "smooth" });
  // A long way to go: dip to black, land, and lift, like a cut between scenes.
  veil.classList.add("on");
  setTimeout(() => {
    scrollTo(0, y);
    requestAnimationFrame(() => setTimeout(() => veil.classList.remove("on"), 90));
  }, 230);
}

/* ---------- Sheets and dialogs ---------- */

function openSheet(id) {
  const dialog = document.getElementById(id);
  if (!dialog || dialog.open) return dialog;
  dialog.classList.remove("closing");
  dialog.style.transform = "";
  dialog.style.transition = "";
  dialog.showModal();
  root.classList.add("locked");
  return dialog;
}

function closeSheet(dialog, instant = false) {
  if (!dialog?.open) return;
  if (instant || reduceMotion || !dialog.classList.contains("sheet")) return dialog.close();
  dialog.classList.add("closing");
  setTimeout(() => {
    dialog.classList.remove("closing");
    dialog.close();
  }, 250);
}

for (const dialog of $$("dialog")) {
  dialog.addEventListener("close", () => {
    if (!$("dialog[open]")) root.classList.remove("locked");
  });
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    closeSheet(dialog);
  });
  dialog.addEventListener("click", event => {
    if (event.target === dialog) closeSheet(dialog);
  });
}

// Pull a sheet down by its header to dismiss it.
for (const head of $$(".sheet-head")) {
  const dialog = head.closest("dialog");
  let startY = null;
  let delta = 0;
  head.addEventListener("pointerdown", event => {
    if (event.target.closest("button")) return;
    startY = event.clientY;
    delta = 0;
    head.setPointerCapture(event.pointerId);
    dialog.style.transition = "none";
  });
  head.addEventListener("pointermove", event => {
    if (startY === null) return;
    delta = Math.max(0, event.clientY - startY);
    dialog.style.transform = `translate3d(0, ${delta}px, 0)`;
  });
  const release = () => {
    if (startY === null) return;
    startY = null;
    dialog.style.transition = "transform .3s";
    if (delta > 90) closeSheet(dialog);
    else dialog.style.transform = "";
  };
  head.addEventListener("pointerup", release);
  head.addEventListener("pointercancel", release);
}

function showTrip(id) {
  for (const tab of $$("[data-trip]")) {
    const selected = tab.dataset.trip === id;
    tab.setAttribute("aria-selected", String(selected));
    if (selected) tab.scrollIntoView({ inline: "center", block: "nearest" });
  }
  for (const panel of $$("[data-trip-panel]")) panel.hidden = panel.dataset.tripPanel !== id;
  $("#sheet-trip .sheet-body").scrollTop = 0;
}

function showSegment(button) {
  const sheet = button.closest("dialog");
  for (const tab of $$("[data-seg]", sheet)) tab.setAttribute("aria-selected", String(tab === button));
  for (const panel of $$("[data-seg-panel]", sheet)) panel.hidden = panel.dataset.segPanel !== button.dataset.seg;
  $(".sheet-body", sheet).scrollTop = 0;
}

function showBigName(zh, en) {
  $("#bigname-zh").textContent = zh;
  $("#bigname-en").textContent = en ?? "";
  $("#bigname-amap").href = `https://uri.amap.com/search?keyword=${encodeURIComponent(zh)}&view=list&callnative=1&src=ChinaTravelGuide`;
  openSheet("bigname");
}

async function shareGuide() {
  const url = location.origin + location.pathname;
  try {
    if (navigator.share) return await navigator.share({ title: document.title, url });
    await navigator.clipboard.writeText(url);
    toast("Link copied");
  } catch (error) {
    if (error?.name !== "AbortError") toast(url);
  }
}

/* ---------- Photo viewer ---------- */

const lightboxRow = $("#lightbox-row");
const lightboxCount = $("#lightbox-count");

function updateLightboxCount() {
  const total = lightboxRow.children.length;
  const index = Math.round(lightboxRow.scrollLeft / Math.max(1, lightboxRow.clientWidth)) + 1;
  lightboxCount.textContent = total > 1 ? `${clamp(index, 1, total)} / ${total}` : "";
}

function openLightbox(items, index = 0) {
  lightboxRow.replaceChildren(...items.map(item => {
    const figure = document.createElement("figure");
    const image = new Image();
    image.src = item.src;
    image.alt = item.alt ?? "";
    const caption = document.createElement("figcaption");
    caption.textContent = item.caption ?? "";
    if (item.credit) {
      const credit = document.createElement("a");
      credit.href = item.credit;
      credit.textContent = `Photo · ${item.author} ↗`;
      caption.append(credit);
    }
    figure.append(image, caption);
    return figure;
  }));
  openSheet("lightbox");
  lightboxRow.scrollLeft = Math.max(0, index) * lightboxRow.clientWidth;
  updateLightboxCount();
}
lightboxRow.addEventListener("scroll", updateLightboxCount, { passive: true });
$("#lightbox").addEventListener("keydown", event => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  lightboxRow.scrollBy({ left: (event.key === "ArrowLeft" ? -1 : 1) * lightboxRow.clientWidth, behavior: "smooth" });
});

/* ---------- Departure checklist ---------- */

const checks = $$("[data-check]");
const checkKey = "china-beyond-the-tourist-trail.checklist.v1";
const checkCount = $("#check-count");
const checkProgress = $("#check-progress");
const resetChecks = $("#reset-checklist");
const storageStatus = $("#storage-status");

function updateChecklist(save) {
  const done = checks.filter(input => input.checked).map(input => input.dataset.check);
  checkProgress.max = checks.length;
  checkProgress.value = done.length;
  checkCount.textContent = done.length === checks.length ? "All set. Have a good flight." : `${done.length} of ${checks.length} ready`;
  resetChecks.disabled = done.length === 0;
  setCount("checks", done.length);
  setCount("checks-total", checks.length);
  const left = checks.length - done.length;
  setCount("checks-left", left);
  for (const badge of $$('[data-count="checks-left"]')) badge.hidden = left === 0;
  if (save && !writeStore(checkKey, done)) {
    storageStatus.textContent = "This browser is blocking storage, so ticks last for this visit only.";
  }
}
const savedChecks = readStore(checkKey, []);
if (Array.isArray(savedChecks)) for (const input of checks) input.checked = savedChecks.includes(input.dataset.check);
for (const input of checks) input.addEventListener("change", () => updateChecklist(true));
resetChecks.addEventListener("click", () => {
  for (const input of checks) input.checked = false;
  updateChecklist(true);
});
updateChecklist(false);

/* ---------- Journal: stamps ---------- */

const places = Object.fromEntries($$("#compose-place option").map(option => [option.value, option.textContent.split(" · ")[0]]));
const visitKey = "china-beyond-the-tourist-trail.visited.v1";
let visited = readStore(visitKey, {});
const shortDate = iso => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

function paintVisits(justStamped) {
  for (const button of $$("[data-visit]")) {
    const on = Boolean(visited[button.dataset.visit]);
    button.setAttribute("aria-pressed", String(on));
    if (on && button.dataset.visit === justStamped) {
      button.classList.remove("thud");
      void button.offsetWidth;
      button.classList.add("thud");
    }
  }
  for (const label of $$("[data-visit-date]")) {
    const id = label.dataset.visitDate;
    label.dataset.idle ??= label.textContent;
    label.textContent = visited[id] ? shortDate(visited[id]) : label.dataset.idle;
  }
  for (const mark of $$("[data-visited-mark]")) mark.classList.toggle("visited", Boolean(visited[mark.dataset.visitedMark]));
  setCount("stamps", Object.keys(visited).length);
}

function toggleVisit(id) {
  if (visited[id]) {
    if (!confirm(`Remove the ${places[id]} stamp?`)) return;
    delete visited[id];
  } else {
    visited[id] = new Date().toISOString();
    navigator.vibrate?.(30);
    toast(`Stamped: ${places[id]}`);
  }
  writeStore(visitKey, visited);
  paintVisits(id);
}
paintVisits();

/* ---------- Journal: moments, kept in this browser ---------- */

const journalDb = (() => {
  let opening;
  const open = () => opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("china-journal", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("moments", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const run = (mode, action) => open().then(db => new Promise((resolve, reject) => {
    const transaction = db.transaction("moments", mode);
    const request = action(transaction.objectStore("moments"));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
  }));
  return {
    all: () => run("readonly", store => store.getAll()),
    put: moment => run("readwrite", store => store.put(moment)),
    remove: id => run("readwrite", store => store.delete(id))
  };
})();

const kindLabels = { photo: "Photo", selfie: "Selfie", food: "Food", note: "Note" };
const kindHints = {
  photo: "What are we looking at?",
  selfie: "Where are you, and how is it going?",
  food: "What did you eat? Was it good?",
  note: "What happened today?"
};
let moments = [];
const photoUrls = new Map();

function photoBlob(photo) {
  return new Blob([photo.buf], { type: photo.type });
}

function photoUrl(moment, index) {
  const key = `${moment.id}:${index}`;
  if (!photoUrls.has(key)) photoUrls.set(key, URL.createObjectURL(photoBlob(moment.photos[index])));
  return photoUrls.get(key);
}

function iconButton(name, label, action, id) {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.dataset[action] = id;
  button.innerHTML = $(`#icon-${name}`).innerHTML;
  return button;
}

function momentCard(moment, showPlace) {
  const card = document.createElement("article");
  card.className = "moment";
  if (moment.photos.length) {
    const grid = document.createElement("div");
    grid.className = `moment-photos n${Math.min(moment.photos.length, 4)}`;
    moment.photos.slice(0, 4).forEach((_, index) => {
      const shot = document.createElement("button");
      shot.type = "button";
      shot.className = "shot";
      shot.dataset.moment = moment.id;
      shot.dataset.index = index;
      shot.setAttribute("aria-label", "Open photo");
      const image = new Image();
      image.src = photoUrl(moment, index);
      image.alt = moment.text || `${kindLabels[moment.kind]} from ${places[moment.place]}`;
      image.loading = "lazy";
      shot.append(image);
      grid.append(shot);
    });
    card.append(grid);
  }
  if (moment.text) {
    const text = document.createElement("p");
    text.className = "moment-text";
    text.textContent = moment.text;
    card.append(text);
  }
  const meta = document.createElement("div");
  meta.className = "moment-meta";
  const kind = document.createElement("b");
  kind.textContent = kindLabels[moment.kind] ?? "Moment";
  const where = document.createElement("span");
  where.textContent = [showPlace ? places[moment.place] : null, shortDate(moment.at)].filter(Boolean).join(" · ");
  meta.append(kind, where);
  if (navigator.share) meta.append(iconButton("share", "Share this moment", "shareMoment", moment.id));
  meta.append(iconButton("trash", "Delete this moment", "deleteMoment", moment.id));
  card.append(meta);
  return card;
}

function renderMoments() {
  for (const list of $$("[data-moments]")) {
    const place = list.dataset.moments;
    const own = moments.filter(moment => place === "*" || moment.place === place);
    list.replaceChildren(...own.map(moment => momentCard(moment, place === "*")));
  }
  setCount("moments", moments.length);
  $("#journal-empty").hidden = moments.length > 0;
  $("#export-journal").hidden = moments.length === 0;
}

async function deleteMoment(id) {
  if (!confirm("Delete this moment from your journal?")) return;
  await journalDb.remove(id);
  moments = moments.filter(moment => moment.id !== id);
  for (const [key, url] of photoUrls) {
    if (key.startsWith(id + ":")) { URL.revokeObjectURL(url); photoUrls.delete(key); }
  }
  renderMoments();
  toast("Deleted");
}

function momentFiles(moment) {
  return moment.photos.map((photo, index) => new File([photo.buf], `china-${moment.place}-${index + 1}.jpg`, { type: photo.type }));
}

async function shareMoment(id) {
  const moment = moments.find(item => item.id === id);
  if (!moment) return;
  const text = [moment.text, `${places[moment.place]}, ${shortDate(moment.at)}`].filter(Boolean).join("\n");
  const files = momentFiles(moment);
  try {
    if (files.length && navigator.canShare?.({ files })) await navigator.share({ files, text });
    else await navigator.share({ text });
  } catch (error) {
    if (error?.name !== "AbortError") toast("Sharing is not available here");
  }
}

/* ---------- Journal: composer ---------- */

const composeForm = $("#compose-form");
const composeThumbs = $("#compose-thumbs");
const composeAdd = $("#compose-add");
const composeText = $("#compose-text");
const composeStatus = $("#compose-status");
const composeSave = $("#compose-save");
const pickPhoto = $("#pick-photo");
const pickSelfie = $("#pick-selfie");
let pending = [];

async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.84));
    return blob ?? file;
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function addFiles(files) {
  for (const file of files) {
    if (!file.type.startsWith("image/")) continue;
    const slot = document.createElement("div");
    slot.className = "thumb busy";
    composeThumbs.insertBefore(slot, composeAdd);
    const blob = await shrink(file);
    const item = { blob, url: URL.createObjectURL(blob) };
    pending.push(item);
    const image = new Image();
    image.src = item.url;
    image.alt = "";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.setAttribute("aria-label", "Remove photo");
    remove.innerHTML = $("#icon-close").innerHTML;
    remove.addEventListener("click", () => {
      pending = pending.filter(other => other !== item);
      URL.revokeObjectURL(item.url);
      slot.remove();
    });
    slot.classList.remove("busy");
    slot.append(image, remove);
  }
}

function clearPending() {
  for (const item of pending) URL.revokeObjectURL(item.url);
  pending = [];
  for (const slot of $$(".thumb", composeThumbs)) slot.remove();
}

function syncKind() {
  const kind = composeForm.elements.kind.value;
  composeText.placeholder = kindHints[kind];
  composeThumbs.classList.toggle("note-only", kind === "note" && pending.length === 0);
}

function pickFor(kind) {
  (kind === "selfie" ? pickSelfie : pickPhoto).click();
}

function openComposer(kind, place, pickNow) {
  const other = $("dialog.sheet[open]");
  if (other && other.id !== "sheet-compose") closeSheet(other, true);
  composeForm.reset();
  clearPending();
  composeForm.elements.kind.value = kind;
  $("#compose-place").value = place || currentStop || "chongqing";
  composeStatus.textContent = "Saved on this phone only.";
  syncKind();
  openSheet("sheet-compose");
  if (pickNow && kind !== "note") pickFor(kind);
}

composeForm.addEventListener("change", event => {
  if (event.target.name === "kind") syncKind();
});
composeAdd.addEventListener("click", () => pickFor(composeForm.elements.kind.value));
for (const input of [pickPhoto, pickSelfie]) {
  input.addEventListener("change", async () => {
    const files = [...input.files];
    input.value = "";
    await addFiles(files);
    syncKind();
  });
}

composeForm.addEventListener("submit", async event => {
  event.preventDefault();
  const text = composeText.value.trim();
  if (!pending.length && !text) {
    composeStatus.textContent = "Add a photo or a few words first.";
    return;
  }
  composeSave.disabled = true;
  try {
    const photos = await Promise.all(pending.map(async item => ({ type: item.blob.type || "image/jpeg", buf: await item.blob.arrayBuffer() })));
    const moment = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      place: $("#compose-place").value,
      kind: composeForm.elements.kind.value,
      text,
      photos,
      at: new Date().toISOString()
    };
    await journalDb.put(moment);
    moments.unshift(moment);
    navigator.storage?.persist?.();
    closeSheet($("#sheet-compose"));
    clearPending();
    renderMoments();
    toast("Saved to your journal");
  } catch {
    composeStatus.textContent = "This browser would not save it. Private browsing can block storage.";
  } finally {
    composeSave.disabled = false;
  }
});

/* ---------- Journal: keep a copy ---------- */

const escapeHtml = text => text.replace(/[&<>"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char]));
const dataUrl = blob => new Promise(resolve => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.readAsDataURL(blob);
});

async function exportJournal() {
  toast("Putting your journal together…");
  const parts = [];
  for (const moment of [...moments].reverse()) {
    const images = await Promise.all(moment.photos.map(photo => dataUrl(photoBlob(photo))));
    parts.push(`<article><p class="meta">${escapeHtml(kindLabels[moment.kind])} · ${escapeHtml(places[moment.place])} · ${shortDate(moment.at)}</p>${images.map(src => `<img src="${src}" alt="">`).join("")}${moment.text ? `<p class="text">${escapeHtml(moment.text)}</p>` : ""}</article>`);
  }
  const stamps = Object.entries(visited).map(([id, at]) => `${escapeHtml(places[id])} (${shortDate(at)})`).join(" · ");
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>China journal</title><style>body{margin:0 auto;max-width:680px;padding:2rem 1.2rem 4rem;font:17px/1.55 Georgia,serif;background:#f6f1e7;color:#1b2421}h1{font-size:3rem;font-weight:400;margin:1rem 0 .3rem}article{margin-top:2.4rem}img{display:block;width:100%;border-radius:14px;margin-top:.6rem}.meta{font:600 12px/1.4 system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#c23b2a;margin:0}.text{font-size:1.3rem;margin:.7rem 0 0;white-space:pre-wrap}.stamps{color:#5b6862}</style><h1>China journal</h1>${stamps ? `<p class="stamps">Stamped: ${stamps}</p>` : ""}${parts.join("")}</html>`;
  const file = new File([html], "china-journal.html", { type: "text/html" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file], title: "China journal" });
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  toast("Journal saved as china-journal.html");
}
$("#export-journal").addEventListener("click", exportJournal);

journalDb.all().then(saved => {
  moments = saved.sort((a, b) => b.at.localeCompare(a.at));
  renderMoments();
}).catch(() => {
  $("#journal-empty").textContent = "This browser is blocking storage, so the journal cannot save here. Try Safari outside private browsing.";
});

/* ---------- One click handler for everything tappable ---------- */

document.addEventListener("click", event => {
  const link = event.target.closest('a[href^="#"]');
  if (link) {
    const target = document.getElementById(link.getAttribute("href").slice(1));
    if (!target) return;
    event.preventDefault();
    closeSheet(link.closest("dialog"), true);
    return jumpTo(target);
  }
  const button = event.target.closest("button");
  if (!button) return;
  const data = button.dataset;
  if ("close" in data) return closeSheet(button.closest("dialog"));
  if (data.open) {
    openSheet(data.open);
    if (data.open === "sheet-trip") showTrip(data.place || currentStop || "chongqing");
    return;
  }
  if (data.jump) return jumpTo(data.jump);
  if (data.seg) return showSegment(button);
  if (data.trip) return showTrip(data.trip);
  if (data.compose) return openComposer(data.compose, data.place, Boolean(button.closest(".memo")));
  if (data.visit) return toggleVisit(data.visit);
  if (data.bigname) return showBigName(data.bigname, data.en);
  if ("share" in data) return shareGuide();
  if (data.shareMoment) return shareMoment(data.shareMoment);
  if (data.deleteMoment) return deleteMoment(data.deleteMoment);
  if (data.moment) {
    const moment = moments.find(item => item.id === data.moment);
    if (moment) openLightbox(moment.photos.map((_, index) => ({ src: photoUrl(moment, index), caption: moment.text })), Number(data.index));
    return;
  }
  if (data.group) {
    const shots = $$(`.shot[data-group="${data.group}"]`);
    openLightbox(shots.map(shot => {
      const image = $("img", shot);
      return { src: image.currentSrc || image.src, alt: image.alt, caption: image.alt, credit: shot.dataset.credit, author: shot.dataset.author };
    }), shots.indexOf(button));
  }
});
