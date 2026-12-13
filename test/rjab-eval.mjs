// Lance l'examen de Rjab : DATABASE_URL=... node test/rjab-eval.mjs [-v]
import { CORPUS } from './rjab-corpus.mjs';
import { rjabAnswer } from '../src/api.js';
import { detectLang } from '../src/assistant.js';
let ok = 0, n = 0; const fails = [];
for (const [text, e] of CORPUS) {
  if (!Object.keys(e).length) continue;
  n++;
  const r = await rjabAnswer(text, 'fr', null);
  const f = r.filters || {}; const errs = [];
  const want = e.i === 'price' ? ['price'] : [e.i];
  if (e.i && !want.includes(r.intent)) errs.push(`intent ${r.intent}≠${e.i}`);
  if (e.c && f.category !== e.c) errs.push(`cat ${f.category}≠${e.c}`);
  if (e.g && f.governorate !== e.g) errs.push(`gov ${f.governorate}≠${e.g}`);
  if (e.max && f.max !== e.max) errs.push(`max ${f.max}≠${e.max}`);
  if (e.q && !e.q.test(f.q || '')) errs.push(`q «${f.q}»`);
  if (e.L && detectLang(text, 'fr') !== e.L) errs.push(`lang ${detectLang(text, 'fr')}≠${e.L}`);
  if (errs.length) fails.push(`✗ ${text}  →  ${errs.join(', ')}  | ${String(r.reply).slice(0, 70)}`); else ok++;
}
console.log(fails.join('\n'));
console.log(`\nScore : ${ok}/${n} (${Math.round(100 * ok / n)} %)`);
process.exit(0);
