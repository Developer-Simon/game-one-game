import { collide as pushOut, distance } from '../../core/collide.js';
// Raumplan in Metern. x geht nach rechts, z nach vorn (Richtung Publikum). Wird von Regeln und 3D-Welt benutzt.
//   Regieraum: x -9..-3, z -7..0   Tonkabine: x -9..-3, z 0..7   Studio: x -3..13, z -7..7, der Moderator steht genau in der Mitte   Lager: x 13.2..18.2, z -7..-0.5   Flur mit Knick: x 13.2..18.6, z -0.3..5.4   Garderobe: x 13.2..16.7, z 1.8..7, hinten bis x 18.4   Straße: x 18.6..28.6, z -0.3..6.3
export const HOST = { x: 5, z: -5.2 };
// Drei Einstellungen: Totale von links oben, Halbnah von vorn unten, Nahaufnahme von rechts
export const CAMS = [
  { x: 1.2, z: -1.4, h: 1.75, fov: 36, look: [4.4, 1.15] },
  { x: 5, z: 0.4, h: 1.02, fov: 24, look: [5, 1.35] },
  { x: 8.6, z: -1.2, h: 1.45, fov: 15, look: [5, 1.55] },
];
export const PROMPTER = { x: 6.1, z: -1.6 };
export const GOAT_SPOT = { x: 6.95, z: -1.6 };
export const EXIT = { x: 12.5, z: 0.75 };
export const BOSS_SPOT = { x: 11.5, z: 0.75 };
export const STOVE = { x: 8.3, z: -4.5 };
// Kulissen auf Rollen: alle gleich groß, ein Platz auf der Bühne, im Lager hat jede ihren eigenen
export const SET_SPOT = { ...STOVE };
export const DEPOT = { kitchen: { x: 16.9, z: -6.3 }, stand: { x: 16.9, z: -4.9 }, weather: { x: 16.9, z: -3.5 }, desk: { x: 16.9, z: -2.1 } };
export const GATE = { x: 13.1, from: -5.4, to: -2.6 };
export const CURTAIN = { x: GATE.x, z: GATE.to + 0.3 }; // Seil des Vorhangs, hängt auf beiden Seiten der Wand
export const setBox = ({ x, z }) => [x - 0.93, z - 0.5, x + 0.93, z + 0.5];
export const COOK = { x: 8.3, z: -5.45 }; // hinter dem Herd
// Vom Tisch zur Kulisse. Am Stand steht er dahinter, an Küche und Wetterwand daneben
export const HOST_PATHS = { kitchen: [[5, -5.2], [6.9, -5.25]], stand: [[5, -5.2], [8.3, -5.45]], weather: [[5, -5.2], [6.9, -5.3], [6.9, -3.45], [9.05, -3.6]] };
for (const id in HOST_PATHS) HOST_PATHS[id] = HOST_PATHS[id].map(([x, z]) => ({ x, z }));
export const HOST_OUT = [[5, -5.2], [6.9, -5.25], [6.9, -3], [10.6, -3], [12.6, 0.75], [14.4, 0.75], [15.9, 0.1]].map(([x, z]) => ({ x, z })); // wenn er beleidigt geht, schmollt er im Flur
export const HOST_IN = [{ x: 15.6, z: 3 }, { x: 15.6, z: 0.75 }, ...HOST_OUT.slice(0, -1).reverse()]; // im Vorlauf kommt er vor der Crew ins Studio
export const DESKS = [{ x: 7.85, z: -5.35 }, { x: 8.75, z: -5.35 }]; // hinter dem Quizpult, blau und orange
export const GUEST = { x: 2.3, z: -4.9 };
export const GUEST_OUT = { x: 2.3, z: -3.95 }; // hier steht der Gast nach seinem Auftritt
export const SIGNS = [2.9, 3.4, 3.9].map((z) => ({ x: -2.85, z })); // Schilder fürs Kreuzverhör
export const STAGE_SPOT = { x: 5, z: -2.9 }; // vor dem Tisch, hierhin holt der Moderator Leute
export const UNDER = { x: 4.2, z: -3.6 }; // unter dem Tisch, hier landet die geschmuggelte Requisite
export const EXTINGUISHER = { x: -2.8, z: 4.6 };
export const LEVER = { x: -2.82, z: 5.5 }; // Hebel fürs Publikum, an der Wand neben den Rängen
export const PARCEL_SPOTS = [{ x: 12.2, z: -5.9 }, { x: -1.9, z: -5.9 }, { x: 12.3, z: 4.8 }];
export const CUT_BUTTONS = [-7.2, -6, -4.8].map((x) => ({ x, z: -5.55 }));
export const FIELD_BUTTON = { x: -7.55, z: -0.5 }; // Kamera 4 hat ihren eigenen Tisch neben der Kaffeemaschine, leuchtet nur beim Außenreporter
export const STICK = { x: -3.95, z: -5.5 }; // Joystick für die Kameras
export const QUIETER = { x: -6.5, z: 5.55 };
export const LOUDER = { x: -7.4, z: 5.55 };
export const BEEP = { x: -5, z: 5.55 };
export const MANUAL = { x: -8.9, z: 2.6 };
export const FUSES = [{ x: -8.9, z: -1.3 }, { x: -8.9, z: 1.2 }]; // einer im Regieraum, einer in der Tonkabine
export const SHELF = { x: -2.65, z: 0 };
export const SHELF_SPOTS = [[-0.36, 1.52], [0.36, 1.52], [-0.36, 0.98], [0.36, 0.98]].map(([z, y]) => ({ x: -2.6, y, z }));
export const COFFEE = { x: -6, z: -0.45 };
export const LAUGH = { x: -5.75, z: 5.55 };
export const PRICES = [-4.9, -4.4, -3.9].map((z) => ({ x: -3.15, z })); // Preisknöpfe an der Wand der Regie
// Wetter: Schalter für die Sonne, Donnerblech in der Tonkabine, Gießkanne und Eimer unten im Regal. Die Windmaschine steht an der Wetterwand
export const SUN = { x: 12.85, z: -0.9 }, THUNDER = { x: -3.2, z: 3.4 }, WIND = { x: 7.6, z: -3.9 };
export const TOOL_SPOTS = [{ x: -2.6, z: -0.36 }, { x: -2.6, z: 0.36 }];
export const SEAT = { x: 1.1, z: 4.7 }, SEAT_OUT = { x: 1.1, z: 3.7 }; // freier Platz im Publikum und wo man danach steht
export const FAN_WAY = [[9.7, -3], [6.9, -3], [6.9, -5.25]].map(([x, z]) => ({ x, z })); // von der Tür an der Kulisse vorbei bis hinter den Tisch
export const GUEST_PATH = [[15.6, 1.1], [15.6, 0.75], [12.6, 0.75], [11.6, -1], [9.4, -3], [3.2, -3], [2.3, -4.1]].map(([x, z]) => ({ x, z })); // aus der Garderobe bis vor den Sessel
export const SPAWNS = [[3.4, 2.3], [6.6, 2.3], [1.8, 2.3], [8.2, 2.3], [4.2, 3.2], [5.8, 3.2], [2.6, 3.2], [7.4, 3.2]];
export const DRESSING_SPAWNS = [[14.9, 4], [15.8, 4.4], [14.2, 4.7], [15.1, 5], [16.1, 5.4], [14.2, 5.7], [15.2, 6], [16.2, 6.4]]; // mit Vorlauf beginnt die Crew in der Garderobe

