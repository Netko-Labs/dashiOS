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

// One conversation, from the answer to a follow-up that can run in the background.
function askPreview(scene, playRange) {
  const [ask, dispatch] = document.querySelectorAll("#ask button");
  const prompt = scene.querySelector(".prompt");
  const answer = scene.querySelector(".answer");
  const hint = scene.querySelector(".reply small");
  const question = prompt.textContent;
  const reply = answer.textContent;
  const description = scene.getAttribute("aria-label");
  const followUp = 7.4;
  const finished = 12;
  ask.addEventListener("click", () => playRange(0, 4.5));
  dispatch.addEventListener("click", () => playRange(followUp, finished));
  return (time) => {
    const task = time >= followUp;
    const stage = !task ? "ask" : time < 10.4 ? "work" : time < finished ? "away" : "done";
    if (scene.dataset.stage !== stage) {
      scene.dataset.stage = stage;
      ask.setAttribute("aria-pressed", String(!task));
      dispatch.setAttribute("aria-pressed", String(task));
      prompt.textContent = task ? "Make a packing list in Notes. Include the studio address." : question;
      hint.textContent = stage === "work" ? "Super + Enter · Keep working on it" : "Esc · Close";
      scene.setAttribute(
        "aria-label",
        task
          ? "You ask Dashi to make a packing list with the studio address. The agent works in the background and notifies you when the checklist is ready in Notes."
          : description,
      );
    }
    let text = "Reading your workshop note…";
    if (stage === "ask" && time >= 1.2) text = reply.slice(0, Math.ceil((time - 1.1) * 30));
    if (stage === "work") text = "Creating a checklist in Notes…";
    if (stage === "away") text = "Working on its own now. You can follow along in the menu bar.";
    if (answer.textContent !== text) answer.textContent = text;
  };
}

// Illustrated sequences never request access to a microphone, an agent or the keyboard.
function illustration(scene) {
  const [duration, preview] = {
    ask: [17.2, askPreview],
    launcher: [7.2, searchPreview],
    voice: [8.6, voicePreview],
  }[scene.dataset.loop];
  const paint = preview(scene, playRange);
  let elapsed = 0;
  let end = null;
  let start;
  let timer;
  function tick() {
    const seconds = (performance.now() - start) / 1000;
    elapsed = end === null ? seconds % duration : Math.min(seconds, end);
    paint(elapsed);
    if (elapsed === end) clearInterval(timer);
  }
  function play(run) {
    clearInterval(timer);
    scene.toggleAttribute("data-running", run);
    if (!run || elapsed === end) return;
    start = performance.now() - elapsed * 1000;
    timer = setInterval(tick, 100);
    tick();
  }
  // An explicit choice holds the result until another example is picked.
  function playRange(from, until) {
    const run = scene.hasAttribute("data-running");
    end = until;
    elapsed = run ? from : until;
    if (run) play(true);
    else paint(elapsed);
  }
  return play;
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
