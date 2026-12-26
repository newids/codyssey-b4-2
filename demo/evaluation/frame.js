/* 모든 장면이 함께 쓰는 틀: 질문 카드, 접힌 질문, 한 줄 답, 진행 표시, 작은 그리기 도구 */
const show = (t, at, d = .6) => out(seg(t, at, at + d));
const pick = (t, steps) => steps.findLastIndex(at => t >= at);

function card(x, y, w, h, o = {}) {
  const lift = o.lift ?? 0;
  g.save(); g.shadowColor = `rgba(24,36,90,${mix(.1, .24, lift)})`; g.shadowBlur = mix(14, 60, lift); g.shadowOffsetY = mix(5, 34, lift); box(x, y, w, h, o.r ?? 24, o.c ?? C.white); g.restore();
  box(x, y, w, h, o.r ?? 24, null, o.stroke ?? C.line, o.sw ?? 2.5);
}
/* 맞음과 아님. 색만으로 구분하지 않게 모양도 다르다 */
function mark(x, y, ok, k = 1, r = 22) {
  if (k <= 0) return; dot(x, y, r * k, ok ? C.after : C.white, ok ? C.after : C.before, 4);
  if (k < .6) return;
  if (ok) line([[x - r * .42, y + r * .02], [x - r * .1, y + r * .36], [x + r * .46, y - r * .34]], C.white, r * .2);
  else [[1, 1], [1, -1]].forEach(([a, b]) => line([[x - r * .34 * a, y - r * .34 * b], [x + r * .34 * a, y + r * .34 * b]], C.before, r * .2));
}
function arrow(a, b, k, c = C.ink, w = 7, dash) {
  if (k <= 0) return; const e = [mix(a[0], b[0], k), mix(a[1], b[1], k)], r = Math.atan2(b[1] - a[1], b[0] - a[0]);
  line([a, [e[0] - Math.cos(r) * 14, e[1] - Math.sin(r) * 14]], c, w, dash);
  g.save(); g.translate(...e); g.rotate(r); g.fillStyle = c; g.beginPath(); g.moveTo(4, 0); g.lineTo(-w * 3.4, -w * 2); g.lineTo(-w * 3.4, w * 2); g.fill(); g.restore();
}
/* 여러 줄 글. 마지막 줄의 y 를 돌려준다 */
function para(s, x, y, max, o, gap = 1.42) { const rows = wrap(s, max, o); rows.forEach((r, i) => text(r, x, y + i * o.s * gap, o)); return y + (rows.length - 1) * o.s * gap; }

const GROUPS = D.groups, ITEMS = D.items, itemOf = id => ITEMS.find(i => i.id === id);
function questionCard(item, t, fold) {
  const q = io(seg(t, fold, fold + .55)), o = {s: 58, w: 800}, rows = wrap(item.question, R - L, o), top = 560 - (rows.length - 1) * 41;
  if (q >= 1) return;
  group(1 - q, () => {
    rise(item.id, L, top - 110, {s: 96, w: 800, c: C.after}, seg(t, .1, .7));
    rows.forEach((s, i) => rise(s, L, top + i * 82, o, seg(t, .25 + i * .1, .95 + i * .1)));
  }, 0, -120 * q);
}
function folded(item, t, fold) {
  const k = io(seg(t, fold + .2, fold + .7)); if (k <= 0) return;
  const o = {s: 29, w: 600, c: C.mute}, x = L + 96;
  group(k, () => { text(item.id, L, 140, {s: 44, w: 800, c: C.after}); wrap(item.question, R - x, o).forEach((s, i) => text(s, x, 134 + i * 40, o)); }, 0, 30 * (1 - k));
}
function answers(item, t, steps, end) {
  item.steps.forEach((step, i) => { const a = steps[i], b = steps[i + 1] ?? end; if (t >= a && t < b + .35) rise(step.head, L, 272, {s: 60, w: 800}, seg(t, a, a + .6), seg(t, b, b + .3)); });
}
function progress(scene) {
  let x = L + 8;
  GROUPS.forEach(({no}) => {
    ITEMS.filter(i => i.id.startsWith(no + "-")).forEach(i => { const at = ITEMS.indexOf(i), now = ITEMS.findIndex(j => j.id === scene.id), on = at === now; dot(x, 1027, on ? 11 : 7, on ? C.after : at < now ? C.mute : C.line); x += 30; });
    x += 26;
  });
  const g_ = GROUPS.find(i => i.no === scene.group); text(`항목 ${g_.no}  ${g_.name}`, x + 6, 1037, {s: 27, w: 600, c: C.mute});
}
const NOTE = {mock: "모의 프로세스 기록, 리포트 증거 아님", idea: "제안이며 아직 구현하지 않음", concept: "원리를 설명하는 그림"};
function note(item) {
  const s = item.idea ? NOTE.idea + (item.mock ? ", 수치는 모의 기록" : "") : item.mock ? NOTE.mock : ["3-1", "3-2", "4-4"].includes(item.id) ? NOTE.concept : "";
  if (s) text(s, R, 1037, {s: 27, w: 600, c: C.mute, al: "right"});
}

