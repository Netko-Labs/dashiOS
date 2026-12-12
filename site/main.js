const navigation = document.querySelector("nav");
const menuButton = document.querySelector(".menu-toggle");

function openMenu(open) {
  menuButton.setAttribute("aria-expanded", String(open));
  navigation.classList.toggle("open", open);
  if (open) navigation.querySelector("a").focus({ preventScroll: true });
}

menuButton.addEventListener("click", () => openMenu(!navigation.classList.contains("open")));
document.addEventListener("click", (event) => {
  if (navigation.classList.contains("open") && !menuButton.contains(event.target)) openMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && navigation.classList.contains("open")) {
    openMenu(false);
    menuButton.focus();
  }
});
document.addEventListener("focusin", (event) => {
  if (navigation.classList.contains("open") && !event.target.closest("header")) openMenu(false);
});

for (const dialog of document.querySelectorAll("dialog")) {
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}

const wishlist = document.querySelector("#wishlist");
for (const button of document.querySelectorAll("[data-wishlist]")) {
  button.addEventListener("click", () => wishlist.showModal());
}

const forms = document.querySelectorAll(".signup");
const local = location.protocol === "file:";
if (local) {
  wishlist.querySelector(".signup button").disabled = true;
  wishlist.querySelector("input").disabled = true;
  const message = "To test signups, start the site with “bun run site” and open the address it prints.";
  wishlist.querySelector("[role=status]").textContent = message;
  document.querySelector("#join input").addEventListener("focus", () => {
    document.querySelector("#join [role=status]").textContent = message;
  });
}

function setJoining(pending) {
  for (const form of forms) {
    form.querySelector("input").readOnly = pending;
    form.querySelector("button").disabled = pending;
    form.querySelector("button span").textContent = pending ? "Joining…" : "Join wishlist";
  }
}

function confirmSignup() {
  for (const area of document.querySelectorAll("[data-signup]")) {
    const form = area.querySelector(".signup");
    form.reset();
    form.hidden = true;
    area.querySelector("p").hidden = true;
    area.querySelector("h2").textContent = "You’re on the wishlist";
    const result = area.querySelector("[role=status]");
    result.classList.remove("error");
    result.textContent = "We’ll email you when DashiOs is ready to try.";
  }
  document.querySelector(".actions [data-wishlist] span").textContent = "On wishlist";
  document.querySelector(".actions [data-wishlist] svg").style.fill = "currentColor";
  document.querySelector("#faq [data-wishlist]").textContent = "You’re on the wishlist";
}

async function joinWishlist(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (form.querySelector("button").disabled) return;
  if (local) return wishlist.showModal();
  const result = form.closest("[data-signup]").querySelector("[role=status]");
  result.textContent = "";
  setJoining(true);
  try {
    const response = await fetch(form.action, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: form.elements.namedItem("email").value }),
    });
    if (response.status === 204) return confirmSignup();
    result.textContent = response.status === 400 ? "Enter a valid email address." : "We couldn’t save your email. Please try again.";
  } catch {
    result.textContent = "Check your connection and try again.";
  } finally {
    setJoining(false);
  }
  result.classList.add("error");
}

for (const form of forms) form.addEventListener("submit", joinWishlist);

// The gallery and the Launcher preview share a single wallpaper selection.
// On narrow screens the lower edge of the artwork fades into this colour.
const prints = [
  { name: "Tidepool", ground: "var(--pond)" },
  { name: "Cloud Ferry", ground: "#182947" },
  { name: "Orchard", ground: "#242b18" },
  { name: "Starfisher", ground: "#101831" },
  { name: "Maple Current", ground: "#0b2a32" },
  { name: "Firefly Station", ground: "#071e21" },
  { name: "Saffron Bath", ground: "#252a28" },
];
const gallery = document.querySelector("#gallery");
const art = document.querySelector(".art");
const label = document.querySelector("#wallpapers");
const previewToggle = document.querySelector(".try");
const save = document.querySelector("#save");
// A local file cannot download another file in Chrome. Open the original alongside the page.
if (local) {
  save.removeAttribute("download");
  save.target = "_blank";
  save.querySelector("use").setAttribute("href", "#external");
}

