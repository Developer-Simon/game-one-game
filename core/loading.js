// Tracks the loading progress of groups of jobs. Each group has a share of the bar; a group is done when all its jobs have settled.

// Creates a tracker for the given parts. onChange receives { value, text, done } after every report.
export function createProgress(parts, onChange = () => {}) {
  const state = Object.fromEntries(Object.keys(parts).map((id) => [id, 0]));
  const report = (id, part) => {
    state[id] = Math.max(state[id], part); // the bar never moves backwards
    onChange(progress());
  };
  function progress() {
    const ids = Object.keys(parts), all = ids.reduce((sum, id) => sum + parts[id].share, 0), open = ids.find((id) => state[id] < 1);
    return { value: ids.reduce((sum, id) => sum + parts[id].share * state[id], 0) / all, text: open ? parts[open].text : '', done: !open };
  }
  // Waits for all jobs of a group. A failed job still counts as done, so nobody gets stuck on the loading screen
  async function loadAll(id, jobs) {
    let done = 0;
    if (!jobs.length) report(id, 1);
    await Promise.all(jobs.map((job) => Promise.resolve(job).catch((e) => console.warn(`Laden fehlgeschlagen (${id}): ${e?.message ?? e}`)).then(() => report(id, ++done / jobs.length))));
  }
  return { loadAll, progress };
}
