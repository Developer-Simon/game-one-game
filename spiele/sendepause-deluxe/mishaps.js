// Ablaufplan und Pannen. Zeiten in ms. Das Verhalten der Pannen steht in rules.js.
export const SEGMENTS = [
  { name: 'Begrüßung', until: 32_000, pool: ['curse', 'camera'] },
  { name: 'Kochen', until: 97_000, pool: ['goat', 'fire', 'prop', 'sneeze'] },
  { name: 'Studiogast', until: 162_000, guest: true, pool: ['parcel', 'boss', 'blackout', 'curse'] },
  { name: 'Finale', until: 210_000, pool: ['fan', 'camera', 'sneeze'] },
];
export const ANYTIME = ['curse', 'sneeze', 'camera', 'fan', 'prop', 'blackout']; // wenn der Teil keine eigenen Pannen mehr hat
export const SHOW = SEGMENTS.at(-1).until;
export const APPLAUSE_AT = SHOW - 15_000;

// ---------- Schwierigkeit ----------
export const LEVELS = {
  easy: { name: 'Praktikum', text: 'Mehr Zeit, weniger Pannen', every: 1.3, time: 1.35, pace: 0.8, bad: 0.7 },
  normal: { name: 'Vorabend', text: 'So ist es gedacht', every: 1, time: 1, pace: 1, bad: 1 },
  hard: { name: 'Primetime', text: 'Hektisch und gnadenlos', every: 0.82, time: 0.82, pace: 1.18, bad: 1.25 },
};
// Je Spielerzahl 1 bis 8: Abstand der Pannen in Sekunden und Tempo der Daueraufgaben
const EVERY = [35, 23, 17, 13.5, 11, 9.3, 7.8, 6.8];
const PACE = [0.42, 0.7, 0.92, 1.1, 1.22, 1.33, 1.42, 1.5];
export function tuning(players, level) {
  const l = LEVELS[level], i = Math.max(1, Math.min(8, players)) - 1;
  return {
    every: EVERY[i] * 1000 * l.every, pace: PACE[i] * l.pace, bad: l.bad,
    time: l.time * (i === 0 ? 1.35 : i === 1 ? 1.1 : 1),
    atOnce: Math.min(5, 1 + Math.ceil(players / 2)),
  };
}

export const PROPS = [['duck', 'Gummiente'], ['fish', 'Fisch'], ['crown', 'Krone'], ['pineapple', 'Ananas']].map(([id, name]) => ({ id, name }));
export const SYMBOLS = ['▲', '●', '■', '★'];
export const COLORS = ['Rot', 'Blau', 'Grün', 'Gelb'];
export const CURSES = [
  ['Dieses Studio ist eine ', 'verd%$§te', ' Bruchbude!'],
  ['Wer hat hier schon wieder den ', 'Sch%&ß', ' Käse hingelegt?'],
  ['Und nun zum Wetter, das ist auch ', 'besch§$%en', '.'],
];

