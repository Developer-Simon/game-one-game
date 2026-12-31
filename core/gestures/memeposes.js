// Zu jedem Soundboard-Knopf eine eigene Pose. k läuft in Sekunden seit Beginn, d ist die Dauer.
// Vorher stellt pose(p, null) die Grundhaltung her, hier kommt nur das Besondere dazu.
import * as THREE from 'three';
import { reach } from '../figure.js';

const { sin, cos, abs, min, max, PI } = Math;
const step = (x) => min(1, max(0, x)); // 0 bis 1
const hump = (x) => sin(step(x) * PI); // hin und wieder zurück

// Alle Angaben gelten für die Hand auf der +x-Seite, die andere (i = 0) wird gespiegelt. x: nach außen, z: nach vorn
function hand(p, i, x, y, z, shape = 'relaxed', fingers, palm, out) {
  const s = i ? 1 : -1, m = (v) => v && [v[0] * s, v[1], v[2]];
  reach(p, i, x * s, y, z, { shape, fingers: m(fingers), palm: m(palm), out });
}
const both = (p, ...a) => { hand(p, 0, ...a); hand(p, 1, ...a); };
const UP = [0, 1, 0], FWD = [0, 0, 1], BACK = [0, 0, -1], DOWN = [0, -1, 0], IN = [-1, 0, 0], AHEAD = [-0.2, 0.1, 1];
const hips = (p, i) => hand(p, i, 0.23, 0.9, 0.04, 'fist', [-0.6, -0.5, 0.4], IN, 1.8); // Hand in die Hüfte
const crossed = (p) => { hand(p, 1, -0.11, 1.17, 0.24, 'relaxed', IN, BACK, 1.4); hand(p, 0, -0.12, 1.09, 0.28, 'relaxed', IN, BACK, 1.4); };
const lift = (u, y) => u.arms.forEach((a) => { a.position.y = 1.29 + y; }); // Schultern heben, walk() setzt sie zurück
// Träne an der Wange, q: 0 oben bis 1 unten, null: keine
const drop = new THREE.SphereGeometry(0.017, 10, 8), water = new THREE.MeshStandardMaterial({ color: '#8fd4ff', emissive: '#2a6f9e', roughness: 0.15 });
function tear(u, q) {
  if (!u.tear) { u.tear = new THREE.Mesh(drop, water); u.head.add(u.tear); }
  u.tear.visible = q !== null;
  if (q !== null) { u.tear.position.set(0.085, 0.115 - q * 0.05, 0.188); u.tear.scale.set(1, 1.5, 1); }
}
const squat = (u, v) => { u.legs.forEach((l, i) => { l.rotation.x = -v; u.knees[i].rotation.x = v * 1.8; }); u.rig.position.y = -v * v * 0.35; };

