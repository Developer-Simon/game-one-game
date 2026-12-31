// Thin layer over PeerJS. The host is the hub; everyone else connects to it.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const TIMEOUT = 10_000; // silence for this long means the peer is gone

// Tests only: ?broker=localhost:9000 uses a custom broker server
const broker = new URLSearchParams(location.search).get('broker')?.split(':');
const options = broker ? { host: broker[0], port: +broker[1], path: '/' } : {};

export function createRoom(prefix, { onReady, onMessage, onLeave, onError }) {
  const code = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  const peer = new Peer(prefix + code, options);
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
  // Broker gone: open connections stay, reconnect so new guests can find us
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
  // Heartbeat so guests notice when the host disappears
  setInterval(() => { for (const { conn } of conns.values()) if (conn.open) conn.send({ t: 'ping' }); }, 2000);
  addEventListener('pagehide', () => peer.destroy());
  return {
    send: (id, m) => { const c = conns.get(id)?.conn; if (c?.open) c.send(m); },
    dropStale: () => { for (const [id, c] of conns) if (Date.now() - c.lastSeen > TIMEOUT) disconnect(id); },
  };
}

export function joinRoom(prefix, code, { onReady, onMessage, onLeave, onError }) {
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
    conn = peer.connect(prefix + code, { reliable: true });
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
  // Once connected to the host, a broker failure does not matter
  peer.on('error', (e) => { if (!conn?.open) finish(() => onError(e.type)); });
  addEventListener('pagehide', () => peer.destroy());
  return { send: (m) => { if (conn?.open) conn.send(m); } };
}