// fixed: Dauer hängt nicht von der Schwierigkeit ab. warn: Vorzeichen, time: Zeit zum Lösen, hints: Hilfe je nach Raum, in dem man steht
export const MISHAPS = {
  goat: {
    warn: 4000, time: 45_000,
    hints: { studio: 'Die Ziege frisst den Teleprompter! Pack sie und bring sie zur Tür.' },
    omen: { studio: 'Hinter der Tür meckert etwas …' },
    good: 'Die Ziege ist draußen. Sie hat trotzdem Fanpost bekommen.',
    bad: 'Die Ziege hat den Text gefressen und ein Kamerakabel als Nachtisch.',
    review: 'Eine Ziege fraß den Text und überzeugte dabei mehr als der Moderator.',
  },
  fire: {
    warn: 3500, time: 25_000,
    hints: { studio: 'Der Herd brennt! Der Feuerlöscher hängt links an der Wand.' },
    omen: { studio: 'Aus der Studioküche riecht es komisch …' },
    good: 'Gelöscht. Das Gericht heißt jetzt „Räucherplatte“.',
    bad: 'Die Suppe ist durch. Durch die Decke.',
    review: 'Das Rezept des Abends: eine Stunde bei offenem Feuer, danach lüften.',
  },
  sneeze: {
    fixed: true,
    warn: 2500, time: 7000,
    hints: { studio: 'Gleich niest er! Sag der Regie, in welche Kamera er schaut.', control: 'Gleich niest er! Schalte auf eine Kamera, in die er NICHT schaut.' },
    good: 'Geniest wurde ins Leere. Profi-Schnitt!',
    bad: 'Es klebt an der Linse. Jemand muss die Kamera putzen.',
    review: 'Das Publikum daheim suchte minutenlang nach dem Lappen für den Bildschirm.',
  },
  curse: {
    warn: 1500, time: 7000,
    hints: { booth: 'Er flucht gleich! Drück PIEP genau beim roten Wort.', studio: 'Er läuft rot an. In der Tonkabine muss jemand piepen!' },
    good: 'Piiiep! Niemand hat etwas gehört.',
    bad: 'Das Wort ging ungepiept raus. Oma Erna ruft an.',
    review: 'Der Moderator bereicherte den Wortschatz der jüngsten Zuschauer.',
  },
  parcel: {
    warn: 0, time: 32_000,
    hints: { studio: 'Irgendwo tickt ein Paket! Welches Kabel zum Symbol gehört, steht in der Tonkabine.', booth: 'Im Studio tickt ein Paket. Die Anleitung hängt hier an der Wand.' },
    good: 'Es war nur ein Wecker. Das Sprengkommando fährt enttäuscht heim.',
    bad: 'RRRRRING! Der Studiogast sitzt jetzt unter dem Tisch.',
    review: 'Ein Wecker lieferte den lebendigsten Redebeitrag des Abends.',
  },
  boss: {
    fixed: true,
    warn: 4000, time: 7500,
    hints: { all: 'Der Senderchef schaut! Nicht bewegen.' },
    omen: { all: 'Schritte auf dem Flur. Der Senderchef kommt, gleich stillstehen!' },
    good: 'Der Chef nickt zufrieden und geht wieder.',
    bad: 'wurde beim Arbeiten erwischt und muss zum Personalgespräch.',
    review: 'Der Senderchef sprach live und ungefragt über Parkplätze.',
  },
  camera: {
    warn: 0, time: 24_000,
    hints: { studio: 'Eine Kamera ist ausgefallen. Ihr rotes Licht blinkt. Rüttel daran!', control: 'Ein Monitor zeigt nur Rauschen. Sag dem Studio, welche Kamera es ist!' },
    good: 'Einmal kräftig rütteln, läuft wieder. Fernsehtechnik.',
    bad: 'Die Kamera ist immer noch tot. Der Praktikant malt das Bild jetzt nach.',
    review: 'Ein Drittel der Sendung bestand aus Schneegestöber.',
  },
  blackout: {
    warn: 1500, time: 26_000,
    omen: { all: 'Das Licht flackert …' },
    hints: { studio: 'Stromausfall! Je eine Sicherung hängt im Regieraum und in der Tonkabine. Beide gleichzeitig!', control: 'Stromausfall! Leg die Sicherung an der Wand um, gleichzeitig mit der in der Tonkabine.', booth: 'Stromausfall! Leg die Sicherung an der Wand um, gleichzeitig mit der im Regieraum.' },
    good: 'Es werde Licht. Der Moderator hat im Dunkeln einfach weitergeredet.',
    bad: 'Der Strom kam von allein zurück. Die Zuschauer nicht.',
    review: 'Das Studio blieb minutenlang dunkel, was dem Bühnenbild guttat.',
  },
  prop: {
    warn: 0, time: 36_000,
    hints: { control: 'Der Moderator braucht eine Requisite. Welche, steht auf der Tafel links oben. Sag es dem Studio!', studio: 'Der Moderator braucht etwas aus dem Regal zwischen den Türen. Was, weiß nur die Regie.' },
    good: 'Genau das brauchte er. Niemand weiß, wofür.',
    bad: 'Der Moderator hat die Pointe ohne Requisite erzählt. Stille.',
    review: 'Eine Pointe scheiterte am fehlenden Requisit. Oder an der Pointe.',
  },
  fan: {
    warn: 2500, time: 34_000,
    omen: { studio: 'Vor der Tür kreischt jemand den Namen des Moderators …' },
    hints: { studio: 'Ein Superfan rennt durchs Studio! Schneidet den Weg ab und fangt ihn.', control: 'Da rennt jemand durchs Bild! Das Studio braucht Hilfe beim Einfangen.' },
    good: 'Der Superfan ist gefangen und bekommt ein Autogramm.',
    bad: 'Der Superfan hat jetzt eine Locke des Moderators. Und das Mikro.',
    review: 'Ein fremder Mensch im Fan-Shirt hatte mehr Sendezeit als der Studiogast.',
  },
  applause: {
    fixed: true,
    warn: 0, time: 14_000,
    hints: { all: 'Schlussapplaus! Klatscht alle gleichzeitig (E). Zählt runter: 3, 2, 1 …' },
    good: 'Tosender Applaus! Drei Leute sind dafür extra aufgewacht.',
    bad: 'Der Schlussapplaus war ein einzelnes Husten.',
    review: 'Zum Finale klatschte niemand, was wir nachvollziehen können.',
  },
};
