"use strict";

const { places, transport, photos } = JSON.parse(document.querySelector("#guide-data").textContent);
const byId = new Map(places.map(place => [place.id, place]));
const transportDialog = document.querySelector("#transport-dialog");
const galleryDialog = document.querySelector("#gallery-dialog");
const shareDialog = document.querySelector("#share-dialog");
const gallery = {
  chongqing: ["chongqing", "pipa", "huangge", "huangjueya", "laojun", "huangjueping", "teahouse"],
  zhangjiajie: ["zhangjiajie", "yuanjiajie", "golden-whip", "yangjiajie"],
  furong: ["furong", "furong-morning"],
  hubei: ["hefeng", "pingshan", "pingshan-water"],
  pingshan: ["pingshan", "pingshan-water"],
  huangge: ["huangge", "huangge-view", "huangjueya"]
};
let galleryItems = [];
let galleryIndex = 0;

function openTransport(id) {
  const info = transport[id];
  if (!info) return;
  document.querySelector("#transport-title").textContent = info.title;
  document.querySelector("#transport-mode").textContent = info.mode;
  const time = document.querySelector("#transport-time");
  time.hidden = !info.time;
  time.textContent = info.time ?? "";
  const original = document.querySelector("#transport-original");
  original.hidden = !info.original;
  original.textContent = [info.english, info.original].filter(Boolean).join(" · ");
  original.lang = "en";
  const source = document.querySelector("#transport-source");
  source.href = info.url;
  source.textContent = (info.sourceName ?? "Source") + " ↗";
  const action = document.querySelector("#transport-action");
  action.hidden = !info.action;
  if (info.action) action.href = info.action;
  transportDialog.showModal();
}

function renderPhoto() {
  const photo = photos[galleryItems[galleryIndex]];
  const image = document.querySelector("#gallery-image");
  image.alt = photo.caption;
  image.src = new URL(photo.path, document.baseURI).href;
  document.querySelector("#gallery-caption").textContent = photo.caption;
  document.querySelector("#gallery-credit").href = photo.source;
  document.querySelector("#gallery-position").textContent = `${galleryIndex + 1} of ${galleryItems.length}`;
  document.querySelector("#gallery-prev").disabled = galleryItems.length < 2;
  document.querySelector("#gallery-next").disabled = galleryItems.length < 2;
}

function movePhoto(delta) {
  galleryIndex = (galleryIndex + delta + galleryItems.length) % galleryItems.length;
  renderPhoto();
}
document.querySelector("#gallery-prev").addEventListener("click", () => movePhoto(-1));
document.querySelector("#gallery-next").addEventListener("click", () => movePhoto(1));
galleryDialog.addEventListener("keydown", event => {
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    movePhoto(event.key === "ArrowLeft" ? -1 : 1);
  }
});
for (const dialog of [transportDialog, galleryDialog, shareDialog]) {
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
}

document.querySelector("[data-share]").addEventListener("click", async () => {
  const link = document.querySelector("#share-url");
  try {
    await navigator.clipboard.writeText(link.value);
    document.querySelector("#share-status").textContent = "Guide link copied.";
  } catch {
    shareDialog.showModal();
    link.select();
  }
});

const checks = [...document.querySelectorAll("[data-check]")];
const checkKey = "china-beyond-the-tourist-trail.checklist.v1";
const checkCount = document.querySelector("#check-count");
const progress = document.querySelector("#check-progress");
const reset = document.querySelector("#reset-checklist");
const storageStatus = document.querySelector("#storage-status");

function updateChecklist(save) {
  const checked = checks.filter(input => input.checked).map(input => input.dataset.check);
  progress.value = checked.length;
  checkCount.textContent = `${checked.length} of ${checks.length} complete`;
  reset.disabled = checked.length === 0;
  if (save) {
    try {
      localStorage.setItem(checkKey, JSON.stringify(checked));
      storageStatus.textContent = "";
    } catch {
      storageStatus.textContent = "This browser is blocking local storage. Progress applies to this visit.";
    }
  }
}
try {
  const saved = JSON.parse(localStorage.getItem(checkKey) ?? "[]");
  if (Array.isArray(saved)) {
    for (const check of checks) check.checked = saved.includes(check.dataset.check);
  }
} catch {
  storageStatus.textContent = "Saved checklist progress is unavailable.";
}
for (const check of checks) check.addEventListener("change", () => updateChecklist(true));
reset.addEventListener("click", () => {
  for (const check of checks) check.checked = false;
  updateChecklist(true);
  checks[0].focus();
});
updateChecklist(false);

let activeRoute = "full";
let mapView = "route";
const mapElement = document.querySelector("#route-map");
let map;
let routeLayer;
let roadGeometry = {};
const coordinates = id => {
  const place = byId.get(id);
  return [place.lat, place.lng];
};

