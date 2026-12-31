// Die Einspieler: kleine Filme mit den Figuren aus dem Studio, in eigener Kulisse
import * as THREE from 'three';
import { CLIPS, RUN } from './clip.js';
import { life, mat, mesh, person, rbox, reach, settle, walk } from '../../core/figure.js';
import { goat as makeGoat } from './props.js';

export function createCinema(board, font) {
  const scene = new THREE.Scene(), eye = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 30);
  const target = new THREE.WebGLRenderTarget(512, 288, { type: THREE.HalfFloatType });
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a7a90', 2.2), eye);
  const sun = new THREE.DirectionalLight('#fff1dc', 2.2); sun.position.set(2, 4, 5); scene.add(sun);

  const makeBoss = () => person({ shirt: '#343a55', pants: '#23263a', hair: '#b4b6c0', tie: '#c21f3a', jacket: true, shadow: false });
  const set = (wall, floor) => {
    const g = new THREE.Group(); g.visible = false; scene.add(g);
    mesh(new THREE.PlaneGeometry(20, 9), new THREE.MeshBasicMaterial({ color: wall }), 0, 2, -2.2, g);
    mesh(new THREE.PlaneGeometry(20, 10), new THREE.MeshBasicMaterial({ color: floor }), 0, 0, 0, g).rotation.x = -Math.PI / 2;
    return g;
  };

  // Werkzeug: Flachfarbe, Verläufe über die Filmzeit, Teilchen aus einem festen Vorrat
  const flat = (color, o) => new THREE.MeshBasicMaterial({ color, ...o });
  const ramp = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const pop = (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; // schießt kurz übers Ziel hinaus
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0.25 : 1;
  const dot = new THREE.SphereGeometry(1, 8, 6), bit = new THREE.BoxGeometry(1.6, 0.8, 0.2), cone = new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0);
  const swarm = (parent, n, colors, geometry = dot) => [...Array(n).keys()].map((i) => mesh(geometry, flat(colors[i % colors.length]), 0, 0, 0, parent));
  // fn(m, k, i, r): k läuft je Teilchen von 0 bis 1, r ist sein fester Zufallswert
  const spray = (list, t, rate, on, fn) => list.forEach((m, i) => { m.visible = on; if (on) fn(m, (t * rate + i * 0.618) % 1, i, (i * 0.7548) % 1); });
  const rays = (parent, color, y) => {
    const g = new THREE.Group(); g.position.set(0, y, -2.15); parent.add(g);
    const m = flat(color), wedge = new THREE.CircleGeometry(9, 3, 0, Math.PI / 12);
    for (let i = 0; i < 12; i++) mesh(wedge, m, 0, 0, 0, g).rotation.z = i * Math.PI / 6;
    return g;
  };
  const sign = (parent, w, h, words, bg, fg) => {
    const b = board(512, 256, (c, W, H) => { c.fillStyle = bg; c.fillRect(0, 0, W, H); c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; words.forEach((s, i) => { c.font = font(words.length > 1 ? 88 : 120, 900); c.fillText(s, W / 2, H * (i + 0.5) / words.length, W - 30); }); });
    b.update(1);
    return mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: b.tex, side: THREE.DoubleSide }), 0, 0, 0, parent);
  };
  // Kamerafahrt von einer Einstellung zur anderen, roll kippt das Bild
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  const cam = (p0, l0, p1, l1, k, roll = 0) => {
    const e = k * k * (3 - 2 * k);
    eye.position.fromArray(p0).lerp(from.fromArray(p1), e); to.fromArray(l0).lerp(from.fromArray(l1), e);
    eye.lookAt(to); eye.rotateZ(roll * calm);
  };
  // Figur in Grundhaltung. phase kommt aus der Filmzeit, damit alle dasselbe sehen
  const stand = (p, t, speed = 0) => { p.userData.phase = t * speed * 3.2; walk(p, speed, 0); p.userData.head.rotation.set(0, 0, 0); p.rotation.set(0, 0, 0); p.scale.set(1, 1, 1); };

  // Miau Royal: Werbung mit Katze, dann isst der Chef, am Ende ist er die Katze
  const cat = set('#e98bb1', '#8c4f6d'), eater = makeBoss(); eater.userData.seed = 1; cat.add(eater);
  const burst = rays(cat, '#f4a8c6', 1.2);
  const table = mesh(rbox(1.7, 0.9, 0.6, 0.05), mat('#f3e3c8'), 0, 0.45, 0.4, cat);
  const label = board(256, 128, (c, W, H) => { c.fillStyle = '#7b2fd0'; c.fillRect(0, 0, W, H); c.fillStyle = '#ffd23f'; c.font = font(44, 900); c.textAlign = 'center'; c.fillText('MIAU', W / 2, 58); c.font = font(34, 700); c.fillText('ROYAL', W / 2, 100); });
  label.update(1);
  const can = mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.2, 24), flat('#d8dbe4'), 0, 1, 0.5, cat);
  mesh(new THREE.CylinderGeometry(0.143, 0.143, 0.13, 24, 1, true, -1.2, 2.4), new THREE.MeshBasicMaterial({ map: label.tex }), 0, 0, 0, can);
  const spoon = mesh(rbox(0.025, 0.025, 0.24, 0.01), mat('#d3d8e2'), 0, -0.1, 0.1, eater.userData.wrists[1]);
  const kitty = new THREE.Group(), fur = mat('#e8912f'), pink = flat('#ff6f91'), ink = flat('#1b1020'); cat.add(kitty);
  const ball = (r, m, x, y, z, parent) => mesh(dot, m, x, y, z, parent).scale.setScalar(r);
  mesh(dot, fur, 0, 0.19, 0, kitty).scale.set(0.17, 0.2, 0.17);
  const kHead = new THREE.Group(); kHead.position.set(0, 0.46, 0.03); kitty.add(kHead);
  ball(0.14, fur, 0, 0, 0, kHead); ball(0.02, pink, 0, -0.02, 0.14, kHead);
  const kEyes = [-1, 1].map((s) => { mesh(cone, fur, s * 0.08, 0.08, 0, kHead).scale.set(0.055, 0.12, 0.04); for (const y of [-0.025, -0.055]) mesh(bit, flat('#fff'), s * 0.13, y, 0.12, kHead).scale.set(0.06, 0.007, 0.01); const e = mesh(dot, ink, s * 0.05, 0.03, 0.128, kHead); e.scale.set(0.022, 0.032, 0.015); ball(0.05, fur, s * 0.08, 0.04, 0.14, kitty); return e; });
  const tail = new THREE.Group(); tail.position.set(0.14, 0.08, -0.05); kitty.add(tail);
  mesh(cone, fur, 0, 0, 0, tail).scale.set(0.05, 0.45, 0.05);
  const ears = [-1, 1].map((s) => { const e = mesh(cone, mat('#e8912f'), s * 0.12, 0.27, 0, eater.userData.head); e.rotation.z = -s * 0.35; return e; });
  const whisk = [-1, 1].flatMap((s) => [0.07, 0.04].map((y) => mesh(bit, ink, s * 0.13, y, 0.2, eater.userData.head)));
  whisk.forEach((w, i) => { w.scale.set(0.07, 0.006, 0.02); w.rotation.z = (i < 2 ? -1 : 1) * (i % 2 ? -0.2 : 0.2); });
  const glint = swarm(cat, 14, ['#ffffff', '#ffe56b']), confetti = swarm(cat, 30, ['#ffd23f', '#7b2fd0', '#ffffff', '#2fd4ff'], bit);

  // Fit mit Ziege: vorturnen, rückwärts, alle liegen, am Ende auch die Kamera
  const gym = set('#5fc3c8', '#d9a05b'), star = makeGoat(), pupil = person({ shirt: '#ff3d8b', pants: '#2fd4ff', hair: '#ffd23f', style: 'spiky', cloth: 'knit', shadow: false });
  pupil.userData.seed = 2; gym.add(star, pupil);
  const beams = rays(gym, '#7fd6d8', 0.6);
  const band = mesh(new THREE.TorusGeometry(0.2, 0.028, 8, 24), flat('#ff3d5a'), 0, 0.21, 0, pupil.userData.head); band.rotation.x = Math.PI / 2 - 0.12;
  mesh(band.geometry, flat('#ff3d8b'), 0, 0.24, 0.06, star.userData.head).scale.setScalar(0.62);
  star.userData.head.children.at(-1).rotation.x = Math.PI / 2;
  for (const [x, c] of [[-1.7, '#d96a3a'], [1.75, '#8a5bd0']]) mesh(rbox(0.5, 0.06, 1.1, 0.03), mat(c), x * 0.95, 0.04, -0.2, gym);
  const sweat = swarm(gym, 14, ['#e8fbff']), dust = swarm(gym, 16, ['#f6e2bd']), stars = swarm(gym, 6, ['#ffe13f']);

  // Personal gesucht: Der Chef lächelt, hinter ihm brennt es, am Ende fleht er
  const job = set('#59648f', '#3a3f55'), boss = makeBoss(), runner = person({ shirt: '#5dd879', hair: '#6b3f22', shadow: false, simple: true });
  boss.userData.seed = 3; runner.userData.seed = 4; job.add(boss, runner);
  const poster = sign(job, 1.5, 0.75, ['ALLE JOBS', 'FREI!'], '#fff4d6', '#c21f3a');
  const plea = sign(job, 0.9, 0.45, ['BITTE!!'], '#ffd23f', '#1b1608');
  const desk = mesh(rbox(0.9, 0.08, 0.5, 0.02), mat('#8a5a35'), 1.15, 0.78, -0.2, job);
  for (const x of [-0.38, 0.38]) mesh(rbox(0.07, 0.76, 0.4, 0.02), mat('#6e4527'), x, -0.4, 0, desk);
  const screen = mesh(rbox(0.4, 0.28, 0.04, 0.02), mat('#1d2030'), 0, 0.2, 0, desk);
  const cup = mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.13, 16), flat('#f4f1ea'), 0, -0.04, 0.1, boss.userData.wrists[0]);
  const flames = [...Array(11).keys()].map((i) => {
    const f = mesh(cone, flat(i % 2 ? '#ff6a1f' : '#ff9d2a'), -2.3 + i * 0.46, 0, -1.6 + (i % 3) * 0.12, job);
    mesh(cone, flat('#ffe04a'), 0, 0, 0.5, f).scale.set(0.55, 0.6, 0.55);
    return f;
  });
  const onScreen = mesh(cone, flat('#ff8a1f'), 0, 0.14, 0, screen), onHead = mesh(cone, flat('#ff4a1a'), 0, 0.31, 0.03, boss.userData.head);
  mesh(cone, flat('#ffe04a'), 0, 0, 0.45, onHead).scale.set(0.6, 0.65, 0.6);
  const sparks = swarm(job, 14, ['#ffd23f', '#ff7a2a']), papers = swarm(job, 6, ['#ffffff'], bit), drops = swarm(job, 6, ['#aee6ff']), steam = swarm(job, 5, ['#e9ecf5']);

  // Untertitel und Titel hängen vor der Kamera
  const text = board(1024, 128, (c, W, H, line) => { if (!line) return; c.fillStyle = 'rgba(0,0,0,.72)'; c.beginPath(); c.roundRect(0, 0, W, H, 30); c.fill(); c.fillStyle = '#fff'; c.font = font(46, 700); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(line, W / 2, H / 2, W - 50); });
  const title = board(1024, 128, (c, W, H, name) => { c.fillStyle = '#ffd23f'; c.font = font(84, 900); c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeStyle = '#1b1608'; c.lineWidth = 14; c.lineJoin = 'round'; c.strokeText(name, W / 2, H / 2, W - 40); c.fillText(name, W / 2, H / 2, W - 40); });
  const overlay = (b, y, w) => { const m = mesh(new THREE.PlaneGeometry(w, w / 8), new THREE.MeshBasicMaterial({ map: b.tex, transparent: true, depthTest: false }), 0, y, -1, eye); m.renderOrder = 9; return m; };
  const caption = overlay(text, -0.215, 0.86); overlay(title, 0.215, 0.7);

  const act = [
    (t, dt) => {
      const u = eater.userData, ad = t < 4.4, end = t >= 8.6, meow = ramp(t, 9.6, 10);
      burst.rotation.z = t * 0.15 * calm;
      stand(eater, t); eater.position.set(0, 0, -0.25); eater.visible = !ad;
      table.visible = !ad;
      // Dose: fällt ins Bild, staucht sich beim Aufsetzen und dreht sich
      const fall = ramp(t, 0.2, 0.75), squash = Math.sin(ramp(t, 0.75, 1.3) * Math.PI * 3) * (1 - ramp(t, 0.75, 1.3)) * 0.25;
      if (ad) { can.scale.set(2.6 * (1 + squash), 2.6 * (1 - squash), 2.6 * (1 + squash)); can.position.set(0.25, 0.26 + (1 - fall * fall) * 2.4, 0.5); can.rotation.set(0, Math.sin(t * 2) * 0.6, 0); }
      else { can.scale.setScalar(1); can.position.set(end ? 0.55 : 0.34, 1, 0.55); can.rotation.set(0, 0, 0); }
      // Löffeln: ausholen, in den Mund, genüsslich kauen
      const c = (t - 4.4) % 1.4, up = ramp(c, 0.25, 0.6) - ramp(c, 1.1, 1.4), wind = Math.sin(ramp(c, 0, 0.25) * Math.PI), chew = !ad && !end && c > 0.6 && c < 1.15;
      spoon.visible = !end;
      if (!end) {
        reach(eater, 1, 0.32 - up * 0.27, 1.05 - wind * 0.09 + up * 0.36, 0.55 - up * 0.2, { shape: 'grip' });
        reach(eater, 0, -0.3, 1.0, 0.45);
        u.head.rotation.set(chew ? Math.sin(t * 22) * 0.06 : up * 0.15, 0, chew ? Math.sin(t * 11) * 0.12 : 0);
        u.waist.rotation.x = up * 0.12;
        u.mouth.scale.y = up > 0.3 && !chew ? 1 : chew ? 0.25 + Math.abs(Math.sin(t * 14)) * 0.45 : 0.22;
      } else {
        const lick = Math.sin(t * 9) * meow;
        reach(eater, 1, 0.3 - meow * 0.2, 1.3 + meow * (0.12 + lick * 0.05), 0.42 - meow * 0.1, { shape: meow ? 'relaxed' : 'thumb' });
        reach(eater, 0, -0.24, 1.0 + meow * 0.2, 0.4);
        u.head.rotation.set(meow * 0.1 + lick * 0.1, 0, meow * 0.22);
        u.mouth.scale.y = meow && lick > 0 ? 0.9 : 0.22;
      }
      u.mood = 1; settle(eater, dt, 'eat', true); life(eater, t, dt);
      ears.forEach((e) => { e.visible = meow > 0; e.scale.set(0.09, Math.max(0.01, pop(meow) * 0.19), 0.06); });
      whisk.forEach((w) => { w.visible = meow > 0; });
      // Die Katze staunt, starrt und geht empört
      const go = ramp(t, 10.2, 12);
      kitty.position.set(ad ? -0.6 : -0.55 - go * 1.1, ad ? 0 : 0.9 + Math.abs(Math.sin(t * 9)) * 0.06 * (go > 0 && go < 1), ad ? 0.6 : 0.5);
      kitty.rotation.y = ad ? 0.5 : go ? -1.6 : 0.6;
      kHead.rotation.set(ad ? Math.sin(t * 3) * 0.1 : 0, ad ? ramp(t, 1, 1.5) * 0.45 : end ? -0.5 * ramp(t, 9.8, 10.1) : 0.2, ad ? Math.sin(t * 1.8) * 0.15 : 0);
      kEyes.forEach((e) => { e.scale.y = t % 2.9 < 0.12 ? 0.004 : end ? 0.046 : 0.032; });
      tail.rotation.z = -0.35 + Math.sin(t * 4) * 0.3;
      spray(glint, t, 0.9, ad && t > 0.8, (m, k, i, r) => { const w = i * 2.4; m.position.set(0.25 + Math.cos(w) * (0.5 + r * 0.3), 0.55 + Math.sin(w) * (0.4 + r * 0.2), 0.7); m.scale.setScalar(Math.sin(k * Math.PI) * 0.035); });
      spray(confetti, t, 0.45, t > 8.6, (m, k, i, r) => { m.position.set((r - 0.5) * 3 + Math.sin(t * 3 + i) * 0.1, 2.5 - k * 2.4, 0.2 + (i % 5) * 0.14); m.rotation.set(t * 5 + i, t * 3, i); m.scale.setScalar(0.028); });
      if (ad) cam([0, 1.2, 4.6], [0, 0.45, 0], [0.1, 0.95, 3.5], [0, 0.35, 0.3], ramp(t, 0, 4.4));
      else if (t < 6.6) cam([1, 1.6, 4.1], [0, 1.25, 0], [0.4, 1.55, 3.7], [0, 1.3, 0], ramp(t, 4.4, 6.6));
      else if (!end) cam([-0.3, 1.55, 2.5], [0, 1.43, 0], [0.2, 1.5, 2.1], [0, 1.45, 0], ramp(t, 6.6, 8.6));
      else cam([0, 1.55, 2.6], [0, 1.45, 0], [0, 1.5, 4.3], [-0.15, 1.2, 0], ramp(t, 9.8, 11.2));
    },
    (t, dt) => {
      const u = pupil.userData, g = star.userData, back = t >= 4.4 && t < 8.6, lie = t >= 8.6;
      const flip = ramp(t, 7.2, 8.2), down = ramp(t, 9, 9.45), goatDown = ramp(t, 9.7, 10.1), tip = ramp(t, 10.6, 11.2);
      beams.rotation.z = (back ? -t : t) * 0.2 * calm;
      // Ziege: in die Knie, strecken, landen
      const beat = (t * 1.5) % 1, hop = lie ? 0 : Math.sin(Math.max(0, beat - 0.2) / 0.8 * Math.PI), duck = beat < 0.2 && !lie ? Math.sin(beat / 0.2 * Math.PI) : 0;
      stand(pupil, t, back ? 1.6 : 0);
      const retro = ramp(t, 4.4, 7.2);
      star.position.set(back ? -0.45 - retro * 0.45 : -0.7, hop * (back ? 0.15 : 0.4) + Math.sin(flip * Math.PI) * 0.8, back ? 0.6 - retro * 0.5 : 0.3);
      star.rotation.set(-flip * Math.PI * 2, back ? 1 : 0.6, goatDown * Math.PI / 2, 'YXZ');
      if (flip > 0 && flip < 1) { star.position.y += 0.6 * Math.sin(flip * Math.PI); }
      star.scale.set(1 + duck * 0.12, 1 - duck * 0.2 + hop * 0.08, 1 + duck * 0.12);
      if (goatDown) { star.position.set(-0.7 + goatDown * 0.55, goatDown * 0.22, 0.3 - goatDown * 0.7); }
      g.legs.forEach((l, i) => { l.rotation.x = lie ? (i < 2 ? -0.9 : 0.9) * goatDown + Math.sin(t * 18 + i) * 0.15 * ramp(t, 11, 11.2) : back ? Math.sin(t * 10 + (i % 3 ? Math.PI : 0)) * 0.5 : (i < 2 ? -1 : 1) * hop * 0.8; g.knees[i].rotation.x = duck * 0.6; });
      g.head.rotation.set(lie ? 0 : -hop * 0.3 + duck * 0.4, back ? Math.sin(t * 5) * 0.3 : 0, 0);
      g.jaw.rotation.x = 0.1 + Math.max(0, Math.sin(t * 8)) * 0.3; g.tail.rotation.z = Math.sin(t * 14) * 0.5;
      // Der Superfan kommt immer einen halben Schlag zu spät
      const lb = (t * 1.5 + 0.55) % 1, jump = Math.sin(Math.max(0, lb - 0.25) / 0.75 * Math.PI), open = 0.5 - Math.cos(t * Math.PI * 3 + 2) / 2;
      pupil.position.set(0.75 + (back ? ramp(t, 4.4, 8.6) * 0.35 : 0), 0, back ? 0.4 - ramp(t, 4.4, 8.6) * 0.6 : 0);
      if (!back && !lie) {
        pupil.position.y = jump * 0.22; pupil.scale.set(1, 0.93 + jump * 0.1, 1);
        u.legs.forEach((l, i) => { l.rotation.z = (i ? 1 : -1) * open * 0.35; });
        for (const i of [0, 1]) reach(pupil, i, (i ? 1 : -1) * (0.62 - open * 0.3), 1.0 + open * 0.95, 0.15, { shape: 'open', out: 1.5 });
      } else if (back) {
        u.waist.rotation.x = -0.25; pupil.rotation.y = -0.35;
        for (const i of [0, 1]) reach(pupil, i, (i ? 1 : -1) * (0.5 + Math.sin(t * 11 + i * 3) * 0.1), 1.45 + Math.sin(t * 9 + i * Math.PI) * 0.4, 0.2 + Math.cos(t * 9 + i * Math.PI) * 0.25, { shape: 'open', out: 1.4 });
      } else {
        pupil.rotation.x = -down * down * Math.PI / 2; pupil.position.y = down * 0.2 + Math.sin(ramp(t, 9.45, 9.8) * Math.PI) * 0.1; pupil.position.z = 0.3;
        for (const i of [0, 1]) reach(pupil, i, (i ? 1 : -1) * 0.6, 1.3 + down * 0.3, 0.1, { shape: 'open', out: 1.5 });
        u.legs.forEach((l, i) => { l.rotation.z = (i ? 1 : -1) * down * 0.3; });
      }
      u.head.rotation.x = lie ? 0.35 * down : back ? 0.15 : jump * -0.2;
      u.mood = -1; u.mouth.scale.y = 0.5 + Math.abs(Math.sin(t * 6)) * 0.4; u.sleepy = t > 11 ? 1 : 0;
      settle(pupil, dt, 'gym', true); life(pupil, t, dt);
      spray(sweat, t, 1.6, t > 1 && !lie, (m, k, i, r) => { const s = i % 2 ? 1 : -1; m.position.set(pupil.position.x + s * (0.18 + k * (0.2 + r * 0.25)), 1.7 + k * 0.3 - k * k * 0.8, pupil.position.z + 0.2); m.scale.set(0.018, 0.03 * (1 - k * 0.5), 0.018); });
      const puff = ramp(t, 9.45, 10.4);
      spray(dust, t, 0, puff > 0 && puff < 1, (m, k, i, r) => { const w = i / 16 * Math.PI * 2; m.position.set(0.75 + Math.cos(w) * puff * (0.6 + r * 0.6), 0.1 + r * puff * 0.4, -0.6 + Math.sin(w) * puff * 0.8); m.scale.setScalar(0.11 * (1 - puff)); });
      stars.forEach((s, i) => { s.visible = t > 10; const w = t * 4 + i * Math.PI / 3; s.position.set(0.75 + Math.cos(w) * 0.3, 0.6 + Math.sin(w * 2) * 0.05, -1.3 + Math.sin(w) * 0.2); s.scale.setScalar(0.04); });
      if (t < 4.4) cam([-0.5, 1.2, 5.4], [0, 1, 0], [0.4, 1.35, 4.8], [0, 1.05, 0], ramp(t, 0, 4.4));
      else if (t < 7.1) cam([2.2, 1.5, 4.4], [0, 0.95, 0], [1.2, 1.3, 4.6], [-0.1, 0.95, 0], ramp(t, 4.4, 7.1), -0.08);
      else if (!lie) cam([-0.5, 0.55, 5], [-0.15, 1.05, 0], [-0.6, 0.55, 5.4], [-0.2, 1.15, 0], ramp(t, 7.1, 8.6));
      else cam([0, 2.3, 4.9], [0, 0.9 - down * 0.65, -0.3], [0.1, 0.45, 5.2], [0, 0.3, -0.3], tip, tip * tip * 0.5 + Math.sin(ramp(t, 11.2, 11.6) * Math.PI) * 0.07);
    },
    (t, dt) => {
      const u = boss.userData, warm = t >= 4.4 && t < 8.6, beg = t >= 8.6, heat = 0.25 + ramp(t, 3.6, 6) * 0.75 + ramp(t, 8.6, 11) * 0.3;
      stand(boss, t); boss.position.set(beg ? 0 : -0.55, 0, 0.6);
      cup.visible = warm; plea.visible = beg; poster.visible = !beg; onHead.visible = t > 10.4;
      if (t < 4.4) { // winken und auf das Plakat zeigen
        const wave = Math.sin(t * 8), show = ramp(t, 2.2, 2.6);
        reach(boss, 1, 0.45 + wave * 0.08 * (1 - show) + show * 0.2, 1.72 - show * 0.15, 0.2 - show * 0.25, { shape: show ? 'point' : 'open', out: 1.5, fingers: [wave * 0.4 * (1 - show) + show, 1 - show * 0.6, 0], palm: [0, 0, 1] });
        reach(boss, 0, -0.2, 1.05, 0.3);
        u.head.rotation.z = Math.sin(t * 4) * 0.08;
      } else if (warm) { // gemütlich Kaffee trinken, während alles brennt
        const sip = ramp(t, 6.2, 6.7) - ramp(t, 7.6, 8);
        reach(boss, 0, -0.22 + sip * 0.14, 1.12 + sip * 0.3, 0.4 - sip * 0.08, { shape: 'grip' });
        reach(boss, 1, 0.45, 1.35 + Math.sin(t * 3) * 0.08, 0.3, { shape: 'open', out: 1.3 });
        u.head.rotation.set(-sip * 0.2, Math.sin(t * 1.6) * 0.15 * (1 - sip), 0);
      } else { // auf die Knie, Hände gefaltet, zitternd
        const kneel = ramp(t, 8.8, 9.3), shake = Math.sin(t * 31) * 0.012 * calm, pump = Math.sin(t * 7);
        u.rig.position.set(shake, -0.34 * kneel, 0); u.knees.forEach((k) => { k.rotation.x = 1.55 * kneel; }); u.feet.forEach((f) => { f.rotation.x = 0; });
        for (const i of [0, 1]) reach(boss, i, (i ? 1 : -1) * 0.04, 1.32 + pump * 0.08, 0.42 + pump * 0.05, { shape: 'flat', fingers: [0, 1, 0.3], palm: [i ? -1 : 1, 0, 0] });
        u.head.rotation.set(-0.12, 0, Math.sin(t * 5) * 0.14);
      }
      u.mood = beg ? -0.5 : 1; u.mouth.scale.y = 0.25 + Math.abs(Math.sin(t * 9)) * (beg ? 0.9 : 0.5); settle(boss, dt, 'job', true); life(boss, t, dt);
      // Der letzte Mitarbeiter rennt mit rudernden Armen hin und her
      const way = (t * 1.9 + 1) % 8, dir = way < 4 ? 1 : -1;
      stand(runner, t, 3); runner.position.set(way < 4 ? way * 1.3 - 2.6 : 2.6 - (way - 4) * 1.3, Math.abs(Math.sin(t * 9.6)) * 0.1, -0.8); runner.rotation.y = dir * Math.PI / 2; u.sleepy = 0;
      for (const i of [0, 1]) reach(runner, i, (i ? 1 : -1) * (0.35 + Math.sin(t * 13 + i) * 0.1), 1.75 + Math.sin(t * 14 + i * 2) * 0.12, 0.1 + Math.cos(t * 12 + i * 3) * 0.2, { shape: 'open', out: 1.6 });
      runner.userData.waist.rotation.x = 0.22; runner.userData.mouth.scale.y = 0.9; runner.userData.mood = -1; settle(runner, dt, 'run', true); life(runner, t, dt);
      flames.forEach((f, i) => { const k = heat * (1 + Math.sin(t * 11 + i * 1.7) * 0.25); f.scale.set(0.24 * (0.7 + heat * 0.4), 0.95 * k * (beg && Math.abs(f.position.x) < 0.8 ? 0.45 : 1), 0.2) /* hinter dem Chef bleibt Platz für die Flamme auf seinem Kopf */; f.rotation.z = Math.sin(t * 7 + i * 2.3) * 0.14; });
      onScreen.visible = t > 4.4; onScreen.scale.set(0.12, 0.3 + Math.sin(t * 13) * 0.08, 0.1);
      onHead.scale.set(0.11, pop(ramp(t, 10.4, 10.8)) * 0.34 + Math.sin(t * 17) * 0.05, 0.1); onHead.rotation.z = Math.sin(t * 13) * 0.15;
      poster.position.set(0.65, 1.82, -1.2); poster.rotation.z = -0.06 - pop(ramp(t, 7.4, 7.9)) * 0.3; poster.scale.setScalar(Math.max(0.01, pop(ramp(t, 0.3, 0.9))));
      plea.position.set(0.62, 1.25 + Math.sin(t * 9) * 0.04, 0.7); plea.rotation.z = Math.sin(t * 6) * 0.1; plea.scale.setScalar(Math.max(0.01, pop(ramp(t, 9.5, 9.9))));
      spray(sparks, t, 0.7, t > 2, (m, k, i, r) => { m.position.set((r - 0.5) * 4.4 + Math.sin(k * 9 + i) * 0.12, 0.3 + k * 2.2, -1.2 + (i % 4) * 0.2); m.scale.setScalar(0.022 * (1 - k) * heat); });
      spray(papers, t, 0.35, t > 4.4, (m, k, i, r) => { m.position.set((r - 0.5) * 3.6 + Math.sin(t * 2 + i) * 0.2, 2.4 - k * 2.2, -0.6); m.rotation.set(t * 3 + i, t * 2, i); m.scale.setScalar(0.07); });
      spray(drops, t, 1.4, beg, (m, k, i) => { const s = i % 2 ? 1 : -1; m.position.set(s * (0.2 + k * 0.3), 1.35 + k * 0.25 - k * k * 0.7, 0.8); m.scale.set(0.016, 0.028, 0.016); });
      spray(steam, t, 0.8, warm, (m, k) => { m.position.set(boss.position.x - 0.22 + Math.sin(k * 7) * 0.04, 1.22 + k * 0.4, 1); m.scale.setScalar(0.012 + k * 0.022); });
      if (t < 4.4) cam([0.4, 1.5, 5], [0.1, 1.3, 0], [-0.1, 1.5, 4.1], [-0.1, 1.35, 0], ramp(t, 0, 4.4));
      else if (warm) cam([-1.5, 1.5, 4.6], [-0.2, 1.15, 0], [0.9, 1.7, 5], [0, 1.15, 0], ramp(t, 4.4, 8.6));
      else cam([0, 1.7, 3.8], [0.1, 1.1, 0], [0.1 + Math.sin(t * 23) * 0.012 * calm, 1.6, 3.3], [0.12, 1.36, 0.4], ramp(t, 8.8, 11.4), Math.sin(t * 2.5) * 0.05);
    },
  ];
  const sets = [cat, gym, job];

  return {
    target,
    render(renderer, stage, dt) {
      const t = stage.phase === 'run' ? Math.max(0, (RUN - stage.left) / 1000) : RUN / 1000, film = CLIPS[stage.clip];
      sets.forEach((g, i) => { g.visible = i === stage.clip; });
      act[stage.clip](t, dt);
      const line = film.lines.findLast((l) => t >= l.at)?.text ?? '';
      text.update(line, line); caption.visible = !!line; title.update(film.title, film.title);
      renderer.setRenderTarget(target); renderer.render(scene, eye); renderer.setRenderTarget(null);
    },
  };
}
