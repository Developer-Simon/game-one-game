// Preise am Ende der Sendung: Der klare Spitzenreiter eines Werts bekommt dessen Titel, alle anderen einen Trostpreis. Reine Regeln, kein DOM.
const FALLBACKS = ['Moralische Unterstützung', 'Gute Seele des Studios', 'Anwesenheit mit Auszeichnung', 'Bester Blick ins Leere', 'Held der Kaffeemaschine', 'Stille Reserve', 'Publikumsliebling der Herzen', 'Treue Begleitung'];
const MIN_CUTS = 3;

export function awards(data) {
  const ids = Object.keys(data.people);
  if (!ids.length) return [];
  const solvedBy = (list, id) => list.filter((e) => e.by.includes(id)).length;
  const goats = (id) => solvedBy(data.mishaps.filter((m) => m.type === 'goat'), id);
  const curses = (id) => solvedBy(data.mishaps.filter((m) => m.type === 'curse'), id);
  const rescues = (id) => solvedBy([...data.tasks, ...data.mishaps].filter((e) => e.outcome === 'solved' && e.late > 0), id);
  const finger = (id) => {
    const cuts = data.people[id].cuts;
    return cuts.length >= MIN_CUTS ? 1 / (cuts.reduce((a, b) => a + b, 0) / cuts.length) : 0;
  };
  const TITLES = [
    ['Ziegenflüsterer', goats],
    ['Schnellster Finger der Regie', finger],
    ['Stimme der Zensur', curses],
    ['Möbelpacker des Monats', (id) => data.people[id].pushed],
    ['Pointenretter', (id) => data.people[id].laughs],
    ['Rampensau', (id) => data.people[id].onAir],
    ['Retter in letzter Sekunde', rescues],
  ];

  // Ein Titel geht nur an den alleinigen Spitzenreiter eines Werts über 0, größter Vorsprung zuerst
  const candidates = [];
  for (const [title, value] of TITLES) {
    const [[lead, best], second = [null, 0]] = ids.map((id) => [id, value(id)]).sort((a, b) => b[1] - a[1]);
    if (best > 0 && best > second[1]) candidates.push({ title, id: lead, lead: (best - second[1]) / best });
  }
  const got = new Map();
  for (const c of candidates.sort((a, b) => b.lead - a.lead)) if (!got.has(c.id)) got.set(c.id, c.title);

  let k = 0;
  return ids.map((id) => ({ name: data.people[id].name, title: got.get(id) ?? FALLBACKS[k++] }));
}
