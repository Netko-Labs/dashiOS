// Match the pointer and the three captions to the recorded gallery changes.
function followGallery(video) {
  const steps = document.querySelectorAll(".steps li");
  const page = video.parentElement;
  const clicks = [1.63, 3.8, 6.57];
  function show(time) {
    const next = clicks.findIndex((at) => at > time);
    steps.forEach((item, index) => {
      item.classList.toggle("done", time >= clicks[index]);
      if (index === next) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    page.toggleAttribute(
      "data-click",
      clicks.some((at) => Math.abs(at - time) < 0.19),
    );
    if (time > 7.6) delete page.dataset.point;
    else if (time < 2.2) page.dataset.point = "filter";
    else if (time < 4.5) page.dataset.point = "open";
    else page.dataset.point = "save";
  }
  // The still shows the saved workshop, including when autoplay is unavailable.
  show(Number.POSITIVE_INFINITY);
  video.addEventListener("timeupdate", () => show(video.currentTime));
  video.addEventListener("error", () => show(Number.POSITIVE_INFINITY));
}

function film(video) {
  if (video.dataset.loop === "browser") followGallery(video);
  return (run) => {
    video.autoplay = run;
    if (!run) {
      video.pause();
      return;
    }
    video.muted = true;
    if (!video.hasAttribute("src")) video.src = video.dataset.src;
    video.play().catch(() => {
      // A browser can block inline autoplay. Keep the poster and caption.
      if (video.error) video.removeAttribute("src");
    });
  };
}

function searchPreview(scene) {
  const query = scene.querySelector(".query span");
  return (time) => {
    const stage = time < 2.1 ? "find" : time < 3.6 ? "actions" : time < 4 ? "move" : "here";
    if (scene.dataset.stage !== stage) scene.dataset.stage = stage;
    const text = "Notes".slice(0, Math.floor(time * 6));
    if (query.textContent !== text) query.textContent = text;
  };
}

function voicePreview(scene) {
  const caption = scene.querySelector(".phrase");
  const speech = ["First, sketch the moon.", "Second, mix the ink.", "Third, pull a print."];
  return (time) => {
    const stage = time < 5.5 ? "listening" : "typed";
    if (scene.dataset.stage !== stage) scene.dataset.stage = stage;
    const phrase = Math.floor((time - 0.7) / 1.6);
    const text = phrase < 0 ? "Listening" : (speech[phrase] ?? "Typed. A list of 3.");
    if (caption.textContent !== text) caption.textContent = text;
  };
}

// These previews are illustrated sequences. They never ask for a microphone or capture keys.
function illustration(scene) {
  const launcher = scene.dataset.loop === "launcher";
  const paint = launcher ? searchPreview(scene) : voicePreview(scene);
  const duration = launcher ? 7200 : 8600;
  let elapsed = 0;
  let timer;
  return (run) => {
    scene.toggleAttribute("data-running", run);
    if (!run) {
      clearInterval(timer);
      return;
    }
    const start = performance.now() - elapsed;
    function tick() {
      elapsed = (performance.now() - start) % duration;
      paint(elapsed / 1000);
    }
    tick();
    timer = setInterval(tick, 100);
  };
}

window.observeDemos = function observeDemos() {
  const demos = new Map();
  let enabled = false;
  function update(demo) {
    const run = enabled && demo.visible;
    if (run === demo.running) return;
    demo.running = run;
    demo.play(run);
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const demo = demos.get(entry.target);
        demo.visible = entry.intersectionRatio >= 0.2;
        update(demo);
      }
    },
    { threshold: 0.2 },
  );
  for (const element of document.querySelectorAll("[data-loop]")) {
    const play = element instanceof HTMLVideoElement ? film(element) : illustration(element);
    // Tight crops on phones can show less than 20% of the original film.
    const frame = element.closest(".page, .feature-shot") ?? element;
    demos.set(frame, { visible: false, running: null, play });
    observer.observe(frame);
  }
  return (allow) => {
    enabled = allow;
    for (const demo of demos.values()) update(demo);
  };
};
