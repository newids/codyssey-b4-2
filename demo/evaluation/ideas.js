/* 항목 3과 4: 원리, 판단, 제안 */

/* 3-1: 메모리 한 줄을 나눠 쓰는 세 프로세스. 원인만 들어 올려 치운다 (element-body-moves) */
function memory(t, S) {
  const x0 = L, w = R - L, y = 420, h = 190, again = t >= S[1], grow = again ? io(seg(t, S[1] + .1, S[1] + 1.6)) : io(seg(t, S[0] + .4, S[0] + 3.6));
  const leak = again ? mix(.2, .38, grow) : mix(.2, .56, grow), full = !again && grow > .98, gone = again ? io(seg(t, S[1] + 2.4, S[1] + 3.2)) : 0, kill = !again ? show(t, S[0] + 4.4) : 0;
  text("서버의 물리 메모리", x0, y - 24, {s: 30, w: 600, c: C.mute}); box(x0, y, w, h, 22, C.white, C.ink, 4);
  const part = (a, b, name, c, ink, k = 1, dy = 0) => group(k, () => { box(x0 + w * a + 8, y + 8 + dy, w * b - 16, h - 16, 16, c); text(name, x0 + w * (a + b / 2), y + h / 2 + 12 + dy, {s: 36, w: 700, c: ink, al: "center"}); });
  part(0, .18, "웹 서버", C.afterT, C.ink); part(.18, .26, "DB", kill > 0 ? C.white : C.afterT, C.ink, 1 - .55 * kill);
  if (gone < 1) part(.44, leak, "누수 프로세스", C.before, C.white, 1 - gone, -130 * gone);
  if (again) { const lx = x0 + w * .82, k = show(t, S[1] + .3); line([[lx, y - 20], [lx, y + h + 20]], C.ink, 5, [14, 10]); text("보호 정책 한도", lx, y + h + 60, {s: 30, w: 700, al: "center", a: k}); }
  if (!again) {
    text("남은 메모리 없음", x0 + w, y - 24, {s: 30, w: 700, c: C.before, al: "right", a: full ? 1 : 0});
    group(show(t, S[0] + 3.7), () => { card(L, 700, 800, 200); text("서버 전체가 느려진다", L + 44, 782, {s: 42, w: 700}); text("스왑이 늘어 모든 프로세스가 기다린다", L + 44, 842, {s: 30, c: C.mute}); });
    group(kill, () => { mark(x0 + w * .31, y + h / 2, false, kill, 46); card(980, 700, 800, 200, {stroke: C.before}); text("커널이 DB를 고를 수도 있다", 1024, 782, {s: 42, w: 700}); text("누수와 무관해도 점수가 높으면 끝난다", 1024, 842, {s: 30, c: C.mute}); });
  } else [["피해 범위", "원인 프로세스 하나"], ["남는 기록", "앱 로그에 종료 이유"], ["나머지", "웹 서버와 DB는 계속 동작"]].forEach(([a, b], i) => { const k = show(t, S[1] + 3 + i * .5), x = L + i * 555; group(k, () => { card(x, 740, 530, 180); mark(x + 52, 800, true, k, 20); text(a, x + 90, 812, {s: 32, w: 600, c: C.mute}); text(b, x + 34, 878, {s: 36, w: 700}); }, 0, 24 * (1 - k)); });
}

