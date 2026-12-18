// Each MCP session has its own transport. The background worker alone owns
// Chrome's WebSocket and all workflow files. No HTTP endpoint or public bind.
import { createServer, createConnection } from 'node:net';
import { readFileSync, writeFileSync, unlinkSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes, createHmac } from 'node:crypto';
const proof = (key, challenge) => createHmac('sha256', key).update(challenge).digest('hex');
const nonce = () => randomBytes(32).toString('hex');
const endpoint = (home, port) => join(home, 'worker-' + port + '.json');

export async function serve(home, port, code, attach) {
  mkdirSync(home, { recursive: true, mode: 0o700 });
  const token = nonce(),
    file = endpoint(home, port);
  const service = createServer((socket) => {
    socket.on('error', () => socket.destroy());
    socket.setTimeout(4000, () => socket.destroy());
    const challenge = nonce();
    socket.write(challenge);
    socket.once('readable', function auth() {
      const data = socket.read(64);
      if (!data) {
        socket.once('readable', auth);
        return;
      }
      if (data.toString() !== proof(token, 'client' + challenge + code)) return socket.destroy();
      socket.setTimeout(0);
      socket.write(proof(token, 'worker' + challenge + code));
      socket.resume();
      attach(socket).catch(() => socket.destroy());
    });
  });
  await new Promise((ok, fail) => service.once('error', fail).listen(0, '127.0.0.1', ok));
  const tmp = file + '.' + process.pid;
  writeFileSync(tmp, JSON.stringify({ token, port: service.address().port }), { flag: 'wx', mode: 0o600 });
  renameSync(tmp, file);
  process.on('exit', () => {
    try {
      if (JSON.parse(readFileSync(file)).token === token) unlinkSync(file);
    } catch {}
  });
  return service;
}

export async function relay(home, port, code) {
  let info;
  try {
    info = JSON.parse(readFileSync(endpoint(home, port), 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return false;
    throw e;
  }
  return new Promise((ok, fail) => {
    const s = createConnection(info.port, '127.0.0.1');
    let challenge,
      ready = false;
    s.on('error', (e) => {
      if (!ready && e.code === 'ECONNREFUSED') ok(false);
      else fail(e);
    });
    s.setTimeout(4000, () => s.destroy(Error('Worker handshake timed out.')));
    s.on('close', () => {
      if (ready) process.exit(0);
      else fail(Error('Worker handshake failed.'));
    });
    s.on('readable', function auth() {
      const data = s.read(64);
      if (!data) return;
      if (!challenge) {
        challenge = data.toString();
        s.write(proof(info.token, 'client' + challenge + code));
        return;
      }
      if (data.toString() !== proof(info.token, 'worker' + challenge + code))
        return s.destroy(Error('Wrong worker.'));
      s.off('readable', auth);
      s.setTimeout(0);
      ready = true;
      s.pipe(process.stdout, { end: false });
      process.stdin.pipe(s);
      process.stdin.once('close', () => s.end());
      ok(true);
    });
  });
}