let current = { index: 0, mode: "light" };
let requested = current;

function fileName({ index, mode }) {
  const print = prints[index].name.toLowerCase().replaceAll(" ", "-");
  return mode === "dark" ? `${print}-dark` : print;
}

function updatePicker() {
  for (const button of gallery.querySelectorAll("[data-mode]")) {
    button.setAttribute("aria-pressed", String(requested.mode === button.dataset.mode));
  }
  gallery.querySelectorAll(".prints button").forEach((button, index) => {
    const preview = button.querySelector("img");
    const source = `art/${fileName({ index, mode: requested.mode })}-small.webp`;
    if (preview.getAttribute("src") !== source) preview.src = source;
    button.setAttribute("aria-pressed", String(index === requested.index));
  });
  const name = prints[requested.index].name;
  const title = requested.mode === "dark" ? `${name} (Dark)` : name;
  save.href = `art/${fileName(requested)}.webp`;
  save.querySelector("span").textContent = local ? `Open ${title} at full size` : `Download ${title}`;
}

function updateCaption() {
  const { name, ground } = prints[current.index];
  const title = current.mode === "dark" ? `${name} (Dark)` : name;
  const dark = current.mode === "dark";
  previewToggle.setAttribute("aria-pressed", String(dark));
  previewToggle.querySelector(".hint span").textContent = dark ? "Try light mode" : "Try dark mode";
  art.parentElement.style.setProperty("--ground", ground);
  label.querySelector("span").textContent = name;
  label.setAttribute("aria-label", `Choose wallpaper, currently ${title}`);
}

async function showPrint(index, mode = requested.mode) {
  const next = { index: (index + prints.length) % prints.length, mode };
  requested = next;
  updatePicker();
  if (next.index === current.index && next.mode === current.mode) return updateCaption();
  const image = new Image();
  image.alt = "";
  image.src = `art/${fileName(next)}.webp`;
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
  if (requested !== next) return;
  current = next;
  if (current.index === 0) art.style.removeProperty("--shade");
  else art.style.setProperty("--shade", "60%");
  art.append(image);
  updateCaption();
  // Also completes with reduced motion, where there are no animations.
  await Promise.allSettled(image.getAnimations().map((animation) => animation.finished));
  while (image.previousElementSibling) image.previousElementSibling.remove();
}

function pickWallpaper() {
  if (!gallery.querySelector(".prints button")) {
    prints.forEach(({ name }, index) => {
      const choice = document.createElement("button");
      const preview = new Image();
      preview.alt = "";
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

label.addEventListener("click", pickWallpaper);
document.querySelector("[data-gallery]").addEventListener("click", pickWallpaper);
for (const item of document.querySelectorAll(".dock > *")) {
  item.setAttribute("aria-label", item.querySelector("img").alt);
}

previewToggle.addEventListener("click", () => showPrint(requested.index, requested.mode === "light" ? "dark" : "light"));
document.addEventListener("keydown", (event) => {
  if (event.key !== " " || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.target !== document.body || document.querySelector("dialog[open]")) return;
  const box = previewToggle.getBoundingClientRect();
  if (box.top < 0 || box.bottom > innerHeight) return;
  event.preventDefault();
  previewToggle.click();
});

document.querySelector('[href="#privacy"]').addEventListener("click", () => {
  document.querySelector("#privacy").parentElement.open = true;
});

for (const button of gallery.querySelectorAll("[data-mode]")) {
  button.addEventListener("click", () => showPrint(requested.index, button.dataset.mode));
}
document.querySelector("#previous").addEventListener("click", () => showPrint(requested.index - 1));
document.querySelector("#following").addEventListener("click", () => showPrint(requested.index + 1));