/* 3-2: 코어 하나의 시간표 */
const LANE = {x: 400, w: R - 400, h: 120};
function lane32(t, at, y, name, seq, sub) {
  const k = show(t, at, .4); if (k <= 0) return; text(name, L, y + 58, {s: 38, w: 700, a: k}); text(sub, L, y + 100, {s: 27, c: C.mute, a: k});
  box(LANE.x, y, LANE.w, LANE.h, 16, C.white, C.line, 3); const total = seq.reduce((s, [, n]) => s + n, 0), head = seg(t, at + .2, at + 2.8) * total; let from = 0;
  seq.forEach(([who, n]) => { const shown = clamp((head - from) / n), x = LANE.x + LANE.w * from / total, w = LANE.w * n / total; if (shown > 0 && who) { box(x + 4, y + 10, (w - 8) * shown, LANE.h - 20, 12, who === "폭주" ? C.before : C.afterT); text(who, x + w / 2, y + 74, {s: 32, w: 700, al: "center", c: who === "폭주" ? C.white : C.ink, a: seg(shown, .7, 1)}); } from += n; });
}
function queue(t, S) {
  lane32(t, S[0] + .1, 350, "평소", [["웹", 1], ["", .8], ["DB", 1], ["", .8], ["웹", 1], ["", .8], ["DB", 1], ["", .8], ["웹", 1], ["", .8]], "쉬는 틈이 있다");
  lane32(t, S[0] + 3, 540, "폭주", [["폭주", 1.8], ["웹", 1], ["폭주", 1.8], ["DB", 1], ["폭주", 1.8], ["웹", 1], ["폭주", .6]], "차례가 늦어진다");
  lane32(t, S[1] + 2.6, 730, "종료 뒤", [["폭주", 1.8], ["", .3], ["웹", 1], ["", .8], ["DB", 1], ["", .8], ["웹", 1], ["", .8], ["DB", 1], ["", .5]], "다시 제때 돈다");
  if (t > S[1] + 2.6) { const x = LANE.x + LANE.w * 1.95 / 9, k = show(t, S[1] + 3.3); line([[x, 715], [x, 865]], C.before, 5, [12, 9]); text("SIGTERM", x, 906, {s: 30, w: 700, m: 1, c: C.before, al: "center", a: k}); }
  text("막대는 코어 하나에서 실행된 작업", R, 906, {s: 27, c: C.mute, al: "right", a: show(t, S[0] + .4)});
}

/* 3-3 */
const node = (x, y, s, round, c, ink, k = 1, w = 250) => group(k, () => { box(x - w / 2, y - 54, w, 108, round ? 54 : 20, c, C.ink, round ? 0 : 5); text(s, x, y + 13, {s: 36, w: 700, m: 1, c: ink, al: "center"}); });
const LOOP = [[620, 480], [1300, 480], [1300, 800], [620, 800]];
function loopNodes(k = [1, 1, 1, 1]) { const [w1, w2] = Object.keys(X.holds); node(...LOOP[0], w1, 1, C.ink, C.white, k[0]); node(...LOOP[1], X.waits[w1], 0, C.white, C.ink, k[1]); node(...LOOP[2], w2, 1, C.ink, C.white, k[2]); node(...LOOP[3], X.waits[w2], 0, C.white, C.ink, k[3]); }
function cycle(t, S) {
  const [w1, w2] = Object.keys(X.holds), a = 1 - seg(t, S[1] - .2, S[1] + .1), b = show(t, S[1] + .1) * (1 - seg(t, S[2] - .2, S[2] + .1));
  if (a > 0) group(a * show(t, S[0]), () => {
    node(W / 2, 620, X.holds[w1], 0, C.white, C.ink); node(460, 620, w1, 1, C.after, C.white); node(1460, 620, w2, 1, C.ink, C.white, mix(1, .45, show(t, S[0] + 3.4)));
    line([[588, 620], [mix(588, 832, show(t, S[0] + .7)), 620]], C.after, 14); text("쥐고 있음", 710, 580, {s: 32, w: 700, c: C.after, al: "center", a: show(t, S[0] + 1)});
    const knock = t > S[0] + 2 ? Math.abs(Math.sin((t - S[0] - 2) * 4)) * (1 - seg(t, S[0] + 3.4, S[0] + 3.8)) * 30 : 0; arrow([1330, 620], [1100 + knock, 620], show(t, S[0] + 2), C.before, 8, [18, 12]); text("들어갈 수 없음", 1212, 580, {s: 32, w: 700, c: C.before, al: "center", a: show(t, S[0] + 2.3)});
    text("잠들어 기다린다", 1460, 730, {s: 32, w: 600, c: C.mute, al: "center", a: show(t, S[0] + 3.6)});
  });
  if (b > 0) group(b, () => {
    const s = i => show(t, S[1] + .9 + i * .8, .6), hold = "보유", wait = "대기";
    arrow([752, 480], [1168, 480], s(0), C.before, 8, [18, 12]); text(wait, 960, 450, {s: 32, w: 700, c: C.before, al: "center", a: s(0)});
    line([[1300, 540], [1300, mix(540, 740, s(1))]], C.ink, 12); text(hold, 1336, 652, {s: 32, w: 700, a: s(1)});
    arrow([1168, 800], [752, 800], s(2), C.before, 8, [18, 12]); text(wait, 960, 850, {s: 32, w: 700, c: C.before, al: "center", a: s(2)});
    line([[620, 740], [620, mix(740, 540, s(3))]], C.ink, 12); text(hold, 584, 652, {s: 32, w: 700, al: "right", a: s(3)});
    loopNodes(); text("원이 닫혔다", 960, 660, {s: 54, w: 800, c: C.before, al: "center", a: show(t, S[1] + 4.2)});
  });
  if (t > S[2]) {
    [w1, w2].forEach((n, i) => { const y = 440 + i * 190, k = show(t, S[2] + .2 + i * .2); node(L + 130, y, n, 1, i ? C.ink : C.after, C.white, k); box(480, y - 54, R - 480, 108, 18, C.white, C.line, 3);
      const from = i ? .5 : 0, len = (R - 500) / 2, p = io(seg(t, S[2] + .8 + i * 1.5, S[2] + 2.2 + i * 1.5)), x = 490 + from * 2 * len; if (i) text("기다림", 490 + len / 2, y + 12, {s: 32, w: 600, c: C.mute, al: "center", a: k}); if (p > 0) { box(x, y - 44, (len - 10) * p, 88, 14, i ? C.ink : C.after); text(`${LOCKS[0]} 다음 ${LOCKS[1]}`, x + len / 2, y + 12, {s: 34, w: 700, m: 1, c: C.white, al: "center", a: seg(p, .7, 1)}); } });
    group(show(t, S[2] + 3.6), () => { card(L, 750, R - L, 170); mark(L + 74, 835, true, show(t, S[2] + 3.8), 32); text("락 순서만 맞춘 모의 실행: 여러 스레드로 정상 완료", L + 140, 822, {s: 38, w: 700}); text(X.ordered.last, L + 140, 876, {s: 28, m: 1, c: C.mute}); });
  }
}
const LOCKS = Object.values(X.holds);

