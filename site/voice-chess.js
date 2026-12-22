// A short game from White’s side, starting after 1. e4 e5. All coordinates in the view are algebraic.
{
  const pieces = {
    p: '<circle cx="18" cy="11" r="5.5"/><path d="M15 16h6c-1 6 3 8 4 10H11c1-2 5-4 4-10Z"/>',
    r: '<path d="M10 26l2-12-3-4V5h4v4h3V5h4v4h3V5h4v5l-3 4 2 12ZM12 14h12"/>',
    n: '<path d="M10 26c0-5 9-6 8-12l-8 6-4-4 6-9 1-4 4 3 4-2v3c7 4 7 10 7 19Z"/><circle cx="13" cy="11" r="1.2" fill="currentColor" stroke="none"/><path d="M21 10q5 4 4 11" fill="none"/>',
    b: '<circle cx="18" cy="4" r="2.3"/><path d="M13 20c-5-6 0-10 5-14 5 4 10 8 5 14l3 6H10Z"/><path d="m15 9 4 6m-6 5h10"/>',
    q: '<path d="M11 26v-5L5 8l9 7 4-10 4 10 9-7-6 13v5Zm0-5h14"/><circle cx="5" cy="7" r="2.3"/><circle cx="18" cy="4" r="2.3"/><circle cx="31" cy="7" r="2.3"/>',
    k: '<path d="M18 2v9m-4-6h8M11 26l1-5c-8-6-1-15 6-10 7-5 14 4 6 10l1 5ZM12 21h12"/>',
  };
  const files = "abcdefgh";
  const army = [];
  const place = (shape, color, start) => {
    army.push({ shape, color, start });
  };
  for (const [i, file] of [...files].entries()) {
    const shape = "rnbqkbnr"[i];
    place(shape, "white", `${file}1`);
    place(shape, "black", `${file}8`);
    place("p", "white", file === "e" ? "e4" : `${file}2`);
    place("p", "black", file === "e" ? "e5" : `${file}7`);
  }
  const piecesHtml = army
    .map(
      ({ shape, color }) =>
        `<svg class="chess-man ${color}" viewBox="0 0 36 36" aria-hidden="true">
        ${pieces[shape]}<path d="M9 26h18l2 5H7Z"/></svg>`,
    )
    .join("");
  window.chessScene = (work, lang) => {
    const t = (en, spanish) => (lang === "es" ? spanish : en);
    work.innerHTML = `
    <div class="chess-window">
      <div class="chess-grid" role="img">
        <div class="chess-ranks">87654321</div><div class="chess-files">abcdefgh</div>
        <i></i><i></i>
        <svg class="chess-diagonal" aria-hidden="true" viewBox="0 0 80 80"><path d="M29 41 51 19"/></svg>
        ${piecesHtml}
      </div>
      <div class="chess-side">
        <b>${t("You vs. computer", "Tú vs. computadora")}</b>
        <div class="chess-score"></div>
        <div class="chess-result"></div>
        <div class="chess-choices" hidden>
          <button data-choice="mate">${t("Queen takes f7", "Dama por f7")}</button>
          <button data-choice="retreat">${t("Queen to h4", "Dama a h4")}</button>
        </div>
      </div>
    </div>`;
    const grid = work.querySelector(".chess-grid");
    const men = grid.querySelectorAll(".chess-man");
    const marks = grid.querySelectorAll("i");
    const choices = work.querySelector(".chess-choices");
    const score = work.querySelector(".chess-score");
    const result = work.querySelector(".chess-result");
    for (const axis of grid.querySelectorAll("div")) {
      axis.innerHTML = [...axis.textContent].map((label) => `<span>${label}</span>`).join("");
    }

    function position(node, square) {
      node.style.transform = `translate(${100 * files.indexOf(square[0])}%,${100 * (8 - Number(square[1]))}%)`;
      node.dataset.square = square;
    }

    // Move the same SVG nodes so the eye can follow each spoken move, even on a small screen.
    function draw(moves, count) {
      const destinations = new Map();
      for (const [from, to] of moves.slice(0, count)) {
        const source = army.find(({ start }) => (destinations.get(start) ?? start) === from);
        destinations.set(source.start, to);
      }
      const mate = count === 5 && moves[4][1] === "f7";
      grid.toggleAttribute("data-mate", mate);
      for (const [i, { start }] of army.entries()) {
        men[i].style.visibility = mate && start === "f7" ? "hidden" : "";
        position(men[i], destinations.get(start) ?? start);
      }
      const [from, to] = count ? moves[count - 1] : ["e7", "e5"];
      position(marks[0], from);
      position(marks[1], to);
      const notation = ["e4", "e5", ...moves.slice(0, count).map((move) => move[2])];
      grid.setAttribute("aria-label", t("Position after ", "Posición tras ") + notation.join(", "));
      score.innerHTML = "";
      for (let i = 0; i < notation.length; i += 2) {
        score.insertAdjacentHTML("beforeend", `<div><span>${i / 2 + 1}.</span><b>${notation[i]}</b><b>${notation[i + 1] ?? (mate ? "1–0" : "…")}</b></div>`);
      }
      result.textContent = mate ? t("Checkmate!", "¡Jaque mate!") : count % 2 ? t("Computer to move", "Turno de negras") : t("Your move", "Tu turno");
    }

    let previous = "";
    return (clip, ms, turns, done, automatic) => {
      const [one, two] = turns;
      const moves = [
        ["f1", "c4", "Bc4"],
        ["b8", "c6", "Nc6"],
        ["d1", "h5", "Qh5"],
        ["g8", "f6", "Nf6"],
      ];
      let count;
      if (clip === "chess") {
        const beats = [one.think - 250, one.say[0] - 250, two.think - 200, two.say[0] - 200];
        count = beats.filter((beat) => ms >= beat).length;
      } else {
        if (clip === "mate") moves.push(["h5", "f7", "Qxf7#"]);
        else moves.push(["h5", "h4", "Qh4"], ["f8", "c5", "Bc5"]);
        count = ms < one.think - 200 ? 4 : ms < one.say[0] - 200 ? 5 : moves.length;
      }
      const key = `${clip}-${count}-${done}`;
      if (key === previous) return;
      previous = key;
      draw(moves, count);
      choices.hidden = !done || automatic;
      if (!choices.hidden) {
        if (clip === "chess") result.textContent = t("Choose a voice move", "Elige una jugada");
        for (const button of choices.children) button.hidden = button.dataset.choice === clip;
        if (clip !== "chess") {
          const other = choices.querySelector("button:not([hidden])");
          other.textContent = t("Try ", "Probar ") + (clip === "mate" ? "Qh4" : "Qxf7#");
        }
      }
    };
  };
}