// pose: die Figur von außen. mine: welche eigene Handhaltung in der Ich-Perspektive dazu passt, speed: ihr Takt
export const MEME_POSES = {
  kaufland: { mine: 'loot', pose(p, u, k, d, [beat = 2.4]) { // Ware in die Jacke stopfen, dann der Beatbox-Knall
    if (k < beat) {
      const q = abs(sin(k * 4));
      hand(p, 0, 0.26 - q * 0.22, 1.1 + q * 0.12, 0.44 - q * 0.22, 'grip', IN, BACK, 1.2);
      hand(p, 1, 0.12, 1.14, 0.24, 'pinch', [-0.6, 0.3, 0.4], BACK, 1.3); // hält die Jacke auf
      u.head.rotation.y = sin(k * 3.1) * 0.7; u.waist.rotation.x = 0.14; u.mood = 0.6; // schaut sich um
    } else { // Faust vor den Mund, der Kopf nickt den Takt
      const bob = abs(sin((k - beat) * 10));
      hand(p, 0, 0.05, 1.52, 0.27, 'fist', [-0.8, 0.3, 0], BACK, 1.5);
      hand(p, 1, 0.34, 1.12 + bob * 0.12, 0.3, 'open', [0.4, 0, 1], DOWN);
      u.head.rotation.x = bob * 0.22; u.rig.position.y = -bob * 0.035; u.face = 'wow'; u.mood = 1;
    }
  } },
  'geil-gemacht': { mine: 'ok', pose(p, u, k) { // Kennerblick und OK-Zeichen, dreimal nachgedrückt
    const nod = abs(sin(k * 7));
    hand(p, 1, 0.24, 1.42, 0.34 + nod * 0.07, 'ok', UP, [-0.8, 0, 0.6], 1.3);
    hips(p, 0);
    u.head.rotation.x = nod * 0.18; u.head.rotation.z = -0.15; u.mood = 1;
  } },
  brotaufstrich: { mine: 'yuck', pose(p, u, k, d, [turn = 1.1]) { // beschnuppern, dann angeekelt wegschieben und die Nase zuhalten
    u.face = 'disgust';
    if (k < turn) {
      hand(p, 0, 0.08, 1.22, 0.36, 'flat', [-0.5, 0, 1], UP);
      u.head.rotation.x = 0.25 + sin(k * 22) * 0.04; u.waist.rotation.x = 0.12; u.mood = -0.4;
    } else {
      hand(p, 0, 0.34, 1.2, 0.46, 'open', UP, FWD);
      hand(p, 1, 0.01 + sin(k * 17) * 0.006, 1.57, 0.25, 'pinch', [-1, 0.2, 0], BACK, 1.4);
      u.waist.rotation.x = -0.28; u.head.rotation.y = -0.6; u.head.rotation.z = 0.22; u.mood = -1;
    }
  } },
  man: { mine: 'slam', pose(p, u, k, d, [hit = 0.19]) { // ausholen und auf den Tisch hauen, genau auf dem „Mann!“
    const down = k >= hit - 0.05, shake = down ? sin((k - hit) * 38) * max(0, 1 - (k - hit) * 3) * 0.05 : 0;
    u.face = 'angry'; u.mood = -1;
    hand(p, 1, 0.26, 1.02 + (down ? shake : 0.06), 0.38, 'flat', AHEAD, DOWN);
    if (down) hand(p, 0, 0.14, 1.02 + shake, 0.44, 'fist', AHEAD, IN, 1.2);
    else hand(p, 0, 0.3, 1.84, 0.12, 'fist', UP, IN, 1.6);
    u.waist.rotation.x = down ? 0.34 : -0.14; u.head.rotation.x = down ? -0.18 : -0.1;
  } },
  hammerschmidt: { mine: 'hammer', pose(p, u, k) { // Hammer auf den Handteller
    const hit = abs(sin(k * 6));
    hand(p, 0, 0.08, 1.08, 0.36, 'flat', [-0.4, 0, 1], UP);
    hand(p, 1, 0.14, 1.14 + hit * 0.42, 0.34 - hit * 0.1, 'grip', [-1, 0.2, 0.3], FWD, 1.1);
    u.head.rotation.x = 0.22 - hit * 0.15; u.mood = 0.2;
  } },
  'stop-it': { mine: 'advise', pose(p, u, k, d, [help = 1.34]) { // ernst und besorgt: erst Einhalt, dann zur Hilfe raten
    u.face = 'concern'; u.mood = -0.2;
    if (k < help) {
      hand(p, 0, 0.14, 1.3, 0.44, 'flat', UP, FWD);
      u.head.rotation.y = sin(k * 4.5) * 0.18;
    } else { // beide Hände offen angeboten, dazu eindringlich nicken
      const nod = sin((k - help) * 6);
      both(p, 0.14, 1.12 + nod * 0.03, 0.4, 'open', [0.25, 0, 1], UP);
      u.head.rotation.x = 0.08 + nod * 0.08; u.head.rotation.z = 0.2; u.waist.rotation.x = 0.16;
    }
  } },
  'nicht-so-gut-gelaufen': { mine: 'meh', pose(p, u, k, d, [but = 2.58]) { // Arme verschränkt, dann ein „naja“
    if (k < but) {
      crossed(p);
      u.head.rotation.x = 0.1 + sin(k * 3.5) * 0.08; u.head.rotation.z = 0.08; u.face = 'concern';
    } else {
      const q = hump((k - but) / 1.6);
      lift(u, q * 0.045);
      both(p, 0.34 + q * 0.04, 1.06 + q * 0.05, 0.28, 'open', [0.6, 0, 0.8], UP, 0.5);
      u.head.rotation.z = -q * 0.3; u.head.rotation.y = q * 0.18; u.mood = 0.5;
    }
  } },
  habicht: { mine: 'aha', pose(p, u, k, d, [idea = 1.4, two = 2.4]) { // empört, dann geht ein Licht auf: zwei H!
    if (k < idea) {
      const jerk = abs(sin(k * 8));
      both(p, 0.34, 1.24 + jerk * 0.07, 0.3, 'open', [0.5, 0.4, 0.8], UP, 1.2);
      u.waist.rotation.x = -0.14; u.head.rotation.x = 0.1; u.head.rotation.y = sin(k * 11) * 0.22; u.face = 'angry'; u.mood = -1;
    } else if (k < two) { // erstarrt, die Erkenntnis
      hand(p, 0, 0.3, 1.42, 0.24, 'open', UP, FWD, 1.4);
      hand(p, 1, 0.3, 1.42, 0.24, 'open', UP, FWD, 1.4);
      u.head.rotation.x = -0.24; u.face = 'wow';
    } else {
      const jab = max(0, sin((k - two) * 10)) * 0.05;
      hand(p, 0, 0.2, 1.66, 0.32 + jab, 'two', UP, FWD, 1.4);
      hips(p, 1);
      u.head.rotation.x = -0.1; u.head.rotation.z = -0.1; u.face = 'wow'; u.mood = 0.8;
    }
  } },
  180: { mine: 'drive', pose(p, u, k) { // mit 180 am Steuer, leicht wippend
    const bob = abs(sin(k * 7)), road = sin(k * 3.5) * 0.04;
    squat(u, 0.5);
    u.rig.position.y += bob * 0.04; u.rig.rotation.z = sin(k * 3.5) * 0.05;
    for (const i of [0, 1]) hand(p, i, 0.18, 1.16 + bob * 0.025 + (i ? -road : road), 0.42, 'grip', UP, IN);
    u.head.rotation.x = -0.06 + bob * 0.14; u.head.rotation.z = sin(k * 3.5) * 0.08; u.mood = 1;
  } },
  'in-der-tat': { mine: 'indeed', pose(p, u, k) { // ein erhobener Zeigefinger und Nicken
    hand(p, 0, 0.24, 1.5 + hump(k * 2.5) * 0.05, 0.3, 'point', UP, FWD, 1.3);
    u.head.rotation.x = abs(sin(k * 6)) * 0.22; u.mood = 0.7;
  } },
  unfall: { mine: 'wheel', pose(p, u, k, d) { // lenken, lenken, Aufprall
    const hit = d * 0.5, after = k - hit, turn = after < 0 ? sin(k * 3) * 0.1 : 0, q = step(after * 5);
    both(p, 0.17, 1.2, 0.4 - q * 0.12, 'grip', UP, IN);
    for (const i of [0, 1]) if (after < 0) hand(p, i, 0.17, 1.2 + (i ? -turn : turn), 0.4, 'grip', UP, IN);
    squat(u, 0.35);
    if (after > 0) {
      const jolt = sin(after * 16) * max(0, 1 - after);
      u.waist.rotation.x = -0.5 * q + jolt * 0.3; u.head.rotation.x = -0.4 * q; u.head.rotation.z = q * 0.35;
      for (const i of [0, 1]) hand(p, i, 0.4, 1.55 + jolt * 0.1, 0.15, 'open', UP, FWD, 1.5);
      u.mood = -1;
    }
  } },
  combi: { mine: 'mirror', pose(p, u, k, d, [shoulder = 0.8, what = 1.54]) { // Außenspiegel, Schulterblick: der Audi zieht vorbei
    squat(u, 0.4);
    hand(p, 0, 0.19, 1.14, 0.4, 'grip', UP, IN);
    hand(p, 1, 0.19, 1.14, 0.4, 'grip', UP, IN);
    if (k < shoulder) { u.head.rotation.y = 0.75; u.head.rotation.x = 0.16; u.rig.rotation.z = -0.06; u.mood = 0.1; }
    else if (k < what + 0.9) { u.head.rotation.y = 1.35; u.waist.rotation.y = 0.55; u.face = 'wow'; u.mood = -0.3; }
    else { u.head.rotation.y = max(0, 0.9 - (k - what - 0.9) * 2); u.face = 'angry'; u.mood = -0.6; } // schaut ihm hinterher
  } },
  'bauer-hermann': { mine: 'fork', pose(p, u, k) { // mit der Mistgabel ausholen
    const s = sin(k * 4.2), lift = max(0, s);
    hand(p, 1, 0.14, 0.98 + lift * 0.42, 0.34, 'fist', IN, UP);
    hand(p, 0, 0.02, 0.86 + lift * 0.2, 0.42, 'fist', IN, UP);
    squat(u, 0.3 - lift * 0.22);
    u.waist.rotation.x = 0.42 - lift * 0.5; u.rig.rotation.y = lift * 0.6; u.mood = 0.3;
  } },
  saui: { mine: 'tear', pose(p, u, k, d, [wipe = 2]) { // Kopf schief, eine Träne, weggewischt
    u.head.rotation.z = 0.34; u.head.rotation.x = 0.14; u.face = 'sad'; u.mood = -0.5;
    const q = step((k - wipe) / 0.9);
    if (k > wipe - 0.25 && q < 1) hand(p, 1, 0.04 + q * 0.13, 1.6, 0.25, 'point', [-1, 0.25, 0], BACK, 1.5);
    else hand(p, 0, -0.04, 1.16, 0.23, 'flat', IN, BACK);
    tear(u, k > 0.5 && k < wipe + 0.3 ? min(1, (k - 0.5) / (wipe - 0.5)) : null);
  } },
  'leck-mich-doch': { mine: 'dismiss', pose(p, u, k, d, [back = 1.55]) { // erst den Hintern zeigen, dann herumfahren und losschimpfen
    u.face = 'angry'; u.mood = -1;
    if (k < back) {
      const q = step(k * 3), slap = max(0, sin((k - 0.5) * 11)) * step(k - 0.5);
      u.rig.rotation.y = q * PI; u.waist.rotation.x = q * 0.55;
      hand(p, 1, 0.14, 0.86, -0.2 - (1 - slap) * 0.12, 'flat', DOWN, FWD, 1.6);
      hips(p, 0);
      u.head.rotation.y = q * -1.2; u.head.rotation.x = -q * 0.35;
    } else {
      const jab = max(0, sin((k - back) * 9)), shake = sin(k * 33) * 0.007;
      hand(p, 1, 0.12 + shake, 1.24, 0.5 + jab * 0.08, 'point', AHEAD, IN, 0.5);
      hand(p, 0, 0.3, 0.98, -0.06, 'fist', DOWN, IN);
      u.waist.rotation.x = 0.5 + jab * 0.08; u.head.rotation.x = -0.34;
    }
  } },
  'du-dumme-sau': { mine: 'accuse', pose(p, u, k) { // anklagender Zeigefinger, zitternd vor Wut
    const jab = max(0, sin(k * 8)), shake = sin(k * 31) * 0.008;
    hand(p, 1, 0.14 + shake, 1.4, 0.42 + jab * 0.1, 'point', AHEAD, IN, 0.4);
    hand(p, 0, 0.3, 0.98 + shake, 0.04, 'fist', DOWN, IN);
    u.waist.rotation.x = 0.16 + jab * 0.1; u.head.rotation.x = 0.08; u.head.rotation.z = shake * 6; u.mood = -1;
  } },
  'wie-alt-bist-du': { mine: 'eight', pose(p, u, k, d, [kid = 2.16]) { // erst der Greis am Stock, dann das Kind
    if (k < kid) {
      const tremble = sin(k * 17) * 0.008;
      hand(p, 0, 0.24, 0.92 + tremble, 0.36, 'grip', AHEAD, IN);
      hand(p, 1, 0.25 + tremble, 1.54, 0.07, 'open', UP, FWD, 1.7);
      u.waist.rotation.x = 0.4; squat(u, 0.18); u.head.rotation.x = -0.25; u.head.rotation.y = -0.35; u.mood = 0.2;
    } else { // klein gemacht, acht Finger, wippt stolz
      const hop = abs(sin((k - kid) * 9));
      squat(u, 0.55); u.rig.position.y += hop * 0.04;
      hand(p, 0, 0.24, 1.42, 0.34, 'open', UP, FWD, 1.3);
      hand(p, 1, 0.24, 1.42, 0.34, 'three', UP, FWD, 1.3);
      u.head.rotation.z = sin((k - kid) * 7) * 0.22; u.head.rotation.x = -0.22; u.face = 'wow'; u.mood = 1;
    }
  } },
  oryls: { mine: 'two', pose(p, u, k) { // zwei Finger in jeder Hand, abwechselnd hoch
    const s = sin(k * 7);
    for (const i of [0, 1]) hand(p, i, 0.28, 1.58 + (i ? s : -s) * 0.13, 0.24, 'two', UP, FWD, 1.5);
    u.rig.position.y = abs(s) * 0.05; u.head.rotation.z = s * 0.15; u.mood = 1;
  } },
  'haha-nein': { mine: 'nope', pose(p, u, k, d) { // kurz mitlachen, dann ernst den Finger schütteln
    if (k < d * 0.45) {
      both(p, 0.1, 1.04, 0.24, 'flat', IN, BACK);
      u.waist.rotation.x = -0.15 + abs(sin(k * 14)) * 0.12; u.head.rotation.x = -0.25; u.mood = 1;
    } else {
      hand(p, 1, 0.2 + sin(k * 12) * 0.09, 1.46, 0.36, 'point', UP, FWD);
      u.head.rotation.y = sin(k * 12) * -0.3; u.mood = -0.5;
    }
  } },
  'guck-dir-die-scheisse-an': { mine: 'down_point', pose(p, u, k) { // auf die Bescherung am Boden zeigen
    const jab = max(0, sin(k * 9)) * 0.07;
    hand(p, 1, 0.2, 0.9 - jab, 0.45, 'point', [0, -1, 0.6], IN);
    hand(p, 0, 0.34, 1.2 + jab, 0.2, 'open', AHEAD, UP);
    u.waist.rotation.x = 0.3; u.head.rotation.x = 0.35; u.head.rotation.y = sin(k * 2.5) > 0.5 ? -0.5 : 0; u.mood = -0.8;
  } },
  aufgabenverweigerung: { mine: 'cross', pose(p, u, k) { // Arme verschränken, wegschauen, mit dem Fuß tippen
    hand(p, 1, -0.11, 1.17, 0.24, 'relaxed', IN, BACK, 1.4);
    hand(p, 0, -0.12, 1.09, 0.28, 'relaxed', IN, BACK, 1.4);
    const q = step(k * 2);
    u.head.rotation.y = q * 0.75; u.head.rotation.x = -q * 0.2; u.waist.rotation.x = -0.08;
    u.feet[0].rotation.x = -max(0, sin(k * 10)) * 0.5; u.mood = -0.4;
  } },
  'hast-du-n-problem': { mine: 'slap', pose(p, u, k, d, [smack = 2.15]) { // aufbauen, Backpfeife, nachfragen
    u.mood = -0.8; u.face = 'angry';
    if (k < smack - 0.45) {
      both(p, 0.46, 1.02 + abs(sin(k * 6)) * 0.07, 0.18, 'open', [0.8, -0.2, 0.6], UP, 1.4);
      u.rig.position.z = step(k) * 0.12; u.waist.rotation.x = -0.14; u.head.rotation.x = 0.1;
    } else if (k < smack - 0.08) { // ausholen
      hand(p, 0, 0.58, 1.55, -0.06, 'flat', [0.3, 1, 0], FWD, 1.6);
      u.waist.rotation.y = -0.5; u.rig.position.z = 0.12;
    } else if (k < smack + 0.35) { // durchziehen
      hand(p, 0, -0.2, 1.42, 0.42, 'flat', [-1, 0.1, 0.4], BACK, 1.2);
      u.waist.rotation.y = 0.6; u.waist.rotation.x = 0.12; u.rig.position.z = 0.16;
    } else { // „Noch ein Problem?“
      both(p, 0.3, 1.1 + max(0, sin((k - smack) * 7)) * 0.05, 0.34, 'open', [0.5, 0, 1], UP, 0.7);
      u.waist.rotation.x = 0.2; u.head.rotation.x = -0.08; u.head.rotation.z = 0.24; u.face = 'wow';
    }
  } },
  forza: { mine: 'condole', pose(p, u, k, d, [away = 2.5]) { // geheucheltes Beileid, dann abwenden und mit wem anders reden
    if (k < away) {
      hand(p, 0, -0.06, 1.2, 0.22, 'flat', IN, BACK);
      hand(p, 1, 0.22, 1.3 + sin(k * 7) * 0.04, 0.46, 'flat', [-0.3, 0, 1], DOWN);
      u.head.rotation.z = 0.3; u.head.rotation.x = 0.14 + sin(k * 6) * 0.07; u.face = 'sad'; u.mood = -0.2;
    } else {
      const s = sin((k - away) * 5);
      u.rig.rotation.y = -step((k - away) * 3) * 1.7;
      hand(p, 1, 0.3 + s * 0.08, 1.22 + s * 0.07, 0.34, 'open', [0.4, 0, 1], UP, 0.9);
      hand(p, 0, 0.3, 1.14 - s * 0.05, 0.32, 'point', [0.2, 0, 1], IN, 0.9);
      u.head.rotation.x = abs(s) * -0.14; u.head.rotation.z = s * 0.12; u.face = 'wow'; u.mood = 1;
    }
  } },
  'here-we-go-again': { mine: 'shake', pose(p, u, k) { // wie in San Andreas: den rechten Arm nach unten ausschütteln
    const loose = hump((k - 0.25) / 1.7), s = sin(k * 24) * loose;
    hand(p, 0, 0.33 + s * 0.05, 0.74 + s * 0.08, 0.12 + cos(k * 24) * 0.06 * loose, 'open', [s * 0.5, -1, 0.25], IN, 0.9);
    u.waist.rotation.x = 0.1; u.waist.rotation.z = -0.1 * loose; u.waist.rotation.y = s * 0.05;
    u.head.rotation.x = 0.3 - step((k - 1.3) / 0.5) * 0.34; u.head.rotation.z = 0.08; u.face = 'sad'; u.mood = -0.3;
  } },
  uwe: { mine: 'call', pose(p, u, k) { // nach dem Kameraden rufen: Hände als Trichter, Ausschau halten
    const side = k < 1.3 ? 1 : -1;
    for (const i of [0, 1]) hand(p, i, 0.085, 1.5, 0.3, 'flat', [-0.25, 0.35, 1], IN, 1.5);
    u.rig.rotation.y = side * 0.5; u.waist.rotation.x = 0.12 + hump((k % 1.3) / 1.1) * 0.14;
    u.head.rotation.x = -0.14; u.face = 'wow'; u.mood = 0.3;
  } },
  'brennende-schiffe': { mine: 'horizon', pose(p, u, k) { // großes Kino: Blick in die Ferne, Hand aufs Herz
    const q = step(k / 2.5), slow = q * q * (3 - 2 * q), drift = sin(k * 0.9) * 0.12;
    hand(p, 1, 0.3 + slow * 0.24 + drift, 1.1 + slow * 0.55, 0.36, 'open', [0.4, 0.2, 1], UP, 0.8);
    hand(p, 0, -0.08, 1.2, 0.22, 'flat', IN, BACK);
    u.head.rotation.y = slow * (0.4 + drift); u.head.rotation.x = -slow * 0.28; u.waist.rotation.x = -slow * 0.08; u.mood = -0.15;
  } },
  flammkuchen: { mine: 'kiss', pose(p, u, k) { // Küsschen auf die Fingerspitzen
    const q = step((k - 0.8) / 0.35);
    hand(p, 1, 0.02 + q * 0.34, 1.5 - q * 0.02, 0.24 + q * 0.2, q < 0.5 ? 'pinch' : 'open', UP, q < 0.5 ? BACK : FWD, 1.2);
    hips(p, 0);
    u.head.rotation.x = q * -0.2; u.head.rotation.z = -q * 0.18; u.mood = 1;
  } },
  'ok-garmin': { mine: 'drive', pose(p, u, k) { // am Steuer, Augen auf der Straße, zum Navi hinüber gesprochen
    const road = sin(k * 2.3) * 0.07, bump = sin(k * 13) * 0.006;
    squat(u, 0.55);
    for (const i of [0, 1]) hand(p, i, 0.18, 1.16 + bump + (i ? -road : road), 0.4, 'grip', UP, IN);
    const talk = k > 0.3 && k < 2.6;
    u.waist.rotation.x = -0.1; u.head.rotation.y = talk ? -0.45 : 0; u.head.rotation.x = talk ? 0.12 : -0.03; u.mood = 0.4;
  } },
  'das-war-rot': { mine: 'traffic', pose(p, u, k, d) { // nach oben zur Ampel zeigen, dann der Zeigefinger
    if (k < d * 0.5) {
      hand(p, 1, 0.34, 1.82, 0.2, 'point', [0.1, 1, 0.2], FWD, 1.6);
      u.head.rotation.x = -0.3;
    } else hand(p, 1, 0.22 + sin(k * 13) * 0.07, 1.44, 0.38, 'point', UP, FWD);
    hips(p, 0); u.waist.rotation.x = 0.06; u.mood = -0.8;
  } },
  knabemalz: { mine: 'can', pose(p, u, k, d, [creak = 0.45, pop = 1.55, sip = 2.44]) { // Dose ansetzen, aufreißen, erst dann trinken
    if (k < sip) {
      hand(p, 0, 0.06, 1.18, 0.34, 'grip', [-0.8, 0, 0.6], BACK, 1.1);
      if (k >= pop) { hand(p, 1, 0.22, 1.44, 0.28, 'pinch', [-0.3, 0.8, 0], BACK, 1.3); u.head.rotation.x = -0.14; u.face = 'wow'; u.mood = 1; }
      else {
        const pry = k < creak ? 0 : abs(sin((k - creak) * 7)) * 0.02; // Finger unter der Lasche
        hand(p, 1, 0.0, 1.25 + pry + (k < creak ? 0.08 : 0), 0.36, 'pinch', [-0.8, -0.3, 0.3], DOWN, 1.3);
        u.head.rotation.x = 0.3; u.mood = 0.3;
      }
    } else {
      const up = step((k - sip) * 2) - step((k - d + 0.5) * 2.5);
      hand(p, 0, 0.06 + (1 - up) * 0.1, 1.18 + up * 0.34, 0.3, 'grip', [-0.8, up * 0.4, 0.2], BACK, 1.3);
      u.head.rotation.x = -up * 0.5; u.waist.rotation.x = -up * 0.12; u.mood = 1;
    }
  } },
  'half-horse-half-man': { mine: 'reins', pose(p, u, k) { // galoppieren mit Zügeln in der Hand
    const a = k * 9, s = sin(a);
    both(p, 0.1, 1.14 + s * 0.08, 0.38, 'fist', AHEAD, IN);
    u.legs.forEach((l, i) => { const v = max(0, sin(a + i * PI * 0.6)); l.rotation.x = -v * 1.1; u.knees[i].rotation.x = 0.1 + v * 1.6; });
    u.rig.position.y = abs(s) * 0.12; u.waist.rotation.x = 0.16 + cos(a) * 0.1; u.head.rotation.x = -cos(a) * 0.12; u.mood = 1;
  } },
};