// Hinter der braunen Tür führt ein Flur nach draußen. Er knickt nach rechts ab, damit man vom Studio aus die Straße nicht sieht. FRONT: hier fängt die Straße an
export const FRONT = 18.6, HALLS = [[13.2, -0.3, 18.4, 1.6], [16.9, 1.6, FRONT, 5.4], [13.2, 1.6, 16.9, 7], [16.9, 5.4, 18.4, 7]], WAY_OUT = { x: FRONT, z: 4.5 };
// Die Garderobe liegt rechts am Flur, hinten um die Ecke steht das Sofa. DRESSING: hier kommen Gäste her und hier verschwinden sie
export const DRESSING = { x: 15.6, z: 3.2 }, VANITY = [13.2, 2.4, 13.62, 6.2], SOFA = [16.95, 6.2, 18.35, 7];
export const isHall = (x, z) => HALLS.some(([x1, z1, x2, z2]) => x > x1 && x <= x2 && z > z1 && z <= z2);
// Die Straße: Platz der Außenkamera, drei Passanten vor der Fahrbahn und wo der Störenfried winkt
export const isStreet = (x, z) => x > FRONT && z > -0.3;
export const CASE = { x: -4.6, z: 0.45 }; // Schränkchen in der Tonkabine, hier liegt das Reportermikro
export const CAM_RACK = { x: -4.6, z: -0.45, h: 1.3, yaw: 0.3, pitch: 0, fov: 38 }; // Wagen in der Regie, hier wartet Kamera 4
export const FIELD_HOME = { x: 23.8, z: 0.9, h: 1.5, yaw: Math.PI, pitch: -0.02, fov: 38 };
export const PASSERS = [21.9, 23.8, 25.7].map((x) => ({ x, z: 4.7 }));
export const PRANK = { dx: 0.75, z: 5.75 };
export const STREET_LAMP = { x: 24.75, z: 6 }, SHELTER = [19.7, 5.5, 21.1, 6.1], KIOSK = [26.8, 1.4, 28.6, 5.2];
export const roomOf = (x, z) => (isStreet(x, z) ? 'street' : isHall(x, z) ? 'flur' : x < -3 ? (z < 0 ? 'control' : 'booth') : 'studio');
export { distance };
// Frau Krawuttkes Weg hinter ihr Quizpult, außen um die Kulisse herum
const around = (to) => [...GUEST_PATH.slice(0, 4), ...[[9.5, -3.2], [9.5, -5.6], [to.x, -6], [to.x, to.z]].map(([x, z]) => ({ x, z }))];
export const deskPath = (k) => around(DESKS[k]);
export const CHEF_PATH = around(COOK);
export const TABLE_PATH = around(HOST); // Frau Krawuttke übernimmt die Moderation
export const TABLE_OUT = { x: 3.2, z: -5.4 }; // hier steht der Ersatz, wenn der Moderator zurückkommt
export const helpPath = (spot) => around(spot); // Hilfe kommt von außen um die Kulisse herum
// Wo der Studiogast zur Zeit t ist: kommt ab from herein, sitzt, geht ab until denselben Weg hinaus. null: nicht im Studio
export function guestAt({ from, until }, t, path = GUEST_PATH) {
  const legs = path.slice(1).map((p, i) => distance(path[i], p)), all = legs.reduce((a, b) => a + b, 0);
  let way = t < until ? (t - from) * 0.0023 : all - (t - until) * 0.0023;
  if (way < 0) { const { x, z } = path[0], far = z - way; return x === DRESSING.x && far < DRESSING.z ? { x, z: far, seated: false } : null; } // das Stück in der Garderobe
  if (way >= all) return { ...path.at(-1), seated: t < until };
  const i = legs.findIndex((l) => way < l || (way -= l, false)), a = path[i], b = path[i + 1], k = way / legs[i];
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, seated: false };
}

