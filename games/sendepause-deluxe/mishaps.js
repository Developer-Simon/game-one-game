// Pannen und Schwierigkeit. Zeiten in ms. Das Verhalten der Pannen steht in rules.js.
import { CAMS, FUSES, SHELF } from './layout.js';
export const ANYTIME = ['curse', 'sneeze', 'camera', 'fan', 'prop', 'blackout']; // wenn der Teil keine eigenen Pannen mehr hat

// ---------- Schwierigkeit ----------
export const LEVELS = {
  easy: { name: 'Praktikum', text: 'Viel Zeit, kurze Aufgaben', every: 1.3, time: 2, pace: 0.8, bad: 0.7, caught: 3500 },
  normal: { name: 'Vorabend', text: 'So ist es gedacht', every: 1, time: 1.3, pace: 1, bad: 1, caught: 2000 },
  hard: { name: 'Primetime', text: 'Hektisch und gnadenlos', every: 0.85, time: 0.85, pace: 1.15, bad: 1.1, caught: 2000 },
};
// Je Spielerzahl 1 bis 8: Abstand der Pannen in Sekunden und Tempo der Daueraufgaben
const EVERY = [35, 23, 17, 13.5, 11, 9.3, 7.8, 6.8];
const BAD = [0.4, 0.68, 0.72, 0.85]; // kleine Teams verlieren weniger Quote, ab fünf Leuten gilt der volle Preis
const LONG = [0.35, 0.2, 0.18, 0.18, 0.22, 0.15, 0.05];
const PACE = [0.42, 0.7, 0.92, 1.1, 1.22, 1.33, 1.42, 1.5];
// Zahl der Schritte einer Aufgabe je Stufe [leicht, normal, schwer]. fewer: bei wenig Leuten einen weniger, aber mindestens zwei
export function steps(ctx, [easy, normal, hard], fewer = false) {
  const i = ['easy', 'normal', 'hard'].indexOf(ctx.s.difficulty), n = [easy, normal, hard][i < 0 ? 1 : i];
  return Math.max(2, fewer ? n - 1 : n);
}
// count: Zahl der Rubriken. Lange Sendungen verzeihen kleinen Teams mehr, sonst hält niemand durch
export function tuning(players, level, count = 2) {
  const l = LEVELS[level], i = Math.max(1, Math.min(8, players)) - 1;
  return {
    every: EVERY[i] * 1000 * l.every, pace: PACE[i] * l.pace, bad: l.bad * (BAD[i] ?? 1) * (2 / count) ** (LONG[i] ?? 0),
    time: l.time * (i === 0 ? 1.35 : i === 1 ? 1.1 : 1), task: l.time, caught: l.caught,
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
    intro: 'Neu: die Ziege. Packt sie und führt sie zur Tür.',
    warn: 4000, time: 45_000,
    hints: { studio: 'Die Ziege frisst den Teleprompter! Pack sie und bring sie zur Tür.' },
    omen: { studio: 'Hinter der Tür meckert etwas …' },
    good: 'Die Ziege ist draußen. Sie hat trotzdem Fanpost bekommen.',
    bad: 'Die Ziege hat den Text gefressen und ein Kamerakabel als Nachtisch.',
    review: 'Eine Ziege fraß den Text und überzeugte dabei mehr als der Moderator.',
  },
  fire: {
    intro: 'Neu: Feuer. Der Löscher hängt an der Wand.',
    warn: 3500, time: 25_000,
    hints: { studio: 'Der Herd brennt! Der Feuerlöscher hängt links an der Wand.' },
    omen: { studio: 'Aus der Studioküche riecht es komisch …' },
    good: 'Gelöscht. Das Gericht heißt jetzt „Räucherplatte“.',
    bad: 'Die Suppe ist durch. Durch die Decke.',
    review: 'Das Rezept des Abends: eine Stunde bei offenem Feuer, danach lüften.',
  },
  sneeze: {
    intro: 'Neu: Der Moderator muss niesen. Die Kamera, in die er schaut, muss vom Sender.',
    fixed: true,
    warn: 2500, time: 7000,
    hints: { studio: 'Gleich niest er! Sag der Regie, in welche Kamera er schaut.', control: 'Gleich niest er! Schalte auf eine Kamera, in die er NICHT schaut.' },
    good: 'Geniest wurde ins Leere. Profi-Schnitt!',
    bad: 'Es klebt an der Linse. Jemand muss die Kamera putzen.',
    review: 'Das Publikum daheim suchte minutenlang nach dem Lappen für den Bildschirm.',
  },
  curse: {
    intro: 'Neu: Der Moderator flucht. Die Tonkabine piept genau beim Wort.',
    warn: 1500, time: 7000,
    hints: { booth: 'Er flucht gleich! Drück PIEP genau beim roten Wort.', studio: 'Er läuft rot an. In der Tonkabine muss jemand piepen!' },
    good: 'Piiiep! Niemand hat etwas gehört.',
    bad: 'Das Wort ging ungepiept raus. Oma Erna ruft an.',
    review: 'Der Moderator bereicherte den Wortschatz der jüngsten Zuschauer.',
  },
  parcel: {
    intro: 'Neu: ein tickendes Paket. Studio und Tonkabine müssen reden.',
    warn: 0, time: 32_000,
    hints: { studio: 'Irgendwo tickt ein Paket! Welches Kabel zum Symbol gehört, steht in der Tonkabine.', booth: 'Im Studio tickt ein Paket. Die Anleitung hängt hier an der Wand.' },
    good: 'Es war nur ein Wecker. Das Sprengkommando fährt enttäuscht heim.',
    bad: 'RRRRRING! Der Studiogast sitzt jetzt unter dem Tisch.',
    review: 'Ein Wecker lieferte den lebendigsten Redebeitrag des Abends.',
  },
  boss: {
    intro: 'Neu: der Senderchef. Solange er schaut, bewegt sich niemand.',
    fixed: true,
    warn: 4000, time: 7500,
    hints: { all: 'Der Senderchef schaut! Nicht bewegen.' },
    omen: { all: 'Schritte auf dem Flur. Der Senderchef kommt, gleich stillstehen!' },
    good: 'Der Chef nickt zufrieden und geht wieder.',
    bad: 'wurde beim Arbeiten erwischt und muss zum Personalgespräch.',
    review: 'Der Senderchef sprach live und ungefragt über Parkplätze.',
  },
  camera: {
    intro: 'Neu: Eine Kamera fällt aus. Die Regie sieht welche, das Studio rüttelt.',
    lasts: true, label: 'die Kamera', helper: 'Frau Krawuttke',
    warn: 0, time: 24_000,
    hints: { studio: 'Eine Kamera ist ausgefallen. Ihr rotes Licht blinkt. Rüttel daran!', control: 'Ein Monitor zeigt nur Rauschen. Sag dem Studio, welche Kamera es ist!' },
    good: 'Einmal kräftig rütteln, läuft wieder. Fernsehtechnik.',
    bad: 'Die Kamera ist immer noch tot. Der Praktikant malt das Bild jetzt nach.',
    review: 'Ein Drittel der Sendung bestand aus Schneegestöber.',
  },
  blackout: {
    intro: 'Neu: Stromausfall. Zwei Sicherungen, gleichzeitig.',
    lasts: true, label: 'das Licht', helper: 'Frau Krawuttke',
    warn: 1500, time: 26_000,
    omen: { all: 'Das Licht flackert …' },
    hints: { studio: 'Stromausfall! Je eine Sicherung hängt im Regieraum und in der Tonkabine. Beide gleichzeitig!', control: 'Stromausfall! Leg die Sicherung an der Wand um, gleichzeitig mit der in der Tonkabine.', booth: 'Stromausfall! Leg die Sicherung an der Wand um, gleichzeitig mit der im Regieraum.' },
    good: 'Es werde Licht. Der Moderator hat im Dunkeln einfach weitergeredet.',
    bad: 'Der Strom kam von allein zurück. Die Zuschauer nicht.',
    review: 'Das Studio blieb minutenlang dunkel, was dem Bühnenbild guttat.',
  },
  prop: {
    intro: 'Neu: Der Moderator braucht eine Requisite. Welche, weiß die Regie.',
    lasts: true, label: 'die Requisite', helper: 'Frau Krawuttke',
    warn: 0, time: 36_000,
    hints: { control: 'Der Moderator braucht eine Requisite. Welche, steht auf der Tafel an der rechten Wand der Regie. Sag es dem Studio!', studio: 'Der Moderator braucht etwas aus dem Regal zwischen den Türen. Was, weiß nur die Regie.' },
    good: 'Genau das brauchte er. Niemand weiß, wofür.',
    bad: 'Der Moderator hat die Pointe ohne Requisite erzählt. Stille.',
    review: 'Eine Pointe scheiterte am fehlenden Requisit. Oder an der Pointe.',
  },
  fan: {
    intro: 'Neu: ein Superfan. Festhalten und zur braunen Tür bringen.',
    lasts: true, label: 'der Superfan', helper: 'Frau Krawuttke',
    warn: 2500, time: 34_000,
    omen: { studio: 'Vor der Tür kreischt jemand den Namen des Moderators …' },
    hints: { studio: 'Ein Superfan will zum Moderator! Packt ihn (E) und führt ihn zur braunen Tür. Drückt E, wenn der Ring im grünen Bereich ist, sonst reißt er sich los. Zu zweit ist der Bereich größer.', control: 'Ein Superfan klebt gleich am Moderator! Das Studio muss ihn packen und zur braunen Tür führen.' },
    good: 'Der Superfan ist gefangen und bekommt ein Autogramm.',
    bad: 'Der Superfan hat jetzt eine Locke des Moderators. Und das Mikro.',
    review: 'Ein fremder Mensch im Fan-Shirt hatte mehr Sendezeit als der Studiogast.',
  },
  applause: {
    intro: 'Neu: Schlussapplaus. Alle klatschen gleichzeitig.',
    fixed: true,
    warn: 0, time: 14_000,
    hints: { all: 'Schlussapplaus! Klatscht alle gleichzeitig (E). Zählt runter: 3, 2, 1 …' },
    good: 'Tosender Applaus! Drei Leute sind dafür extra aufgewacht.',
    bad: 'Der Schlussapplaus war ein einzelnes Husten.',
    review: 'Zum Finale klatschte niemand, was wir nachvollziehen können.',
  },
};

