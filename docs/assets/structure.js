// Static review of 7561a560. Paths and reasons are authored together so the two views agree.
const records = [
  [
    "Merge",
    "tasks/todo.md",
    "docs/index.html",
    "Preserve the 0.2–0.5 checklist link, the two summaries of 18 reviews and the offline Git lookup. Washi already holds current work.",
  ],
  [
    "Merge",
    "tasks/lessons.md",
    "docs/conventions.md",
    "Put the seat, VM boot, package ownership, log, disk and input-focus checks beside the verification steps.",
  ],
  [
    "Merge",
    "docs/night-0.9-contract.md",
    "docs/voice.md",
    "Retain current hub messages, limits and ownership under Voice. Retire the one-night team assignments and machine-local mockup paths.",
  ],
  [
    "Merge",
    "packages/greeter/README.md",
    "docs/architecture.md",
    "Put greetd startup, session choice, password handling and VM verification beside the login process.",
  ],
  [
    "Merge",
    "crates/dashi-comp/tests/fixtures/README.md",
    "docs/compositor.md",
    "Keep the exact loop.webm generation command, VP8 requirements and offline test rationale in the compositor testing section.",
  ],
  [
    "Merge",
    "data/fixtures/mx-master-3s/README.md",
    "docs/hardware.md",
    "Preserve the Bluetooth identity, synthetic HID descriptor and recorded replies in the mice section.",
  ],
  [
    "Merge",
    "data/fixtures/xg27jceg/README.md",
    "docs/hardware.md",
    "Keep the read-only monitor capture, connector mapping and test scope with the DDC/CI instructions.",
  ],
  [
    "Merge",
    "packages/shell/test/fixtures/handoff/README.md",
    "docs/actions.md",
    "Keep the CLI versions, redactions and distinction between recorded Claude output and simulated Codex and OpenCode streams.",
  ],
  [
    "Move",
    "RECOVERY.md",
    "docs/history/RECOVERY.md",
    "Retain the account of the lost 0.1.0 sources, the recovery method and the reason branches must be pushed.",
  ],
  [
    "Move",
    "docs/specs/kde-server-decoration.md",
    "docs/cleanroom/kde-server-decoration.md",
    "Keep the original wire facts and attribution beside the Slash research. Update references in both the XML and Rust sources.",
  ],
  [
    "Archive",
    "docs/desktop-features.md",
    "Git · 7561a560",
    "The inventory describes earlier builds and recorded demos. Keep the evidence at a pinned revision and point the README to it.",
  ],
  ["Keep", "README.md", "", "Visitor and contributor starting point. Link the current guides and dated evidence separately."],
  ["Keep", "AGENTS.md", "", "Repository instructions for coding agents. H14 checks the hard rules and agreement with CLAUDE.md."],
  ["Keep", "CLAUDE.md", "", "Required companion for tools that discover this filename. Edit both entry files in the same commit."],
  ["Keep", "THIRD-PARTY-NOTICES.md", "", "Preserve attribution and license terms for included work. The root MIT LICENSE stays too."],
  ["Keep", "docs/architecture.md", "", "Explains process boundaries and startup. Absorb the greeter walkthrough here."],
  ["Keep", "docs/conventions.md", "", "The project rulebook and verification reference. Fold in lessons where they change a check."],
  [
    "Keep",
    "docs/decisions.md",
    "",
    "Keep Part A and stable decision numbers. At 15,651 lines this is the main reading burden. Add topic links in the index instead of renumbering history.",
  ],
  ["Keep", "docs/compositor.md", "", "Map of compositor modules, responsibilities and test procedures."],
  ["Keep", "docs/compositor-ipc.md", "", "Shared Rust and TypeScript protocol. Change with both implementations and their golden fixtures."],
  ["Keep", "crates/dashi-comp/protocols/PROTOCOL.md", "", "Keep opcode ordering and mirin synchronization instructions beside the Wayland XML."],
  ["Keep", "docs/actions.md", "", "Canonical action addresses, Launcher, browser and agent interfaces. Include handoff recording provenance."],
  ["Keep", "docs/applets.md", "", "Versioned applet channel, SDK, limits and examples."],
  ["Keep", "docs/launcher-extensions.md", "", "Extension view tree, lifecycle and permissions build on version 6 of the applet channel."],
  ["Keep", "docs/secrets.md", "", "Vault, sign-in, grants and sandbox boundaries require their own reviewable contract."],
  ["Keep", "docs/voice.md", "", "Speech service methods, events and shell behavior. Absorb the live pill protocol here."],
  ["Keep", "docs/dictation-rewrite.md", "", "Correction deadlines, acceptance criteria and evaluation results have a separate test surface."],
  ["Keep", "docs/hardware.md", "", "D-Bus interface, hardware profiles and fixture provenance for equipment that CI cannot probe."],
  ["Keep", "docs/cleanroom/slash-protocol.md", "", "Independent packet specification and source attribution for ASUS lighting."],
  ["Keep", "docs/store.md", "", "Packages has its own sources, trust model and installation behavior. Keep the established path."],
  ["Keep", "docs/website.md", "", "Maintainer instructions for Workers, D1, local preview and deployment. Keep outside the public site assets."],
  [
    "Keep",
    "spin/dashi-bun/usr/share/licenses/dashi-bun/LICENSE.md",
    "",
    "Bun’s distributed license. Its path mirrors the installed package and must survive cleanup.",
  ],
];
const changes = [
  [
    "tasks/",
    "2 historical notes",
    "docs/",
    "Index and conventions",
    "Consolidate the historical notes",
    "Move tasks/todo.md links into docs/index.html. Fold the six checks in tasks/lessons.md into docs/conventions.md. The live backlog stays in Washi.",
  ],
  [
    "tools/",
    "1 executable",
    "scripts/",
    "check-repo",
    "Keep the check with its runner",
    "Move tools/check-repo to scripts/check-repo. Preserve executable permissions and update the runner, instructions and any external callers together.",
  ],
  [
    "RECOVERY.md",
    "At the root",
    "docs/history/",
    "RECOVERY.md",
    "Preserve the recovery record",
    "Move the file unchanged. Keep a prominent link in the README explaining why every branch is pushed. The root then has four Markdown entry files.",
  ],
  [
    "docs/specs/",
    "KDE protocol facts",
    "docs/cleanroom/",
    "KDE and Slash specs",
    "Keep independent research together",
    "Move the KDE wire specification next to the Slash protocol. Keep the research sources, authorship and implementation boundaries visible.",
  ],
];
const get = (id) => document.getElementById(id);
const folderIcon =
  '<svg aria-hidden="true" viewBox="0 0 24 22"><path fill="currentColor" d="M1 5a3 3 0 013-3h5l2.7 3H20a3 3 0 013 3v9a3 3 0 01-3 3H4a3 3 0 01-3-3z"/><path fill="white" opacity=".38" d="M1 10a3 3 0 013-3h16a3 3 0 013 3v7a3 3 0 01-3 3H4a3 3 0 01-3-3z"/></svg>';
