/**
 * Pile Ou Face — stockage local.
 *
 * Tout reste dans le navigateur (localStorage) : listes de noms, historique, préférences.
 * Aucune donnée n'est envoyée à un serveur.
 */

const LS = {
  lists: "pof:lists",
  draws: "pof:draws",
  prefs: "pof:prefs",
};
const MAX_DRAWS = 100;
const RETENTION_MS = 90 * 24 * 3600 * 1000; // historique gardé 90 jours au plus

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn("Stockage local plein ou bloqué.", err);
  }
}
const newId = () =>
  crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);

export class Store {
  constructor() {
    this.purgeOld();
  }

  /* ---------- Listes de noms ---------- */

  getLists() {
    return readJSON(LS.lists, []).sort((a, b) => a.name.localeCompare(b.name, "fr"));
  }

  saveList({ id, name, people }) {
    const clean = {
      name: String(name).trim().slice(0, 60),
      people: people.slice(0, 300),
    };
    if (!clean.name) throw new Error("Donne un nom à la liste.");
    const lists = readJSON(LS.lists, []);
    const now = Date.now();
    const i = id ? lists.findIndex((l) => l.id === id) : -1;
    if (i >= 0) {
      lists[i] = { ...lists[i], ...clean, updatedAt: now };
    } else {
      id = newId();
      lists.push({ id, ...clean, updatedAt: now });
    }
    writeJSON(LS.lists, lists);
    return id;
  }

  deleteList(id) {
    writeJSON(LS.lists, readJSON(LS.lists, []).filter((l) => l.id !== id));
  }

  /* ---------- Historique ---------- */

  addDraw({ mode, params, result, summary }) {
    if (!this.prefs().keepHistory) return;
    const draws = readJSON(LS.draws, []);
    draws.unshift({ id: newId(), mode, params, result, summary: String(summary).slice(0, 500), createdAt: Date.now() });
    writeJSON(LS.draws, draws.slice(0, MAX_DRAWS));
  }

  getDraws({ mode = null, limit = 100 } = {}) {
    return readJSON(LS.draws, [])
      .filter((d) => !mode || d.mode === mode)
      .slice(0, limit);
  }

  clearDraws() {
    localStorage.removeItem(LS.draws);
  }

  /** Supprime les tirages de plus de 90 jours (appelé à chaque ouverture). */
  purgeOld() {
    const cutoff = Date.now() - RETENTION_MS;
    const draws = readJSON(LS.draws, []);
    const kept = draws.filter((d) => d.createdAt >= cutoff);
    if (kept.length !== draws.length) writeJSON(LS.draws, kept);
  }

  /* ---------- Préférences ---------- */

  prefs() {
    return {
      keepHistory: true,
      sound: false,
      dice: { count: 2, faces: 6 },
      teams: { by: "size", value: 2 },
      removeDrawn: true,
      people: "",
      ...readJSON(LS.prefs, {}),
    };
  }
  setPrefs(patch) {
    writeJSON(LS.prefs, { ...this.prefs(), ...patch });
  }

  /** Efface tout ce que l'appli a rangé dans ce navigateur. */
  wipe() {
    Object.values(LS).forEach((k) => localStorage.removeItem(k));
  }
}
