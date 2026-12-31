// The buttons of the soundboard. The sound files are called <id>.mp3 and are not in the repo: everyone loads them themselves (the folder comes via Discord).
// cues: seconds into the clip at which the pose switches (hit, second sentence).
// seconds: length of the clip. A renamed file is recognised by it, and it is also how long the pose lasts for those who do not have the sound.
export const BOARD = [
  ['kaufland', 'Kaufland', '🛒', undefined, [2.4]], ['geil-gemacht', 'Geil gemacht', '👌', 1.68], ['brotaufstrich', 'Brotaufstrich', '🍞', 4.46, [1.12]],
  ['man', 'Man!', '😡', 1.56, [0.19]], ['hammerschmidt', 'Hammerschmidt', '🔨'], ['stop-it', 'Stop it!', '⏹️', 2.46, [1.34]],
  ['nicht-so-gut-gelaufen', 'Nicht so gut gelaufen…', '👎', 4.74, [2.58]], ['habicht', 'Habicht', '🐦‍⬛', 3.88, [1.4, 2.4]], ['180', '180', '🚗'],
  ['in-der-tat', 'In der Tat', '📈', 1.03], ['unfall', 'Unfall', '🫠', 3.91], ['combi', 'Combi', '🚙', 3.52, [0.8, 1.54]],
  ['bauer-hermann', 'Bauer Hermann', '🧑‍🌾', 4.17], ['saui', 'Saui, kein GTA', '✂️', 4.34, [2.0]], ['leck-mich-doch', 'Leck mich doch…', '🤬', 3.98, [1.55]],
  ['du-dumme-sau', 'Du dumme Sau', '🐷', 4.24], ['wie-alt-bist-du', 'Wie alt bist du denn?', '👴', 2.97, [2.16]], ['oryls', 'Oryls', '2️⃣', 3.4],
  ['haha-nein', 'Haha, Nein', '📉', 1.2], ['guck-dir-die-scheisse-an', 'Guck dir die Scheiße an', '💩', 3.1], ['aufgabenverweigerung', 'Aufgabenverweigerung', '👷', 2.8],
  ['hast-du-n-problem', "Hast du 'n Problem", '🫵', 5.01, [2.15, 2.56]], ['forza', 'Forza', '⬇️', 6.58, [2.5]], ['here-we-go-again', 'Here we go again', '🔙', 2.79],
  ['uwe', 'Uwe', '🔧', 4.16], ['brennende-schiffe', 'Brennende Schiffe', '🚀', 9.23], ['flammkuchen', 'Flammkuchen', '🍕', 2.87],
  ['ok-garmin', 'OK Garmin', '📹', 3.48], ['das-war-rot', 'Das war rot, gute Frau', '🚦', 2.22], ['knabemalz', 'Knabemalz', '🍺', 4.76, [0.45, 1.55, 2.44]],
  ['half-horse-half-man', 'Half Horse, Half Man', '🐴', 5.18],
].map(([id, name, icon, seconds, cues]) => ({ id, name, icon, seconds, cues }));

const bare = (name) => name.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/\s*\(\d+\)$|[_ ]\d$/, '').replace(/[^a-z0-9]/g, '');

// Assigns files [{ name, seconds, ... }] to the buttons: first by name, the rest by length, if that match is unambiguous
export function matchFiles(files, board = BOARD) {
  const found = new Map(), rest = [];
  for (const file of files) {
    const entry = board.find((b) => bare(b.id) === bare(file.name));
    if (entry) found.set(entry.id, file); else rest.push(file);
  }
  const unmatched = [];
  for (const file of rest) {
    const fits = board.filter((b) => !found.has(b.id) && b.seconds && Math.abs(b.seconds - file.seconds) <= 0.08);
    if (fits.length === 1) found.set(fits[0].id, file); else unmatched.push(file);
  }
  return { found, unmatched };
}