export function memePose(p, id, k, duration, cues = []) {
  const u = p.userData;
  u.head.rotation.y = 0;
  MEME_POSES[id]?.pose(p, u, k, duration, cues);
}

// Die eigenen Hände, im Maß von firsthand.js: p Handmitte, f Finger, n Handfläche, für die rechte Hand (i = 0), links gespiegelt
const at = (x, y, z, shape, f = [-0.2, 0.1, -1], n = [-1, -0.2, 0]) => ({ p: [x, y, Math.min(z, -0.32)], f, n, shape }); // näher als 32 cm verdeckt die Hand das halbe Bild
const FACE = [0, 0.2, -1], PALM_UP = [0, 1, 0], PALM_DOWN = [0, -1, 0], INWARD = [-1, 0, 0], HIGH = [0, 1, -0.3];
export function memeHands(id, k, cues = []) {
  const [a = 0, b = 0, c = 0] = cues, after = (t, or) => k >= (t || or);
  const s = sin(k * 6), two = (g) => [g, g];
  switch (MEME_POSES[id]?.mine) {
    case 'ok': return [at(0.12, -0.11, -0.36 - abs(sin(k * 7)) * 0.05, 'ok', HIGH, [-0.8, 0, -0.5])];
    case 'spread': return [at(0.02 + s * 0.09, -0.15, -0.37, 'pinch', INWARD, PALM_DOWN), at(0.07, -0.19, -0.36, 'flat', [-0.5, 0, -1], PALM_UP)];
    case 'hammer': return [at(0.09, -0.19 + abs(s) * 0.15, -0.36, 'grip', INWARD, FACE), at(0.07, -0.19, -0.36, 'flat', [-0.4, 0, -1], PALM_UP)];
    case 'wheel': return two(at(0.15, -0.16 + sin(k * 3.4) * 0.03, -0.38, 'grip', HIGH, INWARD));
    case 'box': return two(at(0.06 + step(k / 1.1) * 0.2, -0.14, -0.4, 'flat', [0, 0, -1], INWARD));
    case 'fork': return [at(0.1, -0.2 + max(0, sin(k * 4.2)) * 0.12, -0.36, 'fist', INWARD, PALM_UP), at(0.02, -0.24, -0.45, 'fist', INWARD, PALM_UP)];
    case 'dismiss': return after(a, 1.55) ? [at(0.08, -0.14, -0.44, 'point', [-0.1, 0, -1], INWARD)] : [at(0.2 + sin(k * 9) * 0.05, -0.12, -0.33, 'open', HIGH, [0, 0, 1])];
    case 'accuse': return [at(0.08 + sin(k * 31) * 0.004, -0.1, -0.39 - max(0, sin(k * 8)) * 0.07, 'point', [-0.15, 0.1, -1], INWARD)];
    case 'ear': return [at(0.21, -0.02, -0.22, 'open', HIGH, FACE)];
    case 'two': return [at(0.17, -0.09 + s * 0.05, -0.37, 'two', HIGH, FACE), at(0.17, -0.09 - s * 0.05, -0.37, 'two', HIGH, FACE)];
    case 'nope': return [at(0.11 + sin(k * 12) * 0.05, -0.1, -0.36, 'point', HIGH, FACE)];
    case 'down_point': return [at(0.1, -0.22 - max(0, sin(k * 9)) * 0.04, -0.4, 'point', [0, -0.6, -1], INWARD)];
    case 'cross': return [at(-0.08, -0.17, -0.3, 'relaxed', INWARD, [0, 0, 1]), at(-0.09, -0.22, -0.33, 'relaxed', INWARD, [0, 0, 1])];
    case 'wide': return two(at(0.32, -0.18 + abs(s) * 0.05, -0.36, 'open', [0.8, -0.1, -0.6], PALM_UP));
    case 'horizon': return [at(0.2 + step(k / 2.5) * 0.12, -0.2 + step(k / 2.5) * 0.17, -0.42, 'open', [0.2, 0.3, -1], PALM_UP)];
    case 'kiss': return k < 1 ? [at(0.04, -0.12, -0.24, 'pinch', HIGH, [0, 0, 1])] : [at(0.2, -0.1, -0.42, 'open', HIGH, FACE)];
    case 'traffic': return [at(0.18 + sin(k * 13) * 0.02, -0.02, -0.36, 'point', HIGH, FACE)];
    case 'reins': return two(at(0.09, -0.19 + sin(k * 9) * 0.05, -0.38, 'fist', [-0.2, 0.1, -1], INWARD));
    case 'yuck': return after(a, 1.1) ? [at(0.2, -0.12, -0.42, 'open', HIGH, FACE), at(0.01, -0.07, -0.2, 'pinch', [-1, 0.2, 0], [0, 0, 1])] : [at(0.06, -0.14, -0.36, 'flat', [-0.5, 0, -1], PALM_UP)];
    case 'slam': return after(a - 0.05, 0.14) ? two(at(0.14, -0.27, -0.42, 'fist', [-0.1, 0, -1], INWARD)) : [at(0.2, 0.05, -0.3, 'fist', HIGH, INWARD)];
    case 'advise': return after(a, 1.34) ? two(at(0.1, -0.16 + sin((k - a) * 6) * 0.015, -0.4, 'open', [0.2, 0, -1], PALM_UP)) : [at(0.12, -0.11, -0.42, 'flat', HIGH, FACE)];
    case 'meh': return after(a, 2.58) ? two(at(0.24, -0.17, -0.36, 'open', [0.6, 0, -0.8], PALM_UP)) : [at(-0.08, -0.17, -0.3, 'relaxed', INWARD, [0, 0, 1]), at(-0.09, -0.22, -0.33, 'relaxed', INWARD, [0, 0, 1])];
    case 'aha': return after(b, 2.4) ? [at(0.12, -0.03, -0.36, 'two', HIGH, FACE)] : two(at(0.22, -0.11, -0.34, 'open', HIGH, after(a, 1.4) ? FACE : PALM_UP));
    case 'indeed': return [at(0.13, -0.06, -0.36, 'point', HIGH, FACE)];
    case 'mirror': return two(at(0.15, -0.17, -0.38, 'grip', HIGH, INWARD));
    case 'tear': return after(a - 0.25, 1.75) && k < a + 0.9 ? [at(0.03 + step((k - a) / 0.9) * 0.08, -0.03, -0.18, 'point', [-1, 0.3, 0], [0, 0, 1])] : [];
    case 'eight': return after(a, 2.16) ? [at(0.14, -0.1, -0.37, 'open', HIGH, FACE), at(0.14, -0.1, -0.37, 'three', HIGH, FACE)] : [at(0.21, -0.02, -0.22, 'open', HIGH, FACE)];
    case 'slap': return after(a - 0.45, 1.7) && k < a + 0.35 ? [after(a - 0.08, 2.07) ? at(-0.14, -0.08, -0.45, 'flat', [-1, 0.2, -0.4], INWARD) : at(0.36, -0.03, -0.26, 'flat', HIGH, FACE)] : two(at(0.24, -0.17, -0.37, 'open', [0.5, 0, -1], PALM_UP));
    case 'condole': return after(a, 2.5) ? [at(0.19, -0.14, -0.38, 'open', [0.3, 0.1, -1], PALM_UP)] : [at(0.1, -0.13 + sin(k * 7) * 0.02, -0.44, 'flat', [-0.3, 0, -1], PALM_DOWN), at(0.02, -0.21, -0.24, 'flat', INWARD, [0, 0, 1])];
    case 'shake': return [at(0.27 + sin(k * 24) * 0.03, -0.3 + sin(k * 24) * 0.05, -0.32, 'open', [0, -0.7, -0.7], INWARD)];
    case 'call': return two(at(0.075, -0.09, -0.24, 'flat', [-0.25, 0.35, -1], INWARD));
    case 'loot': return after(a, 2.4) ? [at(0.04, -0.09, -0.32, 'fist', [-0.8, 0.3, 0], [0, 0, 1])] : [at(0.2 - abs(sin(k * 4)) * 0.16, -0.16, -0.4, 'grip', INWARD, [0, 0, 1]), at(0.1, -0.22, -0.32, 'pinch', [-0.6, 0.3, -0.4], [0, 0, 1])];
    case 'drive': return two(at(0.15, -0.18 + sin(k * 2.3) * 0.02, -0.38, 'grip', HIGH, INWARD));
    case 'can': return after(c, 2.44) ? [at(0.07, -0.1, -0.25, 'grip', [-0.8, 0.5, 0], [0, 0, 1])] : [after(b, 1.55) ? at(0.1, -0.08, -0.32, 'pinch', HIGH, [0, 0, 1]) : at(0.01, -0.13, -0.36, 'pinch', [-0.8, -0.3, -0.3], PALM_DOWN), at(0.05, -0.18, -0.35, 'grip', [-0.8, 0, -0.6], [0, 0, 1])];
    default: return [];
  }
}
