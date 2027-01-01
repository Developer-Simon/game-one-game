// The editor's state: the look being edited, whether it is saved, and undo after a random look.
// Pure: no three, no DOM. Storage comes in through save and clear.
import { FEATURES, cleanLook } from '../core/look.js';

// createEditor({ saved, rolled, save(look) -> boolean, clear() -> boolean })
export function createEditor({ saved, rolled, save, clear }) {
  let look = cleanLook(saved ?? rolled);
  let own = saved != null;
  let failed = false;
  // The look and own flag before the last random roll, or null when undo is not possible
  let previous = null;

  // Every change goes through cleanLook and then to storage
  function apply(next) {
    look = cleanLook(next);
    own = true;
    failed = !save(look);
  }

  return {
    get look() { return look; },
    get own() { return own; },
    get canUndo() { return previous !== null; },
    get failed() { return failed; },

    choose(featureId, optionId) {
      const feature = FEATURES.find((f) => f.id === featureId);
      if (!feature || !feature.options.some((o) => o.id === optionId)) return;
      previous = null;
      if (look[featureId] === optionId) return;
      apply({ ...look, [featureId]: optionId });
    },

    random(rnd = Math.random) {
      const next = {};
      for (const f of FEATURES) {
        const index = Math.min(f.options.length - 1, Math.floor(rnd() * f.options.length));
        next[f.id] = f.options[index].id;
      }
      previous = { look, own };
      apply(next);
    },

    undo() {
      if (previous === null) return;
      const back = previous;
      previous = null;
      look = back.look;
      own = back.own;
      failed = back.own ? !save(look) : !clear();
    },

    replace(value) {
      if (cleanLook(value) === null) return;
      previous = null;
      apply(value);
    },

    remove() {
      previous = null;
      look = cleanLook(rolled);
      own = false;
      failed = !clear();
    },
  };
}
