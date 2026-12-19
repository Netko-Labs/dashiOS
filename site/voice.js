{
  const scripts = window.voiceLines;
  const edge = document.querySelector("#edge");
  const prompts = Array.from(document.querySelectorAll("[data-turn]"));
  const languages = document.querySelectorAll(".languages button");
  const audio = new Audio();
  audio.preload = "none";
  edge.innerHTML = `
    <div class="edge-glow"></div>
    <div class="voice-work">
      <div class="voice-window">
        <div class="voice-bar"><img src="icons/calendar.svg" alt=""><span></span></div>
        <div class="voice-event"><strong></strong><span></span><small></small></div>
        <div class="voice-list" hidden></div>
      </div>
    </div>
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
  const event = edge.querySelector(".voice-event");
  const list = edge.querySelector(".voice-list");
  const note = edge.querySelector(".voice-status");
  const listen = edge.querySelector("#listen");
  const history = edge.querySelector("#transcript");
  const speaker = edge.querySelector("#speaker");
  const transcript = edge.querySelector("#voice-text");
  let lang = "en";
  let index = 0;
  let turn = scripts.en[0];
  let time = turn.end;
  let visible = false;
  let automatic = true;
  let enabled = false;
  let running = false;
  let clock = null;
  let start = 0;
  let version = 0;
  let held = false;
  const packed = new Set();

  function describe(button, action) {
    button.title = action;
    button.setAttribute("aria-label", action);
  }

  function controls() {
    edge.toggleAttribute("data-playing", running);
    edge.toggleAttribute("data-silent", automatic || audio.muted);
    listen.querySelector("use").setAttribute("href", running ? "#pause" : "#play");
    describe(listen, running ? "Pause example" : time >= turn.end ? "Replay example" : "Play example");
    describe(speaker, !running || automatic ? "Play with sound" : audio.muted ? "Unmute example" : "Mute example");
    edge.querySelector(".voice-work").inert = !transcript.hidden;
    history.setAttribute("aria-expanded", String(!transcript.hidden));
    describe(history, transcript.hidden ? "Show transcript" : "Hide transcript");
  }

  function workspace() {
    const es = lang === "es";
    const notes = index === 2;
    edge.querySelector(".voice-bar img").src = notes ? "icons/notes.svg" : "icons/calendar.svg";
    const names = es ? ["Calendario", "Notas"] : ["Calendar", "Notes"];
    edge.querySelector(".voice-bar span").textContent = names[notes ? 1 : 0];
    event.hidden = notes;
    list.hidden = !notes;
    event.querySelector("strong").textContent = es ? "Clase de cerámica" : "Pottery class";
    event.querySelector("span").textContent = es ? "Sábado · 2:00 p. m. · Estudio 3" : "Saturday · 2:00 PM · Studio 3";
    event.querySelector("small").textContent = es ? "Aviso a la 1:30 p. m." : "Reminder at 1:30 PM";
    const supply = es ? ["Arcilla", "Esponja", "Delantal"] : ["Clay", "Sponge", "Apron"];
    list.replaceChildren();
    for (const [i, item] of supply.entries()) {
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = packed.has(i);
      box.addEventListener("change", () => {
        if (box.checked) packed.add(i);
        else packed.delete(i);
      });
      label.append(box, item);
      list.append(label);
    }
  }

  function hold() {
    held = true;
    pause();
  }
  list.addEventListener("focusin", () => automatic && hold());
  list.addEventListener("change", () => automatic && hold());

  function select(which) {
    index = which;
    turn = scripts[lang][index];
    time = 0;
    note.textContent = "";
    edge.dataset.example = prompts[index].dataset.turn;
    for (const [i, button] of prompts.entries()) button.setAttribute("aria-pressed", String(i === index));
    workspace();
    paint();
  }

  function paint() {
    const answering = time >= turn.say[0] - 140;
    const thinking = time >= turn.think && !answering;
    const done = time >= turn.end;
    const phase = done ? "done" : answering ? "speak" : thinking ? "think" : "listen";
    const cue = answering ? turn.say : turn.hear;
    const at = Math.max(
      0,
      cue.findLastIndex((ms) => ms <= time),
    );
    if (phase !== edge.dataset.phase || caption.dataset.line !== turn.ask) {
      edge.querySelector(".voice-window").hidden = !answering && index !== 1;
      edge.dataset.phase = phase;
      const labels = lang === "es" ? ["Escuchando", "Pensando", "Dashi habla", "Dashi"] : ["Listening", "Thinking", "Dashi speaking", "Dashi"];
      status.textContent = labels[done ? 3 : answering ? 2 : thinking ? 1 : 0];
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
      word.classList.toggle("current", !thinking && !done && i === at);
      word.classList.toggle("later", !thinking && !done && i > at);
    }
    if (index === 2 && answering) {
      const entries = lang === "es" ? [1, 3, 6] : [2, 4, 7];
      for (const [i, label] of Array.from(list.children).entries()) label.classList.toggle("pending", !done && at < entries[i]);
    }
    edge.style.setProperty("--beat", String([0.62, 0.94, 0.76][at % 3]));
  }

  function pause() {
    if (automatic && running) time = Math.min(turn.end, performance.now() - start);
    running = false;
    clearInterval(clock);
    audio.pause();
    controls();
  }

  function tick() {
    time = automatic ? performance.now() - start : audio.currentTime * 1000;
    if (automatic && time > turn.end + 1800) {
      select((index + 1) % prompts.length);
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
    if (time >= turn.end) select(index);
    start = performance.now() - time;
    run();
  }

  function spoken(which, from = 0, muted = false) {
    pause();
    const request = ++version;
    held = false;
    automatic = false;
    transcript.hidden = true;
    if (index !== which || !from) select(which);
    const src = `voice/${lang}-${prompts[index].dataset.turn}.mp3`;
    if (audio.getAttribute("src") !== src) audio.src = src;
    audio.muted = muted;
    audio.currentTime = from / 1000;
    run();
    audio.play().catch(() => {
      if (version !== request || !running) return;
      pause();
      time = turn.end;
      paint();
      note.textContent = "Audio unavailable. Open the transcript or try again.";
    });
  }

  function language(next) {
    lang = next;
    for (const button of languages) button.setAttribute("aria-pressed", String(lang === button.lang));
    transcript.replaceChildren();
    for (const [i, script] of scripts[lang].entries()) {
      const text = prompts[i].querySelector("span");
      text.lang = lang;
      text.textContent = script.ask;
      const row = document.createElement("p");
      const question = document.createElement("strong");
      question.textContent = script.ask;
      row.append(question, script.reply);
      transcript.append(row);
    }
    for (const node of edge.querySelectorAll(".voice-work, .edge-line, #voice-text p")) node.lang = next;
    select(index);
  }

  for (const button of languages) {
    button.addEventListener("click", () => {
      if (lang === button.lang) return;
      const replay = running && !automatic && !audio.muted;
      pause();
      language(button.lang);
      if (replay) spoken(index);
      else {
        automatic = true;
        time = turn.end;
        paint();
        autoplay();
      }
    });
  }
  for (const [i, button] of prompts.entries()) {
    button.insertAdjacentHTML("afterbegin", '<svg aria-hidden="true" viewBox="0 0 24 24"><use href="#play"/></svg>');
    button.addEventListener("click", () => {
      edge.scrollIntoView({ block: "nearest" });
      spoken(i);
    });
  }
  document.querySelector("#hear").addEventListener("click", () => spoken(0));
  audio.addEventListener("ended", () => {
    if (automatic || !audio.ended) return;
    time = turn.end;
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
    if (running) return hold();
    if (automatic && enabled && time < turn.end && transcript.hidden) {
      held = false;
      return autoplay();
    }
    spoken(index, time < turn.end ? time : 0, !automatic && audio.muted);
  });
  speaker.addEventListener("click", () => {
    if (automatic || !running) return spoken(index);
    audio.muted = !audio.muted;
    controls();
  });
  language("en");
  time = turn.end;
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
