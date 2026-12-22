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
    if (response.status === 429) result.textContent = "Too many attempts. Wait a minute and try again.";
    else if (response.status === 400) result.textContent = "Enter a valid email address.";
    else result.textContent = "We couldn’t save your email. Please try again.";
  } catch {
    result.textContent = "Check your connection and try again.";
  } finally {
    setJoining(false);
  }
  result.classList.add("error");
}

for (const form of forms) form.addEventListener("submit", joinWishlist);

document.querySelector('[href="#privacy"]').addEventListener("click", () => {
  document.querySelector("#privacy").parentElement.open = true;
});