/* 소개: 질문 스물한 개가 놓인 판 위를 낮게 훑는다 (graze-face-tour) */
function board(t) {
  let y = 0;
  GROUPS.forEach(group_ => {
    const list = ITEMS.filter(i => i.id.startsWith(group_.no + "-"));
    list.forEach((item, n) => {
      const x = 145 + (n % 6) * 275, yy = y + Math.floor(n / 6) * 116, k = show(t, .3 + ITEMS.indexOf(item) * .06, .5); if (k <= 0) return;
      group(k, () => { box(x, yy, 255, 98, 18, C.white, C.line, 2.5); text(item.id, x + 20, yy + 38, {s: 24, w: 800, c: C.after}); text(item.short, x + 20, yy + 76, {s: 25, w: 700}); }, 0, 20 * (1 - k));
    });
    y += Math.ceil(list.length / 6) * 116 + 26;
  });
}
function intro(t, scene) {
  const flat = io(seg(t, 4.2, 5.6)), go = io(seg(t, .2, 4.6)), q = seg(t, scene.length - .5, scene.length - .1);
  const cam = {fx: mix(mix(620, 1250, go), W / 2, flat), fy: mix(300, 330, flat), zoom: mix(1.75, 1, flat), rz: -.16 * (1 - flat), tilt: .9 * (1 - flat), cx: W / 2, cy: mix(600, 650, flat)};
  group(1 - q, () => {
    onPlane(cam, 0, () => board(t)); farHaze(1 - flat, 470);
    rise("평가 질문 21개, 증거와 원리로 답하기", L, 170, {s: 76, w: 800}, seg(t, 4.6, 5.3));
    rise("수치는 모두 모의 실행 기록이다. 실제 앱은 아직 실행하지 않았다.", L, 236, {s: 34, w: 500, c: C.mute}, seg(t, 5.2, 5.9));
  });
}

/* 항목이 바뀔 때: 이름이 세로로 굴러간다 (vertical-word-roll-blur-cycle) */
function groupCard(t, scene) {
  const no = scene.group, o = {s: 120, w: 800}, q = seg(t, scene.length - .4, scene.length - .05), roll = no > 1 ? [.5] : [], p = no - 1 - (no > 1 ? 1 - reelPos(t, roll, .6) : 0);
  group(1 - q, () => {
    rise("평가 항목", L, 290, {s: 48, w: 600, c: C.mute}, seg(t, .05, .5));
    group(show(t, .1, .4), () => { reel(GROUPS.map(i => String(i.no)), p, L, 590, 120, 150, "#8f99b8", C.after); reel(GROUPS.map(i => i.name), p, L + 130, 590, 120, 150, "#8f99b8", C.ink); });
    text(`질문 ${ITEMS.filter(i => i.id.startsWith(no + "-")).length}개`, L, 850, {s: 40, w: 600, c: C.mute, a: show(t, .9)});
  });
}
function outro(t, scene) {
  const k = seg(t, .3, .9);
  group(show(t, .2), () => { odometer(ITEMS.length * io(seg(t, .3, 1.9)), 2, L + 390, 470, {s: 300, w: 800, c: C.after}); });
  rise("개 질문에 모두 답했다", L + 430, 470, {s: 96, w: 800}, k);
  rise("남은 일: agent-leak-app을 실행해 모의 기록을 실제 증거로 바꾸기", L, 620, {s: 46, w: 700}, seg(t, 3.2, 3.8));
  rise("그때 리포트 3건의 빈자리와 이 영상의 답도 함께 고친다.", L, 688, {s: 38, w: 500, c: C.mute}, seg(t, 3.6, 4.2));
  rise("내레이션은 AI가 합성한 음성이다.", L, 800, {s: 30, c: C.mute}, seg(t, 4.4, 5));
}
