{
  // Same order as Yuzu Settings. On phones the print fades into its ground colour.
  const prints = [
    { id: "tidepool", name: "Tidepool", ground: "var(--pond)" },
    { id: "cloud-ferry", name: "Cloud Ferry", ground: "#182947" },
    { id: "orchard", name: "Orchard", ground: "#242b18" },
    { id: "starfisher", name: "Starfisher", ground: "#101831" },
    { id: "maple-current", name: "Maple Current", ground: "#0b2a32" },
    { id: "firefly-station", name: "Firefly Station", ground: "#071e21" },
    { id: "saffron-bath", name: "Saffron Bath", ground: "#252a28" },
  ];
  const art = document.querySelector(".art");
  const hero = art.querySelector("video");
  const station = document.querySelector(".station-art video");
  const gallery = document.querySelector("#gallery");
  const label = document.querySelector("#wallpapers");
  const save = document.querySelector("#save");
  const toggle = document.querySelector("#motion");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const small = matchMedia("(max-width: 760px)");
  const animateDemos = window.observeDemos();
  const visible = new Set();
  let current = 0;
  let requested = 0;
  let paused = false;
  let demos = !reduce.matches;
  let live = demos && !navigator.connection?.saveData;

  // Keep a still under each loop until the browser actually starts playing it.
  // Discard the previous stream on a change so it stops fetching in the background.
  function playback(video, id, active) {
    const file = `art/${id}${small.matches ? "-small" : ""}.mp4`;
    if (video.hasAttribute("src") && (!live || video.getAttribute("src") !== file)) {
      video.classList.remove("playing");
      video.removeAttribute("src");
      video.load();
    }
    if (!live || !active || !visible.has(video)) {
      video.pause();
      return;
    }
    if (!video.hasAttribute("src")) video.src = file;
    if (video.paused) {
      video.muted = true;
      video.play().catch(() => {
        // Autoplay can be blocked even when muted. Leave the matching print visible.
        if (video.paused) video.classList.remove("playing");
      });
    }
  }

  function update() {
    const stopped = paused || !(live || demos);
    toggle.setAttribute("aria-label", stopped ? "Play animations" : "Pause animations");
    toggle.querySelector("use").setAttribute("href", stopped ? "#play" : "#pause");
    const active = !paused && !document.hidden && !document.querySelector("dialog[open]");
    animateDemos(demos && active);
    window.updateVoice(demos && active, active);
    playback(hero, prints[current].id, active);
    playback(station, "firefly-station", active);
  }

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    update();
  });
  for (const video of [hero, station]) {
    // Give the initial paint priority over the much larger live wallpaper.
    const observe = () => observer.observe(video);
    if (video === hero) video.previousElementSibling.decode().then(observe, observe);
    else observe();
    video.addEventListener("playing", () => {
      if (!video.paused) video.classList.add("playing");
    });
    video.addEventListener("error", () => video.classList.remove("playing"));
  }
  for (const dialog of document.querySelectorAll("dialog")) {
    new MutationObserver(update).observe(dialog, { attributes: true, attributeFilter: ["open"] });
  }
  document.addEventListener("visibilitychange", update);
  small.addEventListener("change", update);
  toggle.addEventListener("click", () => {
    if (live || demos) paused = !paused;
    else {
      // The visitor explicitly started motion after a reduced-motion first load.
      demos = true;
      live = !navigator.connection?.saveData;
      paused = false;
    }
    update();
  });
  reduce.addEventListener("change", () => {
    paused = false;
    demos = !reduce.matches;
    live = demos && !navigator.connection?.saveData;
    if (gallery.open) updatePicker();
    update();
  });

  // File previews open the original alongside the page instead of downloading it.
  if (local) {
    save.removeAttribute("download");
    save.target = "_blank";
    save.querySelector("use").setAttribute("href", "#external");
  }

  function updatePicker() {
    const { id, name } = prints[requested];
    const moving = live && !paused;
    for (const button of gallery.querySelectorAll("[data-mode]")) {
      button.setAttribute("aria-pressed", String(button.dataset.mode === (moving ? "live" : "static")));
    }
    gallery.querySelectorAll(".prints button").forEach((button, index) => {
      button.setAttribute("aria-pressed", String(index === requested));
    });
    save.href = moving ? `art/${id}.mp4` : `art/${id}-4k.webp`;
    save.querySelector("span").textContent = `${local ? "Open" : "Download"} ${name} · ${moving ? "1080p MP4" : "4K WebP"}`;
  }

  function updateCaption() {
    const { name, ground } = prints[current];
    art.parentElement.style.setProperty("--ground", ground);
    label.querySelector("span").textContent = name;
    label.setAttribute("aria-label", `Choose wallpaper, currently ${name}`);
  }

  async function showPrint(index) {
    const next = (index + prints.length) % prints.length;
    requested = next;
    updatePicker();
    if (next === current) return updateCaption();
    const image = new Image();
    image.alt = "";
    image.src = `art/${prints[next].id}.webp`;
    try {
      await image.decode();
    } catch {
      if (requested === next) {
        requested = current;
        updatePicker();
        label.querySelector("span").textContent = "Couldn’t load wallpaper";
      }
      return;
    }
    if (requested !== next || current === next) return;
    current = next;
    if (current === 0) art.style.removeProperty("--shade");
    else art.style.setProperty("--shade", "60%");
    hero.before(image);
    updateCaption();
    update();
    await Promise.allSettled(image.getAnimations().map((animation) => animation.finished));
    while (image.previousElementSibling) image.previousElementSibling.remove();
  }

  function pickWallpaper() {
    if (!gallery.querySelector(".prints button")) {
      prints.forEach(({ id, name }, index) => {
        const choice = document.createElement("button");
        const preview = new Image();
        preview.alt = "";
        preview.src = `art/${id}-small.webp`;
        choice.append(preview, name);
        choice.addEventListener("click", () => {
          gallery.close();
          showPrint(index);
        });
        gallery.querySelector(".prints").append(choice);
      });
    }
    updatePicker();
    updateCaption();
    gallery.showModal();
  }

  for (const button of gallery.querySelectorAll("[data-mode]")) {
    button.addEventListener("click", () => {
      live = button.dataset.mode === "live";
      if (live) paused = false;
      updatePicker();
      update();
    });
  }
  label.addEventListener("click", pickWallpaper);
  document.querySelector("#previous").addEventListener("click", () => showPrint(requested - 1));
  document.querySelector("#following").addEventListener("click", () => showPrint(requested + 1));
  update();
}
