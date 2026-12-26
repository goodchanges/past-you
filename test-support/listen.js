// Node's fetch refuses some ports (6665-6669 and others up to 10080), and Windows
// can hand those out for port 0. So the tests pick from a range with none of them.
export async function listen(server) {
  for (let tries = 0; tries < 50; tries += 1) {
    const port = 20_000 + Math.floor(Math.random() * 40_000);
    const ok = await new Promise((resolve) => {
      const failed = () => resolve(false);
      server.once('error', failed);
      server.listen(port, '127.0.0.1', () => { server.off('error', failed); resolve(true); });
    });
    if (ok) return `http://127.0.0.1:${port}`;
  }
  throw new Error('No free port found.');
}