/* 3-4: 로그 → 표 → 원 */
function trace(t, S) {
  const toTable = io(seg(t, S[1], S[1] + .7)), names = Object.keys(X.holds), last = show(t, S[2]);
  X.locks.forEach(([time, who, kind, lock], i) => {
    const k = show(t, S[0] + .2 + i * .35), hold = kind === "holding", row = names.indexOf(who), c = hold ? C.after : C.before; if (k <= 0) return;
    const y = mix(390 + i * 92, 372 + i * 58, toTable), s = mix(36, 27, toTable), x = L + 40; group(k, () => { if (!toTable) card(L, y - 52, 1240, 76, {r: 16}); text(time, x, y, {s, m: 1, c: C.mute}); const a = x + width(time + "  ", {s, m: 1}); text(`[${who}]`, a, y, {s, m: 1, w: 700}); text(`${kind} ${lock}`, a + width(`[${who}] `, {s, m: 1, w: 700}), y, {s, m: 1, w: 700, c}); });
    if (toTable > 0 && last < 1) group(show(t, S[1] + .6 + i * .5) * (1 - last), () => { const cy = 760 + row * 110; text(lock, hold ? 900 : 1400, cy, {s: 42, w: 700, m: 1, c, al: "center"}); });
  });
  if (toTable > 0) group(toTable * (1 - last), () => { card(L, 610, R - L, 320); ["스레드", "쥔 락", "기다리는 락"].forEach((s, i) => text(s, [360, 900, 1400][i], 672, {s: 30, w: 600, c: C.mute, al: "center"})); names.forEach((n, i) => text(n, 360, 760 + i * 110, {s: 42, w: 700, m: 1, al: "center"})); line([[L + 40, 700], [R - 40, 700]], C.line, 3); });
  /* 카드가 글자를 덮지 않게 표의 값은 카드 위에 다시 그린다 */
  if (toTable > 0 && last < 1) X.locks.forEach(([, who, kind, lock], i) => { const hold = kind === "holding"; text(lock, hold ? 900 : 1400, 760 + names.indexOf(who) * 110, {s: 42, w: 700, m: 1, c: hold ? C.after : C.before, al: "center", a: show(t, S[1] + .6 + i * .5) * (1 - last)}); });
  if (last > 0) {
    const chain = [names[0], X.waits[names[0]], names[1], X.waits[names[1]], names[0]], x = i => L + 140 + i * 340, y = 710, say = ["기다림", "주인은", "기다림", "주인은"];
    chain.forEach((s, i) => { const k = show(t, S[2] + .2 + i * .6), th = i % 2 === 0; node(x(i), y, s, th, th ? (i === 4 ? C.before : C.ink) : C.white, th ? C.white : C.ink, k, 220); if (i < 4) { const p = show(t, S[2] + .5 + i * .6); arrow([x(i) + 118, y], [x(i + 1) - 118, y], p, i % 2 ? C.ink : C.before, 7); text(say[i], (x(i) + x(i + 1)) / 2, y - 78, {s: 28, w: 600, c: C.mute, al: "center", a: p}); } });
    text(`커널 확인: 스레드 상태 ${D.samples.at(-1).threads[1][1]}, 대기 지점 ${D.samples.at(-1).threads[1][2]}`, W / 2, 880, {s: 36, w: 600, m: 0, al: "center", a: show(t, S[2] + 3.2)});
  }
}

