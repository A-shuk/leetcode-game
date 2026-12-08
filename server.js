// Blind 75 Dungeon local runner. Usage: node server.js  ->  http://localhost:3000
// Needs python3 (or python on Windows) and a JDK (javac + java) on your PATH.
// Runs ONLY on 127.0.0.1. It executes the code you submit, so don't expose it.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const { spawn } = require('child_process');
const PORT = 3000, PY = process.platform === 'win32' ? 'python' : 'python3';

const seq = n => Array.from({ length: n }, (_, i) => i + 1);
// Validators check behaviour, not exact output, so any correct method passes.
const sum2 = (a, t) => ({ in: `${t} ${a.length} ${a.join(' ')}`, ok: o => {
  const [i, j] = o.trim().split(/\s+/).map(Number);
  return Number.isInteger(i) && Number.isInteger(j) && i !== j && i >= 0 && j >= 0 && i < a.length && j < a.length && a[i] + a[j] === t; } });
const dup = (a, e) => ({ in: `${a.length} ${a.join(' ')}`, ok: o => o.trim().toLowerCase() === String(e) });
const par = (s, e) => ({ in: s || '-', ok: o => o.trim().toLowerCase() === String(e) });
const TESTS = [
  [['example', sum2([2, 7, 11, 15], 9)], ['negatives', sum2([-1, -2, -3, -4, -5], -8)], ['duplicates', sum2([3, 3], 6)],
   ['answer not at the start', sum2([3, 2, 4], 6)], ['big input (speed)', sum2(seq(100000), 199999)]],
  [['has duplicate', dup([1, 2, 3, 1], true)], ['all unique', dup([1, 2, 3, 4], false)], ['empty', dup([], false)],
   ['one element', dup([5], false)], ['big input (speed)', dup(seq(200000), false)]],
  [['simple', par('()', true)], ['mixed', par('()[]{}', true)], ['wrong closer', par('(]', false)], ['crossed', par('([)]', false)],
   ['nested', par('{[]}', true)], ['empty', par('', true)], ['unclosed', par('(', false)], ['closer first', par(')', false)],
   ['deep (speed)', par('('.repeat(100000) + ')'.repeat(100000), true)]]
];
const HP = [
  'from user import *\nimport sys\np=sys.stdin.read().split()\nt=int(p[0]);n=int(p[1]);a=list(map(int,p[2:2+n]))\nr=two_sum(a,t)\nprint(r[0],r[1])',
  'from user import *\nimport sys\np=sys.stdin.read().split()\na=list(map(int,p[1:1+int(p[0])]))\nprint(str(bool(contains_duplicate(a))).lower())',
  "from user import *\nimport sys\ns=sys.stdin.read().strip()\ns='' if s=='-' else s\nprint(str(bool(is_valid(s))).lower())"
];
const HJ = [
  'int t=s.nextInt(),n=s.nextInt();int[] a=new int[n];for(int i=0;i<n;i++)a[i]=s.nextInt();int[] r=new Solution().twoSum(a,t);System.out.println(r[0]+" "+r[1]);',
  'int n=s.nextInt();int[] a=new int[n];for(int i=0;i<n;i++)a[i]=s.nextInt();System.out.println(new Solution().containsDuplicate(a));',
  'String q=s.next();if(q.equals("-"))q="";System.out.println(new Solution().isValid(q));'
];
const rot = (n, k) => { const a = seq(n); return a.slice(k).concat(a.slice(0, k)); };
const val = (a, e) => ({ in: `${a.length} ${a.join(' ')}`, ok: o => o.trim() === String(e) });
TESTS.push(
  [['example', val([7, 1, 5, 3, 6, 4], 5)], ['falling prices', val([7, 6, 4, 3, 1], 0)], ['one day', val([1], 0)],
   ['dip then rise', val([2, 4, 1], 2)], ['big input (speed)', val(seq(200000), 199999)]],
  [['rotated', val([4, 5, 6, 7, 0, 1, 2], 0)], ['small', val([3, 4, 5, 1, 2], 1)], ['not rotated', val([11, 13, 15, 17], 11)],
   ['two items', val([2, 1], 1)], ['one item', val([1], 1)], ['big input', val(rot(100000, 37000), 1)]]);
