/* 움직임 도구. video-shotcraft(Apache-2.0)의 샷 레시피를 이 영상의 캔버스에 맞게 새로 구현했다 (대응표는 README).
   위쪽은 시간만 받는 순수 함수라 화면 없이 테스트하고, 아래쪽은 template.html 의 그리기 도구(g, text, box …)를 쓴다. */

/* ---------- 시간 함수 ---------- */
const unit = x => Math.max(0, Math.min(1, x));
const lerp = (a, b, k) => a + (b - a) * k;
/* 떨어질수록 빨라지다가 바닥에서만 부드럽게 멈춘다 */
const fall = x => { const k = unit(x); return k * k * (2.2 - 1.2 * k); };

/* typewriter-moves: 치기 → 망설임 → 지우기 → 더 빠르게 다시 치기 */
function retypeTimes(p) {
  const typed = p.at + p.wrong.length * p.type, erase = typed + p.pause, again = erase + p.wrong.length * p.erase;
  return {typed, erase, again, end: again + p.final.length * p.again};
}
function retype(t, p) {
  const m = retypeTimes(p), count = (from, step) => Math.floor((t - from) / step + 1e-6);
  if (t < p.at) return {shown: "", caret: true};
  if (t < m.typed) return {shown: p.wrong.slice(0, count(p.at, p.type)), caret: true};
  if (t < m.erase) return {shown: p.wrong, caret: Math.floor((t - m.typed) / .14) % 2 === 0};
  if (t < m.again) return {shown: p.wrong.slice(0, Math.max(0, p.wrong.length - count(m.erase, p.erase))), caret: true};
  if (t < m.end) return {shown: p.final.slice(0, count(m.again, p.again)), caret: true};
  return {shown: p.final, caret: t < m.end + .56 && Math.floor((t - m.end) / .14) % 2 === 0};
}
function retypeKeys(p) {
  const m = retypeTimes(p), strokes = (s, from, step, kind) => [...s].map((_, i) => [from + (i + 1) * step, kind]);
  return [...strokes(p.wrong, p.at, p.type, "key"), ...strokes(p.wrong, m.erase, p.erase, "back"), ...strokes(p.final, m.again, p.again, "key")];
}

/* vertical-word-roll: 앞은 빠르고 끝은 느리게, 아주 조금 넘쳤다가 자리 잡는다 */
function reelEase(x) { const u = unit(x); if (u === 0 || u === 1) return u; const b = u - 1; return .7 * (1 - (1 - u) ** 5) + .3 * (1 + 2.70158 * b ** 3 + 1.70158 * b ** 2); }
const reelPos = (t, starts, length) => starts.reduce((sum, at) => sum + reelEase((t - at) / length), 0);

/* list-stack-press: i 번 카드보다 늦게 닿은 카드마다 더미가 한 번 눌렸다 돌아온다 */
const PRESS = 9;
const pressOf = (t, lands, i) => lands.slice(i + 1).reduce((sum, at) => { const x = (t - at) / .28; return x <= 0 || x >= 1 ? sum : sum + PRESS * Math.sin(Math.PI * Math.sqrt(x)); }, 0);

/* ---------- 기울인 평면 (graze-face-tour, element-body-moves) ----------
   평면 좌표는 정면에서 본 화면 좌표와 같다. cam: 바라보는 점 fx·fy, 확대 zoom, 면 안 회전 rz, 눕힘 tilt, 화면 위 중심 cx·cy.
   눕힌 평면은 화면의 가로줄마다 깊이가 일정하므로, 평면 그림을 한 줄씩 옮기면 정확한 원근이 된다. */
