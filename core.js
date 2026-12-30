// Trailhead core: the app's rules, shared by the Mac Mini server and the try-it demo.
// handle(store, me, method, path, body) -> { status, body }. No network, no files.
(function (root) {
  const AREAS = ['spiritual', 'emotional', 'physical', 'social', 'work'];
  const MAX_TEXT = 2000;

  function rid() {
    const a = new Uint8Array(9);
    (root.crypto || require('crypto').webcrypto).getRandomValues(a);
    return Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
  }

  // ISO week key like "2027-W03", in local time.
  function weekKey(t) {
    const d = new Date(t);
    const day = (d.getDay() + 6) % 7; // Mon=0
    const th = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day + 3);
    const jan4 = new Date(th.getFullYear(), 0, 4);
    const wk = 1 + Math.round(((th - jan4) / 864e5 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
    return th.getFullYear() + '-W' + String(wk).padStart(2, '0');
  }
  function prevWeek(key) {
    const [y, w] = key.split('-W').map(Number);
    // Find a date in that week, step back 7 days.
    const jan4 = new Date(y, 0, 4);
    const mon = new Date(y, 0, 4 - ((jan4.getDay() + 6) % 7) + (w - 1) * 7);
    return weekKey(mon.getTime() - 7 * 864e5);
  }

  function emptyStore() {
    return { users: [], tokens: {}, study: {}, goals: {}, checkins: [], posts: [] };
  }

  function publicUser(u) { return { id: u.id, name: u.name, role: u.role, initial: u.name[0].toUpperCase() }; }

  function streak(store, userId, now) {
    const weeks = new Set(store.checkins.filter(c => c.userId === userId).map(c => c.week));
    let k = weekKey(now);
    if (!weeks.has(k)) k = prevWeek(k);
    let n = 0;
    while (weeks.has(k) && n < 60) { n++; k = prevWeek(k); }
    return n;
  }

  // Weeks from the week a goal started through this week, counted inclusive.
  function weeksSince(startAt, now) {
    if (!startAt) return 0;
    const start = weekKey(startAt);
    let k = weekKey(now), n = 1;
    while (k !== start && n < 60) { k = prevWeek(k); n++; }
    return n;
  }

  function goalsFor(store, userId, now) {
    const g = store.goals[userId] || {};
    const thisWeek = weekKey(now);
    const mine = store.checkins.filter(c => c.userId === userId);
    const areas = AREAS.map(a => {
      const x = g[a] || {};
      const cs = mine.filter(c => c.area === a);
      const ms = (x.milestones || []).map(m => ({ text: m.text, done: m.done || null }));
      const doneCount = ms.filter(m => m.done).length;
      const practiced = new Set(cs.filter(c => !x.startedAt || c.at >= x.startedAt - 7 * 864e5).map(c => c.week)).size;
      const weeks = x.goal ? weeksSince(x.startedAt, now) : 0;
      return {
        area: a,
        goal: x.goal || '', practice: x.practice || '', know: x.know || '', walksWith: x.walksWith || '',
        milestones: ms,
        milestonesDone: doneCount,
        percent: ms.length ? Math.round(doneCount / ms.length * 100) : 0,
        weeksPracticed: practiced,
        weeksSoFar: weeks,
        consistency: weeks ? Math.round(Math.min(practiced, weeks) / weeks * 100) : 0,
        doneThisWeek: cs.some(c => c.week === thisWeek)
      };
    });
    const set = areas.filter(a => a.goal);
    const avg = k => set.length ? Math.round(set.reduce((s, a) => s + a[k], 0) / set.length) : 0;
    return { userId, areas, overall: avg('percent'), consistency: avg('consistency'), streak: streak(store, userId, now) };
  }

  function text(v, max) {
    if (typeof v !== 'string') return '';
    return v.replace(/\r\n/g, '\n').trim().slice(0, max || MAX_TEXT);
  }

  function postView(store, p, me) {
    const byId = id => store.users.find(u => u.id === id);
    const author = byId(p.userId);
    return {
      id: p.id, at: p.at, text: p.text, tag: p.tag || null,
      author: author ? publicUser(author) : { id: '', name: 'Former member', initial: '?' },
      encouraged: p.encouragedBy.length,
      encouragedNames: p.encouragedBy.map(id => (byId(id) || {}).name).filter(Boolean),
      mine: p.userId === me.id,
      iEncouraged: p.encouragedBy.includes(me.id),
      canDelete: p.userId === me.id || me.role === 'parent',
      comments: p.comments.map(c => ({ id: c.id, at: c.at, text: c.text, author: publicUser(byId(c.userId) || { id: '', name: '?', role: '' }) }))
    };
  }

  function handle(store, me, method, path, body, now) {
    now = now || Date.now();
    body = body || {};
    const ok = b => ({ status: 200, body: b });
    const bad = m => ({ status: 400, body: { error: m } });
    const nf = () => ({ status: 404, body: { error: 'Not found' } });
    let m;

    if (method === 'GET' && path === '/api/me') {
      return ok({ me: publicUser(me), family: store.users.map(publicUser), week: weekKey(now) });
    }

    // Study
    if (method === 'GET' && path === '/api/study') {
      const fam = {};
      for (const u of store.users) fam[u.id] = Object.keys((store.study[u.id] || {}).done || {}).map(Number);
      const s = store.study[me.id] || { done: {}, notes: {} };
      return ok({ done: s.done || {}, notes: s.notes || {}, answers: s.answers || {}, family: fam });
    }
    if ((m = path.match(/^\/api\/study\/([1-7])\/answer$/)) && method === 'POST') {
      const q = Math.floor(Number(body.q));
      if (!(q >= 0 && q < 10)) return bad('Pick a question');
      const s = store.study[me.id] || (store.study[me.id] = { done: {}, notes: {} });
      const all = s.answers || (s.answers = {});
      const mine = all[m[1]] || (all[m[1]] = {});
      const t = text(body.text, 2000);
      if (t) mine[q] = t; else delete mine[q];
      return ok({ saved: true });
    }
    if ((m = path.match(/^\/api\/study\/([1-7])\/(done|note)$/)) && method === 'POST') {
      const n = m[1];
      const s = store.study[me.id] || (store.study[me.id] = { done: {}, notes: {} });
      if (m[2] === 'done') { if (body.done) s.done[n] = now; else delete s.done[n]; }
      else s.notes[n] = text(body.text, 500);
      return ok({ done: s.done, notes: s.notes });
    }

    // Goals
    if (method === 'GET' && path === '/api/goals') {
      return ok({ week: weekKey(now), people: store.users.map(u => Object.assign(goalsFor(store, u.id, now), { user: publicUser(u) })) });
    }
    if ((m = path.match(/^\/api\/goals\/([a-z]+)$/)) && method === 'PUT') {
      const a = m[1];
      if (!AREAS.includes(a)) return nf();
      const g = store.goals[me.id] || (store.goals[me.id] = {});
      const old = g[a] || {};
      const goal = text(body.goal, 200);
      const names = (Array.isArray(body.milestones) ? body.milestones : []).map(t => text(t, 120)).filter(Boolean).slice(0, 6);
      const prev = old.milestones || [];
      const milestones = names.map(t => ({ text: t, done: (prev.find(p => p.text === t) || {}).done || null }));
      g[a] = {
        goal, practice: text(body.practice, 200), know: text(body.know, 200), walksWith: text(body.walksWith, 80), milestones,
        startedAt: goal ? (old.goal && old.startedAt ? old.startedAt : now) : null
      };
      return ok(goalsFor(store, me.id, now));
    }
    if ((m = path.match(/^\/api\/goals\/([a-z]+)\/milestones\/([0-5])$/)) && method === 'POST') {
      const x = (store.goals[me.id] || {})[m[1]];
      const ms = x && x.milestones && x.milestones[Number(m[2])];
      if (!ms) return nf();
      ms.done = body.done ? now : null;
      return ok(goalsFor(store, me.id, now));
    }
    if (method === 'POST' && path === '/api/checkins') {
      const a = body.area;
      if (!AREAS.includes(a)) return bad('Pick an area');
      const wk = weekKey(now);
      const exists = store.checkins.find(c => c.userId === me.id && c.area === a && c.week === wk);
      if (exists) {
        if (body.undo) store.checkins = store.checkins.filter(c => c !== exists);
      } else if (!body.undo) {
        store.checkins.push({ id: rid(), userId: me.id, area: a, week: wk, at: now });
      }
      return ok(goalsFor(store, me.id, now));
    }

    // Basecamp feed
    if (method === 'GET' && path === '/api/feed') {
      const list = store.posts.slice().sort((x, y) => y.at - x.at).slice(0, 100);
      return ok({ posts: list.map(p => postView(store, p, me)) });
    }
    if (method === 'POST' && path === '/api/feed') {
      const t = text(body.text);
      if (!t) return bad('Write something first');
      const tag = AREAS.includes(body.tag) || /^s[1-7]$/.test(body.tag || '') ? body.tag : null;
      const p = { id: rid(), userId: me.id, text: t, tag, at: now, encouragedBy: [], comments: [] };
      store.posts.push(p);
      return ok(postView(store, p, me));
    }
    if ((m = path.match(/^\/api\/feed\/([a-f0-9]+)(\/encourage|\/comments)?$/))) {
      const p = store.posts.find(x => x.id === m[1]);
      if (!p) return nf();
      if (method === 'POST' && m[2] === '/encourage') {
        const i = p.encouragedBy.indexOf(me.id);
        if (i >= 0) p.encouragedBy.splice(i, 1); else p.encouragedBy.push(me.id);
        return ok(postView(store, p, me));
      }
      if (method === 'POST' && m[2] === '/comments') {
        const t = text(body.text, 1000);
        if (!t) return bad('Write something first');
        p.comments.push({ id: rid(), userId: me.id, text: t, at: now });
        return ok(postView(store, p, me));
      }
      if (method === 'DELETE' && !m[2]) {
        if (p.userId !== me.id && me.role !== 'parent') return { status: 403, body: { error: 'Not yours to delete' } };
        store.posts = store.posts.filter(x => x !== p);
        return ok({ deleted: true });
      }
    }
    return nf();
  }

  const api = { AREAS, handle, emptyStore, weekKey, rid, publicUser };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TrailheadCore = api;
})(typeof self !== 'undefined' ? self : this);
