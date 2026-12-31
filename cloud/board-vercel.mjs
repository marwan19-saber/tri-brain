// Shared message board and usage counts for the online server, stored in the project's private Vercel Blob store.
// One small private blob per message; the oldest are pruned, except pinned ones.
// The free Vercel plan allows 2,000 writes and listings a month and then closes the store for 30 days, so reading goes
// through Vercel's Runtime Cache (1,000,000 free reads a month): the store is listed only after a new message, or hourly.

const PREFIX = "board/";
const KEEP = 200; // messages kept; older ones are deleted
const LAST = 50; // messages a reader can ask for
const HOUR = 3600;
const PINS = "pins.json", MAX_PINS = 200; // ids of the messages in pinned conversations: they are always read, and never deleted as old

const readJson = async (r) => JSON.parse(await new Response(r.stream).text());

export function vercelBoard(env, usage, { blob = library(env), cache = runtimeCache(env) } = {}) {
  if (!env.BLOB_READ_WRITE_TOKEN) return null; // no Blob store connected: board tools stay hidden
  const read = new Map(); // messages never change, so each is downloaded once per running instance
  async function all() {
    usage.count("storage", "write", true, 0); // Vercel bills a listing like a write
    const { blobs } = await (await blob).list({ prefix: PREFIX, limit: 1000 });
    return blobs.sort((a, b) => (a.pathname < b.pathname ? -1 : 1));
  }
  async function message(b) {
    if (read.has(b.pathname)) return read.get(b.pathname);
    usage.count("storage", "read", true, 0);
    const msg = await readJson(await (await blob).get(b.pathname, { access: "private" }));
    read.set(b.pathname, msg);
    return msg;
  }
  // Every new message changes the version, so a list made before it is never taken for the current one.
  const renew = async () => { const version = crypto.randomUUID(); await (await cache).set("board-version", version, { ttl: 30 * 24 * HOUR }); return version; };
  const pinned = async () => { // a store that does not answer throws, so a pinned message is never taken for an old one
    usage.count("storage", "read", true, 0);
    const r = await (await blob).get(PINS, { access: "private", useCache: false });
    return r ? await readJson(r) : [];
  };
  async function savePins(ids) {
    if (ids.length > MAX_PINS) throw new Error("Too much is pinned. Unpin something first.");
    usage.count("storage", "write", true, 0);
    await (await blob).put(PINS, JSON.stringify(ids), { access: "private", contentType: "application/json", allowOverwrite: true });
  }
  let pins = [], more = false; // as of the last read; more: older messages are kept that a reader does not get
  // Pictures lie beside the messages under the message's id, and go when it goes.
  const picturePath = (id) => `picture/${id}.jpg`, shown = new Map();
  const idOf = (path) => Date.parse(path.slice(PREFIX.length, PREFIX.length + 24).replace(/T(\d\d)-(\d\d)-(\d\d)-(\d+)Z/, "T$1:$2:$3.$4Z"));
  return {
    async putPicture(id, base64) {
      usage.count("storage", "write", true, 0);
      await (await blob).put(picturePath(id), Buffer.from(base64, "base64"), { access: "private", contentType: "image/jpeg", allowOverwrite: true });
    },
    async picture(id) { // base64, or null when it is gone
      if (!shown.has(id)) {
        usage.count("storage", "read", true, 0);
        const r = await (await blob).get(picturePath(id), { access: "private" });
        if (!r) return null;
        if (shown.size >= 8) shown.delete(shown.keys().next().value);
        shown.set(id, Buffer.from(await new Response(r.stream).arrayBuffer()).toString("base64"));
      }
      return shown.get(id);
    },
    async post(msg) {
      const stamp = new Date(msg.at).toISOString().replace(/[:.]/g, "-");
      usage.count("storage", "write", true, 0);
      await (await blob).put(`${PREFIX}${stamp}-${msg.from}.json`, JSON.stringify(msg), {
        access: "private", contentType: "application/json", addRandomSuffix: true,
      });
      if (msg.re && (await (await cache).get("board-messages"))?.pins?.includes(msg.re)) await pinned().then((ids) => savePins([...ids, msg.at])).catch(() => {}); // a pinned conversation stays whole
      await renew();
    },
    async pin(ids, on) {
      const now = (await pinned()).filter((id) => !ids.includes(id));
      await savePins(on ? [...now, ...ids] : now);
      await renew();
    },
    pins: () => pins,
    more: () => more,
    // Everything that is kept, only when the person asks for it: up to one read of the store for each old message.
    async older() { return Promise.all((await all()).map(message)); },
    // A late answer to these messages is dropped (see gone).
    async drop(ids) { const store = await cache; await store.set("board-gone", [...((await store.get("board-gone")) || []), ...ids].slice(-500), { ttl: 24 * HOUR }); },
    // Deletes messages with their pictures. An answer that is still on its way to one of them is dropped when it comes (see gone).
    async remove(ids) {
      await this.drop(ids); // first, so that no answer slips in after the list was made
      const hit = (await all()).filter((b) => ids.includes(idOf(b.pathname)));
      if (hit.length) await (await blob).del([...hit.map((b) => b.url), ...ids.map(picturePath)]);
      for (const b of hit) read.delete(b.pathname);
      const now = await pinned(); if (now.some((id) => ids.includes(id))) await savePins(now.filter((id) => !ids.includes(id)));
      await renew();
    },
    gone: async (id) => ((await (await cache).get("board-gone")) || []).includes(id),
    async read(limit) { // from LAST on, pinned messages come on top of the latest
      const store = await cache;
      let version = await store.get("board-version");
      const kept = version && await store.get("board-messages");
      const some = (msgs) => (limit < LAST ? msgs.slice(-limit) : msgs);
      if (kept && kept.version === version) { pins = kept.pins || []; more = Boolean(kept.more); return some(kept.msgs); }
      version ||= await renew();
      const blobs = await all(), keep = new Set(await pinned());
      const msgs = await Promise.all(blobs.filter((b, i) => i >= blobs.length - LAST || keep.has(idOf(b.pathname))).map(message));
      if (read.size > KEEP + MAX_PINS) read.clear();
      pins = [...keep]; more = blobs.length > msgs.length;
      await store.set("board-messages", { version, msgs, pins, more }, { ttl: HOUR });
      let old = blobs.slice(0, -KEEP).filter((b) => !keep.has(idOf(b.pathname)));
      if (old.length) { const now = await pinned(); old = old.filter((b) => !now.includes(idOf(b.pathname))); } // pinned just now?
      if (old.length) {
        const pictures = old.map((b) => idOf(b.pathname)).filter(Number.isFinite).map(picturePath); // deleting one that never existed does nothing
        await (await blob).del([...old.map((b) => b.url), ...pictures]).catch(() => {}); // the next listing tries again
      }
      return some(msgs);
    },
  };
}

