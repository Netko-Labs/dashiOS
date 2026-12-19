const viewer = document.querySelector("#viewer");
const stage = viewer.querySelector("#stage");
const slides = [...stage.querySelectorAll("img")];
const zoom = viewer.querySelector("#zoom");
const tip = viewer.querySelector("#tip");
let position = 0;

function showScene(index) {
  position = (index + slides.length) % slides.length;
  const photo = slides[position];
  for (const slide of slides) slide.hidden = slide !== photo;
  viewer.querySelector("strong").textContent = photo.dataset.title;
  viewer.querySelector(".viewer-title span").textContent = `${position + 1} of ${slides.length}`;
  viewer.querySelector("#original").href = photo.src;
  // Retry a failed download when the visitor returns to that screenshot.
  if (photo.complete && !photo.naturalWidth) {
    const source = photo.src;
    photo.removeAttribute("src");
    photo.src = source;
  }
  tip.classList.remove("error");
  tip.textContent = photo.dataset.tip;
  resetZoom();
}

for (const photo of slides) {
  photo.addEventListener("error", () => {
    if (photo.hidden) return;
    tip.classList.add("error");
    tip.textContent = "Couldn’t load screenshot.";
  });
}

for (const link of document.querySelectorAll('a[aria-controls="viewer"]')) {
  const index = slides.findIndex((photo) => photo.src === link.href);
  if (index === -1) continue;
  link.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    showScene(index);
    viewer.showModal();
  });
}

function stepScene(step) {
  showScene(position + step);
}

viewer.addEventListener("keydown", (event) => {
  if ((event.target === stage && stage.classList.contains("zoomed")) || event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  stepScene(event.key === "ArrowLeft" ? -1 : 1);
});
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
