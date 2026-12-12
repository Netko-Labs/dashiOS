const scenes = [...document.querySelectorAll(".scenes a")];
const screenLink = document.querySelector(".screen");
const wallpaper = screenLink.querySelector("[role=status]");
let selection = scenes[0];

async function showScene(scene) {
  selection = scene;
  const image = new Image();
  image.alt = scene.dataset.description;
  image.src = scene.href;
  try {
    await image.decode();
  } catch {
    if (selection === scene) wallpaper.textContent = "Couldn’t load screenshot. Try again.";
    return;
  }
  if (selection !== scene) return;
  const old = screenLink.querySelector("img");
  if (old.src !== image.src) old.replaceWith(image);
  screenLink.href = scene.href;
  wallpaper.textContent = `Yuzu · ${scene.dataset.print}`;
  for (const item of scenes) {
    if (scene === item) item.setAttribute("aria-current", "true");
    else item.removeAttribute("aria-current");
  }
}

for (const scene of scenes) {
  scene.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    showScene(scene);
  });
  scene.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const step = event.key === "ArrowLeft" ? -1 : 1;
    const next = scenes[(scenes.indexOf(scene) + step + scenes.length) % scenes.length];
    next.focus({ preventScroll: true });
    showScene(next);
  });
}
