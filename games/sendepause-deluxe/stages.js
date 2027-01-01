// Die Rubriken, nach der Art ihres Auftritts (s.stage.kind) geordnet. Reine Regeln, kein DOM.
import * as cooking from './cooking.js';
import * as shopping from './shopping.js';
import * as clip from './clip.js';
import * as guest from './guest.js';
import * as weather from './weather.js';
import * as contest from './contest.js';
import * as outside from './outside.js';

export const STAGES = { cooking, shopping, clip, guest, weather, quiz: contest, outside };
// kind 'contest' gehört zum Quiz. Unbekannte Arten ergeben null.
export const stageOf = (s) => STAGES[s.stage?.kind === 'contest' ? 'quiz' : s.stage?.kind] ?? null;