// Who may open the board page: the stretched passcode and the signed-in devices. The store decides, the cache only saves reads.
// A store that does not answer throws, so a failure can never look like "no passcode yet".
const DOOR = "door/board.json";
export function vercelDoor(env, usage, { blob = library(env), cache = runtimeCache(env) } = {}) {
  if (!env.BLOB_READ_WRITE_TOKEN) return null;
  return {
    async load() {
      const kept = await (await cache).get("door");
      if (kept) return kept.state;
      usage.count("storage", "read", true, 0);
      const r = await (await blob).get(DOOR, { access: "private", useCache: false });
      const state = r ? await readJson(r) : null;
      await (await cache).set("door", { state }, { ttl: HOUR });
      return state;
    },
    async save(state) {
      usage.count("storage", "write", true, 0);
      await (await blob).put(DOOR, JSON.stringify(state), { access: "private", contentType: "application/json", allowOverwrite: true });
      await (await cache).set("door", { state }, { ttl: HOUR });
    },
    tries: async () => (await (await cache).get("door-tries")) || 0,
    setTries: async (n, seconds) => { await (await cache).set("door-tries", n, { ttl: seconds }); },
  };
}

// The key that signs the wake-up calls to phones and browsers, and the addresses to call.
const PUSH = "door/push.json";
export function vercelPush(env, usage, { blob = library(env), cache = runtimeCache(env) } = {}) {
  if (!env.BLOB_READ_WRITE_TOKEN) return null;
  return {
    async load() {
      const kept = await (await cache).get("push");
      if (kept) return kept.state;
      usage.count("storage", "read", true, 0);
      const r = await (await blob).get(PUSH, { access: "private", useCache: false });
      const state = r ? await readJson(r) : null;
      await (await cache).set("push", { state }, { ttl: HOUR });
      return state;
    },
    async save(state) {
      usage.count("storage", "write", true, 0);
      await (await blob).put(PUSH, JSON.stringify(state), { access: "private", contentType: "application/json", allowOverwrite: true });
      await (await cache).set("push", { state }, { ttl: HOUR });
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
