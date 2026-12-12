{
  const clips = {
    browser: {
      title: "Browsing in Helium",
      description: "Dashi’s Helium extension filters the demo gallery by Saturday, opens Night skies and saves the workshop locally.",
    },
    launcher: {
      title: "Changing a setting from the Launcher",
      description: "Open the Launcher, type “dark mode” and press Space. The desktop changes appearance without opening Settings.",
    },
    notes: {
      title: "A checklist in Notes",
      description: "In Notes, check supplies off the sketch walk list and add “Two oranges”.",
    },
  };
  const cinema = document.querySelector("#cinema");
  const player = cinema.querySelector("video");
  const detail = cinema.querySelector(".detail");
  detail.addEventListener("click", () => {
    detail.setAttribute("aria-pressed", String(cinema.classList.toggle("closeup")));
  });
  const buttons = [...cinema.querySelectorAll("[data-clip]")];
  const film = document.querySelector(".film");
  const inline = film.querySelector("video");
  const toggle = film.querySelector("[data-toggle]");
  const scrub = film.querySelector("input");
  const steps = [...document.querySelectorAll("[data-second]")];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const visible = () => !document.hidden && !document.querySelector("dialog[open]");
  let onScreen = false;
  let paused = reduce.matches || !!navigator.connection?.saveData;
  let active;

  function showClip(key, from = 0) {
    active = key;
    cinema.dataset.chapter = key;
    const { title, description } = clips[key];
    for (const tab of buttons) tab.setAttribute("aria-pressed", String(tab.dataset.clip === key));
    cinema.querySelector("#film-name").textContent = title;
    cinema.querySelector("#film-description").textContent = description;
    player.setAttribute("aria-label", title);
    player.poster = `films/${key}.webp`;
    player.src = `films/${key}.mp4`;
    if (!cinema.open) cinema.showModal();
    if (from) player.currentTime = from;
    player.play().catch(() => {}); // Native controls remain available if autoplay is blocked.
  }

  function playPreview() {
    if (!inline.src) inline.src = "films/browser.mp4";
    inline.play().catch(() => {});
  }

  // A single short excerpt in each close-up. The tour always plays the complete recording.
  const previews = new Map();
  const observe = new IntersectionObserver(
    (entries) => {
      for (const { target, intersectionRatio } of entries) {
        previews.get(target).visible = intersectionRatio >= 0.6;
      }
      syncPreviews();
    },
    { threshold: [0, 0.6] },
  );
  for (const link of document.querySelectorAll("[data-preview]")) {
    previews.set(link, { visible: false, done: false });
    observe.observe(link);
  }

  function syncPreviews() {
    for (const [link, clip] of previews) {
      if (clip.done) continue;
      if (!clip.visible || !visible() || reduce.matches || navigator.connection?.saveData) {
        clip.movie?.pause();
        continue;
      }
      if (!clip.movie) clip.movie = excerpt(link, clip);
      clip.movie.play().catch(() => {});
    }
  }

  function excerpt(link, clip) {
    const video = document.createElement("video");
    const start = link.dataset.preview === "launcher" ? 1.6 : 3.05;
    video.setAttribute("aria-hidden", "true");
    video.muted = true;
    video.playsInline = true;
    video.src = `films/${link.dataset.preview}.mp4`;
    video.currentTime = start;
    video.hidden = true;
    video.addEventListener("playing", () => {
      video.hidden = false;
    });
    video.addEventListener("timeupdate", () => {
      if (video.currentTime < start + 4.55) return;
      clip.done = true;
      video.pause();
    });
    video.addEventListener("error", () => {
      clip.done = true;
      video.remove();
    });
    link.append(video);
    return video;
  }

  function syncPlayback() {
    syncPreviews();
    if (!onScreen || !visible()) inline.pause();
    else if (!paused && !inline.ended) playPreview();
    if (document.hidden) player.pause();
  }

  function syncToggle() {
    toggle.setAttribute("aria-label", inline.paused ? "Play video" : "Pause video");
    toggle.querySelector("use").setAttribute("href", inline.paused ? "#play" : "#pause");
  }

  function position() {
    if (!Number.isFinite(inline.duration)) return;
    const step = steps.findLast((b) => inline.currentTime >= Number(b.dataset.second));
    for (const item of steps) {
      if (step === item) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    }
    scrub.disabled = false;
    scrub.value = (100 * inline.currentTime) / inline.duration;
    scrub.style.setProperty("--progress", `${scrub.value}%`);
    scrub.setAttribute("aria-valuetext", `${Math.round(inline.currentTime)} of ${Math.round(inline.duration)} seconds`);
  }

  function switchPlayback() {
    paused = !inline.paused;
    if (paused) inline.pause();
    else playPreview();
  }

  for (const button of document.querySelectorAll("[data-watch]")) {
    button.addEventListener("click", () => {
      const time = film.contains(button) && !inline.ended ? inline.currentTime : 0;
      showClip(button.dataset.watch, time);
    });
  }
  for (const step of steps) {
    step.addEventListener("click", () => {
      if (!inline.src) inline.src = "films/browser.mp4";
      paused = false;
      inline.currentTime = Number(step.dataset.second);
      playPreview();
    });
  }
  for (const button of buttons) button.addEventListener("click", () => showClip(button.dataset.clip));
  player.addEventListener("ended", () => {
    const next = buttons[buttons.findIndex((b) => b.dataset.clip === active) + 1];
    if (next && cinema.open) showClip(next.dataset.clip);
  });
  player.addEventListener("error", () => {
    cinema.querySelector("#film-description").textContent = `Couldn’t play this recording. ${clips[active].description}`;
  });
  cinema.addEventListener("close", () => {
    player.pause();
    detail.setAttribute("aria-pressed", "false");
    cinema.classList.remove("closeup");
    player.removeAttribute("src");
    player.load();
  });
  scrub.disabled = true;
  inline.addEventListener("play", syncToggle);
  inline.addEventListener("pause", syncToggle);
  inline.addEventListener("timeupdate", position);
  inline.addEventListener("loadedmetadata", position);
  inline.addEventListener("ended", () => {
    paused = true;
  });
  inline.addEventListener("click", switchPlayback);
  inline.addEventListener("error", () => {
    film.querySelector(".controls").hidden = true;
    film.querySelector("figcaption").hidden = false;
    for (const step of steps) step.disabled = true;
  });
  toggle.addEventListener("click", switchPlayback);
  scrub.addEventListener("input", () => {
    inline.currentTime = (Number(scrub.value) / 100) * inline.duration;
    position();
  });
  document.addEventListener("visibilitychange", syncPlayback);
  reduce.addEventListener("change", () => {
    paused = reduce.matches;
    if (paused) inline.pause();
    syncPlayback();
  });
  for (const dialog of document.querySelectorAll("dialog")) {
    new MutationObserver(syncPlayback).observe(dialog, { attributes: true, attributeFilter: ["open"] });
  }
  new IntersectionObserver(
    ([entry]) => {
      onScreen = entry.intersectionRatio >= 0.45;
      if (onScreen && !inline.src && !navigator.connection?.saveData) {
        inline.preload = "metadata";
        inline.src = "films/browser.mp4";
      }
      syncPlayback();
    },
    { threshold: [0, 0.45] },
  ).observe(film);
}
