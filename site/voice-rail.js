// A fictional rail site. Only the approval sheet accepts input. No real forms, secrets or network requests.
{
  function browserWindow(work) {
    work.innerHTML = `
    <div class="rail-window">
      <div class="rail-bar">
        <img src="icons/toasti.svg" alt=""><span>‹　›</span>
        <div><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>sora.example<span class="rail-path"></span></div>
        <span>···</span>
      </div>
      <div class="rail-landscape"><b>Sora Rail</b><img src="art/express.svg" alt=""></div>
      <div class="rail-page"></div>
    </div>`;
    const site = work.querySelector(".rail-window");
    const url = site.querySelector(".rail-path");
    const page = site.querySelector(".rail-page");
    const train = site.querySelector(".rail-landscape img");
    const show = (view, path, html) => {
      if (site.dataset.view === view) return;
      site.dataset.view = view;
      url.textContent = path;
      page.innerHTML = html;
    };

    function fill(id, value, elapsed) {
      const control = page.querySelector(`[data-field="${id}"]`);
      const visible = Math.max(0, Math.floor(elapsed / 40));
      const next = value.slice(0, visible);
      if (control.textContent !== next) control.textContent = next;
      control.parentElement.classList.toggle("filling", elapsed >= 0 && visible < value.length);
    }

    return { train, show, fill, page };
  }

  window.railScene = (work, lang) => {
    const t = (en, spanish) => (lang === "es" ? spanish : en);
    const kyoto = t("Kyoto", "Kioto");
    const tokyo = t("Tokyo", "Tokio");
    const from = t("From", "Origen");
    const to = t("To", "Destino");
    const trip = `${kyoto} → ${tokyo}`;
    const email = "maya@example.com";
    const heading = (label, detail = "") => `<div class="rail-heading"><b>${label}</b><span>${detail}</span></div>`;
    const field = (title, id) => `<div class="rail-field"><span>${title}</span><b data-field="${id}"></b></div>`;

    const { train, show, fill, page } = browserWindow(work);

    function search(ms, [first, second]) {
      const direct = t("Direct", "Directo");
      if (ms < first.think + 350) {
        show(
          "search",
          "",
          `${heading(t("Find a train", "Busca un tren"), t("Today", "Hoy"))}
        <div class="rail-fields">${field(from, "from")}${field(to, "to")}${field(t("After", "Desde"), "time")}</div>
        <div class="rail-filter"><span>✓ ${direct}</span><b>${t("Search", "Buscar")} →</b></div>`,
        );
        fill("from", kyoto, ms - first.hear[4]);
        fill("to", tokyo, ms - first.hear[6]);
        fill("time", "17:00", ms - first.hear.at(-1));
      } else if (ms < second.hear[3] + 180) {
        show(
          "results",
          "/trains",
          `${heading(trip, `${direct} · 17:00+`)}
        <div class="rail-fare"><span>17:12 → 19:25</span><b>¥13,800</b></div>
        <div class="rail-fare"><span>17:45 → 20:00</span><b>¥11,200</b></div>`,
        );
        page.classList.toggle("cheaper", ms >= first.say[4]);
      } else {
        show(
          "ticket",
          "/sora-28",
          `${heading("Sora 28", "¥11,200")}
        <div class="rail-ticket">
          <div>${kyoto}<b>17:45</b></div>
          <span>2 h 15 min<em></em>${direct}</span>
          <div>${tokyo}<b>20:00</b></div>
        </div>`,
        );
      }
    }

    function login(ms, turn) {
      if (ms < turn.think) {
        show(
          "login",
          "/login",
          `${heading(t("Sign in", "Inicia sesión"), trip)}
        ${field(t("Email", "Correo"), "email")}${field(t("Password", "Contraseña"), "password")}`,
        );
        return;
      }
      show(
        "approval",
        "/login",
        `<div aria-hidden="true">${field(t("Email", "Correo"), "email")}${field(t("Password", "Contraseña"), "password")}</div>
      <div class="rail-permission" role="group" aria-labelledby="login-question">
      <div class="rail-vault"><img src="icons/dashi.svg" alt="">${t("Dashi password vault", "Contraseñas de Dashi")}</div>
      <strong id="login-question">${t("Allow sign-in to sora.example?", "¿Permitir el acceso a sora.example?")}</strong>
      <div class="rail-account"><b>${email}</b><span>✓</span></div>
      <div class="rail-decision">
        <button data-choice="deny">${t("Don’t allow", "No permitir")}</button>
        <button data-choice="passenger">${t("Allow once", "Permitir una vez")}</button>
      </div></div>`,
      );
    }

    function passenger(ms, turn) {
      if (ms < 1550) {
        show(
          "fill",
          "/login",
          `${heading(t("Signing in…", "Iniciando sesión…"), "Sora Rail")}
        ${field(t("Email", "Correo"), "email")}${field(t("Password", "Contraseña"), "password")}`,
        );
        fill("email", email, ms);
        fill("password", "••••••••••", ms - 620);
        return;
      }
      show(
        "passenger",
        "/passenger",
        `${heading(t("Passenger", "Pasajero"), trip)}
      <div class="rail-fields">${field(t("Name", "Nombre"), "name")}${field(t("Seat", "Asiento"), "seat")}</div>
      ${field(t("Email", "Correo"), "email")}
      <div class="rail-review">✓ ${t("Ready to review · No payment made", "Listo para revisar · Sin pagar")}</div>`,
      );
      fill("name", "Maya Chen", ms - 1770);
      fill("email", email, ms - 2470);
      fill("seat", t("Window", "Ventanilla"), ms - 3480);
      page.querySelector(".rail-review").hidden = ms < turn.think;
    }

    return (clip, ms, turns) => {
      train.style.setProperty("--offset", `${Math.min(0, (ms / 1000 - 11) * 3)}%`);
      if (clip === "route") search(ms, turns);
      else if (clip === "signin") login(ms, turns[0]);
      else if (clip === "passenger") passenger(ms, turns[0]);
      else
        show(
          "denied",
          "/login",
          `${heading(t("Sign-in declined", "Acceso rechazado"))}
      ${t("No password was filled in.", "No se rellenó la contraseña.")}
      <button data-choice="signin">${t("Try again", "Volver a intentar")}</button>`,
        );
    };
  };
}
