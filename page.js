'use strict';
// The page round the game: how large it is (as large as fits, unless you pick a size), the mouse and the clock.
(() => {
  const cv = ENG.cv, load = document.getElementById('load'), SIZES = [1, 1.5, 2, 2.5, 3]; let zoom = 0, used = 1;
  function size() {
    used = zoom || [...SIZES].reverse().find(z => W * z <= innerWidth && H * z <= innerHeight - TOOLS.bar.offsetHeight) || Math.min(innerWidth / W, 1);
    cv.style.width = Math.round(W * used) + 'px'; cv.style.height = Math.round(H * used) + 'px'; TOOLS.draw();
  }
  for (const z of SIZES) TOOLS.add('size', z + 'x', 'The game at ' + z + ' times its size', () => { zoom = z; size(); }, () => used === z);
  addEventListener('resize', size); size();

  const spot = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  cv.addEventListener('pointermove', e => { cv.style.cursor = GAME.hover(...spot(e)); });
  cv.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); GAME.hover(...spot(e)); GAME.click(...spot(e)); cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointerup', () => GAME.release()); cv.addEventListener('pointerleave', () => GAME.hover(-9, -9));

  ENG.init().then(() => {
    load.remove(); if (window.LOCAL && LOCAL.script()) return TOOLS.draw(); GAME.draw(); TOOLS.draw();
    let last = performance.now(), debt = 0; const STEP = 1 / 12;                 // twelve pictures a second, measured in a film of Habbo Origins
    const loop = now => {
      requestAnimationFrame(loop); debt = Math.min(.5, debt + (now - last) / 1000 * GAME.S.speed); last = now; if (debt < STEP) return;
      for (; debt >= STEP; debt -= STEP) GAME.tick(STEP); GAME.draw(); SOUND.tick(); TOOLS.draw();
    };
    requestAnimationFrame(loop);
  }).catch(e => { console.error(e); load.textContent = e.message + '. Open the demo with start.bat, not by double-clicking index.html.'; });
})();