function makePopup(place) {
  const body = document.createElement("div");
  const name = document.createElement("strong");
  name.textContent = place.name;
  const chinese = document.createElement("p");
  chinese.lang = "zh-Hans";
  chinese.textContent = place.zh;
  const amap = document.createElement("a");
  amap.href = `https://uri.amap.com/search?keyword=${encodeURIComponent(place.zh)}&view=list&callnative=1&src=ChinaTravelGuide`;
  amap.textContent = "Open in AMap ↗";
  const info = document.createElement("button");
  info.type = "button";
  info.className = "text-button d-block mb-1";
  info.dataset.transport = place.transport;
  info.textContent = "Transport details";
  body.append(name, chinese, info, amap);
  return body;
}

function drawLeg(ids, key, kind) {
  const through = roadGeometry[key] ?? ids.map(coordinates);
  const rail = kind === "rail";
  const options = { color: rail ? "#047857" : "#b45309", weight: 4, opacity: .92, dashArray: rail ? undefined : "7 6" };
  const path = L.polyline(through, options).addTo(routeLayer);
  const label = [transport[key].title, transport[key].time].filter(Boolean).join(" · ");
  path.bindTooltip(label, { sticky: true });
  path.on("click", () => openTransport(key));
}
const detailViews = {
  city: ["chongqing", "pipa", "huangge", "laojun", "huangjueya", "huangjueping", "teahouse", "cqeast"],
  park: ["wulingyuan", "golden-whip", "yuanjiajie", "yangjiajie", "tianzi", "zjjwest"],
  furong: ["furong", "furong-station"],
  hubei: ["hefeng", "pingshan", "enshi"],
  silk: ["dunhuang", "mogao", "silk-city"]
};

function renderMap() {
  if (!map) return;
  routeLayer.clearLayers();
  map.closePopup();
  const overview = mapView === "route";
  const visible = overview
    ? places.filter(place => place.order && (place.route === "both" || place.route === activeRoute))
    : detailViews[mapView].map(id => byId.get(id));
  if (overview) {
    drawLeg(["chongqing", "cqeast", "zjjwest", "wulingyuan"], "rail-cq", "rail");
    drawLeg(["zjjwest", "furong-station", "furong"], "rail-furong", "rail");
    if (activeRoute === "full") {
      drawLeg(["furong", "hefeng"], "furong-hefeng", "road");
      drawLeg(["hefeng", "pingshan", "enshi"], "canyon", "road");
    }
  } else if (mapView === "hubei") {
    drawLeg(["hefeng", "pingshan", "enshi"], "canyon", "road");
  }
  for (const place of visible) {
    const numbered = overview && place.order;
    const icon = L.divIcon({
      className: numbered ? "route-marker" : "poi-marker",
      html: numbered ? String(place.order) : "",
      iconSize: numbered ? [26, 26] : [13, 13],
      iconAnchor: numbered && place.id === "pingshan" ? [-4, 26] : undefined
    });
    if (numbered && place.id === "pingshan") {
      L.circleMarker([place.lat, place.lng], { radius: 3, color: "#b45309", fillOpacity: 1, interactive: false }).addTo(routeLayer);
    }
    const marker = L.marker([place.lat, place.lng], { icon, title: place.name, alt: place.name })
      .bindPopup(() => makePopup(place), { maxWidth: 245 })
      .addTo(routeLayer);
    marker.getElement().setAttribute("aria-label", place.name);
    marker.bindTooltip(place.name, { direction: "top", offset: [0, -7] });
  }
  map.fitBounds(L.latLngBounds(visible.map(place => [place.lat, place.lng])), { padding: [28, 32], maxZoom: overview ? 9 : 13, animate: false });
}

function initMap() {
  if (!window.L) return;
  map = L.map(mapElement, { scrollWheelZoom: false, maxZoom: 17, minZoom: 4, attributionControl: true }).setView([29.7, 108.4], 7);
  map.attributionControl.setPrefix(false);
  const riverLayer = L.layerGroup().addTo(map);
  const streetLayer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    maxZoom: 17
  });
  L.control.layers({ "Route atlas": riverLayer, "OpenStreetMap streets": streetLayer }, null, { position: "topright" }).addTo(map);
  L.control.scale({ imperial: false }).addTo(map);
  map.attributionControl.addAttribution('<a href="https://www.naturalearthdata.com/">Natural Earth</a> · <a href="https://www.openstreetmap.org/copyright">OSM road data</a>');
  routeLayer = L.layerGroup().addTo(map);
  renderMap();
  fetch(mapElement.dataset.rivers).then(response => {
    if (!response.ok) throw new Error("River data unavailable");
    return response.json();
  }).then(data => {
    L.geoJSON(data, { style: { color: "#7ba9d0", weight: 1.45, opacity: .85 }, interactive: false }).addTo(riverLayer);
  }).catch(() => {});
  fetch(mapElement.dataset.road).then(response => {
    if (!response.ok) throw new Error("Road data unavailable");
    return response.json();
  }).then(data => {
    roadGeometry = data;
    renderMap();
  }).catch(() => {});
}

