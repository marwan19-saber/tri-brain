// Shared message board and usage counts for the online server, stored in the project's private Vercel Blob store.
// One small private blob per message; oldest are pruned.
// The free Vercel plan allows 2,000 writes and listings a month and then closes the store for 30 days, so reading goes
// through Vercel's Runtime Cache (1,000,000 free reads a month): the store is listed only after a new message, or hourly.

const PREFIX = "board/";
const KEEP = 200; // messages kept; older ones are deleted
const LAST = 50; // messages a reader can ask for
const HOUR = 3600;

const readJson = async (r) => JSON.parse(await new Response(r.stream).text());

export function vercelBoard(env, usage, { blob = library(env), cache = runtimeCache(env) } = {}) {
  if (!env.BLOB_READ_WRITE_TOKEN) return null; // no Blob store connected: board tools stay hidden
  const read = new Map(); // messages never change, so each is downloaded once per running instance
  async function all() {
    usage.count("storage", "write", true, 0); // Vercel bills a listing like a write
    const { blobs } = await (await blob).list({ prefix: PREFIX, limit: 1000 });
    return blobs.sort((a, b) => (a.pathname < b.pathname ? -1 : 1));
  }
  // Every new message changes the version, so a list made before it is never taken for the current one.
  const renew = async () => { const version = crypto.randomUUID(); await (await cache).set("board-version", version, { ttl: 30 * 24 * HOUR }); return version; };
  return {
    async post(msg) {
      const stamp = new Date(msg.at).toISOString().replace(/[:.]/g, "-");
      usage.count("storage", "write", true, 0);
      await (await blob).put(`${PREFIX}${stamp}-${msg.from}.json`, JSON.stringify(msg), {
        access: "private", contentType: "application/json", addRandomSuffix: true,
      });
      await renew();
    },
    async read(limit) {
      const store = await cache;
      let version = await store.get("board-version");
      const kept = version && await store.get("board-messages");
      if (kept && kept.version === version) return kept.msgs.slice(-limit);
      version ||= await renew();
      const blobs = await all();
      const msgs = await Promise.all(blobs.slice(-LAST).map(async (b) => {
        if (read.has(b.pathname)) return read.get(b.pathname);
        usage.count("storage", "read", true, 0);
        const msg = await readJson(await (await blob).get(b.pathname, { access: "private" }));
        read.set(b.pathname, msg);
        return msg;
      }));
      if (read.size > KEEP) read.clear();
      await store.set("board-messages", { version, msgs }, { ttl: HOUR });
      if (blobs.length > KEEP) await (await blob).del(blobs.slice(0, blobs.length - KEEP).map((b) => b.url)).catch(() => {}); // the next listing tries again
      return msgs.slice(-limit);
    },
  };
}

// loaded only when a store is connected
const library = (env) => (env.BLOB_READ_WRITE_TOKEN ? import("@vercel/blob") : null);
const runtimeCache = async (env) => (env.BLOB_READ_WRITE_TOKEN ? (await import("@vercel/functions")).getCache({ namespace: "tri-brain" }) : null);

// Requests per day and model. The cache holds the current counts; a copy goes to the store a few times a day, because a cache may forget.
// shortcut: two server instances counting in the same second can lose a count; use a database if exact numbers ever matter.
const COPY = "usage/counts.json", COPY_EVERY = 6 * HOUR * 1000, DAYS = 35;

export function vercelUsage(env, { blob = library(env), cache = runtimeCache(env) } = {}) {
  let waiting = [], meters = {}, last = Promise.resolve();
  // Google's day changes at midnight Pacific time, everyone else's here at midnight UTC.
  const day = (who) => new Date().toLocaleDateString("en-CA", { timeZone: who === "gemini" || who === "antigravity" ? "America/Los_Angeles" : "UTC" });
  function count(who, model, ok, ms) { if (env.BLOB_READ_WRITE_TOKEN) waiting.push([day(who), `${who} ${model}`, ok, ms]); }

  async function load() {
    const kept = await (await cache).get("usage");
    if (kept) return kept;
    count("storage", "read", true, 0);
    const copy = await (await blob).get(COPY, { access: "private", useCache: false }); // null when there is none; a failure throws, so it never counts from zero over the copy
    return copy ? await readJson(copy) : { since: Date.now(), copied: 0, days: {} };
  }
  async function save() {
    if (!env.BLOB_READ_WRITE_TOKEN) return { since: Date.now(), days: {} };
    const state = await load();
    if (!waiting.length && !Object.keys(meters).length) return state;
    const copy = Date.now() - state.copied > COPY_EVERY;
    if (copy) count("storage", "write", true, 0);
    const adding = waiting, reports = meters; waiting = []; meters = {};
    try {
      for (const [date, key, ok, ms] of adding) {
        const row = ((state.days[date] ??= {})[key] ??= [0, 0, 0]); // answered, failed, milliseconds of the answered ones
        row[ok ? 0 : 1]++;
        if (ok) row[2] += ms;
      }
      state.meters = { ...state.meters, ...reports }; // what a plan has left, as last reported
      for (const old of Object.keys(state.days).sort().slice(0, -DAYS)) delete state.days[old];
      if (copy) {
        state.copied = Date.now();
        await (await blob).put(COPY, JSON.stringify(state), { access: "private", contentType: "application/json", allowOverwrite: true });
      }
      await (await cache).set("usage", state, { ttl: 30 * 24 * HOUR });
    } catch (e) { waiting = [...adding, ...waiting]; meters = { ...reports, ...meters }; throw e; }
    return state;
  }
  const turn = () => (last = last.catch(() => {}).then(save)); // one at a time
  return {
    count,
    meter: (service, report) => { meters[service] = report; return turn(); },
    read: async () => { const { since, days, meters: kept } = await turn(); return { since, days, meters: kept, utc: day("storage"), pacific: day("gemini") }; },
    flush: () => (waiting.length ? turn().catch(() => {}) : Promise.resolve()), // counting must never break an answer
  };
}
