'use strict';
// The sandstorm and the small sounds. A browser only plays sound after a click, so everything starts at the first one. The files are made by ../sound/source/make_sound.py
const SOUND = (() => {
  const STORM = .24, SMALL = .5;                                    // how loud the storm and the small sounds are: 0 is silent, 1 is as loud as the file
  const EDGE = .25, GUST = 24;                                      // an MP3 always has a little silence at both ends, so the storm has extra sound there and loops inside that: from EDGE on, GUST seconds
  const SFX = { rumble: [.1, .8], stone: [1.05, 2.3], dirt: [3.5, .9], hit: [4.55, .28], weak: [4.98, .9], strike: [6.03, .55], dig: [6.73, 1.1], pop: [7.98, .5], hurt: [8.63, .8], nose: [9.58, 1.2], puff: [10.93, .5], worm: [11.58, .6], gulp: [12.33, .35], win: [12.83, 5.5], boss: [18.48, 4.2] };   // where each one is in sfx.mp3, and how long
  const NOTES = ['weak', 'hurt', 'nose', 'worm', 'win', 'boss'];    // these have a tone and always sound the same; the others are a little different every time
  const FILES = { storm: 'sandstorm', sfx: 'sfx' }, S = GAME.S, bufs = {}, last = {}; let ctx = null, main, gale, storm = null, on = true;
  const glide = (param, to, sec) => { if (param.want === to) return; param.want = to; param.cancelScheduledValues(ctx.currentTime); param.setTargetAtTime(to, ctx.currentTime, sec / 3); };
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  function wake() {
    if (ctx) return; const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
    ctx = new Ctx(); main = gain(on ? 1 : 0, ctx.destination); gale = gain(0, main);
    for (const k in FILES) fetch('assets/' + FILES[k] + '.mp3').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no))).then(b => { bufs[k] = b; }).catch(e => console.warn('No sound: ' + FILES[k], e));
  }
  function tick() { // every picture: the wind blows as long as the dust lasts
    if (!ctx) return; const dust = S.mode === 'fight' && S.phase === 'dust';
    if (dust && !storm && bufs.storm) { storm = ctx.createBufferSource(); storm.buffer = bufs.storm; storm.loop = true; storm.loopStart = EDGE; storm.loopEnd = EDGE + GUST; storm.connect(gale); storm.start(0, EDGE); }
    glide(gale.gain, dust ? STORM : 0, dust ? 4 : 3); if (!dust && storm && gale.gain.value < .0005) { storm.stop(); storm = null; }
  }
  S.cue = k => { // one small sound: the game calls this when something happens
    if (!ctx || !bufs.sfx || ctx.currentTime < (last[k] || 0) + .15) return; last[k] = ctx.currentTime;
    const s = ctx.createBufferSource(), free = !NOTES.includes(k), [from, len] = SFX[k], g = gain(SMALL * (free ? .8 + .2 * Math.random() : 1), main); s.buffer = bufs.sfx; if (free) s.playbackRate.value = .93 + .14 * Math.random(); s.connect(g); s.onended = () => g.disconnect(); s.start(0, from, len + .04);
  };
  addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });      // the game waits in another tab, and so does the sound
  TOOLS.add('sound', 'Sound', 'Sound on or off', () => { on = !on; if (ctx) glide(main.gain, on ? 1 : 0, .15); }, () => on);
  return { tick };
})();
