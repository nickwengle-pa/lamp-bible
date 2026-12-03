/**
 * Lamplight: an oil lamp at the foot of a path of nine stepping stones
 * (Psalm 119:105, a lamp to my feet). The pointer picks how far along the path
 * the light reaches:  every stone up to it rises into a
 * flight of steps climbing to it, staggered out from the stone picked; the ones beyond lie flat. At
 * rest only the first three steps are lit and the flame holds the bright
 * stroke. The slider is how high a lit step rises.
 *
 * The pattern: discrete items (Riffle's clock) on a ground-plane hit test
 * against the stones' resting centres, which never move.
 */
import HL from "./kernel.js";

const {
  Cam, clamp, facing, fillet, fit, hull, open, poly, proj, rings, ringAt, rrect, circ, run, unproj,
  tdone, tset, tval, tween, disposer, mk, pointer, put, register, solid, prism,
} = HL;

const N = 9, REST_A = 2, BASE = 2.2, SW = 17, SD = 14;

/** Stone i's centre: a gentle S from the lamp at the front left, up and away to the right. */
function centre(i) {
  const t = i / (N - 1), w = 14 * Math.sin(Math.PI * 1.6 * t + 0.3);
  return [26 + 16 * t + 0.7 * w, 138 - 222 * t + 0.7 * w];
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let rise = value;

  const C = Cam(45, 0.5, 1.45);
  const L = [8, 170]; // the lamp, just in front of the first stone
  fit(C, [[14, 128, 0], [60, -100, 0], [60, -100, 14], [L[0] - 12, L[1] + 12, 0], [L[0] + 12, L[1] + 12, 0], [L[0], L[1] - 30, 38], [60, -100, 16]], 200, 166);
  const P = proj(C), front = facing(C);

  const stones = [];
  for (let i = 0; i < N; i++) {
    const [cx, cy] = centre(i), w = SW - (i % 2) * 2, d = SD + (i % 3 === 1 ? 2 : 0);
    const [ring, inner] = rings(cx - w / 2, cy - d / 2, cx + w / 2, cy + d / 2, 4, 1.2);
    stones.push({ i, cx, cy, ring, inner, z: tween(i <= REST_A ? 1 : 0), drawn: NaN });
  }
  // Back to front: ascending x + y.
  const order = stones.slice().sort((a, b) => a.cx + a.cy - (b.cx + b.cy));
  const g = mk("g", {}, svg);
  for (const s of order) s.el = solid(g);

  // The lamp: spout first (it points up the path, away from us), the flame over its tip, then the bowl.
  const lamp = mk("g", {}, g);
  const [spR, spI] = rings(L[0] - 4.5, L[1] - 28, L[0] + 4.5, L[1] - 7, 4, 1.2);
  put(solid(lamp), prism(P, front, spR, spI, 2.5, 7.5));
  const tip = P(L[0], L[1] - 25, 7.7), k = 2.1;
  const at = (pts) => pts.map(([x, y]) => [tip[0] + x * k, tip[1] + y * k]);
  const flame = mk("path", { d: poly(fillet(at([[0, -15], [3.8, -5], [2.4, 0], [-2.4, 0], [-3.8, -5]]), [0.8, 6, 3, 3, 6])), class: "sil hi" }, lamp);
  mk("path", { d: poly(fillet(at([[0, -8], [1.6, -3], [1, 0], [-1, 0], [-1.6, -3]]), [0.5, 3, 1.4, 1.4, 3])), class: "nf lo" }, lamp);
  // the bowl: squat and round, narrower at the top, its rim a crease and its filling hole a ring
  const ring = (r, n, dx = 0) => circ(r, n).map((q) => ({ ...q, u: q.u + L[0] + dx, v: q.v + L[1] + 2 }));
  const foot = ring(9, 20), top = ring(12, 20), rim = ring(10.6, 20);
  put(solid(lamp), {
    sil: poly(hull(ringAt(P, foot, 0).concat(ringAt(P, top, 8)))),
    crease: open(ringAt(P, run(rim, front), 8)),
  });
  mk("path", { d: poly(ringAt(P, ring(3, 12, -2), 8)), class: "nf lo" }, lamp);

  let reach = REST_A;
  /** How high stone i stands when lit: a flight climbing from the lamp to the farthest lit stone. */
  const lit = (i) => rise * (0.3 + 0.7 * (i + 1) / (reach + 1));

  function draw(s, now) {
    const h = BASE + tval(s.z, now) * lit(s.i);
    if (h === s.drawn) return;
    s.drawn = h;
    put(s.el, prism(P, front, s.ring, s.inner, 0, h));
  }

  const B = register(stage, (_dt, now) => {
    let moving = false;
    for (const s of stones) { draw(s, now); if (!tdone(s.z, now)) moving = true; }
    return moving;
  });
  bag.add(B.unregister);

  let act = -1;
  /** Lights the path up to stone a (-1 returns to rest), staggered out from the stone picked. */
  function setActive(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : REST_A;
    reach = a >= 0 ? a : REST_A;
    act = a;
    for (const s of stones) {
      tset(s.z, s.i <= reach ? 1 : 0, now, Math.abs(s.i - from) * 45);
      s.el.sil.classList.toggle("hi", s.i === a);
      s.drawn = NaN;
    }
    flame.classList.toggle("hi", a < 0);
    read.textContent = a < 0 ? "rest" : `step ${a + 1}`;
    B.wake();
  }

  /** The stone whose resting centre is nearest the pointer on the ground; -1 when none is near. */
  function hit(p) {
    const [x, y] = unproj(C, p[0], p[1], 0);
    let best = -1, bd = 26;
    for (const s of stones) { const d = Math.hypot(s.cx - x, s.cy - y); if (d < bd) { bd = d; best = s.i; } }
    return best;
  }

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());
  B.wake();

  return {
    set: (v) => { rise = v; for (const s of stones) s.drawn = NaN; B.wake(); },
    destroy: bag.dispose,
  };
}

/** The figure, in the shape `hairline-create` writes; mounted by components/HairlineFigure. */
export default {
  name: "lamplight",
  means: "A lamp at the foot of a path: the pointer sets how far its light reaches, and the lit stones rise into a flight of steps.",
  rules: [1, 2, 4, 5],
  range: [5, 10, 16],
  tour: [[150, 190], [230, 140], [300, 96], null],
  mount,
};
