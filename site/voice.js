{
  const scripts = window.voiceLines;
  const edge = document.querySelector("#edge");
  const prompts = Array.from(document.querySelectorAll("[data-turn]"));
  const languages = document.querySelectorAll(".languages button");
  const audio = new Audio();
  audio.preload = "none";
  edge.innerHTML = `
    <div class="edge-glow"></div>
    <div class="voice-work"></div>
    <div class="speech-progress" aria-hidden="true"><span></span></div>
    <div class="edge-line" aria-hidden="true">
      <div class="edge-state"><i></i><span></span></div>
      <div class="edge-caption"></div>
    </div>
    <div class="edge-actions">
      <button type="button" id="transcript" aria-expanded="false" aria-controls="voice-text" aria-label="Show transcript" title="Show transcript">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 4v5h5M3 9a9 9 0 1 1 0 6M12 7v5l3 2"/></svg>
      </button>
      <button type="button" id="listen"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#play"/></svg></button>
      <button type="button" id="speaker"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 9h4l6-5v16l-6-5H3z"/><path class="volume-on" d="M16 9q3 3 0 6m3-9q6 6 0 12"/><path class="volume-off" d="m16 10 5 5m0-5-5 5"/></svg></button>
    </div>
    <div id="voice-text" tabindex="0" role="region" aria-label="Example transcript" hidden></div>
    <span class="voice-status" role="status"></span>`;
  const caption = edge.querySelector(".edge-caption");
  const status = edge.querySelector(".edge-state span");
  const work = edge.querySelector(".voice-work");
  const progress = edge.querySelector(".speech-progress span");
  const note = edge.querySelector(".voice-status");
  const listen = edge.querySelector("#listen");
  const history = edge.querySelector("#transcript");
  const speaker = edge.querySelector("#speaker");
  const transcript = edge.querySelector("#voice-text");
  let lang = "en";
  let scene = "route";
  let clip = scene;
  let turns;
  let render;
  let duration;
  let time = 0;
  let visible = false;
  let automatic = true;
  let enabled = false;
  let running = false;
  let clock = null;
  let start = 0;
  let version = 0;
  let held = false;

  function describe(button, action) {
    button.title = action;
    button.setAttribute("aria-label", action);
  }

  function controls() {
    edge.toggleAttribute("data-playing", running);
    edge.toggleAttribute("data-silent", automatic || audio.muted);
    listen.querySelector("use").setAttribute("href", running ? "#pause" : "#play");
    describe(listen, running ? "Pause example" : time >= duration ? "Replay example" : "Play example");
    describe(speaker, !running || automatic ? "Play with sound" : audio.muted ? "Unmute example" : "Mute example");
    work.inert = !transcript.hidden;
    for (const button of prompts) {
      const playing = button.dataset.turn === scene && running && !automatic;
      button.querySelector("use").setAttribute("href", playing ? "#pause" : "#play");
    }
    history.setAttribute("aria-expanded", String(!transcript.hidden));
    describe(history, transcript.hidden ? "Show transcript" : "Hide transcript");
  }

  function select(which, track = which) {
    scene = which;
    clip = track;
    turns = scripts[lang][clip];
    duration = turns.at(-1).end;
    time = 0;
    note.textContent = "";
    edge.dataset.example = scene;
    edge.dataset.clip = clip;
    if (scene === clip || !render) render = (scene === "chess" ? window.chessScene : window.railScene)(work, lang);
    for (const button of prompts) button.setAttribute("aria-pressed", String(button.dataset.turn === scene));
    transcript.replaceChildren();
    for (const turn of scene === clip ? turns : scripts[lang][scene].concat(turns)) {
      const row = document.createElement("p");
      const question = document.createElement("strong");
      question.textContent = turn.ask;
      row.lang = lang;
      row.append(question, turn.reply);
      transcript.append(row);
    }
    paint();
  }

  function paint() {
    const done = time >= duration;
    render(clip, time, turns, done, automatic);
    progress.style.transform = `scaleX(${Math.min(1, time / duration)})`;
    const turn = turns.findLast((entry) => time >= entry.hear[0] - 480) ?? turns[0];
    const answering = time >= turn.say[0] - 140;
    const thinking = time >= turn.think && !answering;
    const phase = time >= turn.end ? "done" : answering ? "speak" : thinking ? "think" : "listen";
    const cues = answering ? turn.say : turn.hear;
    const at = Math.max(
      0,
      cues.findLastIndex((ms) => ms <= time),
    );
    if (phase !== edge.dataset.phase || caption.dataset.line !== turn.ask) {
      edge.dataset.phase = phase;
      const labels = lang === "es" ? ["Escuchando", "Pensando", "Dashi habla", "Dashi"] : ["Listening", "Thinking", "Dashi speaking", "Dashi"];
      status.textContent = labels[phase === "done" ? 3 : answering ? 2 : thinking ? 1 : 0];
      caption.dataset.line = turn.ask;
      caption.replaceChildren();
      for (const word of (answering ? turn.reply : turn.ask).split(" ")) {
        const part = document.createElement("span");
        part.textContent = word;
        caption.append(part, " ");
      }
    } else if (caption.dataset.word === String(at)) return;
    caption.dataset.word = String(at);
    for (const [i, word] of Array.from(caption.children).entries()) {
      word.classList.toggle("current", !thinking && phase !== "done" && i === at);
      word.classList.toggle("later", !thinking && phase !== "done" && i > at);
    }
    edge.style.setProperty("--beat", String([0.62, 0.94, 0.76][at % 3]));
  }

  function pause() {
    if (automatic && running) time = Math.min(duration, performance.now() - start);
    running = false;
    clearInterval(clock);
    audio.pause();
    controls();
  }

  function tick() {
    time = automatic ? performance.now() - start : audio.currentTime * 1000;
    if (automatic && time > duration + (scene === "signin" ? 4300 : 1400)) {
      if (clip === "chess") select("chess", "mate");
      else select({ route: "signin", signin: "chess", chess: "route" }[scene]);
      start = performance.now();
    }
    paint();
  }

  function run() {
    running = true;
    clearInterval(clock);
    clock = setInterval(tick, 50);
    controls();
  }

  function autoplay() {
    if (!automatic) return;
    if (!enabled || held || !visible || !transcript.hidden) return pause();
    if (running) return;
    if (time >= duration) select(scene);
    start = performance.now() - time;
    run();
  }

  function spoken(which, track = which, from = 0, muted = false) {
    pause();
    const request = ++version;
    held = false;
    automatic = false;
    transcript.hidden = true;
    if (!from) select(which, track);
    const src = `voice/${lang}-${clip}.mp3`;
    if (audio.getAttribute("src") !== src) audio.src = src;
    audio.muted = muted;
    audio.currentTime = from / 1000;
    run();
    audio.play().catch(() => {
      if (version !== request || !running) return;
      pause();
      time = duration;
      paint();
      note.textContent = "Audio unavailable. Open the transcript or try again.";
    });
  }

  function language(next) {
    lang = next;
    for (const button of languages) button.setAttribute("aria-pressed", String(lang === button.lang));
    for (const text of document.querySelectorAll(".samples [data-es]")) {
      text.dataset.en ??= text.textContent;
      text.lang = lang;
      text.textContent = text.dataset[lang];
    }
    work.lang = lang;
    edge.querySelector(".edge-line").lang = lang;
    select(scene);
  }

  for (const button of languages) {
    button.addEventListener("click", () => {
      if (lang === button.lang) return;
      const replay = running && !automatic && !audio.muted;
      pause();
      language(button.lang);
      if (replay) spoken(scene);
      else {
        automatic = true;
        time = duration;
        paint();
        autoplay();
      }
    });
  }
  for (const button of prompts) {
    button.insertAdjacentHTML("afterbegin", '<svg aria-hidden="true" viewBox="0 0 24 24"><use href="#play"/></svg>');
    button.addEventListener("click", (event) => {
      if (!event.detail) edge.focus({ preventScroll: true });
      edge.scrollIntoView({ block: "nearest" });
      if (scene === button.dataset.turn && !automatic && time < duration && transcript.hidden) listen.click();
      else spoken(button.dataset.turn);
    });
  }
  work.addEventListener("focusin", () => {
    if (automatic) {
      held = true;
      pause();
    }
  });
  work.addEventListener("click", (event) => {
    const choice = event.target.closest("[data-choice]")?.dataset.choice;
    if (!choice) return;
    listen.focus({ preventScroll: true });
    if (choice !== "deny") return spoken(scene, choice, 0, automatic || audio.muted);
    pause();
    held = true;
    time = duration;
    render("deny", time, turns);
    caption.textContent = lang === "es" ? "Se canceló el inicio de sesión." : "Sign-in canceled.";
    caption.dataset.line = "";
    edge.dataset.phase = "done";
    status.textContent = "Dashi";
    controls();
  });
  document.querySelector("#hear").addEventListener("click", () => spoken("route"));
  audio.addEventListener("ended", () => {
    if (automatic || !audio.ended) return;
    time = duration;
    pause();
    paint();
  });
  history.addEventListener("click", () => {
    pause();
    transcript.hidden = !transcript.hidden;
    if (!transcript.hidden) {
      transcript.scrollTop = 0;
      transcript.focus({ preventScroll: true });
    }
    controls();
    autoplay();
  });
  transcript.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      history.click();
      history.focus({ preventScroll: true });
    }
  });
  listen.addEventListener("click", () => {
    if (running) {
      held = true;
      return pause();
    }
    if (automatic && enabled && time < duration && transcript.hidden) {
      held = false;
      return autoplay();
    }
    if (time >= duration) return spoken(scene, scene, 0, !automatic && audio.muted);
    spoken(scene, clip, time, !automatic && audio.muted);
  });
  speaker.addEventListener("click", () => {
    if (automatic || !running) return spoken(scene, clip);
    audio.muted = !audio.muted;
    controls();
  });
  language("en");
  time = duration;
  paint();
  controls();
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) pause();
    else autoplay();
  }).observe(edge);
  window.updateVoice = (motion, active) => {
    enabled = motion;
    if (!active) pause();
    else autoplay();
  };
}