/* 4-1: 지금까지의 기울기를 이어 한도에 닿을 시각을 구한다 */
function forecast(t, S) {
  const r = run("oom-after"), limit = +val("oom", "after"), base = 920, top = 380, end = r.alive * 1.12, x = s => L + 40 + (R - L - 80) * s / end, y = v => base - (base - top) * v / limit;
  const cut = r.mon.findIndex(m => m[0] > r.alive * .42), seen = r.mon.slice(0, cut + 1), a = seen[0], b = seen.at(-1), slope = (b[1] - a[1]) / (b[0] - a[0]), eta = b[0] + (limit - b[1]) / slope;
  group(show(t, S[0]), () => { line([[L, base], [R, base]], C.ink, 4); line([[L, y(limit)], [R, y(limit)]], C.ink, 5, [18, 14]); text(`한도 ${limit}MB`, L, y(limit) - 18, {s: 32, w: 700}); });
  const p = io(seg(t, S[0] + .3, S[0] + 2.4)) * (seen.length - 1), pts = seen.slice(0, Math.floor(p) + 1).map(m => [x(m[0]), y(m[1])]); line(pts, C.before, 8); if (p > 0) dot(...pts.at(-1), 14, C.before);
  text("지금까지 잰 값", x(b[0]) + 30, y(b[1]) + 44, {s: 32, w: 600, c: C.before, a: show(t, S[0] + 2.2)});
  const k = io(seg(t, S[1] + .2, S[1] + 1.5)); if (k > 0) { line([[x(b[0]), y(b[1])], [mix(x(b[0]), x(eta), k), mix(y(b[1]), y(limit), k)]], C.after, 7, [16, 14]); dot(x(eta), y(limit), 16 * show(t, S[1] + 1.4), C.after); group(show(t, S[1] + 1.5), () => { card(1330, 640, 450, 200, {stroke: C.after}); text("한도 도달 예상", 1364, 700, {s: 30, w: 600, c: C.mute}); text(`약 ${Math.round(eta - b[0])}초 뒤`, 1364, 784, {s: 60, w: 800, c: C.after}); }); }
  [[.7, "70% 경고"], [.85, "85% 위험, 진단 정보 수집"]].forEach(([f, s], i) => { const q = show(t, S[2] + .1 + i * 1.2, .7); if (q <= 0) return; line([[L, y(limit * f)], [mix(L, R, q), y(limit * f)]], i ? C.before : C.mute, 4, [10, 10]); text(s, L, y(limit * f) - 12, {s: 30, w: 700, c: i ? C.before : C.mute, a: q}); });
}

