// Was vor dem Start geladen wird. Der Ladebildschirm in main.js zeigt den Stand an.
// Neue Dateien: hier eine Gruppe eintragen und beim Laden loadAll('name', [...]) aufrufen. Der Ladebildschirm wartet auf alle Gruppen.
// share = Anteil am Balken im Verhältnis zu den anderen
export const PARTS = {
  studio: { share: 3, text: 'Die Kulissen werden geradegerückt …' },
  recordings: { share: 4, text: 'Die Ziege wärmt ihre Stimme auf …' },
  speech: { share: 3, text: 'Der Moderator übt seinen Text …' },
};

export function createProgress(parts, onChange = () => {}) {
  const state = Object.fromEntries(Object.keys(parts).map((id) => [id, 0]));
  const report = (id, part) => {
    state[id] = Math.max(state[id], part); // der Balken läuft nie rückwärts
    onChange(progress());
  };
  function progress() {
    const ids = Object.keys(parts), all = ids.reduce((sum, id) => sum + parts[id].share, 0), open = ids.find((id) => state[id] < 1);
    return { value: ids.reduce((sum, id) => sum + parts[id].share * state[id], 0) / all, text: open ? parts[open].text : '', done: !open };
  }
  // Wartet auf alle Aufträge einer Gruppe. Was fehlschlägt, zählt trotzdem als erledigt, damit niemand am Ladebildschirm hängen bleibt
  async function loadAll(id, jobs) {
    let done = 0;
    if (!jobs.length) report(id, 1);
    await Promise.all(jobs.map((job) => Promise.resolve(job).catch((e) => console.warn(`Laden fehlgeschlagen (${id}): ${e?.message ?? e}`)).then(() => report(id, ++done / jobs.length))));
  }
  return { loadAll, progress };
}

let listener = () => {};
const shared = createProgress(PARTS, (p) => listener(p));
export const { loadAll, progress } = shared;
export const onProgress = (f) => { listener = f; f(progress()); };