// Schickt jemanden zur Zeit t hinaus, von dort, wo er gerade ist, auch wenn er noch nicht angekommen war
export function sendOff(visit, t, path = GUEST_PATH) {
  const all = path.slice(1).reduce((sum, p, i) => sum + distance(path[i], p), 0), way = Math.min(all, (t - visit.from) * 0.0023);
  return { ...visit, until: t - (all - way) / 0.0023 };
}

// Das Publikum: zwei Reihen mit je zwölf Plätzen, einer davon (SEAT) bleibt frei. Zuerst kommt die hintere Reihe, sie geht links außen herum
const crowdRow = (row) => Array.from({ length: 12 }, (_, k) => ({ i: k - 2, row, x: 1.1 + (k - 2) * 1.1 + row * 0.12, y: row * 0.45, z: SEAT.z + row * 1.25 }));
export const CROWD = [...crowdRow(1).reverse(), ...crowdRow(0).filter((c) => c.x !== SEAT.x)];
const CROWD_IN = [[19.3, 4.5], [17.65, 4.5], [17.65, 0.75], [12.6, 0.75], [11.6, 2.4], [11.3, 3.55]], CROWD_SPEED = 0.0027, CROWD_GAP = 500;
const crowdPath = CROWD.map((c) => [...CROWD_IN, ...(c.row ? [[-2.3, 3.55], [-2.3, 5.36], [c.x, 5.36]] : [[c.x, 3.55]]), [c.x, c.z]].map(([x, z]) => ({ x, z })));
const crowdTime = crowdPath.map((path, k) => 600 + k * CROWD_GAP + path.slice(1).reduce((sum, p, i) => sum + distance(path[i], p), 0) / CROWD_SPEED);
export const CROWD_SEATED = Math.max(...crowdTime) + 300; // dann sitzen alle
// Wo Zuschauer k beim Einlass zur Zeit t ist. null: noch draußen
export function crowdAt(k, t) {
  let way = (t - 600 - k * CROWD_GAP) * CROWD_SPEED;
  const c = CROWD[k], path = crowdPath[k];
  if (way < 0) return null;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], l = distance(a, b), q = way / l;
    if (way < l) return { x: a.x + (b.x - a.x) * q, z: a.z + (b.z - a.z) * q, y: c.row && i >= path.length - 2 ? c.y : 0, seated: false };
    way -= l;
  }
  return { x: c.x, y: c.y, z: c.z, seated: true };
}

