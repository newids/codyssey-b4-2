/* 화면 크기, 색, 그리기 도구. 이 영상과 평가 답변 영상(demo/evaluation)이 함께 쓴다. 데이터 D 는 먼저 정의되어 있어야 한다. */
let g = document.getElementById("c").getContext("2d");  // layer() 가 잠시 다른 캔버스로 바꾼다
const W = 1920, H = 1080, L = 140, R = 1780;
const C = {bg:"#f3f5fb", ink:"#0b1020", mute:"#525c7a", line:"#b9c3e4", pale:"#e2e8f8", before:"#c2570c", beforeT:"#f3c9a6", after:"#1240e0", afterT:"#b9c8fb", stop:"#d5d8df", white:"#ffffff"};
const SANS = 'Pretendard,"Apple SD Gothic Neo","Noto Sans KR",sans-serif', MONO = '"Roboto Mono",Pretendard,monospace';

/* ---------- 도구 ---------- */
const clamp = x => Math.max(0, Math.min(1, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const out = x => 1 - Math.pow(1 - x, 4);
const io = x => x < .5 ? 8 * x ** 4 : 1 - Math.pow(-2 * x + 2, 4) / 2;
const mix = (a, b, k) => a + (b - a) * k;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const blend = (a, b, k) => { const p = hex(a), q = hex(b); return "#" + p.map((v, i) => Math.round(mix(v, q[i], k)).toString(16).padStart(2, "0")).join(""); };
const font = o => `${o.w || 500} ${o.s || 30}px ${o.m ? MONO : SANS}`;
function width(s, o) { g.font = font(o); g.letterSpacing = (o.s >= 60 ? -o.s * .02 : 0) + "px"; return g.measureText(s).width; }
function text(s, x, y, o = {}) {
  const a = o.a ?? 1; if (a <= 0) return 0;
  const w = width(s, o);
  g.save(); g.globalAlpha *= a; g.fillStyle = o.c || C.ink; g.textAlign = o.al || "left"; g.textBaseline = "alphabetic";
  g.fillText(s, x, y); g.restore(); return w;
}
/* 글줄이 자기 줄 아래에서 올라온다. k: 등장 0..1, q: 퇴장 0..1 */
function rise(s, x, y, o, k, q = 0) {
  if (k <= 0 || q >= 1) return;
  const z = o.s || 30;
  g.save(); g.beginPath(); g.rect(0, y - z * 1.02, W, z * 1.36); g.clip();
  text(s, x, y + (1 - out(k)) * z * 1.35 - io(q) * z * 1.35, o); g.restore();
}
function line(pts, c, w = 6, dash) {
  if (pts.length < 2) return;
  g.save(); g.strokeStyle = c; g.lineWidth = w; g.lineCap = dash ? "butt" : "round"; g.lineJoin = "round"; if (dash) g.setLineDash(dash);
  g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); g.restore();
}
function dot(x, y, r, c, stroke, sw = 5) {
  if (r <= 0) return;
  g.beginPath(); g.arc(x, y, r, 0, 7); if (c) { g.fillStyle = c; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = sw; g.stroke(); }
}
function box(x, y, w, h, r, c, stroke, sw = 5) {
  if (w <= 0 || h <= 0) return;
  g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); if (c) { g.fillStyle = c; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = sw; g.stroke(); }
}
function group(a, f, x = 0, y = 0, s = 1) { if (a <= 0) return; g.save(); g.globalAlpha *= a; g.translate(x, y); g.scale(s, s); f(); g.restore(); }
function typed(s, x, y, t, o, cps = 60) { const n = Math.floor(t * cps); if (n > 0) { text(s.slice(0, n), x, y, o); if (n < s.length) box(x + width(s.slice(0, n), o) + 4, y - o.s * .8, o.s * .5, o.s, 2, o.c || C.ink); } }
function wrap(s, max, o) { const r = []; let cur = ""; for (const w of s.split(" ")) { const n = cur ? cur + " " + w : w; if (width(n, o) > max && cur) { r.push(cur); cur = w; } else cur = n; } return [...r, cur]; }
const run = n => D.runs[n];
const secs = s => s < 120 ? `${s}초` : `${Math.floor(s / 60)}분 ${s % 60}초`;
const SIG = {137: "SIGKILL", 143: "SIGTERM"};
const VAR = {oom: "MEMORY_LIMIT", cpu: "CPU_MAX_OCCUPY", deadlock: "MULTI_THREAD_ENABLE"};
const cmdOf = n => { const v = VAR[n.split("-")[0]]; return `$ scripts/run-scenario.sh ${n} ${v}=${run(n).env[v]}`; };
const val = (c, p) => run(`${c}-${p}`).env[VAR[c]];

/* 장면 머리: 큰 제목(순서대로 교체) + 명령 */
function heads(t, list, size = 72) {
  list.forEach(([a, s, c], i) => { const b = list[i + 1]?.[0] ?? 1e9; if (t >= a && t < b + .35) rise(s, L, 172, {s: size, w: 800, c}, seg(t, a, a + .6), seg(t, b, b + .3)); });
}
function command(t, list) {
  list.forEach(([a, s], i) => { const b = list[i + 1]?.[0] ?? 1e9; if (t >= a && t < b) typed(s, L, 236, t - a, {s: 28, m: 1, c: C.mute}); });
}
