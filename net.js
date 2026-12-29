// Dünne Schicht um PeerJS. Der Host ist das Zentrum, alle anderen verbinden sich mit ihm.
const PREFIX = 'sendepause-';
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const TIMEOUT = 10_000; // so lange ohne Lebenszeichen, dann gilt jemand als weg

// Nur für Tests: ?broker=localhost:9000 nutzt einen eigenen Vermittlungsserver
const broker = new URLSearchParams(location.search).get('broker')?.split(':');
const options = broker ? { host: broker[0], port: +broker[1], path: '/' } : {};

export function createRoom({ onReady, onMessage, onLeave, onError }) {
  const code = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  const peer = new Peer(PREFIX + code, options);
  const conns = new Map();
  const disconnect = (id) => {
    const c = conns.get(id);
    if (!c) return;
    conns.delete(id);
    c.conn.close();
    onLeave(id);
  };
  let opened = false;
  peer.on('open', () => { if (!opened) { opened = true; onReady(code); } });
  // Vermittler weg: laufende Verbindungen bleiben, für neue Gäste wieder anmelden
  peer.on('disconnected', () => { if (opened) setTimeout(() => !peer.destroyed && peer.reconnect(), 2000); });
  peer.on('error', (e) => onError(e.type));
  peer.on('connection', (conn) => {
    const id = conn.connectionId;
    conn.on('open', () => conns.set(id, { conn, lastSeen: Date.now() }));
    conn.on('data', (m) => {
      const c = conns.get(id);
      if (!c) return;
      c.lastSeen = Date.now();
      if (m?.t !== 'ping') onMessage(id, m);
    });
    conn.on('close', () => disconnect(id));
    conn.on('error', () => disconnect(id));
  });
  // Lebenszeichen, damit Gäste merken, wenn der Host verschwindet
  setInterval(() => { for (const { conn } of conns.values()) if (conn.open) conn.send({ t: 'ping' }); }, 2000);
  addEventListener('pagehide', () => peer.destroy());
  return {
    send: (id, m) => { const c = conns.get(id)?.conn; if (c?.open) c.send(m); },
    dropStale: () => { for (const [id, c] of conns) if (Date.now() - c.lastSeen > TIMEOUT) disconnect(id); },
  };
}

export function joinRoom(code, { onReady, onMessage, onLeave, onError }) {
  const peer = new Peer(options);
  let conn, ping, deadline, lastSeen, done = false;
  const finish = (notify) => {
    if (done) return;
    done = true;
    clearTimeout(deadline);
    clearInterval(ping);
    peer.destroy();
    notify();
  };
  deadline = setTimeout(() => finish(() => onError('no-connection')), 20_000);
  peer.on('open', () => {
    if (conn) return;
    conn = peer.connect(PREFIX + code, { reliable: true });
    conn.on('open', () => {
      clearTimeout(deadline);
      lastSeen = Date.now();
      ping = setInterval(() => {
        if (Date.now() - lastSeen > TIMEOUT) return finish(onLeave);
        if (conn.open) conn.send({ t: 'ping' });
      }, 2000);
      onReady();
    });
    conn.on('data', (m) => { lastSeen = Date.now(); if (m.t !== 'ping') onMessage(m); });
    conn.on('close', () => finish(onLeave));
  });
  // Steht die Verbindung zum Host, ist ein Ausfall des Vermittlers egal
  peer.on('error', (e) => { if (!conn?.open) finish(() => onError(e.type)); });
  addEventListener('pagehide', () => peer.destroy());
  return { send: (m) => { if (conn?.open) conn.send(m); } };
}
