// node test/gen.test.mjs — независимая проверка по тексту на шарике
import { makeWave, makeBalloon } from '../gen.js';
function evalExpr(s) { // число из подписи шарика
  s = s.replace(/\{of\}/g, 'от').replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/');
  s = s.replace(/(\d+)% от (\d+)/g, '($1*$2/100)');
  if (!/^[\d\s+\-*/().]+$/.test(s)) throw new Error('bad ' + s);
  return Function('return ' + s)();
}
function roots(s) { // корни уравнения на 0..200
  const f = s.replace(/−/g, '-').replace(/(\d)x/g, '$1*x').replace(/(\d)\(/g, '$1*(');
  const [l, r] = f.split('='); const out = [];
  for (let x = -5; x <= 200; x++) if (Math.abs(Function('x', 'return ' + l)(x) - Function('x', 'return ' + r)(x)) < 1e-9) out.push(x);
  return out;
}
let fails = 0, n = 0;
for (const t of ['add','sub','mul','div','mix','frac','pct','eq']) for (const d of ['easy','medium','hard']) {
  const ex = [];
  for (let w = 0; w < 60; w++) {
    const wave = makeWave(t, d);
    const goal = wave.goal.n / wave.goal.d;
    const seen = new Set();
    for (let i = 0; i < 30; i++) {
      const ok = i % 2 === 0; const b = makeBalloon(wave, ok); n++;
      if (b.ok !== ok) { fails++; console.log('ok flag', t, d, b); }
      seen.add(b.label + b.ok);
      let correct;
      if (t === 'eq') { const rs = roots(b.label); correct = rs.length === 1 && rs[0] === goal; if (rs.length !== 1) { fails++; console.log('eq roots', b.label, rs); } }
      else { const v = evalExpr(b.label); correct = Math.abs(v - goal) < 1e-9; if (v < 0 || !Number.isFinite(v)) { fails++; console.log('neg', t, b.label); } }
      if (correct !== b.ok) { fails++; console.log('MISMATCH', t, d, wave.goalLabel, b); }
      if (w === 0 && i < 6) ex.push((b.ok ? '✓' : '✗') + b.label.replace('{of}', 'от'));
    }
    if ([...seen].filter(s => s.endsWith('true')).length < 2) { fails++; console.log('too few distinct correct', t, d, wave.goalLabel, [...seen]); }
  }
  console.log(t.padEnd(5), d.padEnd(6), ex.join(' | '));
}
console.log(fails ? 'FAIL ' + fails : 'OK ' + n + ' balloons'); process.exit(fails ? 1 : 0);
