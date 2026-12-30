// Phone-only mode: Trailhead with no server. Everything saves in this phone's browser.
self.TrailheadLocal = (function () {
  const C = self.TrailheadCore, KEY = 'trailhead-local-v1';
  let mem = null;
  function load() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(KEY)); } catch (e) { mem = null; }
    if (!mem || !Array.isArray(mem.users)) mem = C.emptyStore();
    return mem;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(mem)); return true; } catch (e) { return false; }
  }
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { }
  return {
    async call(method, path, body) {
      const s = load();
      const me = s.users[0];
      if (!me) throw new Error('no-user');
      const r = C.handle(s, me, method, path, body ? JSON.parse(JSON.stringify(body)) : {});
      if (method !== 'GET' && !save()) throw new Error('This phone wouldn’t save. Check that private browsing is off.');
      if (r.status !== 200) throw new Error(r.body.error || 'Something went wrong');
      return r.body;
    },
    setName(name) {
      const s = load(); name = String(name || '').trim().slice(0, 40);
      if (!name) return false;
      if (s.users[0]) s.users[0].name = name; else s.users.push({ id: C.rid(), name, role: 'son' });
      return save();
    },
    exportText() { return JSON.stringify({ app: 'trailhead', v: 1, at: Date.now(), data: load() }); },
    importText(t) {
      const j = JSON.parse(t);
      const d = j && j.app === 'trailhead' ? j.data : null;
      if (!d || !Array.isArray(d.users) || !d.users[0]) throw new Error('That isn’t a Trailhead backup.');
      mem = Object.assign(C.emptyStore(), d);
      if (!save()) throw new Error('This phone wouldn’t save.');
    }
  };
})();
