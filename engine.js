'use strict';
// Pixel drawing for one small-scale room. Everything is drawn 1:1 into one picture; every object knows the y of its front edge on the floor,
// so whoever stands behind a hedge, a table or the mole disappears behind it, pixel by pixel.
const W = 722, H = 489;
const ENG = (() => {
  const cv = document.getElementById('game'), cx = cv.getContext('2d'), img = cx.createImageData(W, H), buf = new Uint32Array(img.data.buffer);
  const zb = new Int16Array(W * H), ids = new Uint8Array(W * H), fog = new Uint32Array(W * H); let room, depth, atlas, AW;
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Could not load ' + src)); i.src = src; });
  const pixels = i => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; };
  async function init() {
    const [r, d, a] = await Promise.all(['assets/room.png', 'assets/depth.png', 'assets/atlas.png'].map(load));
    room = new Uint32Array(pixels(r).buffer); atlas = new Uint32Array(pixels(a).buffer); AW = a.width; const p = pixels(d); depth = new Int16Array(W * H); for (let i = 0; i < W * H; i++) depth[i] = p[i * 4] << 8 | p[i * 4 + 1];
  }
  const rgb = h => { const n = parseInt(h, 16); return (255 << 24 | (n & 255) << 16 | (n >> 8 & 255) << 8 | n >> 16) >>> 0; };
  const over = (t, i, c, a) => { const b = t[i], k = 255 - a; return (255 << 24 | (((c >> 16 & 255) * a + (b >> 16 & 255) * k) / 255) << 16 | (((c >> 8 & 255) * a + (b >> 8 & 255) * k) / 255) << 8 | ((c & 255) * a + (b & 255) * k) / 255) >>> 0; };
  function start() { buf.set(room); zb.set(depth); ids.fill(0); }
  // z: undefined = on top of everything; a number or a list with one number per column = the y of its front edge. clip(x, y) leaves pixels out
  function put(name, x, y, o = {}) {
    const s = DATA.sprites[name]; if (!s) throw new Error('no sprite ' + name);
    const [sx, sy, w, h, ox, oy] = s, t = o.to || buf, X = Math.round(x), Y = Math.round(y) + oy, left = o.flip ? X - ox - w + 1 : X + ox;
    const u0 = Math.max(0, -left), u1 = Math.min(w, W - left), z = o.z;
    for (let v = Math.max(0, -Y); v < h && Y + v < H; v++) for (let u = u0; u < u1; u++) {
      const c = atlas[(sy + v) * AW + sx + (o.flip ? w - 1 - u : u)], a = c >>> 24; if (!a) continue;
      const px = left + u, py = Y + v, i = py * W + px;
      if (o.clip && !o.clip(px, py)) continue;
      if (z !== undefined) { const q = typeof z === 'number' ? z : z[px]; if (q < zb[i]) continue; if (a === 255 && q > 1) zb[i] = q; }
      if (o.id) ids[i] = o.id;
      t[i] = a === 255 && !o.soft ? c : over(t, i, c, a * (o.soft || 1));
    }
  }
  function px(x, y, c, z) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return; const i = y * W + x; if (z !== undefined && z < zb[i]) return; buf[i] = c; }
  function rect(x, y, w, h, c) { for (let v = Math.max(0, y); v < Math.min(H, y + h); v++) for (let u = Math.max(0, x); u < Math.min(W, x + w); u++) buf[v * W + u] = c; }
  function shade(x, y, rx, ry) { x = Math.round(x); y = Math.round(y); for (let v = -ry; v <= ry; v++) for (let u = -rx; u <= rx; u++) if ((u / rx) ** 2 + (v / ry) ** 2 <= 1) { const X = x + u, Y = y + v, i = Y * W + X; if (X >= 0 && X < W && Y >= 0 && Y < H && zb[i] <= 1) buf[i] = over(buf, i, 0, 41); } }
  // the hotel's letters. edge: colour of a one pixel line round them
  const width = (s, f) => [...s].reduce((n, c) => n + (f[c] || f['?'])[0], 0);
  function text(s, x, y, fill, o = {}) {
    const f = o.norm ? DATA.norm : DATA.bold; x = Math.round(o.center ? x - width(s, f) / 2 : o.right ? x - width(s, f) : x); y = Math.round(y); const on = [];
    for (const ch of s) { const g = f[ch] || f['?']; for (let r = 0; r < 14; r++) for (let b = 0; b < 16; b++) if (g[r + 1] >> b & 1) on.push([x + b - 1, y + r - 1]); x += g[0]; }
    if (o.edge) { const e = rgb(o.edge); for (const [a, b] of on) for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) px(a + u, b + v, e); }
    const c = rgb(fill); for (const [a, b] of on) px(a, b, c);
  }
  // a veil over the whole room (the dusk, the dust). strength 0..255, or a list with one number per pixel
  function veil(color, strength) { for (let i = 0; i < W * H; i++) { const a = typeof strength === 'number' ? strength : strength[i]; if (a) buf[i] = over(buf, i, typeof color === 'number' ? color : color[i], a); } }
  return { cv, init, start, put, px, rect, shade, text, width, veil, rgb, fog, ids, zb, show: () => cx.putImageData(img, 0, 0),
    shake: d => { if (d > 0) buf.copyWithin(W, 0, W * (H - 1)); else if (d < 0) buf.copyWithin(0, W); } };                     // the whole room one pixel up or down
})();
