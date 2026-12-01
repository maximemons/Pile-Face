/**
 * Pile Ou Face — application : navigation, vues, listes, historique, réglages.
 */
import {
  flipCoin, rollDice, makeTeams, drawNext, shuffle, parsePeople,
} from "./random-core.js";
import { animateCoin, resetCoin, animateDice, feedback } from "./effects.js";
import { Store } from "./store.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const store = new Store();
const prefs = store.prefs();

const state = {
  busy: false,
  tally: { pile: 0, face: 0 },
  dice: { count: prefs.dice.count, faces: prefs.dice.faces },
  peopleText: prefs.people,
  listId: "",
  lists: [],
  teams: { by: prefs.teams.by, value: prefs.teams.value },
  draw: { pool: [], drawn: [], signature: "", remove: prefs.removeDrawn },
  histFilter: "",
};

const people = () => parsePeople(state.peopleText);
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

/* ==========================================================================
   Message éphémère
   ========================================================================== */

let toastTimer;
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copié dans le presse-papiers");
  } catch {
    toast("Copie impossible sur ce navigateur");
  }
}

/* ==========================================================================
   Navigation par ancre (#piece, #des, #equipes, #tirage, #historique)
   ========================================================================== */

const VIEWS = ["piece", "des", "equipes", "tirage", "historique"];

