/**
 * Pile Ou Face — cœur du hasard.
 *
 * Tout passe par crypto.getRandomValues (générateur cryptographique du navigateur),
 * jamais par Math.random. Les entiers sont tirés par rejet pour éviter le biais
 * du modulo : chaque face, chaque personne a exactement la même probabilité.
 *
 * Module sans dépendance ni accès au DOM : utilisable dans l'appli, un worker ou des tests.
 */

const UINT32 = 0x100000000;

function cryptoSource() {
  const c = globalThis.crypto;
  if (!c || typeof c.getRandomValues !== "function") {
    throw new Error("Générateur aléatoire sécurisé indisponible dans ce navigateur.");
  }
  return c;
}

/** Entier uniforme dans [0, n[ (n ≤ 2^32). */
export function randomBelow(n) {
  if (!Number.isInteger(n) || n <= 0 || n > UINT32) {
    throw new RangeError("randomBelow : n doit être un entier entre 1 et 2^32.");
  }
  const c = cryptoSource();
  const buf = new Uint32Array(1);
  const limit = UINT32 - (UINT32 % n); // au-delà, on rejette pour rester uniforme
  for (;;) {
    c.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % n;
  }
}

/** Entier uniforme dans [min, max] (bornes incluses). */
export function randomInt(min, max) {
  if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
    throw new RangeError("randomInt : bornes invalides.");
  }
  return min + randomBelow(max - min + 1);
}

/** Pile ou face : renvoie "pile" ou "face". */
export function flipCoin() {
  return randomBelow(2) === 0 ? "pile" : "face";
}

/** Lance `count` dés à `faces` faces. Renvoie { rolls, total, min, max }. */
export function rollDice(count = 1, faces = 6) {
  if (!Number.isInteger(count) || count < 1 || count > 100) {
    throw new RangeError("Entre 1 et 100 dés.");
  }
  if (!Number.isInteger(faces) || faces < 2 || faces > 1000) {
    throw new RangeError("Entre 2 et 1000 faces.");
  }
  const rolls = Array.from({ length: count }, () => randomInt(1, faces));
  const total = rolls.reduce((a, b) => a + b, 0);
  return { rolls, total, min: Math.min(...rolls), max: Math.max(...rolls) };
}

/** Mélange de Fisher-Yates : renvoie une nouvelle liste, l'originale est intacte. */
export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Un élément au hasard (et son index). */
export function pickOne(list) {
  if (!list.length) throw new RangeError("La liste est vide.");
  const index = randomBelow(list.length);
  return { index, value: list[index] };
}

/**
 * Forme des équipes.
 *  - by "size"  : équipes de `value` personnes (2 = des paires). S'il reste des
 *                 personnes, elles rejoignent des équipes existantes (une paire
 *                 devient un trio) plutôt que de rester seules.
 *  - by "count" : exactement `value` équipes, tailles équilibrées (écart max 1).
 * Renvoie un tableau d'équipes (tableaux de noms), les plus grandes en premier.
 */
export function makeTeams(people, { by = "size", value = 2 } = {}) {
  const n = people.length;
  if (n < 2) throw new RangeError("Il faut au moins 2 personnes.");
  if (!Number.isInteger(value) || value < 1) throw new RangeError("Valeur invalide.");

  let teamCount;
  if (by === "count") {
    if (value > n) throw new RangeError(`Impossible de faire ${value} équipes avec ${n} personnes.`);
    teamCount = value;
  } else {
    if (value > n) throw new RangeError(`Pas assez de monde pour une équipe de ${value}.`);
    teamCount = Math.max(1, Math.floor(n / value));
  }

  const mixed = shuffle(people);
  const teams = Array.from({ length: teamCount }, () => []);
  mixed.forEach((name, i) => teams[i % teamCount].push(name));
  // Les surplus sont distribués aux équipes dans un ordre lui aussi aléatoire
  return shuffle(teams).sort((a, b) => b.length - a.length);
}

/**
 * Tirage d'une personne dans un ordre aléatoire.
 *  - remove = true  : sans remise, la personne sort de `pool`.
 *  - remove = false : avec remise, elle peut ressortir.
 * Renvoie { picked, pool } (pool = nouvelle liste des restants).
 */
export function drawNext(pool, { remove = true } = {}) {
  const { index, value } = pickOne(pool);
  const next = remove ? pool.filter((_, i) => i !== index) : [...pool];
  return { picked: value, pool: next };
}

/** Nettoie une saisie libre : un nom par ligne ou séparés par des virgules / points-virgules. */
export function parsePeople(text, { unique = true } = {}) {
  const names = String(text || "")
    .split(/[\n,;]+/)
    .map((s) => s.trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .map((s) => s.slice(0, 60));
  if (!unique) return names;
  const seen = new Set();
  return names.filter((s) => {
    const k = s.toLocaleLowerCase("fr");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
