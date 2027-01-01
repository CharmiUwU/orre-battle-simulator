'use strict';
/* A stand-in for the launcher's room server, on this computer only, for tests with the launcher's own src/online.js: a
 * room for two players and spectators, sets of games, and players whose connection breaks down and who come back.
 *
 *   const server = await rooms();      server.url for a Session of the launcher
 *   server.room                        the room that was made last: { code, start, lines: [[side, line]], wins, over, … }
 *   server.cut(side)                   that player's connection breaks down, without a word
 *   server.close() */
const http = require('node:http'), crypto = require('node:crypto');

const CODES = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const code = () => Array.from({ length: 6 }, () => CODES[crypto.randomInt(CODES.length)]).join('');

/* One WebSocket: whole texts below 64 KB, which is all the launcher sends. */
class Socket {
  constructor(socket, hear, gone) {
    Object.assign(this, { socket, rest: Buffer.alloc(0), hear, open: true });
    socket.on('data', data => { this.rest = Buffer.concat([this.rest, data]); this.read(); });
    socket.on('error', () => {});
    socket.on('close', () => { this.open = false; gone(this.said || 1006); });
  }
  read() {
    for (;;) {
      const { rest } = this;
      if (rest.length < 2) return;
      const kind = rest[0] & 15, short = rest[1] & 127, head = short === 126 ? 4 : 2, size = short === 126 ? rest.length >= 4 ? rest.readUInt16BE(2) : Infinity : short;
      if (short === 127) { this.socket.destroy(); return; }
      if (rest.length < head + 4 + size) return;
      const mask = rest.subarray(head, head + 4), body = Buffer.from(rest.subarray(head + 4, head + 4 + size)).map((byte, i) => byte ^ mask[i & 3]);
      this.rest = rest.subarray(head + 4 + size);
      if (kind === 1) this.hear(body.toString());
      if (kind === 8) { this.said = size >= 2 ? Buffer.from(body).readUInt16BE(0) : 1005; this.close(this.said); return; }
    }
  }
  frame(kind, body) {
    if (this.socket.destroyed) return;
    const head = body.length < 126 ? Buffer.from([128 | kind, body.length]) : Buffer.from([128 | kind, 126, body.length >> 8, body.length & 255]);
    this.socket.write(Buffer.concat([head, body]));
  }
  send(message) { this.frame(1, Buffer.from(typeof message === 'string' ? message : JSON.stringify(message))); }
  close(why = 1000) { this.frame(8, Buffer.from([why >> 8, why & 255])); this.socket.end(); }
}

