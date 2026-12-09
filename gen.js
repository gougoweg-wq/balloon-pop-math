// Волна: цель + набор верных и неверных выражений для шариков. Работает и в node.
export const R = (a, b, rnd = Math.random) => a + Math.floor(rnd() * (b - a + 1));
export const pick = (arr, rnd = Math.random) => arr[Math.floor(rnd() * arr.length)];
const D = { easy: 0, medium: 1, hard: 2 };
const by = (diff, arr) => arr[D[diff]];
const gcd = (a, b) => b ? gcd(b, a % b) : a;

// Рациональные числа {n,d} — чтобы сравнивать дроби точно
const Q = (n, d = 1) => { const g = gcd(Math.abs(n), Math.abs(d)) || 1; return { n: n / g, d: d / g }; };
const qEq = (a, b) => a.n * b.d === b.n * a.d;
const qLabel = q => q.d === 1 ? String(q.n) : `${q.n}/${q.d}`;

const near = (G, diff, r) => { const d = pick(by(diff, [[1, 2, 1, 2, 3], [1, 2, 10, 1, 3], [1, 2, 10, 100, 5]]), r); return G + (r() < 0.5 ? -d : d); };

// Каждый генератор: (G, diff, r, want) → {label, v} где v — значение (Q) или корень уравнения
const gens = {
  add(G, diff, r, want) {
    const T = want ? G : near(G, diff, r); if (T < 2) return null;
    const a = R(1, T - 1, r); return { label: `${a} + ${T - a}`, v: Q(T) };
  },
  sub(G, diff, r, want) {
    const T = want ? G : near(G, diff, r); if (T < 0) return null;
    const b = R(1, by(diff, [10, 60, 400]), r); return { label: `${T + b} − ${b}`, v: Q(T) };
  },
  mul(G, diff, r, want) {
    const fs = []; for (let a = 2; a <= G / 2; a++) if (G % a === 0 && G / a <= 12 && a <= 12) fs.push(a);
    if (!fs.length) return null;
    const a = pick(fs, r); let b = G / a;
    if (!want) { b = b + pick([-1, 1], r); if (b < 2) b = G / a + 1; }
    // тройное произведение — и у верных, и у неверных, чтобы вид не выдавал ответ
    if (diff === 'hard' && r() < 0.35) { const fs2 = []; for (let c = 2; c < b; c++) if (b % c === 0) fs2.push(c); if (fs2.length) { const c = pick(fs2, r); return { label: `${a} × ${c} × ${b / c}`, v: Q(a * b) }; } }
    return { label: `${a} × ${b}`, v: Q(a * b) };
  },
  div(G, diff, r, want) {
    const T = want ? G : G + pick([-1, 1, 2, -2], r); if (T < 1) return null;
    const b = R(2, by(diff, [5, 9, 12]), r); return { label: `${T * b} ÷ ${b}`, v: Q(T) };
  },
  mix(G, diff, r, want) {
    const k = pick(['add', 'sub', 'mul', 'div', ...(diff === 'hard' ? ['two'] : [])], r);
    if (k !== 'two') return gens[k](G, diff, r, want);
    const T = want ? G : near(G, diff, r); const c = R(1, Math.max(1, T - 4), r), rest = T - c;
    const fs = []; for (let a = 2; a <= 9; a++) if (rest % a === 0 && rest / a <= 12 && rest / a >= 2) fs.push(a);
    if (!fs.length) return null; const a = pick(fs, r); return { label: `${a} × ${rest / a} + ${c}`, v: Q(T) };
  },
  frac(G, diff, r, want) { // G — дробь {n,d}
    let v = G;
    if (!want) {
      const opts = [Q(G.n + 1, G.d), Q(Math.max(1, G.n - 1), G.d), Q(G.n, G.d + 1), Q(G.n, Math.max(2, G.d - 1)), Q(G.d - G.n, G.d), Q(G.n + 1, G.d + 1)].filter(q => !qEq(q, G) && q.n > 0 && q.n < q.d);
      if (!opts.length) return null; v = pick(opts, r);
    }
    if (diff === 'hard' && r() < 0.4) { // сумма двух дробей
      const k = R(2, 3, r), den = v.d * k, num = v.n * k; if (num < 2) return null;
      const a = R(1, num - 1, r);
      return { label: `${a}/${den} + ${num - a}/${den}`, v };
    }
    const k = R(by(diff, [2, 2, 2]), by(diff, [4, 6, 9]), r);
    return { label: `${v.n * k}/${v.d * k}`, v };
  },
  pct(G, diff, r, want) {
    const T = want ? G : near(G, diff, r); if (T < 1) return null;
    const ps = by(diff, [[50, 10, 100], [25, 20, 50, 10, 75], [5, 15, 20, 40, 60, 30, 120, 150]]).filter(p => (T * 100) % p === 0 && T * 100 / p <= 2000);
    if (!ps.length) return null; const p = pick(ps, r); return { label: `${p}% {of} ${T * 100 / p}`, v: Q(T) };
  },
  eq(G, diff, r, want) { // v — корень
    const x = want ? G : G + pick([-1, 1, 2, -2], r); if (x < 0) return null;
    const a = R(2, by(diff, [5, 9, 6]), r), b = R(1, by(diff, [9, 20, 15]), r);
    const k = pick(by(diff, [['add', 'sub'], ['mul', 'lin', 'add'], ['linm', 'par', 'both']]), r);
    const L = {
      add: () => `x + ${b} = ${x + b}`,
      sub: () => x - b >= 0 ? `x − ${b} = ${x - b}` : null,
      mul: () => `${a}x = ${a * x}`,
      lin: () => `${a}x + ${b} = ${a * x + b}`,
      linm: () => a * x - b >= 0 ? `${a}x − ${b} = ${a * x - b}` : null,
      par: () => `${a}(x + ${b}) = ${a * (x + b)}`,
      both: () => { const c = R(1, a - 1, r); return `${a}x + ${b} = ${c === 1 ? '' : c}x + ${(a - c) * x + b}`; },
    }[k]();
    return L ? { label: L, v: Q(x) } : null;
  },
};