// Die Requisite, die der Moderator in der freien Hand hält, bevor sie zurück ins Regal geht
export const HAND_TIME = 8000;
export const hold = (s, id) => { s.handed = { item: id, until: s.t + HAND_TIME }; };

// Rettung in der Werbepause für die Pannen, die bleiben, bis jemand sie behebt: Kosten, wer einspringt, wo er steht
export const HELP = {
  camera: { cost: 12, who: 'lady', text: 'Einmal draufhauen!', at: (m) => CAMS[m.cam] },
  blackout: { cost: 12, who: 'lady', text: 'Licht an!', at: () => FUSES[0] },
  prop: { cost: 12, who: 'lady', text: 'Bitte schön.', at: () => SHELF },
  fan: { cost: 12, who: 'lady', text: 'Raus mit Ihnen!', at: (m) => m },
};
// Die Panne ist weg, die Kosten zählen, und die Requisiten kommen zurück ins Regal
export function rescueMishap(ctx, m) {
  const { s } = ctx, def = MISHAPS[m.type], h = HELP[m.type], at = h.at(m);
  s.mishaps = s.mishaps.filter((x) => x !== m);
  ctx.score(-h.cost * ctx.tune.bad);
  ctx.fail(def.review);
  ctx.say(def.bad, false, m.type, null, m.want);
  if (m.type === 'camera') s.cams[m.cam].broken = false;
  if (m.type === 'prop') { s.players.forEach((p) => { if (p.item === m.want) p.item = null; }); hold(s, m.want); }
  return { who: h.who, x: at.x, z: at.z, text: h.text };
}