/* hold: ms a room waits for a player whose connection broke down. tellsCode: a battle's start says the room's code. */
async function rooms({ hold = 45000, tellsCode = false } = {}) {
  const all = new Map(), api = { room: null, sockets: new Set() };

  function start(room) {
    const [host, guest] = room.hellos, seed = crypto.randomInt(2 ** 31);
    room.results = [null, null];
    room.lines = [];
    room.start = { game: room.game, seed, rules: host.rules, bestOf: host.bestOf, wins: room.wins.slice(), gamePicks: Boolean(host.gamePicks), ...(tellsCode ? { code: room.code } : {}),
      players: [host, guest].map(({ name, party, members, variants, sizes, look }) => ({ name, party, members, variants, sizes, look })) };
    room.places.forEach((place, side) => place.socket.send({ type: 'start', side, key: place.key, ...room.start }));
    for (const socket of room.watchers) socket.send({ type: 'start', ...room.start });
  }
  function end(room, message) {
    if (room.over) return;
    room.over = true;
    for (const place of room.places) if (message) place.socket.send(message);
    for (const socket of room.watchers) { if (message) socket.send(message); socket.send({ type: 'over' }); }
  }
  function left(room, side) {
    if (room.over) return;
    room.over = true;
    room.places[1 - side].socket.send({ type: 'left' });
    for (const socket of room.watchers) socket.send({ type: 'left', side });
  }
  function result(room, side, winner) {
    room.results[side] = Number.isInteger(winner) ? winner : -1;
    if (room.results[1 - side] === null) { room.places[1 - side].socket.send({ type: 'finished' }); return; }
    const [one, other] = room.results;
    if (one === other && one >= 0) room.wins[one]++;
    if (room.hellos[0].bestOf === 1) end(room);
    else if (Math.max(...room.wins) > room.hellos[0].bestOf / 2) end(room, { type: 'set', wins: room.wins });
    else { room.game++; start(room); }
  }
  function said(room, side, text) {
    if (text === 'ping') { room.places[side].socket.send('pong'); return; }
    const message = JSON.parse(text), other = (room.places[1 - side] || {}).socket;   // (a waiting host's launcher says `status` every half minute)
    if (message.type === 'result') result(room, side, message.winner);
    if (message.type !== 'game' || !other) return;
    other.send(text);
    const { seen } = room.places[side];
    if (message.game !== room.game || Number.isInteger(message.resume) || message.seq <= (seen[room.game] || 0)) return;   // (sent again after a break)
    seen[room.game] = message.seq;
    room.lines.push([side, message.line]);
    for (const socket of room.watchers) socket.send({ ...message, side });
  }
  function gone(room, side, why) {
    const place = room.places[side];
    if (room.over || !room.start) { if (!room.start) all.delete(room.code); return; }
    if (why !== 1006) { left(room, side); return; }
    room.places[1 - side].socket.send({ type: 'peer-lost' });
    for (const socket of room.watchers) socket.send({ type: 'peer-lost', side });
    place.wait = setTimeout(() => left(room, side), hold);
  }
  function back(room, side) {
    clearTimeout(room.places[side].wait);
    room.places[side].socket.send({ type: 'resumed' });
    room.places[1 - side].socket.send({ type: 'peer-back' });
    for (const socket of room.watchers) socket.send({ type: 'peer-back', side });
  }

  const server = http.createServer((request, response) => {
    const found = /^\/v1\/rooms\/(\w+)$/.exec(request.url), room = found && all.get(found[1]);
    response.writeHead(room ? 200 : 404, { 'content-type': 'application/json' });
    response.end(JSON.stringify(room ? { code: room.code, name: room.hellos[0].name, status: room.start ? 'battling' : 'waiting', rules: room.hellos[0].rules, bestOf: room.hellos[0].bestOf, build: room.hellos[0].build } : { error: 'No room.' }));
  });
  server.on('upgrade', (request, socket) => {
    const url = new URL(request.url, 'http://127.0.0.1'), [, , , name, way] = url.pathname.split('/'), key = url.searchParams.get('key');
    let room = all.get(name === 'new' ? url.searchParams.get('code') : name), side = name === 'new' ? 0 : way === 'join' ? 1 : 2;
    if (key && room && side < 2 && Date.now() < room.places[side].away) { socket.destroy(); return; }
    const accept = crypto.createHash('sha1').update(request.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    socket.setNoDelay(true);
    api.sockets.add(socket);
    const ws = new Socket(socket, text => (side < 2 && room && room.places[side] && room.places[side].socket === ws ? said(room, side, text) : text === 'ping' ? ws.send('pong') : hello(JSON.parse(text))),
      why => { if (room && side < 2 && room.places[side] && room.places[side].socket === ws) gone(room, side, why); if (room) room.watchers.delete(ws); });
    if (key) {
      if (!room || room.over || room.places[side].key !== key) { ws.close(4404); return; }
      room.places[side].socket = ws;
      back(room, side);
    }
    function hello(message) {
      if (message.type !== 'hello') return;
      if (side === 0) {
        const id = code();
        room = api.room = { code: id, hellos: [message], places: [{ socket: ws, key: crypto.randomUUID(), seen: {} }], watchers: new Set(), game: 1, wins: [0, 0], lines: [], start: null, over: false };
        all.set(id, room);
        ws.send({ type: 'room', code: id, key: room.places[0].key });
      } else if (!room || room.over) ws.close(4404);
      else if (side === 2) {
        room.watchers.add(ws);
        ws.send({ type: 'watching', name: room.hellos[0].name, rules: room.hellos[0].rules, bestOf: room.hellos[0].bestOf, status: room.start ? 'battling' : 'waiting' });
        if (room.start) ws.send({ type: 'start', ...room.start });
        const seq = [0, 0];
        for (const [from, line] of room.lines) ws.send({ type: 'game', game: room.game, seq: ++seq[from], line, side: from });
      } else {
        const [host] = room.hellos, refused = room.start ? 'full' : host.build !== message.build ? 'version' : host.protocol !== message.protocol ? 'launcher' : null;
        if (refused) { ws.send({ type: 'refused', reason: refused }); ws.close(4409); return; }
        room.hellos[1] = message;
        room.places[1] = { socket: ws, key: crypto.randomUUID(), seen: {} };
        start(room);
      }
    }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  api.url = 'http://127.0.0.1:' + server.address().port;
  // a player's connection breaks, and nothing of theirs comes through for `away` ms
  api.cut = (side, away = 0) => { const place = api.room.places[side], { socket } = place.socket; place.away = Date.now() + away; api.sockets.delete(socket); socket.destroy(); };
  api.close = () => { for (const room of all.values()) for (const place of room.places) clearTimeout(place.wait); for (const socket of api.sockets) socket.destroy(); server.close(); };
  return api;
}

module.exports = { rooms };