/* 4-2 */
function silent(t, S) {
  const w = 510, h = 560, data = [["OOM", ["프로세스가 죽는다", "바로 드러난다", "자동으로 다시 띄운다"]], ["CPU Spike", ["프로세스가 죽는다", "바로 드러난다", "자동으로 다시 띄운다"]], ["Deadlock", ["PID 있음", "CPU 정상 범위", "메모리 정상 범위"]]];
  data.forEach(([name, rows], i) => {
    const dead = i === 2, lift = dead ? show(t, S[0] + .3) : 0, k = show(t, S[0] - .2 + i * .1), x = L + i * (w + 55), y = 380 - 24 * lift; group(k, () => {
      card(x, y, w, h, {lift, stroke: dead && lift > .3 ? C.before : C.line, sw: dead ? 5 : 2.5}); text(name, x + 40, y + 84, {s: 52, w: 800, c: dead ? C.before : C.ink});
      rows.forEach((s, j) => { const p = show(t, (dead ? S[2] : S[1] + i * .5) + .2 + j * .5); mark(x + 62, y + 172 + j * 84, true, p, 20); text(s, x + 102, y + 184 + j * 84, {s: 34, w: 600, a: p}); });
      const p = show(t, dead ? S[2] + 2 : S[1] + 2 + i * .5); if (dead) { mark(x + 62, y + 424, false, p, 20); text("요청 처리는 멈춤", x + 102, y + 436, {s: 34, w: 700, c: C.before, a: p}); text("사용자가 먼저 안다", x + 40, y + 512, {s: 34, w: 700, a: show(t, S[2] + 2.8)}); } else text("시끄럽게 실패한다", x + 40, y + 512, {s: 34, w: 700, c: C.mute, a: p});
    });
  });
}

/* 4-3: 방법이 한 장씩 쌓인다 (list-stack-press) */
function prevent(t, S) {
  const list = [["락 순서를 하나로 고정", "순환 대기가 생기지 않는다", "A → B", S[0] + 2.4], ["기다리는 시간에 상한", "넘으면 놓고 다시 시도한다", "acquire(timeout=…)", S[1] + .9], ["공유 상태를 큐로", "여러 락을 함께 쥘 일이 줄어든다", "Queue", S[2] + .9], ["진행 감시", "마지막 작업 완료 시각을 본다", "liveness", S[2] + 2.6]], lands = list.map(i => i[3]);
  list.forEach(([a, b, code, at], i) => {
    const x = seg(t, at - .7, at), k = reelEase(x), air = 1 - unit(k); if (x <= 0) return; const y = 345 + i * 150 - pressOf(t, lands, i), w = R - L;
    g.save(); g.translate(W / 2, y + 65 + (1 - k) * 600); g.rotate((i % 2 ? 1 : -1) * .025 * air); g.translate(-w / 2, -65); card(0, 0, w, 130, {lift: air}); text(String(i + 1), 44, 84, {s: 52, w: 800, c: C.after}); text(a, 120, 60, {s: 40, w: 700}); text(b, 120, 104, {s: 29, c: C.mute}); text(code, w - 44, 80, {s: 36, w: 600, m: 1, al: "right"}); g.restore();
  });
}

/* 4-4: 피해가 커지는 쪽과 그대로인 쪽 */
function order(t, S) {
  const list = [["증거 확보", "재시작하면 사라진다", S[0]], ["OOM 차단", "서버 전체로 번진다", S[1]], ["Deadlock 해제", "멈춘 채 번지지 않는다", S[2]], ["관계 확인", "한쪽이 원인일 수 있다", S[2] + 2.6]];
  list.forEach(([a, b, at], i) => { const k = show(t, at + .1), y = 340 + i * 152, on = pick(t, list.map(l => l[2])) === i; group(k, () => { card(L, y, 760, 132, {stroke: on ? C.after : C.line, sw: on ? 5 : 2.5}); text(String(i + 1), L + 40, y + 86, {s: 56, w: 800, c: C.after}); text(a, L + 116, y + 62, {s: 40, w: 700}); text(b, L + 116, y + 106, {s: 29, c: C.mute}); }, -40 * (1 - k)); });
  const x0 = 1010, y0 = 880, w = R - x0, k = io(seg(t, S[1] + .4, S[1] + 2.6)); group(show(t, S[1]), () => {
    text("시간에 따른 피해", x0, 370, {s: 32, w: 600, c: C.mute}); line([[x0, 400], [x0, y0], [R, y0]], C.ink, 4); text("시간", R, y0 + 42, {s: 28, c: C.mute, al: "right"});
    const oom = [], dead = []; for (let i = 0; i <= 60 * k; i++) { const p = i / 60; oom.push([x0 + w * p, y0 - 30 - 420 * p ** 2.2]); dead.push([x0 + w * p, y0 - 110 * Math.min(1, p * 5)]); } line(oom, C.before, 9); line(dead, C.ink, 9);
    text("OOM", R - 150, y0 - 400, {s: 38, w: 800, c: C.before, al: "right", a: seg(k, .8, 1)}); text("Deadlock", R, y0 - 134, {s: 38, w: 800, al: "right", a: seg(k, .8, 1)});
  });
}

