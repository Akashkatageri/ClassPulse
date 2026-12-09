import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { io } from 'socket.io-client';
import { makeServer } from '../server/index.js';
import { allowsOrigin } from '../server/realtime.js';

test('same-host origin validation allows a configured tunnel and blocks unrelated sites', () => {
  assert.equal(allowsOrigin('https://class.example', 'class.example'), true);
  assert.equal(allowsOrigin('https://tunnel.example', 'internal', 'https://tunnel.example'), true);
  assert.equal(allowsOrigin('https://other.example', 'class.example'), false);
  assert.equal(allowsOrigin('null', 'class.example'), false);
});

test('real socket clients create, join, vote, enforce permissions and issue a checkpoint', async t => {
  const server = makeServer();
  server.http.listen(0, '127.0.0.1');
  await once(server.http, 'listening');
  const url = 'http://127.0.0.1:' + server.http.address().port;
  const clients = [];
  t.after(async () => {
    for (const client of clients) client.disconnect();
    await server.close();
  });

  /**
   * Connect independent clients over WebSocket to exercise the transport and access controls.
   * Use a short acknowledgement deadline so an event-contract regression fails promptly.
   */
  async function connect() {
    const client = io(url, { transports: ['websocket'], autoConnect: false, reconnection: false });
    clients.push(client);
    const connected = new Promise((resolve, reject) => {
      client.once('connect', resolve);
      client.once('connect_error', reject);
    });
    client.connect();
    await connected;
    return (event, data) => client.timeout(1_000).emitWithAck(event, data);
  }

  const host = await connect();
  const student = await connect();
  const pocket = await connect();
  const created = await host('host:create_room', { topic: 'Pointer arithmetic', mode: 'live' });
  assert.equal(created.ok, true);
  const { roomCode, pass } = created;
  const sessionId = randomUUID();
  const joined = await student('student:join', { roomCode, sessionId });
  assert.equal(joined.topic, 'Pointer arithmetic');
  assert.equal('clusters' in joined, false);
  assert.equal('pass' in joined, false);
  assert.equal((await student('host:mark_addressed', { roomCode })).ok, false);
  assert.equal((await pocket('host:join_pocket', { roomCode, pass: 'invalid' })).ok, false);
  assert.equal((await pocket('host:join_pocket', { roomCode, pass })).ok, true);

  const { pulse } = await pocket('host:start_pulse', { roomCode });
  const vote = { roomCode, sessionId, pulseId: pulse.id, status: 'following', tag: 'Crystal clear' };
  assert.equal((await student('student:pulse_vote', { ...vote, sessionId: randomUUID() })).ok, false);
  assert.equal((await student('student:pulse_vote', vote)).ok, true);
  assert.equal((await student('student:pulse_vote', vote)).ok, false);
  assert.equal((await host('host:mark_addressed', { roomCode })).ok, true);
  assert.equal((await host('host:end_lecture', { roomCode })).summary.checkpoints, 1);
  const health = await fetch(url + '/api/health');
  assert.deepEqual(await health.json(), { ok: true });
});