// Rechtecke [x1, z1, x2, z2]
export const WALLS = [
  [-9.2, -7.2, 13.2, -7], [-9.2, 7, 13.2, 7.2], [-9.2, -7, -9, 7],
  [13, -7, 13.2, GATE.from], [13, GATE.to, 13.2, 0], [13, 1.5, 13.2, 7],
  [13.2, -7.2, 18.4, -7], [18.2, -7, 18.4, -0.5], [13.2, -0.5, 18.4, -0.3],
  [13.2, 1.6, 15.1, 1.8], [16.1, 1.6, 16.9, 1.8], [16.7, 1.8, 16.9, 5.6], [16.9, 5.4, 18.4, 5.6], [13.2, 7, 18.4, 7.2],
  [18.4, -0.5, 18.6, 3.75], [18.4, 5.25, 18.6, 7.2],
  [-3.1, -7, -2.9, -2.4], [-3.1, -0.9, -2.9, 0.9], [-3.1, 2.4, -2.9, 7],
  [-9, -0.1, -3.1, 0.1],
];
const box = ({ x, z }, r) => [x - r, z - r, x + r, z + r];
// Die braune Studiotür schwenkt nach draußen an die Lagerwand, die Garderobentür in die Garderobe. box: was sie geschlossen versperrt
export const DOORS = { studio: { x: 13.1, z: 0.75, box: [13, 0, 13.2, 1.5] }, dressing: { x: 15.6, z: 1.7, box: [15.1, 1.6, 16.1, 1.8] } };
export const SOLIDS = [
  ...WALLS, ...Object.values(DOORS).map((d) => d.box), [18.4, 6.3, 29.4, 6.5], [18.6, -0.5, 29.4, -0.3], [28.6, -0.5, 28.8, 6.5], SHELTER, KIOSK, VANITY, SOFA, box(CASE, 0.3), box(CAM_RACK, 0.28), box(STREET_LAMP, 0.12),
  [3.6, -4.7, 6.4, -3.7], box(GUEST, 0.45),
  ...CAMS.map((c) => box(c, 0.32)), box(PROMPTER, 0.25), [-8.2, -0.75, -6.9, -0.1],
  ...PARCEL_SPOTS.map((p) => box(p, 0.4)), box(COFFEE, 0.35), [-2.9, -0.75, -2.45, 0.75],
  [-1.7, 4.1, 11.8, 7], [-8.3, -6.2, -3.7, -5.3], [-8.3, 5.3, -3.7, 6.2],
];

export const hostBox = (h) => box(h, 0.35);

// Stößt eine Kulisse irgendwo an?
export const hitsSolid = (at, more = []) => { const [x1, z1, x2, z2] = setBox(at); return [...SOLIDS, ...more].some(([a, b, c, d]) => x1 < c && x2 > a && z1 < d && z2 > b); };
// Schiebt einen Kreis aus allen Hindernissen heraus. sets: Kästen der Kulissen, Wände haben das letzte Wort. open: Türen, durch die man gerade kommt
export function collide(p, radius = 0.3, sets = [], open = []) {
  return pushOut(p, radius, [...sets, ...SOLIDS], open.map((id) => DOORS[id].box));
}

// Welchen Kantinenkoch zeigt das Bild noch? Nach dem Kochen geht er zur Tür (seine until-Zeit).
// Im Vorlauf nicht: Die Probe baut die Bühne einfach ab, er hätte nie eine until-Zeit und bliebe stehen
export const chefOf = (last, v) => (v?.stage?.kind === 'cooking' && v.stage.chef) || v?.chef || (v?.phase === 'running' && !v.pre ? last : null);

// Jubelt der Saal jetzt? Nur in dem Moment, in dem die Stimmung oben ankommt: Im Vorlauf sinkt sie nicht, sonst hörte er nie auf
export const roars = (before, mood) => mood > 0.97 && before <= 0.97;
