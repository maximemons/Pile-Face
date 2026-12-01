/**
 * Pile Ou Face — effets : animation de la pièce et des dés, son, vibration.
 * Les animations sont décoratives : le résultat est tiré AVANT, dans random-core.js.
 */
import { randomInt } from "./random-core.js";

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- Son et vibration ---------- */

let audio = null;
function tone(freq, duration = 0.08, type = "triangle", gain = 0.06) {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + duration);
    osc.connect(g).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + duration);
  } catch {
    /* audio indisponible : on ignore */
  }
}

export function feedback(enabled, kind = "result") {
  if (!enabled) return;
  if (kind === "start") {
    navigator.vibrate?.(15);
    tone(520, 0.05);
  } else {
    navigator.vibrate?.([20, 40, 30]);
    tone(880, 0.12, "sine", 0.08);
  }
}

/* ---------- Pièce ---------- */

let coinRotation = 0; // angle cumulé, pour que la pièce tourne toujours vers l'avant

/** Fait tourner la pièce jusqu'à la face `result` ("pile" | "face"). */
export async function animateCoin(coinEl, jumpEl, result) {
  const target = result === "pile" ? 0 : 180;
  if (reducedMotion()) {
    coinRotation = target;
    coinEl.style.setProperty("--rot", `${target}deg`);
    return;
  }
  const turns = 4 + randomInt(0, 2); // 4 à 6 tours complets
  const base = coinRotation - (coinRotation % 360);
  coinRotation = base + turns * 360 + target;
  jumpEl.classList.remove("is-flipping");
  void jumpEl.offsetWidth; // relance l'animation
  jumpEl.classList.add("is-flipping");
  coinEl.style.setProperty("--rot", `${coinRotation}deg`);
  await wait(1200);
  jumpEl.classList.remove("is-flipping");
}

export function resetCoin(coinEl) {
  coinRotation = 0;
  coinEl.style.setProperty("--rot", "0deg");
}

/* ---------- Dés ---------- */

// Positions des points (grille 3×3, index 0 à 8) pour un dé à 6 faces
const PIPS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function paintDie(el, value, faces) {
  el.replaceChildren();
  if (faces === 6) {
    const grid = document.createElement("div");
    grid.className = "pips";
    for (let i = 0; i < 9; i++) {
      const dot = document.createElement("i");
      if (PIPS[value].includes(i)) dot.className = "on";
      grid.append(dot);
    }
    el.append(grid);
  } else {
    const num = document.createElement("span");
    num.className = "num";
    num.textContent = value;
    const tag = document.createElement("span");
    tag.className = "faces-tag";
    tag.textContent = `d${faces}`;
    el.append(num, tag);
  }
}

/** Affiche les dés `rolls` dans `tray`, avec quelques valeurs de passage pendant le roulement. */
export async function animateDice(tray, rolls, faces) {
  tray.replaceChildren();
  const dice = rolls.map(() => {
    const d = document.createElement("div");
    d.className = "die";
    tray.append(d);
    return d;
  });

  if (!reducedMotion()) {
    dice.forEach((d) => d.classList.add("is-rolling"));
    for (let step = 0; step < 6; step++) {
      dice.forEach((d) => paintDie(d, randomInt(1, faces), faces));
      await wait(80);
    }
  }

  // Valeur maximale du dé en laiton, 1 en bleu
  dice.forEach((d, i) => {
    d.classList.remove("is-rolling");
    paintDie(d, rolls[i], faces);
    if (rolls[i] === faces) d.classList.add("max");
    else if (rolls[i] === 1) d.classList.add("min");
  });
}
