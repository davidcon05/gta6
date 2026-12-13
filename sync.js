'use strict';
// Keeps ticks the same on several devices through one secret gist in your own GitHub account.
// Ticks look like { playthrough: { boxId: [0 or 1, time changed] } }; the newest change wins.
const Sync = (() => {
  const API = 'https://api.github.com';
  const FILE = 'gta6-ticks.json';
  const TOKEN = 'gta6.token';
  const GIST = 'gta6.gist';

  let hooks; // { read(), write(ticks), status(text, isError) }
  let timer = null;
  let queue = Promise.resolve();

  const token = () => localStorage.getItem(TOKEN);

  async function api(path, options = {}) {
    const headers = { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token()}` };
    if (options.body) headers['Content-Type'] = 'application/json';
    const response = await fetch(API + path, { ...options, headers, cache: 'no-store' });
    if (!response.ok) throw Object.assign(new Error(`GitHub answered ${response.status}`), { status: response.status });
    return response.json();
  }

  function merge(first, second) {
    const result = {};
    for (const source of [first, second]) {
      for (const [playthrough, ticks] of Object.entries(source || {})) {
        result[playthrough] ??= {};
        for (const [id, entry] of Object.entries(ticks)) {
          const current = result[playthrough][id];
          if (!current || entry[1] > current[1]) result[playthrough][id] = entry;
        }
      }
    }
    return result;
  }

  const canonical = (value) => JSON.stringify(value, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v);

  const body = (ticks, extra = {}) => JSON.stringify({ ...extra, files: { [FILE]: { content: JSON.stringify(ticks) } } });

  async function findGist() {
    const saved = localStorage.getItem(GIST);
    if (saved) {
      try {
        return await api(`/gists/${saved}`);
      } catch (error) {
        if (error.status !== 404) throw error;
        localStorage.removeItem(GIST);
      }
    }
    const matches = [];
    for (let page = 1; page <= 10; page += 1) {
      const gists = await api(`/gists?per_page=100&page=${page}`);
      matches.push(...gists.filter((gist) => gist.files[FILE]));
      if (gists.length < 100) break;
    }
    // Every device picks the oldest, so they all agree.
    matches.sort((a, b) => a.created_at.localeCompare(b.created_at));
    const gist = matches.length
      ? await api(`/gists/${matches[0].id}`)
      : await api('/gists', {
        method: 'POST',
        body: body(hooks.read(), { description: 'GTA 6 checklist ticks', public: false }),
      });
    localStorage.setItem(GIST, gist.id);
    return gist;
  }

  function explain(error) {
    if (error.status === 401) return 'Sync failed: GitHub rejected the token';
    if (error.status === 403 || error.status === 404) return 'Sync failed: the token needs the gist permission';
    return 'Sync failed for now. Ticks are safe on this device';
  }

  async function run() {
    if (!token()) {
      hooks.status('Ticks are saved on this device only');
      return;
    }
    hooks.status('Syncing…');
    try {
      const gist = await findGist();
      let remote = {};
      try {
        remote = JSON.parse(gist.files[FILE]?.content || '{}');
      } catch {
        remote = {};
      }
      const merged = merge(hooks.read(), remote);
      hooks.write(merged);
      if (canonical(merged) !== canonical(remote)) {
        await api(`/gists/${gist.id}`, { method: 'PATCH', body: body(merged) });
      }
      hooks.status(`Synced ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
    } catch (error) {
      hooks.status(explain(error), true);
    }
  }

  const now = () => {
    clearTimeout(timer);
    timer = null;
    queue = queue.then(run);
    return queue;
  };

  return {
    merge,
    now,
    start(callbacks) {
      hooks = callbacks;
      now();
      document.addEventListener('visibilitychange', () => {
        // Pull when you come back; push anything waiting when you leave.
        if (document.visibilityState === 'visible' || timer) now();
      });
      window.addEventListener('online', now);
    },
    changed() {
      if (!token()) return;
      clearTimeout(timer);
      timer = setTimeout(now, 1500);
    },
    setToken(value) {
      localStorage.setItem(TOKEN, value.trim());
      localStorage.removeItem(GIST);
      return now();
    },
    forget() {
      localStorage.removeItem(TOKEN);
      localStorage.removeItem(GIST);
      return now();
    },
  };
})();
