'use strict';
// Music during the fight and a sandstorm in the dust. A browser only plays sound after a click, so everything starts at the first one.
// In the dust, and in the break, the music steps back. The files themselves are made by ../sound/source/make_sound.py
const SOUND = (() => {
  const MUSIC = .55, STORM = .5, BACK = .5;                          // how loud the music and the storm are, and what is left of the music when it steps back
  const EDGE = .25, FILES = { music: ['assets/boss_music.mp3', 3681391 / 44100], storm: ['assets/sandstorm.mp3', 18] };        // an MP3 always has a little silence at both ends, so there is extra sound there and it loops inside that: from EDGE on, so many seconds
  const S = GAME.S, tracks = {}; let ctx = null, main, dull, on = true;
  const glide = (param, to, sec) => { if (param.want === to) return; param.want = to; param.cancelScheduledValues(ctx.currentTime); param.setTargetAtTime(to, ctx.currentTime, sec / 3); };
  function wake() {
    if (ctx) return; const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
    ctx = new Ctx(); main = ctx.createGain(); main.gain.value = on ? 1 : 0; main.connect(ctx.destination); dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 18000; dull.connect(main);
    for (const k in FILES) {
      const t = tracks[k] = { vol: ctx.createGain(), buf: null, src: null }; t.vol.gain.value = 0; t.vol.connect(k === 'music' ? dull : main);
      fetch(FILES[k][0]).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no))).then(b => { t.buf = b; }).catch(e => console.warn('No sound: ' + FILES[k][0], e));
    }
  }
  function play(k, yes, vol, fade) {
    const t = tracks[k]; if (!t.buf) return;
    if (yes && !t.src) { const s = t.src = ctx.createBufferSource(); s.buffer = t.buf; s.loop = true; s.loopStart = EDGE; s.loopEnd = EDGE + FILES[k][1]; s.connect(t.vol); s.start(0, EDGE); }
    glide(t.vol.gain, yes ? vol : 0, fade); if (!yes && t.src && !t.end) { const s = t.src; t.end = setTimeout(() => { s.stop(); s.disconnect(); if (t.src === s) t.src = null; t.end = 0; }, fade * 2000); }
    if (yes && t.end) { clearTimeout(t.end); t.end = 0; }
  }
  function tick() { // every picture: what should be heard now
    if (!ctx) return; const fight = S.mode === 'fight', dust = fight && S.phase === 'dust', calm = dust || fight && S.phase === 'rest';
    play('music', fight, MUSIC * (calm ? BACK : 1), fight ? .8 : 2); play('storm', dust, STORM, dust ? 2 : 2.5); glide(dull.frequency, dust ? 1500 : 18000, 1.5);
  }
  addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });      // the game waits in another tab, and so does the sound
  TOOLS.add('sound', 'Sound', 'Music and sound on or off', () => { on = !on; if (ctx) glide(main.gain, on ? 1 : 0, .15); }, () => on);
  return { tick };
})();
