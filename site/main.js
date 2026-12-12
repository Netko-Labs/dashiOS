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

const install = document.querySelector("#install");
const copyButton = install.querySelector("#copy");
for (const link of document.querySelectorAll("[data-install]")) {
  link.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    copyButton.textContent = "Copy commands";
    install.showModal();
  });
}

copyButton.addEventListener("click", async () => {
  const commands = install.querySelector("code");
  try {
    await navigator.clipboard.writeText(commands.textContent);
    copyButton.textContent = "Copied";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(commands);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    copyButton.textContent = "Selected for copying";
  }
});

const chapters = document.querySelectorAll(".chapters button");
for (const button of chapters) {
  button.addEventListener("click", () => {
    for (const chapter of chapters) {
      chapter.setAttribute("aria-pressed", String(chapter === button));
      document.getElementById(chapter.getAttribute("aria-controls")).hidden = chapter !== button;
    }
  });
}

// The artwork stays still until a visitor chooses a different print.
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
const save = document.querySelector("#save");
// A local file cannot download another file in Chrome. Open the original alongside the page.
const local = location.protocol === "file:";
if (local) {
  save.removeAttribute("download");
  save.target = "_blank";
  save.querySelector("use").setAttribute("href", "#external");
}

let current = 0;
let requested = 0;

function fileName(index) {
  return prints[index].name.toLowerCase().replaceAll(" ", "-");
}

function updateCaption() {
  const { name, ground } = prints[current];
  art.parentElement.style.setProperty("--ground", ground);
  label.querySelector("span").textContent = name;
  label.setAttribute("aria-label", `Choose wallpaper, currently ${name}`);
  save.href = `art/${fileName(current)}.webp`;
  save.querySelector("span").textContent = local ? `Open ${name} at full size` : `Download ${name}`;
  gallery.querySelectorAll(".prints button").forEach((button, index) => {
    button.setAttribute("aria-pressed", String(index === current));
  });
}

async function showPrint(index) {
  requested = (index + prints.length) % prints.length;
  const next = requested;
  if (next === current) return updateCaption();
  const image = new Image();
  image.alt = "";
  image.src = `art/${fileName(next)}.webp`;
  try {
    await image.decode();
  } catch {
    if (requested === next) {
      requested = current;
      label.querySelector("span").textContent = "Couldn’t load wallpaper";
    }
    return;
  }
  if (requested !== next || current === next) return;
  current = next;
  art.style.setProperty("--shade", current === 0 ? "8%" : "60%");
  art.append(image);
  updateCaption();
  // Also completes with reduced motion, where there are no animations.
  await Promise.allSettled(image.getAnimations().map((animation) => animation.finished));
  while (image.previousElementSibling) image.previousElementSibling.remove();
}

label.addEventListener("click", () => {
  if (!gallery.querySelector(".prints button")) {
    prints.forEach(({ name }, index) => {
      const choice = document.createElement("button");
      const preview = new Image();
      preview.src = `art/${fileName(index)}-small.webp`;
      preview.alt = "";
      choice.append(preview, name);
      choice.addEventListener("click", () => {
        gallery.close();
        showPrint(index);
      });
      gallery.querySelector(".prints").append(choice);
    });
  }
  updateCaption();
  gallery.showModal();
});

document.querySelector("#previous").addEventListener("click", () => showPrint(requested - 1));
document.querySelector("#following").addEventListener("click", () => showPrint(requested + 1));