function route() {
  const name = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "piece";
  $$(".view").forEach((v) => v.classList.toggle("is-active", v.id === `view-${name}`));
  $$(".tabs a").forEach((a) => {
    if (a.getAttribute("href") === `#${name}`) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  if (name === "historique") renderHistory();
  window.scrollTo({ top: 0 });
}
window.addEventListener("hashchange", route);

/* ==========================================================================
   Historique (enregistrement)
   ========================================================================== */

function logDraw(entry) {
  store.addDraw(entry);
}

/* ==========================================================================
   Pile ou face
   ========================================================================== */

async function doFlip() {
  if (state.busy) return;
  state.busy = true;
  const verdict = $("#coinVerdict");
  const result = flipCoin();
  const sound = store.prefs().sound;

  feedback(sound, "start");
  verdict.className = "verdict wait";
  verdict.textContent = "…";
  $("#coinFlip").disabled = true;

  await animateCoin($("#coin"), $("#coinJump"), result);

  state.tally[result]++;
  verdict.className = `verdict ${result}`;
  verdict.textContent = result === "pile" ? "Pile" : "Face";
  $("#tallyPile").textContent = state.tally.pile;
  $("#tallyFace").textContent = state.tally.face;
  feedback(sound, "result");
  $("#coinFlip").disabled = false;
  state.busy = false;

  logDraw({ mode: "coin", params: {}, result, summary: verdict.textContent });
}

$("#coinStage").addEventListener("click", doFlip);
$("#coinFlip").addEventListener("click", doFlip);
$("#coinReset").addEventListener("click", () => {
  state.tally = { pile: 0, face: 0 };
  $("#tallyPile").textContent = "0";
  $("#tallyFace").textContent = "0";
  const v = $("#coinVerdict");
  v.className = "verdict wait";
  v.textContent = "Prêt à lancer";
  resetCoin($("#coin"));
});

/* ==========================================================================
   Dés
   ========================================================================== */

const DICE_MAX = 20;
const FACES_MIN = 6;
const FACES_MAX = 1000;

function renderDiceSettings() {
  $("#diceCount").textContent = state.dice.count;
  let preset = false;
  $$("#facesChips .chip").forEach((c) => {
    const on = Number(c.dataset.faces) === state.dice.faces;
    if (on) preset = true;
    c.setAttribute("aria-pressed", String(on));
  });
  $("#facesCustom").value = preset ? "" : state.dice.faces;
  $("#diceRoll").textContent = state.dice.count > 1 ? "Lancer les dés" : "Lancer le dé";
  store.setPrefs({ dice: { ...state.dice } });
}

$$("#facesChips .chip").forEach((c) =>
  c.addEventListener("click", () => {
    state.dice.faces = Number(c.dataset.faces);
    renderDiceSettings();
  })
);
$("#facesCustom").addEventListener("change", (e) => {
  const v = Math.round(Number(e.target.value));
  if (!Number.isFinite(v) || v < FACES_MIN || v > FACES_MAX) {
    toast(`Entre ${FACES_MIN} et ${FACES_MAX} faces`);
    renderDiceSettings();
    return;
  }
  state.dice.faces = v;
  renderDiceSettings();
});

async function doRoll() {
  if (state.busy) return;
  state.busy = true;
  $("#diceRoll").disabled = true;
  const { count, faces } = state.dice;
  const sound = store.prefs().sound;
  const res = rollDice(count, faces);

  feedback(sound, "start");
  $("#diceTotal").replaceChildren();
  await animateDice($("#diceTray"), res.rolls, faces);

  const total = $("#diceTotal");
  const b = document.createElement("b");
  b.textContent = res.total;
  const s = document.createElement("span");
  s.textContent =
    count > 1
      ? `${count}d${faces} : ${res.rolls.join(" + ")}`
      : `1d${faces}`;
  total.replaceChildren(b, s);

  feedback(sound, "result");
  $("#diceRoll").disabled = false;
  state.busy = false;

  logDraw({
    mode: "dice",
    params: { count, faces },
    result: { rolls: res.rolls, total: res.total },
    summary: count > 1 ? `${count}d${faces} : ${res.rolls.join(" + ")} = ${res.total}` : `1d${faces} : ${res.total}`,
  });
}
$("#diceRoll").addEventListener("click", doRoll);

/* ==========================================================================
   Compteurs − / +
   ========================================================================== */

/** Taille ou nombre d'équipes : au moins 2, au plus le nombre de personnes. */
function teamsBounds() {
  return { min: 2, max: Math.max(2, people().length) };
}

$$(".stepper button[data-step]").forEach((btn) =>
  btn.addEventListener("click", () => {
    const step = Number(btn.dataset.step);
    if (btn.dataset.target === "diceCount") {
      state.dice.count = Math.min(DICE_MAX, Math.max(1, state.dice.count + step));
      renderDiceSettings();
    } else {
      const { min, max } = teamsBounds();
      state.teams.value = Math.min(Math.max(min, max), Math.max(min, state.teams.value + step));
      renderTeamsSettings();
    }
  })
);

/* ==========================================================================
   Liste de personnes (partagée entre Équipes et Tirage)
   ========================================================================== */

const editors = $$("[data-people-slot]").map((slot, i) => {
  slot.append($("#peopleTpl").content.cloneNode(true));
  const input = $("[data-people-input]", slot);
  input.id = `people-${i}`;
  $("[data-people-label]", slot).htmlFor = input.id;
  return {
    input,
    count: $("[data-people-count]", slot),
    select: $("[data-list-select]", slot),
    save: $("[data-list-save]", slot),
    del: $("[data-list-delete]", slot),
  };
});

function renderPeople(source = null) {
  const n = people().length;
  editors.forEach((ed) => {
    if (ed.input !== source) ed.input.value = state.peopleText;
    ed.count.textContent = plural(n, "personne", "personnes");
    ed.select.value = state.listId;
    ed.del.hidden = !state.listId;
  });
  renderTeamsSettings();
  syncDrawPool();
}

function renderListOptions() {
  editors.forEach((ed) => {
    const opts = [new Option("Nouvelle liste", "")];
    state.lists.forEach((l) => opts.push(new Option(`${l.name} (${l.people.length})`, l.id)));
    ed.select.replaceChildren(...opts);
    ed.select.value = state.listId;
  });
}

function loadLists() {
  state.lists = store.getLists();
  if (state.listId && !state.lists.some((l) => l.id === state.listId)) state.listId = "";
  renderListOptions();
  renderPeople();
}

let savePrefsTimer;
editors.forEach((ed) => {
  ed.input.addEventListener("input", () => {
    state.peopleText = ed.input.value;
    renderPeople(ed.input);
    clearTimeout(savePrefsTimer);
    savePrefsTimer = setTimeout(() => store.setPrefs({ people: state.peopleText }), 400);
  });

  ed.select.addEventListener("change", () => {
    state.listId = ed.select.value;
    const list = state.lists.find((l) => l.id === state.listId);
    state.peopleText = list ? list.people.join("\n") : "";
    store.setPrefs({ people: state.peopleText });
    renderPeople();
  });

  ed.save.addEventListener("click", async () => {
    const names = people();
    if (!names.length) return toast("La liste est vide");
    const current = state.lists.find((l) => l.id === state.listId);
    const name = current
      ? current.name
      : (prompt("Nom de la liste (ex. Équipe foot du jeudi)") || "").trim();
    if (!name) return;
    try {
      state.listId = store.saveList({ id: current?.id, name, people: names });
      loadLists();
      toast(current ? "Liste mise à jour" : "Liste enregistrée");
    } catch (err) {
      toast(err.message || "Enregistrement impossible");
    }
  });

  ed.del.addEventListener("click", async () => {
    const current = state.lists.find((l) => l.id === state.listId);
    if (!current || !confirm(`Supprimer la liste « ${current.name} » ?`)) return;
    store.deleteList(current.id);
    state.listId = "";
    loadLists();
    toast("Liste supprimée");
  });
});

/* ==========================================================================
   Équipes
   ========================================================================== */

function teamsPlan(n) {
  const { by, value } = state.teams;
  if (n < 2) return null;
  const count = by === "size" ? Math.max(1, Math.floor(n / value)) : Math.min(value, n);
  const small = Math.floor(n / count);
  const bigCount = n % count;
  return { count, small, bigCount };
}

function renderTeamsSettings() {
  const n = people().length;
  const { by } = state.teams;
  const { min, max } = teamsBounds();
  state.teams.value = Math.min(Math.max(min, max), Math.max(min, state.teams.value));

  $$("[data-teams-by]").forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.teamsBy === by)));
  $("#lblTeamsValue").textContent = by === "size" ? "Personnes par équipe" : "Nombre d’équipes";
  $("#teamsValue").textContent = state.teams.value;

  const preview = $("#teamsPreview");
  const plan = teamsPlan(n);
  if (!plan) {
    preview.textContent = "Ajoute au moins 2 personnes.";
  } else if (by === "size" && state.teams.value > n) {
    preview.textContent = `Pas assez de monde pour une équipe de ${state.teams.value}.`;
  } else {
    const { count, small, bigCount } = plan;
    let txt = `${plural(n, "personne", "personnes")} : ${plural(count, "équipe", "équipes")}`;
    if (bigCount === 0) txt += ` de ${small}`;
    else txt += `, ${bigCount} de ${small + 1} et ${count - bigCount} de ${small}`;
    preview.textContent = `${txt}.`;
  }
  $("#teamsMake").disabled = !plan || (by === "size" && state.teams.value > n);
  store.setPrefs({ teams: { ...state.teams } });
}

