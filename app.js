// Trailhead app: the screens. Talks to the Mac Mini server, or to the demo store in try-it mode.
{
  const S = self.STUDY;
  const AREA = Object.fromEntries(S.areas.map(a => [a.key, a.label]));
  const $app = document.getElementById('app');
  const DEMO = !!self.TrailheadDemo;
  const LOCAL = !!self.TrailheadLocal; // phone-only: no server, no feed
  let me = null, family = [];

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ago = t => {
    const s = (Date.now() - t) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + 'm';
    if (s < 86400) return Math.floor(s / 3600) + 'h';
    if (s < 7 * 86400) return Math.floor(s / 86400) + 'd';
    return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };
  const tagLabel = t => !t ? '' : t[0] === 's' ? 'Session ' + t.slice(1) : AREA[t];

  async function api(method, path, body) {
    if (DEMO) return self.TrailheadDemo.call(method, path, body);
    if (LOCAL) return self.TrailheadLocal.call(method, path, body);
    const r = await fetch(path, {
      method, credentials: 'same-origin',
      headers: method === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-Trailhead': '1' },
      body: body ? JSON.stringify(body) : undefined
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && path !== '/api/login') { me = null; renderLogin(); throw new Error('signed out'); }
    if (!r.ok) throw new Error(j.error || 'Something went wrong');
    return j;
  }

  function toast(msg) {
    const d = document.createElement('div');
    d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = msg;
    document.body.appendChild(d); setTimeout(() => d.remove(), 2200);
  }

  const MARK = '<svg aria-hidden="true" width="30" height="26" viewBox="0 5 26 23"><path d="M1 26 L10 8 L15 16 L19 11 L25 26 Z" stroke="#efe9dc" stroke-width="2.5" stroke-linejoin="round" fill="none"/><path d="M8 26 C 12 23, 9 19, 13 15" stroke="#d9622b" stroke-width="2.5" stroke-linecap="round" fill="none"/></svg>';
  const TOPO = '<svg class="topo" aria-hidden="true" viewBox="0 0 390 300" preserveAspectRatio="none">' +
    [60, 100, 140, 180, 220].map((y, i) => `<path d="M-10 ${y} C ${80 + i * 10} ${y - 40}, ${160 + i * 10} ${y + 30}, ${260 + i * 10} ${y - 10} S 380 ${y - 30}, 400 ${y + 10}"/>`).join('') + '</svg>';
  const ICON = {
    home: '<path d="M3 11 L12 3 L21 11 V21 H14 V14 H10 V21 H3 Z"/>',
    study: '<path d="M4 4 H10 C11 4 12 5 12 6 V21 C12 20 11 19 10 19 H4 Z M20 4 H14 C13 4 12 5 12 6 V21 C12 20 13 19 14 19 H20 Z"/>',
    goals: '<path d="M4 20 V12 M10 20 V6 M16 20 V9 M22 20 H2"/>',
    basecamp: '<path d="M2 20 L12 4 L22 20 Z M12 4 V20 M8 20 L12 13 L16 20"/>',
    me: '<path d="M12 12 A4 4 0 1 0 12 4 A4 4 0 1 0 12 12 Z M4 21 C4 16 8 14 12 14 C16 14 20 16 20 21"/>'
  };

  function shell(tab, inner) {
    const tabs = LOCAL ? [['home', 'Home'], ['study', 'Study'], ['goals', 'Goals'], ['me', 'Me']] : [['home', 'Home'], ['study', 'Study'], ['goals', 'Goals'], ['basecamp', 'Basecamp']];
    const demoBar = DEMO ? `<div class="demo"><span>Try-it mode with sample data. Viewing as</span>
      <select id="as" aria-label="View as">${family.map(u => `<option value="${esc(u.id)}" ${u.id === me.id ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></div>` : '';
    $app.innerHTML = `${TOPO}${demoBar}
      <header class="top"><a class="brand" href="#home">${MARK}<span>TRAILHEAD</span></a>
      <a class="av" href="#me" aria-label="Your profile">${esc(me.initial)}</a></header>
      <main>${inner}</main>
      <div class="tabs"><nav aria-label="Main">${tabs.map(([k, l]) => `<a href="#${k}" ${k === tab ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${l}</a>`).join('')}</nav></div>`;
    const as = document.getElementById('as');
    if (as) as.onchange = () => { self.TrailheadDemo.as(as.value); boot(); };
  }

  function bars(areas, own) {
    return areas.map(a => `<div class="bar"><span>${AREA[a.area]}</span>
      <div class="track" role="img" aria-label="${AREA[a.area]} ${a.percent} percent"><i class="${a.area === 'physical' ? 'hot' : ''}" style="width:${a.percent}%"></i></div>
      <span style="text-align:right">${a.goal ? a.percent + '%' : (own ? '–' : '–')}</span></div>`).join('');
  }

  function currentSession(done) {
    for (const s of S.sessions) if (!done[s.n]) return s;
    return null;
  }

  // ---------- screens ----------
  async function home() {
    const [st, gl, fd] = await Promise.all([api('GET', '/api/study'), api('GET', '/api/goals'), LOCAL ? { posts: [] } : api('GET', '/api/feed')]);
    const s = currentSession(st.done);
    const mine = gl.people.find(p => p.userId === me.id);
    const hasGoals = mine.areas.some(a => a.goal);
    const latest = fd.posts[0];
    shell('home', `
      <section class="sec" style="margin-top:26px">
        ${s ? `<div class="kick">Session ${s.n} of 7</div><h1>${esc(s.title)}</h1>
        <p class="verse">“${esc(s.promise.text)}”<cite>${esc(s.promise.ref)}</cite></p>
        <div><a class="btn" href="#study/${s.n}">Open session</a></div>`
        : `<div class="kick">All 7 sessions done</div><h1>Keep growing</h1><p class="verse">“The LORD’S lovingkindnesses indeed never cease… They are new every morning.”<cite>Lamentations 3:22-23</cite></p>`}
      </section>
      <section class="card" style="margin-top:20px">
        <div class="split"><h3>2027 goals</h3><span>${mine.streak}-week streak</span></div>
        ${hasGoals ? bars(mine.areas, true) : `<p class="muted">You haven’t set goals yet. Session 7 walks you through it.</p>`}
        <div><a class="btn small" href="#goals">${hasGoals ? 'Check in this week' : 'Set my goals'}</a></div>
      </section>
      ${LOCAL ? '' : `<section class="sec">
        <div class="split"><h3>Basecamp</h3><a href="#basecamp">See all</a></div>
        ${latest ? postHTML(latest, true) : `<p class="muted">Nothing posted yet. Share what you’re learning.</p>`}
      </section>`}`);
  }

  async function studyList() {
    const st = await api('GET', '/api/study');
    const face = n => family.filter(u => (st.family[u.id] || []).includes(n)).map(u => `<span class="av sm" title="${esc(u.name)}">${esc(u.initial)}</span>`).join('');
    shell('study', `
      <section class="sec" style="margin-top:26px"><div class="kick">The study</div><h1>Seek first</h1>
        ${S.intro.map(p => `<p class="verse">${esc(p)}</p>`).join('')}</section>
      <ul class="list" style="margin-top:20px">${S.sessions.map(s => `<li><a class="srow" href="#study/${s.n}">
        <span class="num">${s.n}</span><span class="t"><b>${esc(s.title)}</b><br><span class="muted">${s.area ? AREA[s.area] : s.n === 1 ? 'Where it starts' : 'Your goals'}</span>
        <span class="faces" style="margin-top:6px">${face(s.n)}</span></span>
        <span class="check ${st.done[s.n] ? 'on' : ''}" aria-label="${st.done[s.n] ? 'Done' : 'Not done'}">${st.done[s.n] ? '✓' : ''}</span></a></li>`).join('')}</ul>
      <p class="muted" style="margin-top:18px;font-size:13px">${esc(S.COPYRIGHT)}</p>`);
  }

  async function session(n) {
    const s = S.sessions[n - 1];
    if (!s) return go('study');
    const st = await api('GET', '/api/study');
    const done = !!st.done[n];
    shell('study', `
      <section class="sec" style="margin-top:26px"><div class="kick">Session ${s.n} of 7${s.area ? ' · ' + AREA[s.area] : ''}</div>
        <h1>${esc(s.title)}</h1><p class="verse">${esc(s.invitation)}</p></section>
      <section class="card" style="margin-top:18px"><div class="kick" style="color:#a8461a">A promise to hold onto</div>
        <p style="font-size:17px">“${esc(s.promise.text)}”</p><b>${esc(s.promise.ref)} (NASB)</b></section>
      <section class="sec"><h3>Read together</h3><p class="muted">Tap a passage to read it.</p>
        <div class="refs">${s.read.split('; ').map(r => `<button class="ref" type="button" data-ref="${esc(r)}">${esc(r)}</button>`).join('')}</div></section>
      <section class="sec"><h3>Reflection</h3>${s.reflection.map(p => `<p>${esc(p)}</p>`).join('')}</section>
      ${s.steps ? `<section class="sec"><h3>How to write your goals</h3><ol class="q">${s.steps.map(q => `<li>${esc(q)}</li>`).join('')}</ol>
        <div><a class="btn" href="#goals">Set my goals</a></div></section>` : ''}
      ${s.ahead ? `<section class="sec"><h3>Looking ahead</h3><p>${esc(s.ahead)}</p></section>` : ''}
      <section class="sec"><h3>Talk about it</h3><p class="muted">Write your own answers. They save on their own.</p>
        <ol class="q">${s.questions.map((q, i) => `<li><label for="a${i}" style="font-weight:400;font-size:16px">${esc(q)}
          <textarea id="a${i}" data-q="${i}" maxlength="2000" style="min-height:70px" placeholder="My answer">${esc(((st.answers || {})[n] || {})[i] || '')}</textarea></label></li>`).join('')}</ol></section>
      <section class="outline" style="margin-top:20px"><div class="kick">${s.n === 7 ? 'Keep it going' : 'A practice to try'}</div><p>${esc(s.practice)}</p></section>
      <section class="sec"><label for="note">My notebook: one sentence on where I’d like to grow
        <textarea id="note" maxlength="500">${esc(st.notes[n] || '')}</textarea></label>
        <div class="row"><button class="btn ghost small" id="saveNote" type="button">Save sentence</button></div></section>
      <section class="row" style="margin-top:22px">
        <button class="btn" id="done" type="button" aria-pressed="${done}">${done ? 'Session done ✓' : 'Mark session done'}</button>
        ${LOCAL ? '' : `<a class="btn ghost" href="#basecamp/s${n}">Share to Basecamp</a>`}</section>`);
    for (const b of document.querySelectorAll('[data-ref]')) b.onclick = () => openVerse(b.dataset.ref, b);
    for (const t of document.querySelectorAll('textarea[data-q]')) {
      let timer = null, last = t.value;
      const saveIt = async () => {
        clearTimeout(timer);
        if (t.value === last) return;
        last = t.value;
        try { await api('POST', `/api/study/${n}/answer`, { q: Number(t.dataset.q), text: t.value }); } catch (e) { toast(e.message); }
      };
      t.oninput = () => { clearTimeout(timer); timer = setTimeout(saveIt, 800); };
      t.onblur = saveIt;
    }
    document.getElementById('saveNote').onclick = async () => { await api('POST', `/api/study/${n}/note`, { text: document.getElementById('note').value }); toast('Saved'); };
    document.getElementById('done').onclick = async () => { await api('POST', `/api/study/${n}/done`, { done: !done }); toast(done ? 'Marked not done' : 'Nice work'); session(n); };
  }

  // Pop-up with the full text of one "Read together" passage.
  function openVerse(ref, from) {
    const vs = (S.VERSES || {})[ref];
    const wrap = document.createElement('div');
    wrap.className = 'scrim';
    wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="vh">
      <div class="split"><h2 id="vh">${esc(ref)}</h2><button class="x" type="button" aria-label="Close">✕</button></div>
      <div class="vtext">${vs ? vs.map(([n, t]) => `<p><sup>${n}</sup> ${esc(t)}</p>`).join('') : '<p>Read this one from your Bible.</p>'}</div>
      <p class="muted" style="font-size:13px;color:#5b6b60">NASB 1995</p></div>`;
    const close = () => { wrap.remove(); removeEventListener('keydown', key); if (from) from.focus(); };
    const key = e => { if (e.key === 'Escape') close(); };
    wrap.onclick = e => { if (e.target === wrap) close(); };
    wrap.querySelector('.x').onclick = close;
    addEventListener('keydown', key);
    document.body.appendChild(wrap);
    wrap.querySelector('.x').focus();
  }

  async function goals(who) {
    const gl = await api('GET', '/api/goals');
    const sons = gl.people.filter(p => p.user.role === 'son');
    const order = [...gl.people.filter(p => p.userId === me.id), ...sons.filter(p => p.userId !== me.id), ...gl.people.filter(p => p.user.role !== 'son' && p.userId !== me.id)];
    const p = order.find(x => x.userId === who) || order[0];
    const own = p.userId === me.id;
    shell('goals', `
      <section class="sec" style="margin-top:26px"><div class="kick">2027 goals</div><h1>${own ? 'My goals' : esc(p.user.name) + '’s goals'}</h1></section>
      ${order.length < 2 ? '' : `<div class="chips" role="tablist" style="margin-top:14px">${order.map(x => `<a class="chip" role="tab" href="#goals/${esc(x.userId)}" aria-current="${x.userId === p.userId}">${x.userId === me.id ? 'Me' : esc(x.user.name)}</a>`).join('')}</div>`}
      <section class="card" style="margin-top:12px">
        <div class="split"><b>${p.overall}% of milestones</b><span>${p.streak}-week streak</span></div>
        ${bars(p.areas, own)}
        <p class="muted" style="font-size:13px">Each bar is milestones reached. Consistency is the weeks you checked in out of the weeks since you set the goal.</p></section>
      <ul class="list" style="margin-top:14px">${p.areas.map(a => `<li class="outline">
        <div class="split"><h3>${AREA[a.area]}</h3>${own ? `<a href="#edit/${a.area}" class="btn ghost small">${a.goal ? 'Edit' : 'Set goal'}</a>` : ''}</div>
        ${a.goal ? `<p><b>${esc(a.goal)}</b></p>
          ${a.practice ? `<p class="muted">Weekly practice: ${esc(a.practice)}</p>` : ''}
          ${a.know ? `<p class="muted">How I’ll know: ${esc(a.know)}</p>` : ''}
          ${a.walksWith ? `<p class="muted">Walks with me: ${esc(a.walksWith)}</p>` : ''}
          ${a.milestones.length ? `<ul class="ms">${a.milestones.map((m, i) => `<li>${own
            ? `<button type="button" class="mtick" data-ms="${a.area}/${i}" aria-pressed="${!!m.done}"><span class="check ${m.done ? 'on' : ''}" aria-hidden="true">${m.done ? '✓' : ''}</span>${esc(m.text)}</button>`
            : `<span class="mtick"><span class="check ${m.done ? 'on' : ''}" aria-hidden="true">${m.done ? '✓' : ''}</span>${esc(m.text)}</span>`}</li>`).join('')}</ul>`
            : `<p class="muted">${own ? 'Add milestones so progress can be measured.' : 'No milestones yet.'}</p>`}
          <p class="muted">Consistency: practiced ${a.weeksPracticed} of ${a.weeksSoFar} week${a.weeksSoFar === 1 ? '' : 's'} (${a.consistency}%)</p>
          ${own ? `<div><button class="btn small" type="button" data-area="${a.area}" aria-pressed="${a.doneThisWeek}">${a.doneThisWeek ? 'Practiced this week ✓' : 'I practiced this week'}</button></div>` : ''}`
        : `<p class="muted">${own ? 'No goal yet.' : 'No goal yet.'}</p>`}</li>`).join('')}</ul>`);
    for (const b of document.querySelectorAll('[data-ms]')) b.onclick = async () => {
      const [ar, i] = b.dataset.ms.split('/');
      const on = b.getAttribute('aria-pressed') === 'true';
      await api('POST', `/api/goals/${ar}/milestones/${i}`, { done: !on });
      if (!on) toast('Milestone reached');
      goals(p.userId);
    };
    for (const b of document.querySelectorAll('[data-area]')) b.onclick = async () => {
      const on = b.getAttribute('aria-pressed') === 'true';
      await api('POST', '/api/checkins', { area: b.dataset.area, undo: on });
      if (!on) toast('Logged. New mercies every morning.');
      goals(p.userId);
    };
  }

  async function editGoal(area) {
    if (!AREA[area]) return go('goals');
    const gl = await api('GET', '/api/goals');
    const a = gl.people.find(x => x.userId === me.id).areas.find(x => x.area === area);
    shell('goals', `
      <section class="sec" style="margin-top:26px"><div class="kick">My 2027 goal</div><h1>${AREA[area]}</h1></section>
      <form class="card" id="f" style="margin-top:18px">
        <label for="goal">2027 goal<input type="text" id="goal" maxlength="200" value="${esc(a.goal)}" placeholder="Read through the Gospel of John by March"></label>
        <label for="practice">Weekly practice<input type="text" id="practice" maxlength="200" value="${esc(a.practice)}"></label>
        <label for="know">How I’ll know<input type="text" id="know" maxlength="200" value="${esc(a.know)}"></label>
        <label for="walks">Who walks with me<input type="text" id="walks" maxlength="80" value="${esc(a.walksWith)}"></label>
        <fieldset class="msf"><legend>Milestones on the way (2 to 4)</legend>
          <p class="muted">Progress is how many of these you’ve reached. Example: Chapters 1-7, Chapters 8-14, Chapters 15-21.</p>
          ${[0, 1, 2, 3].map(i => `<label for="m${i}">Milestone ${i + 1}<input type="text" id="m${i}" maxlength="120" value="${esc((a.milestones[i] || {}).text || '')}"></label>`).join('')}</fieldset>
        <div class="row"><button class="btn" type="submit">Save goal</button><a class="btn ghost" style="color:var(--green);border-color:var(--sand)" href="#goals">Cancel</a></div>
      </form>`);
    document.getElementById('f').onsubmit = async e => {
      e.preventDefault();
      await api('PUT', '/api/goals/' + area, { goal: goal.value, practice: practice.value, know: know.value, walksWith: walks.value, milestones: [0, 1, 2, 3].map(i => document.getElementById('m' + i).value) });
      toast('Goal saved'); go('goals');
    };
  }

  function postHTML(p, compact) {
    return `<article class="post" data-id="${esc(p.id)}">
      <div class="who"><span class="av sm ${p.mine ? 'o' : ''}">${esc(p.author.initial)}</span><b>${esc(p.author.name)}</b><span class="muted">${ago(p.at)}</span>${p.tag ? `<span class="tag">${esc(tagLabel(p.tag))}</span>` : ''}</div>
      <p class="txt">${esc(p.text)}</p>
      ${compact ? `<span class="muted">${p.encouraged} encouraged · ${p.comments.length} comment${p.comments.length === 1 ? '' : 's'}</span>` : `
      <div class="row"><button class="btn small ${p.iEncouraged ? '' : 'ghost'}" type="button" data-enc aria-pressed="${p.iEncouraged}">Encourage${p.encouraged ? ' · ' + p.encouraged : ''}</button>
        ${p.canDelete ? `<button class="btn ghost small" type="button" data-del>Delete</button>` : ''}</div>
      ${p.encouragedNames.length ? `<span class="muted">Encouraged by ${p.encouragedNames.map(esc).join(', ')}</span>` : ''}
      ${p.comments.map(c => `<div class="cmt"><span class="av sm">${esc(c.author.initial)}</span><div><b>${esc(c.author.name)}</b> <span class="muted">${ago(c.at)}</span><p class="txt">${esc(c.text)}</p></div></div>`).join('')}
      <form class="row" data-cmt><label style="flex:1" for="c-${esc(p.id)}"><span class="muted" style="font-weight:400">Add a comment</span><input type="text" id="c-${esc(p.id)}" maxlength="1000"></label><button class="btn small" type="submit">Send</button></form>`}
    </article>`;
  }

  async function basecamp(prefill) {
    const fd = await api('GET', '/api/feed');
    const opts = [['', 'No tag'], ...S.areas.map(a => [a.key, a.label]), ...S.sessions.map(s => ['s' + s.n, 'Session ' + s.n])];
    shell('basecamp', `
      <section class="sec" style="margin-top:26px"><div class="kick">The family feed</div><h1>Basecamp</h1>
        <p class="verse">Share what you’re learning, where you’re stuck, and cheer each other on.</p></section>
      <form class="card" id="new" style="margin-top:18px">
        <label for="txt">New post<textarea id="txt" maxlength="2000" placeholder="What’s God showing you this week?"></textarea></label>
        <div class="row"><select id="tag" aria-label="Tag" style="flex:1">${opts.map(([v, l]) => `<option value="${v}" ${v === prefill ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <button class="btn" type="submit">Post</button></div><p class="err" id="err"></p></form>
      <section class="sec" id="posts">${fd.posts.length ? fd.posts.map(p => postHTML(p)).join('') : '<p class="muted">Nothing posted yet. Go first.</p>'}</section>`);
    document.getElementById('new').onsubmit = async e => {
      e.preventDefault();
      try { await api('POST', '/api/feed', { text: txt.value, tag: tag.value || null }); basecamp(); }
      catch (x) { document.getElementById('err').textContent = x.message; }
    };
    for (const el of document.querySelectorAll('.post')) {
      const id = el.dataset.id;
      const enc = el.querySelector('[data-enc]'); if (enc) enc.onclick = async () => { await api('POST', `/api/feed/${id}/encourage`); basecamp(); };
      const del = el.querySelector('[data-del]'); if (del) del.onclick = async () => {
        if (del.dataset.sure) { await api('DELETE', `/api/feed/${id}`); basecamp(); }
        else { del.dataset.sure = '1'; del.textContent = 'Tap again to delete'; }
      };
      const f = el.querySelector('[data-cmt]'); if (f) f.onsubmit = async e => {
        e.preventDefault(); const i = f.querySelector('input'); if (!i.value.trim()) return;
        await api('POST', `/api/feed/${id}/comments`, { text: i.value }); basecamp();
      };
    }
  }

  function profile() {
    if (LOCAL) return localProfile();
    shell('', `
      <section class="sec" style="margin-top:26px"><div class="kick">Signed in as</div><h1>${esc(me.name)}</h1></section>
      <section class="outline" style="margin-top:18px"><h3>Put Trailhead on your home screen</h3>
        <p><b>iPhone:</b> open this page in Safari, tap the Share button, then Add to Home Screen.</p>
        <p><b>Android:</b> open the browser menu, then Install app or Add to Home screen.</p></section>
      ${DEMO ? '' : `<form class="card" id="pw" style="margin-top:18px"><h3>Change your password</h3>
        <label for="cur">Current password<input type="password" id="cur" autocomplete="current-password"></label>
        <label for="nx">New password (8 or more characters)<input type="password" id="nx" autocomplete="new-password"></label>
        <button class="btn" type="submit">Change password</button><p class="err" id="perr" style="color:#a8461a"></p></form>
      <div style="margin-top:18px"><button class="btn ghost" id="out" type="button">Sign out</button></div>`}`);
    if (DEMO) return;
    document.getElementById('pw').onsubmit = async e => {
      e.preventDefault();
      try { await api('POST', '/api/password', { current: cur.value, next: nx.value }); cur.value = nx.value = ''; toast('Password changed'); }
      catch (x) { document.getElementById('perr').textContent = x.message; }
    };
    document.getElementById('out').onclick = async () => { await api('POST', '/api/logout'); me = null; renderLogin(); };
  }

  function localProfile() {
    shell('me', `
      <section class="sec" style="margin-top:26px"><div class="kick">This phone belongs to</div><h1>${esc(me.name)}</h1></section>
      <form class="card" id="nm" style="margin-top:18px"><label for="nmi">Your name<input type="text" id="nmi" maxlength="40" value="${esc(me.name)}"></label>
        <div><button class="btn small" type="submit">Save name</button></div></form>
      <section class="outline" style="margin-top:18px"><h3>Your answers live on this phone</h3>
        <p>Nothing leaves this phone. If you delete the app or clear Safari’s website data, it’s gone, so save a backup now and then.</p>
        <div class="row"><button class="btn small" type="button" id="dl">Save a backup file</button><button class="btn ghost small" type="button" id="cp">Copy backup</button></div>
        <label for="rs" style="margin-top:8px">Restore from a backup<input type="file" id="rs" accept=".json,application/json,text/plain"></label>
        <label for="rt">Or paste a copied backup<textarea id="rt" style="min-height:60px"></textarea></label>
        <div><button class="btn ghost small" type="button" id="rb">Restore pasted backup</button></div><p class="err" id="berr"></p></section>
      <section class="outline" style="margin-top:18px"><h3>Put Trailhead on your home screen</h3>
        <p><b>iPhone:</b> open this page in Safari, tap the Share button, then Add to Home Screen.</p>
        <p><b>Android:</b> open the browser menu, then Install app or Add to Home screen.</p></section>`);
    const err = m => { document.getElementById('berr').textContent = m; };
    document.getElementById('nm').onsubmit = e => { e.preventDefault(); if (self.TrailheadLocal.setName(nmi.value)) { toast('Saved'); boot(); } };
    document.getElementById('dl').onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([self.TrailheadLocal.exportText()], { type: 'application/json' }));
      a.download = `trailhead-backup-${new Date().toLocaleDateString('en-CA')}.json`;
      document.body.appendChild(a); a.click(); a.remove();
    };
    document.getElementById('cp').onclick = async () => {
      try { await navigator.clipboard.writeText(self.TrailheadLocal.exportText()); toast('Backup copied. Paste it in a note to keep it.'); }
      catch (e) { err('This browser wouldn’t copy. Use Save a backup file instead.'); }
    };
    const restore = t => {
      try { self.TrailheadLocal.importText(t); toast('Backup restored'); boot(); }
      catch (e) { err(e.message || 'That backup couldn’t be read.'); }
    };
    document.getElementById('rs').onchange = async e => { const f = e.target.files[0]; if (f) restore(await f.text()); };
    document.getElementById('rb').onclick = () => restore(document.getElementById('rt').value);
  }

  function renderWelcome() {
    $app.innerHTML = `${TOPO}<form class="login" id="wf" style="position:relative;z-index:1">
      <div class="brand" style="font-size:44px">${MARK}<span>TRAILHEAD</span></div>
      <p class="verse">“But seek first His kingdom and His righteousness, and all these things will be added to you.”<cite>Matthew 6:33</cite></p>
      <label for="wn">What’s your first name?<input type="text" id="wn" maxlength="40" autocapitalize="words"></label>
      <button class="btn" type="submit">Start</button>
      <p class="muted">Your study notes, goals and check-ins save on this phone only.</p><p class="err" id="werr"></p></form>`;
    document.getElementById('wf').onsubmit = e => {
      e.preventDefault();
      if (self.TrailheadLocal.setName(wn.value)) boot();
      else document.getElementById('werr').textContent = wn.value.trim() ? 'This phone wouldn’t save. Check that private browsing is off.' : 'Type your name first.';
    };
  }

  function renderLogin() {
    $app.innerHTML = `${TOPO}<form class="login" id="lf" style="position:relative;z-index:1">
      <div class="brand" style="font-size:44px">${MARK}<span>TRAILHEAD</span></div>
      <p class="verse">“But seek first His kingdom and His righteousness, and all these things will be added to you.”<cite>Matthew 6:33</cite></p>
      <label for="ln">Your name<input type="text" id="ln" autocomplete="username" autocapitalize="words"></label>
      <label for="lp">Password<input type="password" id="lp" autocomplete="current-password"></label>
      <button class="btn" type="submit">Sign in</button><p class="err" id="lerr"></p></form>`;
    document.getElementById('lf').onsubmit = async e => {
      e.preventDefault();
      try { await api('POST', '/api/login', { name: ln.value, password: lp.value }); boot(); }
      catch (x) { document.getElementById('lerr').textContent = x.message; }
    };
  }

  // ---------- routing ----------
  function go(h) { location.hash = h; }
  async function route() {
    if (!me) return;
    const [a, b] = (location.hash.slice(1) || 'home').split('/');
    try {
      if (a === 'study' && b) await session(Number(b));
      else if (a === 'study') await studyList();
      else if (a === 'goals') await goals(b);
      else if (a === 'edit') await editGoal(b);
      else if (a === 'basecamp') await basecamp(b);
      else if (a === 'me') profile();
      else await home();
      window.scrollTo(0, 0);
    } catch (e) { if (me) toast(e.message); }
  }
  async function boot() {
    try { const r = await api('GET', '/api/me'); me = r.me; family = r.family; route(); }
    catch (e) { if (LOCAL) renderWelcome(); else if (!me) renderLogin(); }
  }
  addEventListener('hashchange', route);
  if (!DEMO && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  boot();
}