const fileIcon =
  '<svg aria-hidden="true" viewBox="0 0 24 22"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M5 20V2h9l5 5v13zM14 2v6h5M8 12h8M8 16h6"/></svg>';
const current = window.dashiFolders;
const proposed = new Map(current);
for (const path of ["tools", "tasks", "docs/specs"]) proposed.delete(path);
proposed.set("docs/history", "Recovery notes from 0.1.0. Keep the README link and original revision evidence.");
proposed.set("docs/cleanroom", "Independent protocol facts for both the ASUS Slash bar and KDE server decoration.");
proposed.set("scripts", "Developer checks, tools, benchmarks and website support. Includes the executable check-repo from tools/.");
proposed.set("docs", "Contracts, design guides, recovery and historical links. Verification lessons move into conventions.");
let tree = current;
let parent = "";
let filter = "All";
const leaf = (path) => path.split("/").at(-1);
const owner = (path) => path.split("/").slice(0, -1).join("/");
const includes = (words, query) => words.toLowerCase().includes(query.trim().toLowerCase());

function show(name) {
  for (const section of document.querySelectorAll("main > section")) section.hidden = section.id !== name;
  for (const tab of document.querySelectorAll("[data-view]")) tab.setAttribute("aria-pressed", tab.dataset.view === name);
}
function choose(index) {
  for (const row of document.querySelectorAll(".entry")) row.setAttribute("aria-pressed", Number(row.dataset.change) === index);
  const [, , , , title, text] = changes[index];
  get("explain").innerHTML = `<h3>${title}</h3><p>${text}</p>`;
}
function preview() {
  for (const [index, pair] of changes.entries()) {
    for (const side of [0, 2]) {
      const row = document.createElement("button");
      row.className = "entry";
      row.dataset.change = index;
      row.innerHTML = `${pair[side].endsWith("/") ? folderIcon : fileIcon}<span><b>${pair[side]}</b><small>${pair[side + 1]}</small></span>`;
      row.onclick = () => choose(index);
      get(side ? "after" : "before").append(row);
    }
  }
  choose(0);
}
function openFolder(path) {
  parent = path;
  get("find").value = "";
  folders();
  get("path").lastElementChild.focus();
}
function breadcrumb() {
  const line = get("path");
  line.replaceChildren();
  let path = "";
  for (const name of ["dashiOS", ...(parent ? parent.split("/") : [])]) {
    if (name !== "dashiOS") {
      path = path ? `${path}/${name}` : name;
      line.append(" / ");
    }
    const here = path;
    const button = document.createElement("button");
    button.textContent = name;
    button.onclick = () => openFolder(here);
    line.append(button);
  }
}
function folderRow(path, text, searching, count) {
  const row = document.createElement(count || searching ? "button" : "div");
  row.className = searching ? "folder hit" : "folder";
  if (path.startsWith("docs") || path === "scripts") row.style.setProperty("--tone", "var(--plum)");
  if (path === "tools" || path === "tasks") row.style.setProperty("--tone", "var(--gold)");
  const jump = count ? path : owner(path);
  const details = count ? `<span class="count">${count} subfolder${count === 1 ? "" : "s"}</span>` : "";
  row.innerHTML = `${folderIcon}<span class="mono">${searching ? path : leaf(path)}/${details}</span><p>${text}</p>`;
  if (count || searching) {
    row.insertAdjacentHTML("beforeend", '<i aria-hidden="true">›</i>');
    row.title = `Open ${jump || "dashiOS"}`;
    row.onclick = () => openFolder(jump);
  }
  return row;
}
function folders() {
  const query = get("find").value.trim().replace(/\/+$/, "");
  const counts = new Map();
  for (const path of tree.keys()) counts.set(owner(path), (counts.get(owner(path)) ?? 0) + 1);
  const rows = [];
  for (const [path, text] of tree) {
    if (query ? includes(`${path} ${text}`, query) : owner(path) === parent) rows.push(folderRow(path, text, !!query, counts.get(path)));
  }
  breadcrumb();
  get("context").textContent = query
    ? "Results across the whole tree. Folders without children open in their parent."
    : (tree.get(parent) ?? "Open a folder to see what belongs inside. Counts show immediate subfolders.");
  const noun = query ? (rows.length === 1 ? "match" : "matches") : rows.length === 1 ? "folder here" : "folders here";
  get("total").textContent = `${rows.length} ${noun} · ${tree.size} directories in this view`;
  get("reset").hidden = !parent && !query;
  get("listing").replaceChildren(...(rows.length ? rows : ["No matching folders. Try a shorter path or clear the search."]));
}
function markdown() {
  const query = get("query").value;
  const rows = [];
  for (const [action, path, to, text] of records) {
    if ((filter !== "All" && filter !== action) || !includes([path, to, text].join(" "), query)) continue;
    const el = document.createElement("div");
    el.className = "doc";
    const route = to ? `<div class="route">→ ${to}</div>` : "";
    el.innerHTML = `<b class="${action}">${action}</b><div><div class="mono">${path}</div>${route}<p>${text}</p></div>`;
    rows.push(el);
  }
  get("matches").textContent = `${rows.length} of 32 files · Keep 21 in place and move 2. Merge 8 and archive 1.`;
  get("records").replaceChildren(...(rows.length ? rows : ["No files match. Clear your search or choose All."]));
}
for (const action of ["All", "Keep", "Move", "Merge", "Archive"]) {
  const button = document.createElement("button");
  button.textContent = action;
  button.setAttribute("aria-pressed", action === filter);
  button.onclick = () => {
    filter = action;
    for (const item of get("filter").children) item.setAttribute("aria-pressed", item === button);
    markdown();
  };
  get("filter").append(button);
}
for (const button of get("mode").children) {
  button.onclick = () => {
    tree = button.textContent === "Current" ? current : proposed;
    if (!tree.has(parent)) parent = "";
    for (const item of get("mode").children) item.setAttribute("aria-pressed", item === button);
    folders();
  };
}
for (const tab of document.querySelectorAll("[data-view]")) tab.onclick = () => show(tab.dataset.view);
for (const link of document.querySelectorAll("[data-go]")) {
  link.onclick = () => {
    show(link.dataset.go);
    document.querySelector("nav [aria-pressed=true]").focus();
  };
}
get("reset").onclick = () => openFolder("");
get("find").oninput = folders;
get("query").oninput = markdown;
if (location.protocol === "file:") document.body.classList.add("standalone");
preview();
folders();
markdown();
