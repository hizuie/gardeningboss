'use strict';
// The row of buttons above the game.
const TOOLS = (() => {
  const bar = document.getElementById('tools'), groups = {}, all = []; for (const n of ['fight', 'outfit', 'sound', 'size']) { const g = groups[n] = document.createElement('div'); g.className = 'group'; g.hidden = true; bar.append(g); }
  // on(): whether the button is lit
  function add(group, label, title, act, on = null) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.title = title; b.addEventListener('click', () => { act(); draw(); }); groups[group].append(b); groups[group].hidden = false; all.push({ b, on, was: null });
  }
  function draw() { for (const t of all) if (t.on) { const v = !!t.on(); if (v !== t.was) { t.was = v; t.b.classList.toggle('on', v); t.b.setAttribute('aria-pressed', v); } } }
  const label = document.createElement('span'); label.textContent = 'Size'; groups.size.append(label);
  add('outfit', 'Check Gardening Clothes', 'Your own Habbo in the gardening outfit', () => GAME.toggleClothes(), () => GAME.look().clothes.open);
  return { add, draw, bar };
})();
