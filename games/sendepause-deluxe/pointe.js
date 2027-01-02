// Wie der Moderator die Requisite zeigt: je Ding eine eigene Geste. Nur Anzeige, wann sie beginnt und endet, steht in punch.js
import * as THREE from 'three';
import { item as build } from './props.js';
import { PROPS } from './mishaps.js';
import { DUCK_PRESS, progress } from './punch.js';
import { reach } from '../../core/figure.js';

const soft = (x, a, b) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const mix = (a, b, k) => a.map((n, i) => n + (b[i] - n) * k);
const PALM = new THREE.Vector3(0, -0.12, 0), v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion();

// Ort der rechten Hand im Maß der Figur. k: 0 bis 1 über den Satz, time in s, calm: ohne Bewegung
const POSES = {
  duck(p, k, time, calm) { // neben dem Gesicht, am Anfang und auf die Pointe drückt er sie
    const press = calm ? 0 : Math.max(...DUCK_PRESS.map((at) => pulse(k, at)));
    reach(p, 1, 0.55 - press * 0.03, 1.5, 0.27, { shape: 'grip', out: 1.2, fingers: [-0.1, 0.55, 1], palm: [-1, 0.1, 0] });
    reach(p, 0, -0.24, 1.08, 0.3, { shape: 'open' });
    p.userData.head.rotation.set(0.02, 0.28, -0.06);
    return { squeeze: press };
  },
  fish(p, k, time, calm) { // am Schwanz: zeigen, riechen, weit weg damit
    const sniff = calm ? 0 : soft(k, 0.18, 0.32) * (1 - soft(k, 0.55, 0.66)), away = calm ? 0 : soft(k, 0.55, 0.68);
    const at = mix(mix([0.36, 1.66, 0.42], [0.1, 1.83, 0.43], sniff), [0.56, 1.56, 0.36], away);
    reach(p, 1, ...at, { shape: 'fist', out: 1.3, fingers: [-0.7, 0.1, 0.7], palm: [-0.5, -0.2, -0.6] });
    reach(p, 0, -0.26, 1.1, 0.28, { shape: away > 0.5 ? 'open' : 'relaxed' });
    p.userData.head.rotation.set(sniff * 0.12 + (sniff > 0.9 ? Math.sin(time * 16) * 0.015 : 0) - away * 0.1, -away * 0.5, away * 0.1);
    return { mood: away > 0.3 || calm ? -0.8 : 0.1, face: away > 0.1 || calm ? 'disgust' : null, swing: calm ? 0 : Math.sin(time * 5) * 0.08 };
  },
  crown(p, k, time, calm) { // aufsetzen, dann steht er da wie ein König
    const on = calm ? 1 : soft(k, 0.02, 0.14);
    if (on < 1) for (const i of [0, 1]) reach(p, i, (i ? 1 : -1) * 0.2, 1.42 + on * 0.44, 0.34 - on * 0.3, { shape: 'pinch', out: 1.5, fingers: [i ? -0.4 : 0.4, 1, 0], palm: [i ? -1 : 1, 0, 0] });
    else { reach(p, 0, -0.27, 1, 0.07, { shape: 'fist', out: 1.8 }); reach(p, 1, 0.42, 1.62 + (calm ? 0 : Math.sin(time * 2) * 0.01), 0.24, { shape: 'flat', out: 1.2, fingers: [calm ? 0 : Math.sin(time * 3.2) * 0.25, 1, 0], palm: [0, 0, 1] }); }
    p.userData.head.rotation.set(-0.1 * on, calm ? 0 : Math.sin(time * 0.9) * 0.2 * on, 0);
    return { on, mood: 1 };
  },
  pineapple(p, k, time, calm) { // in beiden Händen wiegen
    const sway = calm ? 0 : Math.sin(time * 2.6);
    for (const i of [0, 1]) reach(p, i, (i ? 1 : -1) * 0.15 + sway * 0.05, 1.2 + (i ? 1 : -1) * sway * 0.035, 0.42, { shape: 'open', out: 1, fingers: [i ? -0.1 : 0.1, 0.45, 1], palm: [i ? -1 : 1, 0.25, 0] });
    p.userData.head.rotation.set(0.3, sway * 0.06, 0.14 + sway * 0.05);
    return { tilt: sway * 0.16, mood: -0.3 };
  },
};
const pulse = (k, at) => Math.max(0, 1 - Math.abs(k - at) / 0.05);

export function createPointe(host) {
  const u = host.userData, props = new Map(PROPS.map(({ id }) => { const g = build(id); g.visible = false; host.add(g); return [id, g]; }));
  const palm = (i, to) => host.worldToLocal(u.wrists[i].localToWorld(to.copy(PALM)));
  let now = null, seen = null;
  return {
    // Vor settle(): stellt Arme und Kopf. false: gerade keine Requisite. busy: Er hat anderes zu tun und hält sie nur unten in der Hand
    pose(handed, t, time, calm, busy) {
      seen = handed && { item: handed.item, k: progress(handed, t), rest: handed.until - t };
      if (!seen) { now = null; return false; }
      const { item, k, rest } = seen;
      if (rest < 0 || busy) { reach(host, 1, 0.3, 1.02, 0.34, { shape: 'grip', fingers: [-0.1, 0, 1], palm: [-1, 0, 0] }); now = { low: true }; } // er trägt sie noch
      else if (rest < 500) { reach(host, 1, 0.24, 1.2, 0.58, { shape: 'grip', fingers: [0, -0.3, 1], palm: [-1, 0, 0] }); now = { low: true }; }
      else now = POSES[item](host, k, time, calm);
      return now;
    },
    // Wo sie gerade ist, in der Welt: von dort gleitet sie auf den Tisch
    at: (id, to) => props.get(id).getWorldPosition(to),
    // Nach settle(): hängt das Ding dorthin, wo die Hände wirklich sind
    place() {
      for (const [id, g] of props) g.visible = seen?.item === id;
      if (!seen) return;
      host.updateMatrixWorld(true);
      const g = props.get(seen.item); g.scale.set(1, 1, 1); g.rotation.set(0, 0, 0); palm(1, v);
      if (now.low) { g.position.copy(v); g.position.x -= 0.1; if (seen.item === 'fish') g.rotation.y = Math.PI / 2; else g.rotation.y = Math.PI; return; }
      if (seen.item === 'duck') { g.position.copy(v); g.position.x -= 0.13; g.rotation.y = Math.PI - 0.35; g.scale.set(1 - now.squeeze * 0.3, 1 + now.squeeze * 0.12, 1 + now.squeeze * 0.1); }
      if (seen.item === 'fish') { g.position.copy(v); g.position.y -= 0.27; g.rotation.set(0, 0, Math.PI / 2 + now.swing); g.position.x += Math.sin(now.swing) * 0.27; }
      if (seen.item === 'pineapple') { g.position.copy(v).add(palm(0, w)).multiplyScalar(0.5); g.rotation.z = now.tilt; }
      if (seen.item === 'crown') {
        host.worldToLocal(u.head.localToWorld(w.set(0, 0.335, -0.01)));
        g.position.copy(v).add(palm(0, new THREE.Vector3())).multiplyScalar(0.5).lerp(w, now.on);
        if (now.on === 1) { u.head.getWorldQuaternion(q); g.quaternion.copy(host.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); }
      }
    },
  };
}