$$("[data-teams-by]").forEach((c) =>
  c.addEventListener("click", () => {
    state.teams.by = c.dataset.teamsBy;
    state.teams.value = 2;
    renderTeamsSettings();
  })
);

let lastTeams = [];
function teamsAsText(teams) {
  return teams.map((t, i) => `Équipe ${i + 1} : ${t.join(", ")}`).join("\n");
}

$("#teamsMake").addEventListener("click", () => {
  let teams;
  try {
    teams = makeTeams(people(), { ...state.teams });
  } catch (err) {
    return toast(err.message);
  }
  lastTeams = teams;
  feedback(store.prefs().sound, "result");

  const wrap = $("#teamsResult");
  const head = document.createElement("div");
  head.className = "row spread";
  const h2 = document.createElement("h2");
  h2.style.margin = "0";
  h2.textContent = plural(teams.length, "équipe", "équipes");
  const actions = document.createElement("div");
  actions.className = "row";
  const again = document.createElement("button");
  again.className = "btn small ghost";
  again.type = "button";
  again.textContent = "Remélanger";
  again.addEventListener("click", () => $("#teamsMake").click());
  const copy = document.createElement("button");
  copy.className = "btn small ghost";
  copy.type = "button";
  copy.textContent = "Copier";
  copy.addEventListener("click", () => copyText(teamsAsText(lastTeams)));
  actions.append(again, copy);
  head.append(h2, actions);

  const grid = document.createElement("div");
  grid.className = "teams";
  teams.forEach((t, i) => {
    const card = document.createElement("article");
    card.className = "team reveal";
    card.style.animationDelay = `${i * 60}ms`;
    const h3 = document.createElement("h3");
    h3.textContent = `Équipe ${i + 1}`;
    const ul = document.createElement("ul");
    t.forEach((name) => {
      const li = document.createElement("li");
      li.textContent = name;
      ul.append(li);
    });
    card.append(h3, ul);
    grid.append(card);
  });
  wrap.replaceChildren(head, grid);
  wrap.scrollIntoView({ behavior: "smooth", block: "start" });

  logDraw({
    mode: "teams",
    params: { by: state.teams.by, value: state.teams.value, size: people().length },
    result: teams,
    summary: teams.map((t) => `(${t.join(", ")})`).join(" "),
  });
});