function switchMapView(view) {
  mapView = view;
  for (const button of document.querySelectorAll("[data-map-view]")) {
    button.setAttribute("aria-pressed", String(button.dataset.mapView === view));
  }
  renderMap();
}

function switchItinerary(route) {
  activeRoute = route;
  for (const button of document.querySelectorAll("[data-route]")) {
    const active = button.dataset.route === route;
    button.setAttribute("aria-pressed", String(active));
    button.classList.toggle("btn-primary", active);
    button.classList.toggle("btn-outline-primary", !active);
  }
  for (const item of document.querySelectorAll("[data-full-leg]")) item.hidden = route !== "full";
  switchMapView("route");
}

document.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.transport) openTransport(button.dataset.transport);
  if (button.dataset.route) switchItinerary(button.dataset.route);
  if (button.dataset.mapView) switchMapView(button.dataset.mapView);
  if (button.hasAttribute("data-print")) window.print();
  if (button.dataset.gallery) {
    galleryItems = (gallery[button.dataset.gallery] ?? [button.dataset.photo]).filter(id => photos[id]);
    galleryIndex = Math.max(0, galleryItems.indexOf(button.dataset.photo));
    if (galleryItems.length) {
      renderPhoto();
      galleryDialog.showModal();
    }
  }
});

const checklistItems = document.querySelector(".checklist-items");
function revealLinkedChecklist() {
  if (location.hash === "#checklist") checklistItems.open = true;
}
revealLinkedChecklist();
window.addEventListener("hashchange", revealLinkedChecklist);

const navigation = document.querySelector("#navigation");
document.querySelector(".site-header").addEventListener("click", event => {
  const link = event.target.closest(".nav-link");
  if (link?.hash === "#checklist") checklistItems.open = true;
  if (link && navigation.classList.contains("show")) {
    bootstrap.Collapse.getOrCreateInstance(navigation, { toggle: false }).hide();
  }
});

let closedBeforePrint = [];
window.addEventListener("beforeprint", () => {
  closedBeforePrint = [...document.querySelectorAll(".reference-fold:not([open]), .guide-group:not([open]), .trip-sources:not([open]), .timeline-stop:not([hidden]) details:not([open])")];
  for (const detail of closedBeforePrint) detail.open = true;
});
window.addEventListener("afterprint", () => {
  for (const detail of closedBeforePrint) detail.open = false;
  closedBeforePrint = [];
});

const mapPanel = document.querySelector("#route-map-panel");
mapPanel.addEventListener("toggle", () => {
  if (!mapPanel.open) return;
  if (!map) initMap();
  if (map) {
    map.invalidateSize();
    renderMap();
  }
});

const siteHeader = document.querySelector(".site-header");
function updateHeaderHeight() {
  document.documentElement.style.setProperty("--header-height", siteHeader.offsetHeight + "px");
}
updateHeaderHeight();
if ("ResizeObserver" in window) new ResizeObserver(updateHeaderHeight).observe(siteHeader);

const moreStories = document.querySelector("#more-stories");
const stories = [...document.querySelectorAll("#destinations .story-post")];
if ("IntersectionObserver" in window && stories.length > 2) {
  let visibleCount = 2;
  const refresh = () => {
    stories.forEach((story, index) => story.hidden = index >= visibleCount);
    moreStories.hidden = visibleCount >= stories.length;
  };
  const revealLinkedStory = () => {
    const index = stories.findIndex(story => "#" + story.id === location.hash);
    if (index >= visibleCount) {
      visibleCount = index + 1;
      refresh();
      stories[index].scrollIntoView({ block: "start" });
    }
  };
  function revealBatch(focusNew = false) {
    const firstNew = stories[visibleCount];
    visibleCount = Math.min(visibleCount + 2, stories.length);
    refresh();
    if (focusNew && firstNew) {
      firstNew.tabIndex = -1;
      firstNew.focus();
    }
  }
  refresh();
  revealLinkedStory();
  window.addEventListener("hashchange", revealLinkedStory);
  moreStories.addEventListener("click", () => revealBatch(true));
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) revealBatch();
    if (moreStories.hidden) observer.disconnect();
  }, { rootMargin: "0px 0px 300px 0px" });
  observer.observe(moreStories);
}

// Earlier Safari releases can reveal a photograph without a scroll timeline.
if (!CSS.supports("animation-timeline", "view()") && "IntersectionObserver" in window) {
  const revealOnce = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("motion-arrived");
      revealOnce.unobserve(entry.target);
    }
  }, { threshold: 0.1 });
  for (const element of document.querySelectorAll(".landscape-break, .story-cover, .trip-spread, .chapter-inner")) {
    revealOnce.observe(element);
  }
}
