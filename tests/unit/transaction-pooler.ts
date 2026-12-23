import net from 'node:net';

/**
 * A small model of a pooler in transaction mode, for tests only. It is NOT Supavisor: it copies the one documented fault of
 * Supavisor before 2.10 (README of postgres.js, "Connection poolers"; https://github.com/supabase/supavisor/issues/1239):
 * the server connection is let go at the first ReadyForQuery, also when the client already sent more on it. The answers to
 * that are lost, so the client waits forever and the server connection stays "active" on ClientRead.
 * Protocol: https://www.postgresql.org/docs/current/protocol-message-formats.html
 */
export interface Backend {
  write(data: Buffer): void;
  ondata: (data: Buffer) => void;
}

const message = (type: string, body: Buffer) => {
  const head = Buffer.alloc(5);
  head.write(type);
  head.writeInt32BE(body.length + 4, 1);
  return Buffer.concat([head, body]);
};
const READY = message('Z', Buffer.from('I'));

/** Cuts a byte stream into protocol messages. */
function splitter() {
  let rest = Buffer.alloc(0);
  return (data: Buffer): Buffer[] => {
    rest = Buffer.concat([rest, data]);
    const out: Buffer[] = [];
    while (rest.length >= 5 && rest.length >= rest.readInt32BE(1) + 1) {
      const end = rest.readInt32BE(1) + 1;
      out.push(rest.subarray(0, end));
      rest = rest.subarray(end);
    }
    return out;
  };
}

export async function startPooler(connect: () => Promise<Backend>) {
  const idle: Backend[] = [];
  const sockets = new Set<net.Socket>();
  /** `lost`: answers that had no client any more. `silent`: from now on nothing is answered at all. */
  const stats = { lost: 0, clients: 0, silent: false };

  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    const messages = splitter();
    let started = false;
    let backend: Backend | null = null;
    /** What the server connection still has to answer: messages since the last Sync, and Syncs without ReadyForQuery. */
    let open = 0;
    let syncs = 0;
    let queue = Promise.resolve();

    const use = (b: Backend) => {
      const answers = splitter();
      backend = b;
      open = syncs = 0;
      b.ondata = (data) => {
        for (const m of answers(data)) {
          if (backend !== b) {
            stats.lost++;
            continue;
          }
          if (!stats.silent) socket.write(m);
          if (m[0] !== 0x5a) continue;
          syncs--;
          if (String.fromCharCode(m[5]!) !== 'I') continue; // in a transaction: keep the server connection
          backend = null; // the fault: also when `open` or `syncs` says there is more to come
          if (!open && !syncs) idle.push(b);
        }
      };
    };

    socket.on('data', (data: Buffer) => {
      if (!started) {
        const code = data.readInt32BE(4);
        if (code === 80877103) return void socket.write('N'); // SSLRequest
        if (code === 80877102) return void socket.end(); // CancelRequest
        started = true;
        stats.clients++;
        socket.write(Buffer.concat([message('R', Buffer.alloc(4)), message('K', Buffer.alloc(8, 1)), READY]));
        return;
      }
      queue = queue.then(async () => {
        if (!backend) use(idle.pop() ?? (await connect()));
        for (const m of messages(data)) {
          const type = String.fromCharCode(m[0]!);
          const ends = type === 'S' || type === 'Q';
          if (ends) syncs++;
          open = ends ? 0 : open + 1;
        }
        backend!.write(data);
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `postgres://test@127.0.0.1:${(server.address() as net.AddressInfo).port}/postgres`,
    stats,
    close: () => {
      for (const s of sockets) s.destroy();
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