/* ==========================================================================
   Tirage au sort dans l'ordre
   ========================================================================== */

function syncDrawPool() {
  const names = people();
  const sig = names.join("\u0001");
  if (sig === state.draw.signature) return;
  const hadDrawn = state.draw.drawn.length > 0;
  state.draw = { ...state.draw, pool: names, drawn: [], signature: sig };
  if (hadDrawn) toast("Liste modifiée : le tirage repart de zéro");
  renderDraw();
}

function resetDraw() {
  state.draw.pool = people();
  state.draw.drawn = [];
  renderDraw();
}

function renderDraw(justPicked = false) {
  const { pool, drawn, remove } = state.draw;
  const total = people().length;

  $("#removeDrawn").checked = remove;
  $("#removeHint").textContent = remove
    ? "Chacun ne sort qu’une fois."
    : "Une personne peut être tirée plusieurs fois.";

  // Projecteur
  const spot = $("#spotlight");
  const box = document.createElement("div");
  if (drawn.length) {
    const rank = document.createElement("div");
    rank.className = "rank";
    rank.textContent = drawn.length === 1 ? "1er tiré" : `${drawn.length}e tiré`;
    const name = document.createElement("div");
    name.className = "name" + (justPicked ? " pop" : "");
    name.textContent = drawn[drawn.length - 1];
    box.append(rank, name);
  } else {
    const hint = document.createElement("span");
    hint.className = "hint";
    hint.textContent = total ? "Personne n’a encore été tiré" : "Ajoute des participants pour commencer";
    box.append(hint);
  }
  spot.replaceChildren(box);

  // Boutons
  const empty = remove ? pool.length === 0 : total === 0;
  $("#drawNext").disabled = empty;
  $("#drawAll").disabled = total < 2 || (remove && pool.length < 2);
  $("#drawNext").textContent = remove && total && !pool.length ? "Tout le monde est passé" : "Tirer une personne";

  // Ordre de passage
  $("#drawPanel").hidden = drawn.length === 0;
  const ol = $("#drawOrder");
  ol.replaceChildren(
    ...drawn.map((n) => {
      const li = document.createElement("li");
      li.textContent = n;
      return li;
    })
  );

  // Restants
  const showRemaining = remove && drawn.length > 0 && pool.length > 0;
  $("#remainingWrap").hidden = !showRemaining;
  if (showRemaining) {
    $("#remainingLabel").textContent = `Encore dans le chapeau : ${pool.length}`;
    $("#remaining").replaceChildren(
      ...pool.map((n) => {
        const s = document.createElement("span");
        s.textContent = n;
        return s;
      })
    );
  }
}

$("#removeDrawn").addEventListener("change", (e) => {
  state.draw.remove = e.target.checked;
  store.setPrefs({ removeDrawn: state.draw.remove });
  resetDraw();
});

$("#drawNext").addEventListener("click", () => {
  const { pool, remove } = state.draw;
  const source = remove ? pool : people();
  if (!source.length) return;
  const { picked, pool: next } = drawNext(source, { remove });
  state.draw.pool = remove ? next : people();
  state.draw.drawn.push(picked);
  feedback(store.prefs().sound, "result");
  renderDraw(true);
  logDraw({
    mode: "order",
    params: { remove, size: people().length },
    result: { picked, rank: state.draw.drawn.length },
    summary: `${picked} (tirage n° ${state.draw.drawn.length})`,
  });
});

