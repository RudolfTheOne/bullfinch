// In-browser smoke test of the wired-up app: ?selftest=1&fresh=1
// Drives the real DOM (clicks, pointer drags) and prints PASS/FAIL lines into <pre id="selftest">.

const sleep = ms => new Promise(r => setTimeout(r, ms));
// Wait on the audio clock: under headless virtual time, timers run fast but audio runs in real time.
async function waitAudio(host, sec) {
  const ctx = host.context();
  const t = ctx.currentTime;
  for (let n = 0; n < 400000 && ctx.currentTime - t < sec; n++) await sleep(4);
}

export async function run(cc) {
  const { S } = cc;
  const out = window.__selftestProgress = [];
  const ok = (name, cond, extra = '') => out.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
  const $ = s => document.querySelector(s);
  const click = el => el && el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  const names = () => S.song.sections[S.si].chords.map(c => c.root.l + ':' + c.q + ':' + c.beats).join(' ');
  const errors = [];
  window.addEventListener('error', e => errors.push(e.message));
  try {
    // The song map starts closed; the rest of the test needs its cards.
    const mapClosed = $('#sectionMap').hidden;
    const mapAt = $('#mapBtn').getBoundingClientRect().top;
    if (mapClosed) click($('#mapBtn'));
    ok('song map opens under its button, which stays put', mapClosed && !$('#sectionMap').hidden && $('#mapBtn').getBoundingClientRect().top === mapAt);

    // Section switching through the map.
    click(document.querySelector('[data-sec="1"]'));
    ok('switch to verse', S.si === 1);
    const n0 = S.song.sections[1].chords.length;

    // Select a chord on the stage → ghosts appear.
    click(document.querySelector('#stage .gem[data-part="body"][data-idx="2"]'));
    const w0 = $('#stage svg').getAttribute('width'), bars0 = document.querySelectorAll('#stage .bar-num').length;
    ok('select chord: change mode, replacements in a pop-up under it', S.sel?.idx === 2 && S.edMode === 'replace' && document.querySelectorAll('#chordPop [data-alt]').length >= 5 && !document.querySelector('#stage .ghost'));
    ok('replace list rated', S.replaceList.length >= 5);

    // Pointing at a candidate previews it in the chord's own slot; nothing moves, the section keeps its bars.
    const over0 = el => el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    over0(document.querySelector('#chordPop [data-alt="2"]'));
    const pv = document.querySelector('#stage .preview');
    ok('preview in place', !!pv && $('#stage svg').getAttribute('width') === w0 && document.querySelectorAll('#stage .bar-num').length === bars0 && pv.textContent.includes(S.ghostList[2].name), pv?.textContent);
    document.querySelector('#chordPop [data-alt="2"]').dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
    ok('preview gone after leaving', !document.querySelector('#stage .preview'));

    // Click a candidate: count stays, chord changes, selection stays on the same place.
    const c2 = JSON.stringify(S.song.sections[1].chords[2]);
    click(document.querySelector('#chordPop [data-alt="0"]'));
    ok('replace from candidate chip', S.song.sections[1].chords.length === n0 && JSON.stringify(S.song.sections[1].chords[2]) !== c2 && S.sel.idx === 2);

    // Hover: one chord, once per entry (moving inside the ghost does not restart it), no sequence.
    const calls = { one: 0, seq: 0 };
    const a0 = cc.host.audition, s0 = cc.host.auditionNotes;
    cc.host.audition = (...x) => { calls.one++; return a0(...x); };
    cc.host.auditionNotes = (...x) => { calls.seq++; return s0(...x); };
    S.hoverGhost = null;
    // A preview needs the pointer to have moved (listening.js), as it does when a person points at something.
    const move = () => document.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, screenX: Math.random() * 1000, screenY: Math.random() * 1000 }));
    const over = el => { move(); el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); };
    const chip = document.querySelector('#chordPop [data-alt="1"]');
    over(chip); over(chip.querySelector('b')); over(chip.querySelector('.alt-tag'));
    await sleep(500);
    ok('hover plays one chord once', calls.one === 1 && calls.seq === 0, JSON.stringify(calls));
    await sleep(500);
    const atRest = calls.one;
    document.querySelectorAll('#sidePanel [data-sug]')[1]?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    await sleep(400);
    ok('a page that changes under a pointer at rest plays nothing', calls.one === atRest, JSON.stringify(calls));
    click(document.querySelector('#sidePanel [data-sugplay="1"]'));
    ok('▶ plays it in context', calls.seq === 1);
    // A chord of the song: moving between the shapes of its crystal keeps the sound coming; clicking it after
    // pointing at it does not strike it a second time.
    const gemAt = i => document.querySelector(`#stage .gem[data-part="body"][data-idx="${i}"]`);
    const shapes = gemAt(4).querySelectorAll('polygon, path'), heard0 = calls.one;
    over(shapes[0]);
    shapes[0].dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: shapes[1] }));
    shapes[1].dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: shapes[0] }));
    await sleep(400);
    const pointed = calls.one - heard0;
    click(gemAt(4));
    await sleep(400);
    ok('a pointed-at chord sounds once, also when clicked', pointed === 1 && calls.one - heard0 === 1, `${pointed} ${calls.one - heard0}`);
    click(gemAt(2));
    cc.host.audition = a0; cc.host.auditionNotes = s0;

    // Insert mode from the editor, then insert from a ghost.
    click(document.querySelector('#editor [data-edmode="insert"]'));
    ok('insert mode', S.edMode === 'insert' && document.querySelectorAll('#stage .ghost').length >= 3);
    click(document.querySelector('#stage .ghost[data-i="0"]'));
    ok('insert from ghost', S.song.sections[1].chords.length === n0 + 1 && S.sel.idx === 3);

    // Replace via the side panel.
    click(document.querySelector('#editor [data-edmode="replace"]'));
    S.tab = 'suggest'; cc.render();
    const before = JSON.stringify(S.song.sections[1].chords[3]);
    click(document.querySelector('#sidePanel [data-sugins="0"]'));
    ok('replace in the middle', JSON.stringify(S.song.sections[1].chords[3]) !== before && S.song.sections[1].chords.length === n0 + 1);

    // Length via editor.
    const b0 = S.song.sections[1].chords[3].beats;
    click(document.querySelector('#editor [data-len="-1"]'));
    ok('shorten by snap', S.song.sections[1].chords[3].beats === b0 - 1);

    // Resize by dragging the tile edge.
    const h = document.querySelector('#stage .resize[data-part="body"][data-idx="0"]');
    const r = h.getBoundingClientRect();
    const ppb = S.geometry.ppb;
    const pd = (type, x) => h.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: r.top + r.height / 2, pointerId: 1 }));
    const bb = S.song.sections[1].chords[0].beats;
    pd('pointerdown', r.left);
    $('#stage').dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.left + ppb * 2.1, clientY: r.top, pointerId: 1 }));
    $('#stage').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: r.left + ppb * 2.1, clientY: r.top, pointerId: 1 }));
    await sleep(10);
    ok('drag right edge resizes', S.song.sections[1].chords[0].beats === bb + 2, `${bb} → ${S.song.sections[1].chords[0].beats}`);

    // Delete + undo + redo.
    const cnt = S.song.sections[1].chords.length;
    S.sel = { part: 'body', idx: 3 }; cc.render();
    click(document.querySelector('#editor [data-act-delete]'));
    ok('delete', S.song.sections[1].chords.length === cnt - 1);
    click($('#undoBtn'));
    ok('undo', S.song.sections[1].chords.length === cnt);
    click($('#redoBtn'));
    ok('redo', S.song.sections[1].chords.length === cnt - 1);

    // Zoom slider: the element survives redraws, so a drag is never cut.
    const zEl = $('#zoom'), ppb0 = S.geometry.ppb;
    zEl.value = '30'; zEl.dispatchEvent(new Event('input', { bubbles: true }));
    ok('zoom slider keeps working', $('#zoom') === zEl && S.geometry.ppb === 30, ppb0 + ' → ' + S.geometry.ppb);
    S.zoom = null;

    // "+ chord" at the end of the section opens insert branches.
    S.sel = null; S.ghostsOpen = false; cc.render();
    click(document.querySelector('#stage [data-act="append"]'));
    ok('append marker', S.ghostsOpen && S.edMode === 'insert' && !S.sel && document.querySelectorAll('#stage .ghost').length >= 3);

    // The last chord and every suggestion after it are in view together, in a short and in a long section.
    {
      const section = S.song.sections[S.si], all = section.chords, box = $('#stageScroll').getBoundingClientRect();
      const inView = el => { const r = el.getBoundingClientRect(); return r.left >= box.left && r.right <= box.right; };
      for (const [chords, zoom] of [[all.slice(0, 1), null], [all, 56]]) {
        section.chords = chords; S.zoom = zoom; S.sel = null; S.ghostsOpen = false; cc.render();
        click(document.querySelector('#stage [data-act="append"]'));
        const last = [...document.querySelectorAll(`#stage .gem[data-idx="${chords.length - 1}"], #stage [data-act="chord"][data-idx="${chords.length - 1}"]`)];
        const ghosts = [...document.querySelectorAll('#stage .ghost > circle')];
        ok(`"+ chord" after ${chords.length}: the last chord stays in view`, last.length && last.every(inView) && ghosts.length >= 3 && ghosts.every(inView), 'scrolled by ' + $('#stageScroll').scrollLeft);
      }
      section.chords = all; S.zoom = null;
    }

    {
      // With the twist there are six suggestions: the last one is in view too.
      const { parseChord } = await import('../engine/chords.js'), { parseKey } = await import('../engine/keys.js'), was = JSON.stringify(S.song), box = $('#stageScroll').getBoundingClientRect();
      const section = S.song.sections.at(-1), si = S.si;
      S.si = S.song.sections.length - 1; section.key = parseKey('C'); section.texture = 0; section.chords = [parseChord('C'), parseChord('F')]; S.sel = null; S.ghostsOpen = false; cc.render();
      click($('#stage [data-act="append"]'));
      const right = [...document.querySelectorAll('#stage .ghost > circle')].map(g => g.getBoundingClientRect().right);
      ok('six suggestions, one a twist, all in view', right.length === 6 && S.ghostList.at(-1).slot === 'twist' && Math.max(...right) <= box.right + 1, `${right.length}, ${Math.round(Math.max(...right))} / ${Math.round(box.right)}`);
      S.song = JSON.parse(was); S.si = si; S.ghostsOpen = false;
    }

    S.sel = null; cc.render();
    ok('roll shows the section', document.querySelectorAll('#roll .roll-chord').length === S.viewModel.body.length);

    // A note of the piano roll moved by hand.
    {
      const { notePlaces, voiceSong } = await import('../engine/song.js');
      // A chord whose top note has a place above it, within the drawing.
      const at = voiceSong(S.song)[S.si].body.findIndex((v, i) => { const k = v.upper.length - 1; return notePlaces(S.song, S.si, i, k).some(m => m > v.upper[k] && m <= Math.min(77, v.upper[k] + 5)); });
      const chord = () => S.song.sections[S.si].chords[at], top = () => [...document.querySelectorAll(`#roll [data-idx="${at}"] [data-voice]`)].at(-1);
      const send = (el, type, y, buttons = 1) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, buttons, clientX: 0, clientY: y }));
      const was = JSON.stringify(S.song), high = $('#roll svg').getAttribute('height'), heard = [], play = cc.host.audition;
      cc.host.audition = notes => heard.push(notes);
      const drag = (to, type) => { const y = top().getBoundingClientRect().top; send(top(), 'pointerdown', y); send(document, 'pointermove', y + to); const d = S.noteDrag, h = $('#roll svg').getAttribute('height'); send(document, type, y + to); return { d, h }; };
      drag(-30, 'pointercancel');
      ok('a note let go by the system stays', JSON.stringify(S.song) === was && !S.pointerBusy && !S.noteDrag);
      { const y = top().getBoundingClientRect().top, key = (k, more) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...more }));
        send(top(), 'pointerdown', y); send(document, 'pointermove', y - 30); send(document, 'pointermove', y - 40, 0);
        ok('a note let go outside the window is dropped', !S.noteDrag && !S.pointerBusy && JSON.stringify(S.song) === was);
        send(top(), 'pointerdown', y); send(document, 'pointermove', y - 30); key('z', { metaKey: true });
        ok('no undo under a note in the hand', !!S.noteDrag && JSON.stringify(S.song) === was);
        key('Escape');
        ok('Esc puts a note back', !S.noteDrag && JSON.stringify(S.song) === was);
        // Playing goes on into another section while a note is held.
        const play0 = cc.host.play; let beat; cc.host.play = (_, o) => { beat = o.onBeat; };
        const si = S.si; S.si = 0; S.sel = null; click($('#playSong')); S.si = si; cc.render();
        send(top(), 'pointerdown', y); send(document, 'pointermove', y - 30); beat(0);
        ok('playing does not change the section under a note in the hand', S.si === si && !!S.noteDrag);
        send(document, 'pointercancel', y); beat(0);
        ok('and goes on after it', S.si === 0);
        cc.host.play = play0; click($('#playSong')); S.si = si; S.sel = null; S.ghostsOpen = false; cc.render(); await sleep(5); }
      heard.length = 0;
      const { d, h } = drag(-30, 'pointerup');
      ok('drag a note: the chord is heard, the drawing keeps its size', d.moved && d.places.length > 1 && heard.length === 1 && h === high, `${heard.length} heard, ${high} → ${h}`);
      ok('the chord keeps the notes given by hand', chord().voicing.locked && String(chord().voicing.up) === String(d.voicing.upper) && !!$(`#roll [data-release="${at}"]`) && !S.pointerBusy, chord().voicing.up.join(' '));
      await sleep(5);
      click($(`#roll [data-release="${at}"]`));
      ok('↺ gives the choice back', !chord().voicing.locked && !$('#roll [data-release]') && S.sel === null);
      const y = top().getBoundingClientRect().top; send(top(), 'pointerdown', y); send(document, 'pointerup', y);
      ok('a click on a note selects its chord', S.sel?.idx === at);
      cc.host.audition = play; await sleep(5);
      click($('#undoBtn')); click($('#undoBtn')); S.sel = null; S.ghostsOpen = false; cc.render();
    }

    // Drag a chord from the replacement row onto another chord on the stage: it replaces that chord.
    {
      S.si = 1; S.sel = null; cc.render();
      const before = S.song.sections[1].chords.map(c => c.beats).join(',');
      click(document.querySelector('#stage .gem[data-part="body"][data-idx="2"], #stage [data-act="chord"][data-part="body"][data-idx="2"]'));
      const chip = document.querySelector('#chordPop [data-alt]');
      const target = document.querySelector('#stage [data-act="chord"][data-part="body"][data-idx="0"]');
      const dt = new DataTransfer();
      const want = S.ghostList[+chip.dataset.alt].name;
      chip.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
      target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      const marked = !!document.querySelector('#stage .drop-target');
      target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      const v = S.viewModel;
      ok('drag chord onto stage replaces it', marked && v.body[0].name === want && S.song.sections[1].chords.map(c => c.beats).join(',') === before, v.body[0].name + ' vs ' + want);
      click($('#undoBtn'));
    }
    // "More options": the whole pool by kind, beyond the few best.
    {
      S.tab = 'suggest'; S.sel = null; S.ghostsOpen = true; S.moreOpen = false; cc.render();
      ok('more options list', S.moreList.length >= 10 && document.querySelectorAll('#sidePanel [data-more]').length === S.moreList.length && document.querySelectorAll('#sidePanel .more-group').length >= 2);
    }
    // Any chord typed by name goes in after the end of the section; a wrong name says so.
    {
      S.sel = null; S.edMode = 'insert'; cc.render();
      const n = S.song.sections[S.si].chords.length;
      const f = document.querySelector('#sidePanel [data-chordtype]');
      f.querySelector('input').value = 'Xq7'; f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      ok('typed chord: unknown name is reported', S.typedError && S.song.sections[S.si].chords.length === n);
      const f2 = document.querySelector('#sidePanel [data-chordtype]');
      f2.querySelector('input').value = 'Dm'; f2.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      const last = S.song.sections[S.si].chords.at(-1);
      ok('a typed chord stays as written', last.tex === 0 && (sec => sec.texture > 0)(S.song.sections[S.si]) && S.viewModel.body.at(-1).name === 'Dm', S.viewModel.body.at(-1).name);
      ok('typed chord inserted', S.song.sections[S.si].chords.length === n + 1 && last.root.l === 1 && last.root.a === 0, JSON.stringify(last.root) + last.q);
      click($('#undoBtn'));
    }
    // Grab a chord on the stage and drop it between two others: it moves; Alt copies.
    {
      S.si = 1; S.sel = null; S.ghostsOpen = false; cc.render();
      // What the pointer meets in the middle of every tile and crystal must belong to the chord (not a ring or a shadow).
      const hits = [...document.querySelectorAll('#stage .tile polygon, #stage .gem[data-act="chord"]')].map(el => {
        const r = el.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!h?.closest('[data-act="chord"]');
      });
      ok('tile and crystal centres take the pointer', hits.length >= 10 && hits.every(Boolean), hits.join(','));
      const before = S.song.sections[1].chords.map(c => c.root.l + c.q);
      const gem = i => document.querySelector(`#stage .gem[data-act="chord"][data-idx="${i}"]`);
      const cx = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
      const [x0, y0] = cx(gem(0)), [x3] = cx(gem(3)), [x4] = cx(gem(4));
      const pe = (el, type, x, y, alt = false) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 1, button: 0, altKey: alt }));
      pe(gem(0), 'pointerdown', x0, y0); pe($('#stage'), 'pointermove', (x3 + x4) / 2, y0);
      const markShown = !document.querySelector('#moveMark').hidden;
      const carried = Math.abs(cx(gem(0))[0] - (x3 + x4) / 2) < 2, promised = document.querySelector('#moveLabel').textContent;
      pe($('#stage'), 'pointerup', (x3 + x4) / 2, y0);
      const after = S.song.sections[1].chords.map(c => c.root.l + c.q);
      ok('the dragged crystal follows the pointer', carried);
      ok('the label names the place it lands on', promised.endsWith('position 4'), promised);
      ok('drag chord to another place', markShown && after[3] === before[0] && after[0] === before[1] && after.length === before.length && S.sel?.idx === 3, after.join(' '));
      click($('#undoBtn'));
      const [y0b] = [cx(gem(0))[1]];
      pe(gem(0), 'pointerdown', x0, y0b); pe($('#stage'), 'pointermove', (x3 + x4) / 2, y0b, true); pe($('#stage'), 'pointerup', (x3 + x4) / 2, y0b, true);
      ok('alt-drag copies the chord', S.song.sections[1].chords.length === before.length + 1 && S.song.sections[1].chords[4].root.l + S.song.sections[1].chords[4].q === before[0]);
      click($('#undoBtn'));
    }
    // The section's ending in words on the stage, numbered repeated kinds, tooltips that appear.
    {
      S.si = 2; S.sel = null; cc.render();
      const chip = document.querySelector('#stage .exit-chip');
      ok('ending in words', !!chip && /→/.test(chip.textContent) && !document.querySelector('#stage .phrase-badge'), chip?.textContent);
      ok('repeated kinds numbered', /2/.test(document.querySelector('#viewBar h2').textContent));
      const an = document.querySelector('#stage .anchor-mark');
      an.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      await new Promise(r => setTimeout(r, 400));
      ok('anchor tooltip appears', !document.querySelector('#tip').hidden && /common tone/.test(document.querySelector('#tip').textContent), document.querySelector('#tip').textContent);
      document.body.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      S.si = 1; cc.render();
    }
    ok('stage legend', /⌂/.test(document.querySelector('#stageLegend').textContent));
    ok('axis words explain themselves', document.querySelectorAll('#stage .axis-key[data-tip]').length === 3);
    // Sections: an outro is added at the end; dragging a card moves it.
    {
      S.si = 0; cc.render();
      const n0 = S.song.sections.length;
      const sel = document.querySelector('#secAdd'); sel.value = 'outro'; sel.dispatchEvent(new Event('change', { bubbles: true }));
      ok('outro goes to the end', S.song.sections.length === n0 + 1 && S.song.sections.at(-1).kind === 'outro' && S.si === n0);
      // Empty section after another: the previous chord is a playable crystal.
      const pg = document.querySelector('#stage [data-act="portplay"]');
      let played = 0; const a1 = cc.host.audition; cc.host.audition = (...x) => { played++; return a1(...x); };
      click(pg);
      cc.host.audition = a1;
      ok('previous chord is playable', !!pg && played === 1);
      const cards = () => [...document.querySelectorAll('#sectionMap [data-sec]')];
      const dt = new DataTransfer();
      const last = cards().at(-1), first = cards()[0];
      last.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
      const r = first.getBoundingClientRect();
      first.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 2, clientY: r.top + 5 }));
      const shown = first.classList.contains('drop-before');
      first.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 2, clientY: r.top + 5 }));
      ok('drag section card to the start', shown && S.song.sections[0].kind === 'outro');
      click($('#undoBtn')); click($('#undoBtn'));
      ok('undo section changes', S.song.sections.length === n0 && S.song.sections.at(-1).kind !== 'outro');
    }
    S.si = 1; S.sel = null; S.ghostsOpen = false; cc.render();

    // Palette (grid + circle) insert.
    S.tab = 'palette'; cc.render();
    const c1 = S.song.sections[1].chords.length;
    click(document.querySelector('#sidePanel [data-pal="0:3"]'));
    ok('palette grid insert', S.song.sections[1].chords.length === c1 + 1);
    click(document.querySelector('#sidePanel [data-palview="circle"]'));
    click(document.querySelector('#sidePanel [data-circle="outer:0"]'));
    ok('circle insert', S.song.sections[1].chords.length === c1 + 2);

    // 16-bar cap.
    let guard = 0;
    while (S.song.sections[1].chords.reduce((a, c) => a + c.beats, 0) + 4 <= 64 && guard++ < 20) click(document.querySelector('#sidePanel [data-circle="outer:1"]'));
    const beforeCap = S.song.sections[1].chords.length;
    click(document.querySelector('#sidePanel [data-circle="outer:1"]'));
    ok('section capped at 16 bars', S.song.sections[1].chords.length === beforeCap);
    S.zoom = 40; cc.render();
    ok('zoomed in, the stage scrolls', $('#stageScroll').scrollWidth > $('#stageScroll').clientWidth);
    S.zoom = null;

    // Right click on a section: the same as its small buttons.
    {
      const menu = $('#sectionMenu'), names = () => S.song.sections.map(s => s.kind).join(), before = names(), count = S.song.sections.length, active = S.song.sections[S.si].id;
      const open = i => { const card = document.querySelector(`[data-sec="${i}"]`); return card.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 200 })); };
      ok('section menu opens instead of the browser\'s', !open(0) && !menu.hidden && menu.querySelector('[data-secact="moveLeft"]').disabled);
      click(menu.querySelector('[data-secact="duplicate"]'));
      ok('duplicate from the menu', menu.hidden && S.song.sections.length === count + 1 && S.si === 1 && S.song.sections[0].kind === S.song.sections[1].kind);
      open(1); click(menu.querySelector('[data-secact="delete"]'));
      ok('delete from the menu', names() === before);
      S.si = S.song.sections.findIndex(s => s.id === active); cc.render();
      open(0); click(menu.querySelector('[data-secact="moveRight"]'));
      ok('moving keeps the open section', names() !== before && S.song.sections[S.si].id === active);
      click($('#undoBtn')); click($('#undoBtn')); click($('#undoBtn'));
      S.si = S.song.sections.findIndex(s => s.id === active); cc.render();
    }
    // The piano roll comes first: the stage gets only what is left of the panel.
    {
      const panel = $('.center'), stage = $('#stage').offsetHeight;
      panel.style.flex = 'none'; panel.style.height = '1100px'; cc.render();
      const high = $('#stage').offsetHeight;
      ok('a higher window: the whole piano roll, then a larger stage', high > stage && panel.scrollHeight <= panel.clientHeight + 1, `${stage} → ${high}, ${panel.scrollHeight} / ${panel.clientHeight}`);
      panel.style.height = '760px'; cc.render();
      ok('at a middle height the roll still fits', panel.scrollHeight <= panel.clientHeight + 1, `${$('#stage').offsetHeight}, ${panel.scrollHeight} / ${panel.clientHeight}`);
      panel.style.flex = panel.style.height = ''; cc.render();
    }
    // Section key change keeps degrees.
    click(document.querySelector('[data-sec="0"]'));
    const k = $('#keyTonic'), intro = () => S.song.sections[0], chordsNow = () => JSON.stringify(intro().chords.map(({ voicing, ...c }) => c)), written = chordsNow();
    k.value = [...k.options].find(o => o.textContent === 'C').value;
    k.dispatchEvent(new Event('change', { bubbles: true }));
    ok('section key change', intro().key.tonic.l === 0 && intro().key.mode === 'minor', intro().key.mode);

    // Scale menu: six scales on the tonic, five with the same notes; a choice closes it.
    click($('#undoBtn'));
    click($('#modeBtn'));
    ok('scale menu opens', document.querySelectorAll('.mode-row').length === 6 && document.querySelectorAll('.mode-same button').length === 5);
    click(document.querySelector('.mode-same [data-setkey$=":major"]'));
    ok('a scale with the same notes keeps every chord', intro().key.mode === 'major' && intro().key.tonic.l === 0 && chordsNow() === written && !document.querySelector('.mode-pop'));
    click($('#modeBtn')); click(document.querySelector('.mode-row[data-setkey$=":mixolydian"]'));
    ok('another scale on the same tonic', intro().key.mode === 'mixolydian' && intro().key.tonic.l === 0 && /C Mixolydian: \d+ chords? changed/.test($('#status').textContent), $('#status').textContent);
    S.tab = 'palette'; S.palView = 'grid'; S.sel = null; cc.render();
    ok('the palette follows the scale', [...document.querySelectorAll('#sidePanel .pal-row:first-child .pal-name')].map(e => e.textContent).join(' ') === 'C Dm E° F Gm Am B♭');
    S.tab = 'modulate'; click(document.querySelector('[data-sec="1"]')); click(document.querySelector('[data-modpick]'));
    ok('keys to modulate into, seen from a mode', document.querySelectorAll('#sidePanel [data-modkey]').length === 27, document.querySelectorAll('#sidePanel [data-modkey]').length);
    click(document.querySelector('[data-sec="0"]')); click($('#modeBtn'));
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    ok('a press elsewhere closes the scale menu', !document.querySelector('.mode-pop'));

    // How a section comes in: one click sets the key, the chords that lead there and one step of undo.
    { const whole = () => JSON.stringify(S.song.sections.map(x => [x.id, x.key, x.repeats, x.arrival, x.chords.map(c => [c.root, c.q, c.bass, c.beats, c.role, c.voicing])]));
      const mood = id => click(document.querySelector(`#transPop [data-mood="${id}"]`)), isOpen = () => !$('#transPop').hidden;
      const { undo } = await import('../ui/state.js');
      click(document.querySelector('[data-sec="3"]'));
      const chorus = S.song.sections[3].id, at = () => S.song.sections.findIndex(x => x.id === chorus), into = () => S.song.sections[at()];
      click(document.querySelector('#stageHead [data-trans]'));
      ok('the window for how a section comes in opens by the key', isOpen() && document.querySelectorAll('#transPop [data-mood]').length === 4 && !!document.querySelector('#transPop [data-mood="same"].on'), $('#transPop').textContent);
      const before = whole(), steps = undo.length;
      let sounded = 0; const play0 = cc.host.auditionNotes; cc.host.auditionNotes = n => { sounded = n.length; };
      mood('lift');
      ok('Lift: a tone up, led into, and heard', isOpen() && into().key.tonic.l === 6 && S.song.sections[at() - 1].chords.some(c => c.role === 'bridge') && sounded > 0, $('#transPop').textContent);
      mood('surprise'); click(document.querySelector('[data-smooth]'));
      ok('without the smooth way in no chords are put in', into().arrival?.path === 'direct' && !S.song.sections[at() - 1].chords.some(c => c.role === 'bridge'));
      mood('brighter'); click(document.querySelector('[data-smooth]'));
      ok('however much is tried, it is one step of undo', undo.length === steps + 1, `${steps} → ${undo.length}`);
      mood('same');
      ok('Same key is the song as it was', whole() === before);
      mood('lift');
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      ok('Esc puts everything back', !isOpen() && whole() === before && undo.length === steps);
      click(document.querySelector('#stageHead [data-trans]')); mood('lift');
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      ok('a press elsewhere keeps it', !isOpen() && into().key.tonic.l === 6 && /from/.test(document.querySelector('#stageHead [data-trans]').textContent), document.querySelector('#stageHead [data-trans]').textContent);
      click($('#undoBtn'));
      ok('and one undo takes it back', whole() === before);
      ok('the same window from the stage, both ways, and from the map', document.querySelectorAll('#stage [data-trans]').length === 2 && document.querySelectorAll('#sectionMap .sec-join').length === S.song.sections.length - 1);
      click(document.querySelector('#stage [data-trans="4"]'));
      ok('from the end of a section it is about the next one', isOpen() && S.trans.id === S.song.sections[4].id);
      click(document.querySelector('[data-transdone]'));
      // The section before repeats: only its last time through gets the chords.
      S.song.sections[2].repeats = 2; cc.render();
      const count = S.song.sections.length;
      click(document.querySelector('#stageHead [data-trans]')); mood('lift'); mood('surprise');
      ok('a repeated section before: split once', S.song.sections.length === count + 1 && S.song.sections[S.si].id === chorus && S.si === 4);
      mood('same');
      ok('and merged again', S.song.sections.length === count && S.song.sections[2].repeats === 2 && S.si === 3);
      click(document.querySelector('[data-transdone]'));
      S.song.sections[2].repeats = 1; cc.host.auditionNotes = play0; }
    // Smoothing the voices: only when there is something to smooth, and undone in one step.
    { const button = () => document.querySelector('[data-smoothvoices]'), notes = () => JSON.stringify(sec3().chords.map(c => [c.voicing.bass, c.voicing.up])), sec3 = () => S.song.sections[S.si];
      const written3 = () => JSON.stringify(sec3().chords.map(({ voicing, ...c }) => c));
      const { smoothVoicings } = await import('../engine/song.js');
      smoothVoicings(S.song, S.si); cc.render();
      ok('nothing to smooth: the button is off', button().disabled);
      const smooth = notes(), last = sec3().chords.at(-1).voicing;
      last.up = last.up.map(n => n + 12); cc.render();
      const rough = notes(), chords3 = written3();
      ok('something to smooth: the button is on', !button().disabled);
      click(button());
      ok('Smooth the voices changes notes, not chords', notes() === smooth && written3() === chords3 && button().disabled && /1 chord changed/.test($('#status').textContent), $('#status').textContent);
      click($('#undoBtn'));
      ok('and undo brings the old notes back', notes() === rough);
      click($('#redoBtn')); }
    // More…: every key and all the ways there.
    click(document.querySelector('#stageHead [data-trans]')); click(document.querySelector('[data-transmore]'));
    const g = [...document.querySelectorAll('#sidePanel [data-modkey]')].find(b => b.querySelector('b').textContent === 'Em');
    ok('More… opens all keys in the side panel', !!g && $('#transPop').hidden && !document.querySelector('.side-tab[data-tab="modulate"]'));
    click(g);
    ok('paths listed, the keys out of the way', S.modPaths?.length === 7 && !document.querySelector('#sidePanel [data-modkey]') && !!document.querySelector('[data-modpick]'), S.modPaths?.filter(p => p.available).map(p => p.id).join(','));
    const ai = S.modPaths.findIndex(p => p.available && p.id === 'pivot');
    click(document.querySelector(`#sidePanel [data-pathapply="${ai}"]`));
    ok('modulation applied', S.song.sections[3].arrival?.path === 'pivot' && S.song.sections[3].key.tonic.l === 2 && !!document.querySelector('.path-card.used'));
    ok('bridge chords in previous section', S.song.sections[2].chords.some(c => c.role === 'bridge'));
    click(document.querySelector('#sidePanel [data-modremove]'));
    ok('modulation removed', !S.song.sections[3].arrival && !S.song.sections[2].chords.some(c => c.role === 'bridge'));
    click(document.querySelector('[data-modback]'));
    ok('and back to the suggestions', S.tab === 'suggest');

    // Section ops.
    const ns = S.song.sections.length;
    const sel = $('#secAdd'); sel.value = 'outro'; sel.dispatchEvent(new Event('change', { bubbles: true }));
    ok('add section', S.song.sections.length === ns + 1 && S.ghostsOpen);
    click(document.querySelector(`[data-secmove="${S.si}:-1"]`));
    ok('move section', S.song.sections[S.si].kind === 'outro');

    // JSON round-trip through the real serializer.
    const { toJSON, fromJSON, compileSequence } = await import('../engine/song.js');
    const back = fromJSON(toJSON(S.song));
    ok('json round-trip', toJSON(fromJSON(toJSON(back))) === toJSON(back) && JSON.stringify(compileSequence(back)) === JSON.stringify(compileSequence(S.song)));

    // Playback (no sound needed): steps advance and stop.
    click(document.querySelector('[data-sec="1"]'));
    S.song.tempo = 200;
    const loopWidth = $('#playSec').offsetWidth;
    click($('#playSec'));
    await waitAudio(cc.host, 3.2);
    ok('loop section plays', !!S.play && S.playStep >= 1, 'step ' + S.playStep);
    ok('play button turns into stop, keeping its width', $('#playSec .lbl.on').textContent.includes('■') && $('#playSec').offsetWidth === loopWidth);
    click($('#playSec'));
    ok('stop', !S.play && !$('#playSec .lbl.on').textContent.includes('■'));
    S.song.tempo = 220;
    click($('#playSong'));
    await waitAudio(cc.host, 2.4);
    ok('song from here plays', S.play?.mode === 'song' && S.playStep >= 1, JSON.stringify({ play: S.play?.mode, step: S.playStep, sel: S.sel, si: S.si, n: S.play?.events?.length }));
    click($('#playSong'));
    ok('song stops', !S.play);
    click($('#repeatBtn'));
    ok('repeat switches off', !S.repeat && $('#repeatBtn').textContent.includes('off'));
    click($('#repeatBtn'));

    // More room for the stage: without the map and the panel, and with a long section fitted.
    click($('#mapBtn'));
    ok('song map closes', $('#sectionMap').hidden);
    const hideAt = $('#sideHide').getBoundingClientRect();
    click($('#sideHide'));
    ok('side panel closes', getComputedStyle($('.side')).display === 'none');
    const showAt = $('#sideShow').getBoundingClientRect();
    ok('the button that brings it back is in the same corner', Math.abs(showAt.right - hideAt.right) < 12 && Math.abs(showAt.top - hideAt.top) < 12, `${Math.round(hideAt.right)},${Math.round(hideAt.top)} / ${Math.round(showAt.right)},${Math.round(showAt.top)}`);
    click($('#sideShow'));
    S.zoom = null; S.sel = null; S.ghostsOpen = false; cc.render();
    ok('a full 16-bar section fits', S.viewModel.totalBeats >= 60 && $('#stageScroll').scrollWidth <= $('#stageScroll').clientWidth + 1, S.viewModel.totalBeats + ' beats, ' + $('#stageScroll').scrollWidth + '/' + $('#stageScroll').clientWidth);

    // Between two chords the playhead moves over a drawing that stays.
    S.si = 1; S.sel = null; cc.render();
    click($('#playSec'));
    await waitAudio(cc.host, 0.3);
    const still = $('#stage svg'), headAt = () => $('#stage .playhead line')?.getAttribute('x1'), head0 = headAt();
    await waitAudio(cc.host, 0.4);
    ok('only the playhead is redrawn between chords', !!head0 && $('#stage svg') === still && headAt() !== head0, head0 + ' → ' + headAt());
    click($('#playSec'));
    // From a later chord the playhead starts at that chord.
    S.sel = { part: 'body', idx: 2 }; cc.render();
    click($('#playSong'));
    await waitAudio(cc.host, 0.3);
    ok('song from a chord: the playhead is at that chord', S.playBeat >= S.song.sections[1].chords.slice(0, 2).reduce((a, c) => a + c.beats, 0), String(S.playBeat));
    click($('#playSong'));
    // Along with the DAW it moves on every report, also with a chord selected (as after deleting one).
    { const { onTransport } = await import('../ui/playback.js'), was = { follow: S.follow, transport: S.transport, playMode: S.playMode };
      S.follow = true; S.playMode = 'section'; S.sel = { part: 'body', idx: 1 }; S.ghostsOpen = true; cc.render();
      const from = S.timeline.find(e => e.si === S.si).startBeat, report = b => onTransport({ playing: true, bpm: 100, beat: from + b });
      report(0.5);
      const svg = $('#stage svg'), at = [headAt()];
      for (const b of [1, 1.5]) { report(b); at.push(headAt()); }
      ok('the playhead runs smoothly with a chord selected', at.every(Boolean) && new Set(at).size === 3 && $('#stage svg') === svg, at.join(' → '));
      onTransport({ playing: false, bpm: 100, beat: null });
      Object.assign(S, was, { sel: null, ghostsOpen: false, playing: null, playBeat: null }); cc.render(); }
    // A resize that the system interrupts leaves nothing behind.
    S.sel = null; cc.render();
    { const h = document.querySelector('#stage [data-act="resize"]'), r = h.getBoundingClientRect(), b0 = S.song.sections[1].chords[+h.dataset.idx].beats;
      const ev = (type, x) => h.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: r.top + 2, pointerId: 1 }));
      const stage = $('#stage'), capture = stage.setPointerCapture; stage.setPointerCapture = () => {};
      ev('pointerdown', r.left); stage.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + 4 * S.geometry.ppb, pointerId: 1 }));
      stage.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 })); stage.setPointerCapture = capture;
      ok('an interrupted resize is undone', !S.pointerBusy && S.song.sections[1].chords[+h.dataset.idx].beats === b0); await sleep(5); }

    // Playing patterns: the other view of a section.
    S.si = 1; S.sel = null; cc.render();
    click(document.querySelector('[data-mainview="patterns"]'));
    ok('patterns view opens', $('.work').hidden && !$('#patterns').hidden && document.querySelectorAll('#patterns [data-pattern]').length >= 5 && document.querySelectorAll('.busy-col').length === 4);
    click(document.querySelector('[data-kind="arp"]'));
    let heard = null; const n1 = cc.host.auditionNotes; cc.host.auditionNotes = notes => { heard = notes; };
    move();
    document.querySelector('[data-pattern="arp-up"]').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    await new Promise(r => setTimeout(r, 400));
    cc.host.auditionNotes = n1;
    ok('pointing at a pattern plays it on the chords', heard?.length > 12 && S.song.sections[1].pattern === null);
    click(document.querySelector('[data-pattern="arp-up"]'));
    ok('click uses it in this section only', S.song.sections[1].pattern === 'arp-up' && S.song.sections[2].pattern === null && !!document.querySelector('.pattern.on[data-pattern="arp-up"]'));
    // The same from the stage: the selected chord has a short list of its own.
    {
      click(document.querySelector('[data-mainview="chords"]'));
      const chord = i => S.song.sections[1].chords[i], pop = $('#patternPop');
      click(document.querySelector('#stage .gem[data-idx="3"]'));
      click($('[data-patternmenu]'));
      ok('patterns open for the selected chord', !pop.hidden && pop.querySelectorAll('[data-pattern]').length >= 10 && $('#chordPop').hidden && pop.textContent.includes(S.viewModel.body[3].name));
      const choice = pop.querySelector('[data-pattern]:not([data-pattern="arp-up"])').dataset.pattern;
      click(pop.querySelector(`[data-pattern="${choice}"]`));
      ok('a pattern chosen on the stage', chord(3).pattern === choice && S.song.sections[1].pattern === 'arp-up' && !$('.ed-pattern').textContent.includes('as section') && !!pop.querySelector('.pattern.on'));
      click(pop.querySelector('[data-samepattern]'));
      ok('and given back to the section', !chord(3).pattern);
      click(pop.querySelector('[data-allpatterns]'));
      ok('the selected chord goes along to all patterns', S.mainView === 'patterns' && S.patternChord === 3 && !!document.querySelector('[data-patternfor="3"].on'));
      click(document.querySelector('[data-mainview="chords"]'));
      ok('and back', S.sel?.idx === 3 && pop.hidden);
      click($('#undoBtn')); click($('#undoBtn'));
      S.sel = null; S.ghostsOpen = false;
      click(document.querySelector('[data-mainview="patterns"]'));
    }
    // One chord can have a pattern of its own.
    click(document.querySelector('[data-patternfor="2"]'));
    click(document.querySelector('[data-kind="pulse"]'));
    click(document.querySelector('[data-pattern="pulse-quarters"]'));
    ok('the view says what the choice is for', document.querySelectorAll('.pat-for .on').length === 1 && /bar 3 · Quarters/.test($('.pat-for .on').textContent) && /only/.test($('#patterns').textContent), $('.pat-for .on').textContent);
    ok('a pattern for one chord', S.song.sections[1].chords[2].pattern === 'pulse-quarters' && S.song.sections[1].pattern === 'arp-up' && document.querySelector('[data-patternfor="2"] small') && $('#viewBar').textContent.includes('+ 1 other'));
    click(document.querySelector('[data-patternreset]'));
    ok('and back to the one of the section', !S.song.sections[1].chords[2].pattern && !document.querySelector('[data-patternreset]'));
    click($('#undoBtn')); click($('#undoBtn'));
    click(document.querySelector('[data-patternfor="section"]'));
    click(document.querySelector('[data-patternall]'));
    ok('use in every section', S.song.sections.every(x => x.pattern === 'arp-up'));
    click($('#undoBtn')); click($('#undoBtn'));
    ok('undo pattern', S.song.sections.every(x => x.pattern === null));
    // Finding a pattern: chips, search, favourites.
    const shown = () => [...document.querySelectorAll('#patterns [data-pattern]')].map(x => x.dataset.pattern);
    click(document.querySelector('[data-kind="hands"]'));
    const everyHand = shown().length;
    click(document.querySelector('[data-chip="group"][data-value="ballad"]'));
    ok('a chip narrows the list', shown().length > 0 && shown().length < everyHand && shown().includes('hands-ballad'));
    click(document.querySelector('[data-chip="length"][data-value="long"]'));
    ok('length filter', shown().join() === 'hands-breathing', shown().join());
    const field = $('#patternSearch');
    field.focus(); field.value = 'ghost'; field.dispatchEvent(new Event('input', { bubbles: true }));
    ok('search keeps its field and the length filter', $('#patternSearch') === field && document.activeElement === field && !shown().length);
    click(document.querySelector('[data-chip="length"][data-value=""]'));
    ok('search looks through every kind', shown().includes('pulse-ghosts') && document.activeElement?.id === 'patternSearch', shown().join());
    const chosen = S.song.sections[1].pattern;
    click(document.querySelector('[data-like="pulse-ghosts"]'));
    click(document.querySelector('[data-kind="liked"]'));
    ok('favourites, without choosing the pattern', shown().join() === 'pulse-ghosts' && S.song.sections[1].pattern === chosen && $('#patternSearch').value === '');
    click(document.querySelector('[data-like="pulse-ghosts"]'));
    click(document.querySelector('[data-kind="hands"]'));
    click(document.querySelector('[data-pattern="hands-comp"]'));
    ok('a pattern brings its swing', S.song.sections[1].swing === null && /full/.test(document.querySelector('[data-swing="auto"]').textContent));
    click(document.querySelector('[data-swing="0"]'));
    ok('the user decides', S.song.sections[1].swing === 0);
    click($('#undoBtn')); click($('#undoBtn'));
    click(document.querySelector('[data-mainview="chords"]'));
    ok('back to chords', !$('.work').hidden && $('#patterns').hidden);

    // Example song follows the chosen genre.
    const fam = $('#genreFam'); fam.value = 'retro'; fam.dispatchEvent(new Event('change', { bubbles: true }));
    const sub = $('#genreSub'); sub.value = 'retro.synthwave'; sub.dispatchEvent(new Event('change', { bubbles: true }));
    click($('#demoBtn'));
    ok('example keeps genre', S.song.genre === 'retro.synthwave' && S.song.sections.length === 6 && $('#genreSub').value === 'retro.synthwave', S.song.genre);
    const first = JSON.stringify(S.song.sections.map(x => x.chords.map(c => c.root.l + c.q)));
    let differs = false;
    for (let i = 0; i < 4 && !differs; i++) { click($('#demoBtn')); differs = JSON.stringify(S.song.sections.map(x => x.chords.map(c => c.root.l + c.q))) !== first; }
    ok('each example is new', differs);
    const key = { tonic: { l: 3, a: 1 }, mode: 'dorian' };
    S.song.sections[S.si].key = key;
    click($('#newBtn'));
    ok('first chords stand alone: no path leads to them from nothing', S.ghostsOpen && document.querySelectorAll('#stage .ghost').length > 2
      && !document.querySelector('#stage .ghost path') && /first chord/.test(document.querySelector('#stage .slot-cap')?.textContent));
    ok('new song keeps genre', S.song.genre === 'retro.synthwave' && S.song.sections.length === 1 && !S.song.sections[0].chords.length);
    ok('new song keeps the key and scale', JSON.stringify(S.song.sections[0].key) === JSON.stringify(key), JSON.stringify(S.song.sections[0].key));
    click($('#undoBtn'));
    ok('undo brings the example back', S.song.sections.length === 6);

    // MIDI keyboard: a pill that is always there, the keys open with the first key played.
    const { K } = await import('../ui/keys.js');
    const { sectionKeys } = await import('../engine/keyboard.js');
    const { chordSymbol } = await import('../engine/chords.js');
    const { effectiveChord } = await import('../engine/keys.js');
    const { host } = cc;
    K.closedByHand = false;
    ok('MIDI pill with “Stay in key” on, keys closed', !!$('#keysPill [data-keys="toggle"]') && $('#keysPill [data-keys="lock"]').classList.contains('on') && $('#keysBar').hidden);
    host.playKey(57, 0.8);
    const keyRect = n => document.querySelector(`#keysBar .key[data-note="${n}"] rect`);
    ok('the first key played opens the keys and lights up', !$('#keysBar').hidden && keyRect(57)?.getAttribute('fill') === '#cfd6ff' && K.live.source === 'left' && K.live.root === 9);
    const labels = () => [...document.querySelectorAll('#keysBar text')].map(x => x.textContent);
    ok('the right hand shows what each modifier gives', ['Base', 'Simple', 'Rich', 'Sus', 'Tension', 'Bass'].every(l => labels().includes(l)), labels().slice(-14).join(' '));
    host.playKey(64, 0.6);
    ok('a modifier changes the chord held', K.live.modifier === 2 && document.querySelector('#keysBar .key[data-note="64"] rect')?.getAttribute('fill') === '#cfd6ff');
    host.playKey(64, 0); host.playKey(57, 0);
    ok('letting go ends it', K.live.source === 'none' && !K.live.held.length);
    // The last chord played is a suggestion at once: rated, explained, marked 🎹, and nothing is added by itself.
    S.sel = null; S.ghostsOpen = false; S.tab = 'suggest'; cc.render();
    const count0 = S.song.sections[S.si].chords.length;
    host.playKey(50, 0.8); host.playKey(69, 0.8); host.playKey(69, 0); host.playKey(50, 0);   // D under Tension: D7
    const offered = S.ghostList[0];
    ok('a chord played on the keyboard is the first suggestion after the section', S.ghostsOpen && offered?.midi && offered.name === K.played?.name && /^D/.test(offered.name) && offered.reason && S.song.sections[S.si].chords.length === count0, offered?.name);
    const diag = `tab ${S.tab} view ${S.mainView} play ${!!S.play} tag ${document.querySelector('#stage .ghost-tag')?.textContent}`;
    // Choosing the next chord, the ones already in the song can still be heard by pointing at them.
    let heardSong = 0;
    const a1 = host.audition;
    host.audition = (...x) => { heardSong++; return a1(...x); };
    const songGem = document.querySelector('#stage .gem[data-part="body"]');
    document.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, screenX: 11, screenY: 22 }));
    songGem.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    await sleep(400);
    host.audition = a1;
    ok('a chord of the song sounds under the pointer while suggestions are open', S.ghostsOpen && heardSong === 1, String(heardSong));
    ok('marked on the stage and in the panel', [...document.querySelectorAll('#stage .ghost-tag')].some(x => x.textContent.includes('🎹')) && !!document.querySelector('#sidePanel .sug-midi'), diag);
    click(document.querySelector('#sidePanel [data-sugins="0"]'));
    const added = S.song.sections[S.si].chords.at(-1), addedSection = S.song.sections[S.si];
    ok('a click puts it at the end of the section', addedSection.chords.length === count0 + 1 && chordSymbol(effectiveChord(added, addedSection.key, addedSection.texture)) === offered.name && !K.played, `${S.song.sections[S.si].chords.length - count0} ${added.root.l} ${added.q}`);
    click($('#undoBtn'));
    click(document.querySelector('#stage .gem[data-part="body"][data-idx="1"]'));
    await sleep(20);   // the plugin learns about the selection once the window has been drawn
    const mark = () => !!document.querySelector('#stage .kb-mark');
    const markIdle = mark();
    host.playKey(64, 0.7);
    const markHeld = mark();
    host.playKey(64, 0);
    const markLetGo = mark();
    host.playKey(50, 0.7);
    const markLeft = mark();
    host.playKey(50, 0);
    ok('the stage marks the selected chord while the right hand changes it, and only then', !markIdle && markHeld && !markLetGo && !markLeft, [markIdle, markHeld, markLetGo, markLeft].join());
    // A key whose chord is not the selected one: the same chord is no change, so it is not offered.
    const section = S.song.sections[S.si], selName = chordSymbol(effectiveChord(section.chords[S.sel.idx], section.key, section.texture));
    const keyRow = sectionKeys(section, {}, { inKeyOnly: K.inKeyOnly });
    const other = [53, 55, 57, 50].find(n => chordSymbol(keyRow[n % 12].variants[0].chord) !== selName);
    host.playKey(other, 0.8); host.playKey(other, 0);
    ok('with a chord selected, the played one is offered in its place', S.edMode === 'replace' && S.ghostList[0]?.midi && S.ghostList[0].name === K.played?.name, `${S.ghostList[0]?.name} ${K.played?.name} ${S.ghostList.map(r => r.name + (r.midi ? '*' : '')).join()}`);
    // It stands in the selected chord's place until Enter or a click keeps it; Esc or a click elsewhere drops it.
    const press = k => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    const selChord = () => JSON.stringify(S.song.sections[S.si].chords[S.sel?.idx ?? 1]);
    const waiting = () => !!document.querySelector('#stage [data-act="keep"]') && !!document.querySelector('#chordPop .pop-hint.keep');
    const kept0 = selChord(), inPlace = waiting();
    await sleep(20);   // the plugin learns that the right hand now changes the waiting chord
    host.playKey(64, 0.7); host.playKey(64, 0);   // E: Rich
    const richWanted = chordSymbol(keyRow[other % 12].variants[2].chord), richGot = K.played?.name;
    ok('while it waits, the right hand alone changes it, not the selected chord', K.pending && richGot === richWanted && waiting() && selChord() === kept0, `${richGot} ${richWanted}`);
    press('Escape');
    ok('a played chord waits in place; Esc leaves the selected one', inPlace && !waiting() && !K.pending && S.sel?.idx === 1 && selChord() === kept0, `${inPlace} ${waiting()}`);
    host.playKey(other, 0.8); host.playKey(other, 0);
    const enterName = K.played?.name, again = waiting();
    press('Enter');
    const enterSec = S.song.sections[S.si];
    ok('Enter keeps it', again && chordSymbol(effectiveChord(enterSec.chords[1], enterSec.key, enterSec.texture)) === enterName && !waiting() && S.sel?.idx === 1, `${again} ${enterName}`);
    const third = [53, 55, 57, 50, 52].find(n => chordSymbol(keyRow[n % 12].variants[0].chord) !== enterName);
    host.playKey(third, 0.8); host.playKey(third, 0);
    const before3 = selChord(), waiting3 = waiting();
    click(document.querySelector('#stage [data-act="bg"]'));
    await sleep(10);
    ok('a click elsewhere drops it', waiting3 && !waiting() && selChord() === before3, String(waiting3));
    click(document.querySelector('#stage .gem[data-part="body"][data-idx="1"]'));
    host.playKey(third, 0.8); host.playKey(third, 0);
    const thirdName = K.played?.name;
    click(document.querySelector('#stage [data-act="keep"]'));
    const clickSec = S.song.sections[S.si];
    ok('a click on it keeps it', chordSymbol(effectiveChord(clickSec.chords[1], clickSec.key, clickSec.texture)) === thirdName && !K.pending, thirdName);
    S.sel = null; S.ghostsOpen = false; K.played = null; cc.render();
    // A black key of the left hand outside the scale is grey and silent in name while “Stay in key” is on.
    const greyKey = [...document.querySelectorAll('#keysBar .key')].find(k => +k.dataset.note < K.split && k.querySelector('rect')?.getAttribute('fill') === '#4a4641');
    const names = () => greyKey ? document.querySelectorAll(`#keysBar .key[data-note="${greyKey.dataset.note}"] text`).length : -1;
    const locked = names();
    click($('#keysPill [data-keys="lock"]'));
    ok('“Stay in key” off: the black keys get chords of their own', !K.inKeyOnly && locked === 0 && names() === 1, `${greyKey?.dataset.note} ${locked} ${names()}`);
    click($('#keysPill [data-keys="lock"]'));
    click(document.querySelector('#keysBar [data-keys="plain"]'));
    ok('plain keyboard', K.mode === 'plain' && !document.querySelector('#keysBar [data-keys="split"]'));
    click(document.querySelector('#keysBar [data-keys="assist"]'));
    click(document.querySelector('#keysBar [data-keys="split"]'));
    host.playKey(55, 0.8); host.playKey(55, 0);
    ok('the split point is set by pressing a key', K.split === 55 && !K.learning, String(K.split));
    K.split = 60;
    click(document.querySelector('#keysBar [data-keys="close"]'));
    host.playKey(48, 0.8); host.playKey(48, 0);
    ok('closed by hand, the keys stay closed', $('#keysBar').hidden);

    // The two sounds: fetched when chosen, changed while a note sounds, and nothing hangs.
    const soundSel = $('#soundSel'), choose = id => { soundSel.value = id; soundSel.dispatchEvent(new Event('change', { bubbles: true })); };
    const until = async test => { for (let n = 0; n < 2000 && !test(); n++) await sleep(5); return test(); };
    ok('the sound is chosen in the top bar; MIDI only needs a DAW', [...soundSel.options].map(o => o.value).join() === 'piano,warm-keys');
    host.context();
    const instrument = host.instrument();
    choose('piano');
    ok('the piano is loaded', await until(() => instrument.playing() === 'piano'), instrument.playing());
    instrument.stopAll();
    await until(() => !instrument.sounding());
    const heldNote = instrument.noteOn(60, 0.7);
    choose('warm-keys');
    ok('and so are the warm keys', S.sound === 'warm-keys' && await until(() => instrument.playing() === 'warm-keys'), instrument.playing());
    ok('a sounding note rings on when the sound changes', instrument.sounding() === 1, String(instrument.sounding()));
    instrument.noteOff(instrument.noteOn(64, 0.7)); instrument.noteOff(heldNote);
    ok('and both end', await until(() => !instrument.sounding()), String(instrument.sounding()));
    choose('piano');

    // Sampler + colour-vision filter.
    click(document.querySelector('.view-tab[data-view="sampler"]'));
    ok('sampler renders', document.querySelectorAll('#sampler svg.stage-svg').length >= 8);
    const cv = $('#cvdSel'); cv.value = 'deutan'; cv.dispatchEvent(new Event('change', { bubbles: true }));
    ok('cvd filter', getComputedStyle($('#sampler')).filter.includes('url'));
  } catch (e) {
    out.push('FAIL exception — ' + e.message + ' ' + (e.stack || '').split('\n')[1]);
  }
  ok('no window errors', !errors.length, errors.join(' | '));
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = out.join('\n');
  document.body.appendChild(pre);
}
