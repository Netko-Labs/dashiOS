{
  const animateDemos = window.observeDemos();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const toggles = document.querySelectorAll("#motion, [data-motion]");
  const print = collection.querySelector(".print img");
  const name = collection.querySelector("[role=status]");
  const change = collection.querySelector("[data-appearance]");
  const strip = collection.querySelector(".thumbnails");
  let chosen = { index: 3, mode: "light" };
  let selection = chosen;

  async function select(next) {
    selection = next;
    const photo = new Image();
    photo.src = `art/${fileName(next)}.webp`;
    try {
      await photo.decode();
    } catch {
      if (next !== selection) return;
      selection = chosen;
      name.textContent = "Couldn’t load wallpaper";
      return;
    }
    if (next !== selection) return;
    chosen = next;
    print.src = photo.src;
    const title = prints[next.index].name;
    const dark = next.mode === "dark";
    print.alt = title;
    name.textContent = title;
    change.textContent = dark ? "Try light mode" : "Try dark mode";
    for (const [index, button] of [...strip.children].entries()) {
      button.setAttribute("aria-pressed", String(index === next.index));
      button.firstChild.src = `art/${fileName({ index, mode: next.mode })}-small.webp`;
    }
    size(layers.find((l) => l.gallery));
  }

  prints.forEach(({ name }, index) => {
    const button = document.createElement("button");
    const img = new Image();
    img.alt = name;
    img.loading = "lazy";
    img.src = `art/${fileName({ index, mode: "light" })}-small.webp`;
    button.append(img);
    button.setAttribute("aria-pressed", String(index === chosen.index));
    button.addEventListener("click", () => select({ ...selection, index }));
    strip.append(button);
  });
  change.addEventListener("click", () => select({ ...selection, mode: selection.mode === "light" ? "dark" : "light" }));
  const tau = 2 * Math.PI;
  let paused = reduce.matches;
  const layers = [...document.querySelectorAll(".habitat")].map((canvas) => ({
    canvas,
    ctx: canvas.getContext("2d"),
    hero: canvas.closest(".hero") !== null,
    gallery: canvas.closest(".collection") !== null,
    visible: false,
  }));
  const specks = Array.from({ length: 36 }, (_, n) => ({
    x: ((n * 17.51) % 13) / 13,
    y: ((n * 13.12) % 31) / 31,
    offset: n * 9.2398,
    pace: 0.34 + (n % 7) * 0.07,
  }));

  function shine(ctx, x, y, size, alpha, color = "#ffd677") {
    ctx.fillStyle = color;
    for (const [radius, weight] of [
      [6, 0.06],
      [3, 0.15],
      [1, 1],
    ]) {
      ctx.globalAlpha = alpha * weight;
      ctx.beginPath();
      ctx.arc(x, y, size * radius, 0, tau);
      ctx.fill();
    }
  }

  function ripples(ctx, x, y, t, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, scale);
    for (let i = 0; i < 4; i++) {
      const wave = (t / 6.5 + i / 4) % 1;
      const r = 4 + 116 * wave;
      ctx.lineWidth = 0.82;
      ctx.strokeStyle = "#e6d8a6";
      ctx.globalAlpha = 0.34 * Math.sin(wave * Math.PI);
      ctx.beginPath();
      ctx.arc(0, 0, r, t * 0.24 + i, t * 0.24 + i + 3.3);
      ctx.stroke();
      ctx.globalAlpha *= 0.45;
      ctx.beginPath();
      ctx.arc(0, 0, r + 3, 0, tau);
      ctx.stroke();
    }
    ctx.restore();
  }

  function maple(ctx, t) {
    // Follow the bend in the stream, with a small eddy near the bottom.
    for (let i = 0; i < 5; i++) {
      const v = (i * 0.2 + t * 0.048) % 1;
      const x = 912 - v * 465 + Math.sin(v * 13) * 58;
      ctx.save();
      ctx.translate(x, 205 + 440 * v);
      ctx.rotate(1.2 * Math.sin(t + i) + t * 0.22);
      ctx.globalAlpha = Math.min(0.92, v * 7, (1 - v) * 7);
      ctx.fillStyle = i % 2 ? "#bc321e" : "#ed6125";
      ctx.beginPath();
      for (let j = 0; j < 14; j++) {
        const r = j % 2 ? 3 : 8;
        ctx.lineTo(r * Math.cos((j * tau) / 14), r * Math.sin((j * tau) / 14));
      }
      ctx.fill();
      ctx.restore();
    }
  }

  function paint(ctx, print, t) {
    if (print === 0) {
      ripples(ctx, 774, 303, t);
      ripples(ctx, 455, 438, t + 3.4, 0.92);
    }
    if (print === 4) return maple(ctx, t);
    if (print === 6) ripples(ctx, 656, 426, t, 0.11);
    for (const { x, y, offset, pace } of specks) {
      const phase = offset + t * pace;
      const glow = (Math.cos(phase * 2) + 1) / 2;
      if (print === 5) {
        shine(ctx, 485 + x * 425 + 23 * Math.cos(phase), 155 + y * 345 + 18 * Math.sin(phase * 1.28), 1.3 + x, glow);
      } else if (print === 3 || print === 1) {
        const height = print === 1 ? 270 : 600;
        const px = 45 + x * 920 + Math.sin(phase * 0.2) * 6;
        const py = 14 + y * height;
        shine(ctx, px, py, 1 + x * 0.7, glow * 0.8, "#fff6d7");
      } else if (print === 2) {
        shine(ctx, (x * 1000 + t * 10) % 1000, 560 - y * 480 + Math.cos(phase) * 24, x * 2 + 1, glow * 0.68, "#fffcd2");
      } else if (print === 6) {
        const drift = (y + t * 0.055) % 1;
        ctx.globalAlpha = 0.1 * Math.sin(Math.PI * drift);
        ctx.fillStyle = "#fffefd";
        ctx.beginPath();
        ctx.ellipse(476 + x * 154 + Math.sin(phase) * 28, 411 - drift * 313, 14, 38, 0.3, 0, tau);
        ctx.fill();
      } else {
        shine(ctx, 350 + 635 * x + 12 * Math.sin(phase), y * 610 + 10 * Math.cos(phase), 1.2, glow * 0.54);
      }
    }
  }

  function size(layer) {
    const { canvas, ctx, hero, gallery } = layer;
    const image = hero ? art.lastElementChild : gallery ? print : document.querySelector(".station-art");
    const { width, height } = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio, 1.5, 2300 / width);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const [x, y] = getComputedStyle(image)
      .objectPosition.split(" ")
      .map((p) => Number.parseFloat(p) / 100);
    // The 400 × 250 thumbnails crop the original 1672 × 941 print about its center.
    const fullWidth = (625 * 1672) / 941;
    const margin = (fullWidth - 1000) / 2;
    const scale = Math.max(width / fullWidth, height / 625);
    ctx.setTransform(scale * ratio, 0, 0, scale * ratio, ((width - scale * fullWidth) * x + scale * margin) * ratio, (height - scale * 625) * y * ratio);
  }

  let frame;
  let previous = 0;
  let elapsed = 0;
  function draw(time) {
    if (time - previous >= 1000 / 24) {
      elapsed += Math.min(65, time - previous);
      previous = time;
      for (const layer of layers) {
        if (!layer.visible) continue;
        layer.ctx.clearRect(-57, -1, 1114, 627);
        paint(layer.ctx, layer.hero ? current.index : layer.gallery ? chosen.index : 5, elapsed / 1000);
      }
    }
    frame = requestAnimationFrame(draw);
  }

  function update() {
    for (const toggle of toggles) {
      toggle.setAttribute("aria-label", paused ? "Play animations" : "Pause animations");
      toggle.querySelector("use").setAttribute("href", paused ? "#play" : "#pause");
    }
    cancelAnimationFrame(frame);
    const active = !paused && !document.hidden && !document.querySelector("dialog[open]");
    animateDemos(active);
    if (!active) return;
    if (layers.some((l) => l.visible)) frame = requestAnimationFrame(draw);
  }

  const visible = new IntersectionObserver((entries) => {
    for (const entry of entries) layers.find((l) => l.canvas === entry.target).visible = entry.isIntersecting;
    update();
  });
  for (const layer of layers) {
    visible.observe(layer.canvas);
    new ResizeObserver(() => size(layer)).observe(layer.canvas);
  }
  for (const dialog of document.querySelectorAll("dialog")) {
    new MutationObserver(update).observe(dialog, { attributes: true, attributeFilter: ["open"] });
  }
  document.addEventListener("visibilitychange", update);
  for (const toggle of toggles)
    toggle.addEventListener("click", () => {
      paused = !paused;
      update();
    });
  reduce.addEventListener("change", () => {
    paused = reduce.matches;
    update();
  });
  new MutationObserver(() => size(layers[0])).observe(art, { childList: true });
  update();
}
