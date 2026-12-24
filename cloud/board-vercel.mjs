// Shared message board for the online server, stored in the project's private Vercel Blob store.
// One small private blob per message (no overwrites, so reads are never stale); oldest are pruned.

const PREFIX = "board/";
const KEEP = 200; // messages kept; older ones are deleted

export function vercelBoard(env) {
  if (!env.BLOB_READ_WRITE_TOKEN) return null; // no Blob store connected: board tools stay hidden
  const read = new Map(); // messages never change, so each is downloaded once per running instance
  const blob = import("@vercel/blob"); // loaded only when a store is connected
  async function all() {
    const { blobs } = await (await blob).list({ prefix: PREFIX, limit: 1000 });
    return blobs.sort((a, b) => (a.pathname < b.pathname ? -1 : 1));
  }
  return {
    async post(msg) {
      const stamp = new Date(msg.at).toISOString().replace(/[:.]/g, "-");
      await (await blob).put(`${PREFIX}${stamp}-${msg.from}.json`, JSON.stringify(msg), {
        access: "private", contentType: "application/json", addRandomSuffix: true,
      });
      const blobs = await all();
      if (blobs.length > KEEP) await (await blob).del(blobs.slice(0, blobs.length - KEEP).map((b) => b.url));
    },
    async read(limit) {
      const last = (await all()).slice(-limit);
      const msgs = await Promise.all(last.map(async (b) => {
        if (read.has(b.pathname)) return read.get(b.pathname);
        const r = await (await blob).get(b.pathname, { access: "private" });
        const msg = JSON.parse(await new Response(r.stream).text());
        read.set(b.pathname, msg);
        return msg;
      }));
      if (read.size > KEEP) read.clear();
      return msgs;
    },
  };
}