$("#drawAll").addEventListener("click", () => {
  const { remove } = state.draw;
  const base = remove ? state.draw.pool : people();
  const order = shuffle(base);
  state.draw.drawn = remove ? [...state.draw.drawn, ...order] : order;
  state.draw.pool = remove ? [] : people();
  feedback(store.prefs().sound, "result");
  renderDraw(true);
  logDraw({
    mode: "order",
    params: { remove, size: people().length, full: true },
    result: { order: state.draw.drawn },
    summary: state.draw.drawn.map((n, i) => `${i + 1}. ${n}`).join(", "),
  });
});

$("#drawReset").addEventListener("click", resetDraw);
$("#drawCopy").addEventListener("click", () =>
  copyText(state.draw.drawn.map((n, i) => `${i + 1}. ${n}`).join("\n"))
);

/* ==========================================================================
   Historique (affichage)
   ========================================================================== */

const HIST_ICON = { coin: "i-coin", dice: "i-dice", teams: "i-teams", order: "i-order" };
const HIST_LABEL = { coin: "Pièce", dice: "Dés", teams: "Équipes", order: "Tirage" };
const dateFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });

function renderHistory() {
  const list = $("#historyList");
  const keep = store.prefs().keepHistory;
  $("#histLede").textContent = keep
    ? "Tes derniers tirages. Ils sont effacés au bout de 90 jours."
    : "L’historique est désactivé dans les réglages : les nouveaux tirages ne sont pas gardés.";

  const draws = store.getDraws({ mode: state.histFilter || null, limit: 100 });

  $("#histClear").hidden = draws.length === 0;
  if (!draws.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "Aucun tirage pour l’instant. Lance une pièce ou des dés, ils apparaîtront ici.";
    list.replaceChildren(li);
    return;
  }

  list.replaceChildren(
    ...draws.map((d) => {
      const li = document.createElement("li");
      const ico = document.createElement("span");
      ico.className = "ico";
      ico.innerHTML = `<svg aria-hidden="true"><use href="#${HIST_ICON[d.mode] || "i-coin"}"/></svg>`;
      const body = document.createElement("div");
      const what = document.createElement("div");
      what.className = "what";
      what.textContent = d.summary;
      const time = document.createElement("time");
      const when = new Date(d.createdAt || Date.now());
      time.dateTime = when.toISOString();
      time.textContent = `${HIST_LABEL[d.mode] || ""}, ${dateFmt.format(when)}`;
      body.append(what, time);
      li.append(ico, body);
      return li;
    })
  );
}

$$("#histFilters .chip").forEach((c) =>
  c.addEventListener("click", () => {
    state.histFilter = c.dataset.hist;
    $$("#histFilters .chip").forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
    renderHistory();
  })
);

$("#histClear").addEventListener("click", async () => {
  if (!confirm("Effacer tout l’historique des tirages ?")) return;
  store.clearDraws();
  renderHistory();
  toast("Historique effacé");
});

/* ==========================================================================
   Réglages
   ========================================================================== */

const dialog = $("#settingsDialog");
$("#settingsBtn").addEventListener("click", () => {
  $("#prefHistory").checked = store.prefs().keepHistory;
  $("#prefSound").checked = store.prefs().sound;
  dialog.showModal();
});
dialog.addEventListener("click", (e) => {
  if (e.target === dialog || e.target.closest("[data-close]")) dialog.close();
});

$("#prefHistory").addEventListener("change", (e) => store.setPrefs({ keepHistory: e.target.checked }));
$("#prefSound").addEventListener("change", (e) => {
  store.setPrefs({ sound: e.target.checked });
  feedback(e.target.checked, "result");
});

$("#wipeLocal").addEventListener("click", () => {
  if (!confirm("Effacer les listes, l’historique et les réglages gardés dans ce navigateur ?")) return;
  store.wipe();
  location.reload();
});

/* ==========================================================================
   Démarrage
   ========================================================================== */

renderDiceSettings();
loadLists();
route();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch((err) => console.warn("Service worker", err));
}