const PERSPECTIVE = 2200;
function project(cam, x, y, height = 0) {
  const c = Math.cos(cam.rz), s = Math.sin(cam.rz), dx = (x - cam.fx) * cam.zoom, dy = (y - cam.fy) * cam.zoom, h = height * cam.zoom;
  const u = dx * c - dy * s, v = dx * s + dy * c, k = PERSPECTIVE / (PERSPECTIVE - v * Math.sin(cam.tilt) - h * Math.cos(cam.tilt));
  return {x: cam.cx + u * k, y: cam.cy + (v * Math.cos(cam.tilt) - h * Math.sin(cam.tilt)) * k, v, k};
}
function planeRow(cam, screenY, height = 0) {
  const a = screenY - cam.cy, c = Math.cos(cam.tilt), s = Math.sin(cam.tilt), h = height * cam.zoom;
  const v = (a * (PERSPECTIVE - h * c) + PERSPECTIVE * h * s) / (PERSPECTIVE * c + a * s);
  return {v, k: PERSPECTIVE / (PERSPECTIVE - v * s - h * c)};
}

/* ---------- 여기부터 그리기 ---------- */
const layers = {};
function layer(name, w, h, f) {
  const canvas = layers[name] ??= Object.assign(document.createElement("canvas"), {width: w, height: h});
  const outer = g; g = canvas.getContext("2d"); g.clearRect(0, 0, w, h); g.save();
  try { f(); } finally { g.restore(); g = outer; }
  return canvas;
}
const SHEET = {w: 3600, h: 3000, ox: 1800, oy: 2100};
/* f 가 그린 그림을 평면에서 height 만큼 띄워 보여 준다. area: 그림이 차지하는 평면 범위 [x0, y0, x1, y1] */
function onPlane(cam, height, f, area) {
  if (cam.tilt < 1e-3 && height < .5) { g.save(); g.translate(cam.cx, cam.cy); g.rotate(cam.rz); g.scale(cam.zoom, cam.zoom); g.translate(-cam.fx, -cam.fy); f(); g.restore(); return; }
  const sheet = layer("sheet", SHEET.w, SHEET.h, () => { g.translate(SHEET.ox, SHEET.oy); g.rotate(cam.rz); g.scale(cam.zoom, cam.zoom); g.translate(-cam.fx, -cam.fy); f(); });
  let top = 0, bottom = H;
  if (area) { const ys = [[0, 1], [2, 1], [0, 3], [2, 3]].map(([i, j]) => project(cam, area[i], area[j], height).y); top = Math.max(0, Math.floor(Math.min(...ys))); bottom = Math.min(H, Math.ceil(Math.max(...ys))); }
  g.save(); g.imageSmoothingQuality = "high";
  for (let y = top; y < bottom; y++) {
    const a = planeRow(cam, y, height), b = planeRow(cam, y + 1, height), sy = SHEET.oy + a.v;
    if (a.k <= 0 || b.v <= a.v || sy < 0 || sy >= SHEET.h) continue;
    g.drawImage(sheet, SHEET.ox - cam.cx / a.k, sy, W / a.k, Math.max(.5, b.v - a.v), 0, y, W, 1);
  }
  g.restore();
}
/* 먼 쪽(화면 위)을 흐리게 하고 배경으로 녹인다 */
function farHaze(amount, reach) {
  if (amount < .02) return;
  const soft = layer("haze", W, H, () => {
    g.filter = `blur(${(10 * amount).toFixed(2)}px)`; g.drawImage(document.getElementById("c"), 0, 0); g.filter = "none";
    const m = g.createLinearGradient(0, 0, 0, reach); m.addColorStop(0, "#000"); m.addColorStop(.45, "rgba(0,0,0,.8)"); m.addColorStop(1, "rgba(0,0,0,0)");
    g.globalCompositeOperation = "destination-in"; g.fillStyle = m; g.fillRect(0, 0, W, H);
  });
  g.drawImage(soft, 0, 0);
  const air = g.createLinearGradient(0, 0, 0, reach * .8); air.addColorStop(0, C.bg); air.addColorStop(1, C.bg + "00");
  g.save(); g.globalAlpha = amount; g.fillStyle = air; g.fillRect(0, 0, W, reach * .8); g.restore();
}
/* 높이에 따라 커지고 흐려지는 바닥 그림자. f 는 그림자가 될 모양을 그린다 */
function castShadow(cam, height, full, f) {
  const k = unit(height / full); if (k <= .01) return;
  g.save(); g.filter = `blur(${(lerp(2, 13, k) * cam.zoom).toFixed(2)}px)`; g.globalAlpha *= lerp(.5, .26, k); g.translate(height * .16, height * .2); f(); g.restore();
}

