const wallpaperTab = document.querySelector("#yuzu");
const collection = document.querySelector(".collection");
const scenes = [...document.querySelectorAll(".scenes a")];
const features = [...document.querySelectorAll(".feature-shot")];
const tour = [...features, ...scenes];
const screenLink = document.querySelector(".screen");
const wallpaper = screenLink.querySelector("[role=status]");
const viewer = document.querySelector("#viewer");
const stage = viewer.querySelector(".stage");
const zoom = viewer.querySelector("#zoom");
const tip = viewer.querySelector("#tip");
let desktop = scenes[0];
let displayed = desktop;
let selection = desktop;

function updateViewer(scene, photo) {
  viewer.querySelector("strong").textContent = scene.dataset.title ?? scene.textContent;
  viewer.querySelector(".viewer-title span").textContent = `${scene.dataset.print} wallpaper`;
  viewer.querySelector("#original").href = scene.href;
  tip.textContent = scene.dataset.tip;
  tip.classList.remove("error");
  resetZoom();
  photo.loading = "eager";
  photo.draggable = false;
  stage.replaceChildren(photo);
}

async function showScene(scene) {
  selection = scene;
  const image = new Image();
  image.alt = scene.dataset.description ?? scene.querySelector("img").alt;
  image.src = scene.href;
  try {
    await image.decode();
  } catch {
    if (selection !== scene) return;
    selection = displayed;
    const status = viewer.open ? tip : wallpaper;
    if (viewer.open) tip.classList.add("error");
    status.textContent = "Couldn’t load screenshot. Try again.";
    return;
  }
  if (selection !== scene) return;
  displayed = scene;
  if (scenes.includes(scene) && (!viewer.open || collection.hidden)) {
    wallpaperTab.removeAttribute("aria-current");
    collection.hidden = true;
    screenLink.hidden = false;
    desktop.removeAttribute("aria-current");
    desktop = scene;
    scene.setAttribute("aria-current", "true");
    screenLink.querySelector("img").replaceWith(image);
    screenLink.href = scene.href;
    wallpaper.textContent = scene.dataset.print;
  }
  if (viewer.open) updateViewer(scene, image.cloneNode());
}

function stepScene(step, from = selection) {
  const group = viewer.open ? tour : [wallpaperTab, ...scenes];
  const next = group[(group.indexOf(from) + step + group.length) % group.length];
  if (!viewer.open) next.focus({ preventScroll: true });
  if (next === wallpaperTab) wallpaperTab.click();
  else showScene(next);
}

function handleArrows(event) {
  if ((event.target === stage && stage.classList.contains("zoomed")) || event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  stepScene(event.key === "ArrowLeft" ? -1 : 1, viewer.open ? selection : event.target);
}

wallpaperTab.addEventListener("click", () => {
  selection = wallpaperTab;
  wallpaperTab.setAttribute("aria-current", "true");
  desktop.removeAttribute("aria-current");
  collection.hidden = false;
  screenLink.hidden = true;
});
wallpaperTab.addEventListener("keydown", handleArrows);

for (const scene of scenes) {
  scene.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    showScene(scene);
  });
  scene.addEventListener("keydown", handleArrows);
}

for (const link of [screenLink, ...features]) {
  link.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    displayed = link === screenLink ? desktop : link;
    selection = displayed;
    updateViewer(displayed, link.querySelector("img").cloneNode());
    viewer.showModal();
  });
}
viewer.addEventListener("close", () => {
  selection = desktop;
  displayed = desktop;
  stage.replaceChildren();
});
viewer.addEventListener("keydown", handleArrows);
viewer.querySelector("#back").addEventListener("click", () => stepScene(-1));
viewer.querySelector("#forward").addEventListener("click", () => stepScene(1));

function resetZoom() {
  zoom.setAttribute("aria-pressed", "false");
  stage.classList.remove("zoomed");
  stage.removeAttribute("tabindex");
  stage.scrollTo(0, 0);
}

// Tapping a detail centers it. The toolbar zooms around the middle of the frame.
function toggleZoom(event) {
  if (stage.classList.contains("zoomed")) return resetZoom();
  const rect = stage.getBoundingClientRect();
  const x = event.currentTarget === stage ? (event.clientX - rect.left) / rect.width : 0.5;
  const y = event.currentTarget === stage ? (event.clientY - rect.top) / rect.height : 0.5;
  zoom.setAttribute("aria-pressed", "true");
  stage.classList.add("zoomed");
  stage.tabIndex = 0;
  stage.scrollLeft = x * stage.scrollWidth - stage.clientWidth / 2;
  stage.scrollTop = y * stage.scrollHeight - stage.clientHeight / 2;
}

zoom.addEventListener("click", toggleZoom);
stage.addEventListener("click", toggleZoom);
stage.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  resetZoom();
  zoom.focus();
});

// Swipes navigate only while the whole screenshot is visible. Zoomed images pan natively.
let start;
stage.addEventListener("touchstart", (event) => {
  start = event.touches.length === 1 && !stage.classList.contains("zoomed") ? event.touches[0] : null;
});
stage.addEventListener("touchend", (event) => {
  if (!start) return;
  const dx = event.changedTouches[0].clientX - start.clientX;
  const dy = event.changedTouches[0].clientY - start.clientY;
  start = null;
  if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) stepScene(dx < 0 ? 1 : -1);
});
