// Was vor dem Start geladen wird. Der Ladebildschirm in main.js zeigt den Stand an.
// Neue Dateien: hier eine Gruppe eintragen und beim Laden loadAll('name', [...]) aufrufen. Der Ladebildschirm wartet auf alle Gruppen.
// share = Anteil am Balken im Verhältnis zu den anderen
import { createProgress } from '../../core/loading.js';

export const PARTS = {
  studio: { share: 3, text: 'Die Kulissen werden geradegerückt …' },
  recordings: { share: 4, text: 'Die Ziege wärmt ihre Stimme auf …' },
  speech: { share: 3, text: 'Der Moderator übt seinen Text …' },
};

export { createProgress };

let listener = () => {};
const shared = createProgress(PARTS, (p) => listener(p));
export const { loadAll, progress } = shared;
export const onProgress = (f) => { listener = f; f(progress()); };