/* 세로로만 흐린 글자. 같은 글자를 위아래로 겹쳐 평균낸다 */
function smearText(s, x, y, o, blur) {
  if (blur < .4) return text(s, x, y, o);
  const w = Math.ceil(width(s, o)) + 40, h = Math.ceil(o.s * 2.2), n = 13, weights = Array.from({length: n}, (_, i) => Math.exp(-(((i - 6) / 3.2) ** 2))), sum = weights.reduce((a, b) => a + b, 0);
  const soft = layer("smear", 1200, 320, () => { g.globalCompositeOperation = "lighter"; weights.forEach((v, i) => text(s, 20, o.s * 1.4 + (i - 6) / 3.2 * blur, {...o, a: v / sum, al: "left"})); });
  g.save(); g.globalAlpha *= o.a ?? 1; g.drawImage(soft, 0, 0, w, h, x - 20, y - o.s * 1.4, w, h); g.restore();
}
function reel(words, p, x, y, size, row, dim, lit) {
  g.save(); g.beginPath(); g.rect(x - 20, y - size * .36 - row * 1.5, W, row * 3); g.clip();
  words.forEach((s, i) => {
    const d = Math.abs(i - p); if (d > 1.9) return;
    smearText(s, x, y + (i - p) * row, {s: size, w: 800, c: blend(dim, lit, unit(1 - 2.4 * d)), a: d < 1 ? 1 - .72 * d : Math.max(0, .28 - .3 * (d - 1))}, d < 1 ? 11 * d : 11 + 7 * (d - 1));
  });
  g.restore();
}
/* 자리마다 굴러가는 숫자. value 는 소수일 수 있고, 아랫자리가 9→0 을 지날 때만 윗자리가 움직인다 */
function odometer(value, digits, right, y, o) {
  const cell = width("0", o), row = o.s * 1.12;
  g.save(); g.beginPath(); g.rect(right - cell * digits - 8, y - o.s * .86, cell * digits + 16, o.s * 1.04); g.clip();
  for (let i = 0; i < digits; i++) {
    const unitSize = 10 ** i, whole = Math.floor(value / unitSize), rest = value / unitSize - whole, p = i ? whole + Math.max(0, (rest - (1 - 1 / unitSize)) * unitSize) : value;
    if (i && p < .02) continue;
    [Math.floor(p), Math.floor(p) + 1].forEach(n => { if (i && !n) return; text(String(n % 10), right - cell * (i + .5), y + (n - p) * row, {...o, al: "center"}); });
  }
  g.restore();
}