const rd = 'from user import *\nimport sys\np=sys.stdin.read().split()\na=list(map(int,p[1:1+int(p[0])]))\n';
HP.push(rd + 'print(max_profit(a))', rd + 'print(find_min(a))');
const ja = 'int n=s.nextInt();int[] a=new int[n];for(int i=0;i<n;i++)a[i]=s.nextInt();';
HJ.push(ja + 'System.out.println(new Solution().maxProfit(a));', ja + 'System.out.println(new Solution().findMin(a));');
const mainJ = b => `import java.util.*;public class Main{public static void main(String[] x){Scanner s=new Scanner(System.in);${b}}}`;

const run = (cmd, args, cwd, input, ms) => new Promise(res => {
  const p = spawn(cmd, args, { cwd }); let o = '', e = '', t = false;
  const k = setTimeout(() => { t = true; p.kill('SIGKILL'); }, ms);
  p.stdout.on('data', d => o += d); p.stderr.on('data', d => e += d);
  p.on('error', er => { clearTimeout(k); res({ o, e: String(er), t, c: -1 }); });
  p.on('close', c => { clearTimeout(k); res({ o, e, t, c }); });
  p.stdin.on('error', () => {}); p.stdin.end(input == null ? '' : input);
});

async function judge({ lang, level, code }) {
  const T = TESTS[level];
  if (!T || !['py', 'java'].includes(lang) || typeof code !== 'string') return { err: 'Unknown level or language' };
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dg-'));
  try {
    let cmd, args;
    if (lang === 'py') {
      fs.writeFileSync(path.join(d, 'user.py'), code); fs.writeFileSync(path.join(d, 'h.py'), HP[level]); cmd = PY; args = ['h.py'];
    } else {
      fs.writeFileSync(path.join(d, 'Solution.java'), code); fs.writeFileSync(path.join(d, 'Main.java'), mainJ(HJ[level]));
      const c = await run('javac', ['Solution.java', 'Main.java'], d, null, 30000);
      if (c.c !== 0) return { err: (c.e || 'Compile failed').slice(0, 1500) };
      cmd = 'java'; args = ['-Xss64m', 'Main'];
    }
    const results = [];
    for (const [name, t] of T) {
      const r = await run(cmd, args, d, t.in + '\n', 4000); let pass = false, msg = '';
      if (r.t) msg = 'timed out, too slow for the big input';
      else if (r.c !== 0) msg = (r.e.trim().split('\n').pop() || 'crashed').slice(0, 120);
      else { pass = !!t.ok(r.o); if (!pass) msg = `returned "${r.o.trim().slice(0, 40)}"`; }
      results.push({ name, pass, msg });
    }
    return { pass: results.every(x => x.pass), results };
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
}

http.createServer((q, s) => {
  if (q.method === 'POST' && q.url === '/run') {
    let b = ''; q.on('data', c => { b += c; if (b.length > 1e6) q.destroy(); });
    q.on('end', async () => {
      let o; try { o = await judge(JSON.parse(b)); } catch (e) { o = { err: String(e) }; }
      s.setHeader('Content-Type', 'application/json'); s.end(JSON.stringify(o));
    });
    return;
  }
  if (q.url === '/' || q.url === '/index.html') { s.setHeader('Content-Type', 'text/html; charset=utf-8'); return s.end(fs.readFileSync(path.join(__dirname, 'index.html'))); }
  s.statusCode = 404; s.end('Not found');
}).listen(PORT, '127.0.0.1', () => console.log(`Dungeon runner ready: http://localhost:${PORT}`));