function goalFor(topic, diff, r) {
  switch (topic) {
    case 'add': return R(...by(diff, [[6, 20], [20, 100], [100, 999]]), r);
    case 'sub': return R(...by(diff, [[2, 15], [10, 80], [50, 600]]), r);
    case 'mul': return pick(by(diff, [[6, 8, 10, 12, 16, 18, 20], [12, 18, 20, 24, 30, 36, 40, 48], [24, 36, 48, 60, 72, 84, 90, 96]]), r);
    case 'div': return R(...by(diff, [[2, 5], [2, 9], [3, 12]]), r);
    case 'mix': return R(...by(diff, [[6, 12], [12, 40], [20, 72]]), r);
    case 'frac': { const [n, d] = pick(by(diff, [[[1, 2], [1, 3], [1, 4]], [[2, 3], [3, 4], [2, 5], [3, 5], [1, 2]], [[3, 4], [5, 6], [3, 8], [2, 3], [4, 5], [5, 8]]]), r); return Q(n, d); }
    case 'pct': return pick(by(diff, [[5, 10, 15, 20, 25, 30, 40, 50], [6, 9, 12, 15, 18, 20, 30, 45], [6, 9, 12, 18, 24, 30, 36, 45, 60]]), r);
    case 'eq': return R(...by(diff, [[1, 10], [2, 12], [2, 15]]), r);
  }
}

// Волна: цель и сколько верных надо сбить
export function makeWave(topic, diff, r = Math.random) {
  const G = goalFor(topic, diff, r);
  const g = typeof G === 'object' ? G : Q(G);
  return { topic, diff, goal: g, goalLabel: topic === 'eq' ? `x = ${qLabel(g)}` : qLabel(g), need: by(diff, [4, 5, 6]) };
}

// Следующий шарик: ok — должен ли быть верным
export function makeBalloon(wave, ok, r = Math.random) {
  const G = wave.topic === 'frac' ? wave.goal : wave.goal.n;
  for (let i = 0; i < 200; i++) {
    const b = gens[wave.topic](G, wave.diff, r, ok);
    if (!b) continue;
    const isOk = qEq(b.v, wave.goal);
    if (isOk === ok) return { label: b.label, v: b.v, ok, valueLabel: qLabel(b.v) };
  }
  return makeBalloon(wave, !ok, r);
}
export const ofWord = lang => lang === 'ru' ? 'от' : 'of';