/* glass-pill: 빛을 품은 유리 입력창. 글자가 들어오는 만큼 빛이 물러난다 */
function glassPill(t, s, cy, w, h) {
  if (t <= 0) return;
  const START = .3, STEP = .042, end = START + s.length * STEP, glow = 1 - unit((t - START) / (end - START)) ** 1.4;
  const k = 1 - (1 - unit(t / .67)) ** 5, x = -w / 2, y = -h / 2, rgb = "18,64,224";
  const orb = (ox, oy, r, a) => { const m = g.createRadialGradient(ox, oy, 0, ox, oy, r); m.addColorStop(0, `rgba(${rgb},${a})`); m.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = m; g.fillRect(ox - r, oy - r, 2 * r, 2 * r); };
  group(unit(t / .07), () => {
    orb(w * .3, -40, 520, .05 + .2 * glow); orb(w * .22, h * 1.1, 330, .16 * glow);
    if (k < .97) g.filter = `blur(${(6 * (1 - k)).toFixed(2)}px)`;
    g.save(); g.shadowColor = `rgba(30,45,110,${.2 + .1 * glow})`; g.shadowBlur = 54; g.shadowOffsetY = 26; box(x, y, w, h, h / 2, "#fbfcff"); g.restore();
    g.save(); g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.clip();
    const m = g.createLinearGradient(x, 0, x + w, 0); [[0, 0], [.38, .1], [.78, .42], [1, .8]].forEach(([at, a]) => m.addColorStop(at, `rgba(${rgb},${a * glow})`)); g.fillStyle = m; g.fillRect(x, y, w, h);
    const v = g.createLinearGradient(0, y, 0, y + h); v.addColorStop(0, "rgba(255,255,255,.75)"); v.addColorStop(.5, "rgba(255,255,255,.08)"); v.addColorStop(1, "rgba(60,80,150,.12)"); g.fillStyle = v; g.fillRect(x, y, w, h); g.restore();
    box(x, y, w, h, h / 2, null, "rgba(255,255,255,.95)", 3); box(x - 1.5, y - 1.5, w + 3, h + 3, h / 2 + 2, null, C.line, 1.5);
    const o = {s: 42, w: 500, m: 1}, n = Math.max(0, Math.min(s.length, Math.floor((t - START) / STEP + 1e-6)));
    text(s.slice(0, n), x + 62, 15, o); if (t < end + .4) box(x + 64 + width(s.slice(0, n), o), -26, 4, 52, 2, C.after);
    const bx = x + w - h / 2; dot(bx, 0, h / 2 - 20, blend(C.white, C.after, glow), blend(C.line, C.after, glow), 2);
    [30, 16, 24, 13, 20].forEach((b, i) => { const q = b + 2.4 * Math.sin(t * 15 + i * 1.7); box(bx - 24 + i * 11, -q / 2, 5, q, 3, blend(C.mute, C.white, glow)); });
  }, W / 2, cy, lerp(1.25, 1, k));
}

/* integration-hub-map: 양면 카드를 세로축으로 뒤집는다. angle 0 이면 앞면, π 이면 뒷면 */
function flipCard(cx, cy, w, h, angle, front, back) {
  const c = Math.cos(angle), s = Math.sin(angle), face = c >= 0 ? 1 : -1, pad = 60;
  const page = layer("page", w + 2 * pad, h + 2 * pad, () => { g.translate(pad, pad); (c >= 0 ? front : back)(); });
  if (Math.abs(s) < 1e-3) return void g.drawImage(page, cx - w / 2 - pad, cy - h / 2 - pad);
  /* 화면의 세로줄마다 카드의 어느 줄이 보이는지 거꾸로 구한다. 이음매가 생기지 않는다 */
  const source = x => x * PERSPECTIVE / (face * (c * PERSPECTIVE - x * s)), half = page.width / 2;
  for (let x = -page.width; x < page.width; x++) {
    const a = source(x), b = source(x + 1), k = PERSPECTIVE / (PERSPECTIVE + face * a * s);
    if (b <= a || a < -half || b > half || k <= 0) continue;
    g.drawImage(page, a + half, 0, Math.max(.5, b - a), page.height, cx + x, cy - page.height * k / 2, 1, page.height * k);
  }
}
/* 빛이 흐르는 관. from → to 방향으로 맥동이 흐른다 */
function pipe(from, to, grow, flow, phase) {
  if (grow <= 0) return;
  const mid = (from[0] + to[0]) / 2, bend = () => { g.beginPath(); g.moveTo(...from); g.bezierCurveTo(mid, from[1], mid, to[1], ...to); };
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]) * 1.12;
  g.save(); g.lineCap = "round";
  const drawn = grow >= 1 ? [] : [long * grow, 9999], stroke = (w, c, dash, offset) => { g.lineWidth = w; g.strokeStyle = c; g.setLineDash(dash); g.lineDashOffset = offset; bend(); g.stroke(); };
  stroke(18, C.pale, drawn, 0); stroke(6, C.after, drawn, 0);
  if (grow >= 1 && flow > 0) { g.shadowColor = C.after; g.shadowBlur = 16; stroke(8, "#dfe7ff", [34, 146], phase - flow * 150); }
  g.restore();
}
