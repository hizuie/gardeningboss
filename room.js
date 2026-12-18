'use strict';
// The tiles of the Picnic Area and walking over them, as in the hotel: eight directions, half a second per tile, the shortest way,
// and never diagonally past the corner of something you can't walk through.
const ROOM = (() => {
  const key = (d, s) => d + ',' + s, floor = new Set(DATA.walk.map(t => key(...t))), shut = new Map();          // shut: tiles that are closed for now, or by somebody
  const mid = (d, s) => [234 + 16 * d, 316 + 8 * s], free = (d, s) => floor.has(key(d, s)) && !shut.get(key(d, s));
  const close = (t, on = 1) => { const k = key(...t), n = (shut.get(k) || 0) + on; n > 0 ? shut.set(k, n) : shut.delete(k); };
  function at(x, y) { // the tile under a point
    const a = (x - 234) / 32 + (y - 316) / 16, b = (y - 316) / 16 - (x - 234) / 32, A = Math.round(a), B = Math.round(b); return [A - B, A + B];
  }
  const STEP = [[1, 1], [1, -1], [-1, 1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]];
  function steps(d, s) { // where you can go from here. The last four go over a corner: both tiles beside it have to be free
    return STEP.filter(([a, b], i) => free(d + a, s + b) && (i < 4 || (a ? free(d + a / 2, s + 1) && free(d + a / 2, s - 1) : free(d + 1, s + b / 2) && free(d - 1, s + b / 2)))).map(([a, b]) => [d + a, s + b]);
  }
  function path(from, ok, aim) { // breadth first = fewest tiles; of equal ways the straightest
    const seen = new Map([[key(...from), null]]); let edge = [from]; const far = t => { const [x, y] = mid(...t), [u, v] = mid(...aim); return (x - u) ** 2 + 4 * (y - v) ** 2; };
    const back = t => { const w = []; for (let k = key(...t); seen.get(k); k = seen.get(k)) w.push(k.split(',').map(Number)); return w.reverse(); };
    if (ok(from)) return [];
    while (edge.length) {
      const hit = edge.filter(t => t !== from && ok(t)); if (hit.length) return back(hit.sort((a, b) => far(a) - far(b))[0]);
      const next = []; edge.sort((a, b) => far(a) - far(b));
      for (const t of edge) for (const n of steps(...t)) { const k = key(...n); if (!seen.has(k)) { seen.set(k, key(...t)); next.push(n); } }
      edge = next;
    }
    return null;
  }
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  const look = (x0, y0, x1, y1) => ((Math.round(Math.atan2((y1 - y0) * 2, x1 - x0) / (Math.PI / 4)) + 8) % 8 + 1) % 8;  // direction in the hotel's numbers
  return { mid, free, at, path, same, look, close, steps, floor, key };
})();