/* 4-5: 고치기 전 코드가 뒤집혀 고친 코드가 된다 (integration-hub-map 의 카드 뒤집기) */
const CODE = [["OOM", ["items = []", "", "while True:", "    items.append(data)"], ["items = deque(", "    maxlen=N)", "while True:", "    items.append(data)"], [0, 1]], ["CPU Spike", ["while True:", "    if ready():", "        work()"], ["while True:", "    event.wait(1.0)", "    if ready():", "        work()"], [1]], ["Deadlock", ["# 스레드 2", "with lock_b:", "    with lock_a:", "        work()"], ["# 스레드 2", "with lock_a:", "    with lock_b:", "        work()"], [1, 2]]];
function code(t, S) {
  const w = 510, h = 580; CODE.forEach(([name, before, after, lit], i) => {
    const k = show(t, S[0] - .2 + i * .12), turn = Math.PI * io(seg(t, S[i] + 1.5, S[i] + 2.3)), x = L + i * (w + 55), on = t >= S[i];
    const side = (rows, fixed) => () => { box(0, 0, w, h, 26, C.white, fixed ? C.after : on ? C.before : C.line, 4); text(name, 36, 76, {s: 44, w: 800}); text(fixed ? "고친 뒤" : "고치기 전", w - 36, 72, {s: 28, w: 700, c: fixed ? C.after : C.before, al: "right"}); rows.forEach((s, j) => { const hot = fixed && lit.includes(j); if (hot) box(24, 138 + j * 74, w - 48, 62, 12, C.afterT); text(s.trimStart(), 40 + (s.length - s.trimStart().length) * 14, 180 + j * 74, {s: 29, w: hot ? 700 : 500, m: 1, c: hot || fixed ? C.ink : C.mute}); }); };
    group(k * (on ? 1 : .5), () => flipCard(x + w / 2, 340 + h / 2, w, h, turn, side(before, false), side(after, true)));
  });
  text("이해를 돕는 예시 코드이며, 앱의 실제 소스가 아니다", L, 970, {s: 30, c: C.mute, a: show(t, S[0])});
}

/* 4-6: 하기 쉬운 방식을 썼다가 지우고 고쳐 쓴다 (typewriter-moves) */
const AGAIN = [["바로 실행한다", "모의 프로세스로 도구부터 검증한다"], ["여러 값을 한꺼번에 바꾼다", "값 하나만 바꿔 여러 번 잰다"], ["화면 한 장으로 판단한다", "시간을 두고 두 번 이상 비교한다"]];
const typing = (S, i) => ({at: S[i] + .3, wrong: AGAIN[i][0], final: AGAIN[i][1], type: .05, pause: .45, erase: .025, again: .045});
function again(t, S) {
  AGAIN.forEach((_, i) => { const k = show(t, S[i]), y = 350 + i * 196, p = typing(S, i), {shown, caret} = retype(t, p), done = t >= retypeTimes(p).again; if (k <= 0) return;
    group(k, () => { card(L, y, R - L, 170, {stroke: done ? C.after : C.line}); text(String(i + 1), L + 50, y + 108, {s: 64, w: 800, c: C.after}); const w = text(shown, L + 140, y + 106, {s: 54, w: 700, c: done ? C.ink : C.mute}); if (caret) box(L + 148 + w, y + 58, 6, 60, 3, C.after); }, 0, 24 * (1 - k)); });
}
