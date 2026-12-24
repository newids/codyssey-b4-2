/* 여는 장면과 닫는 장면. 케이스 A/B/C 장면과 시간표는 template.html 에 있다. */
const LIGHT = {before: "#f2a266", after: "#93abff", mute: "#a4aecb", line: "#3a4566"};  // 어두운 카드 위의 색

/* 제목: 고쳐 쓰는 한 줄 (typewriter-moves) */
const TITLE = {at: 1.3, wrong: "일단 재부팅한다", final: "원인부터 찾는다", type: .085, pause: .65, erase: .045, again: .06};
function title(t) {
  const q = seg(t, 7.1, 7.8), m = retypeTimes(TITLE), o = {s: 132, w: 800}, {shown, caret} = retype(t, TITLE);
  /* 재부팅을 떠올리는 동안 맥이 끊기고, 고쳐 쓰면 돌아온다 */
  const pulse = Math.max(1 - io(seg(t, 1.3, 2)), io(seg(t, m.again, m.end + .4))) * (1 - io(seg(t, 6.8, 7.8)));
  lifeline(t, 820, pulse, 0, W * out(seg(t, 0, 1)));
  rise("컴퓨터가 갑자기 느려지거나 멈췄을 때", L, 250, {s: 52, w: 600, c: C.mute}, seg(t, .3, 1), q);
  g.save(); g.globalAlpha = 1 - q; g.translate(0, -io(q) * 60);
  const w = text(shown, L, 430, {...o, c: blend(C.mute, C.ink, seg(t, m.again, m.again + .2))});
  if (caret) box(L + w + 10, 322, 9, 130, 3, C.after);
  g.restore();
  rise("증거로 원인을 밝히는 여덟 단계", L, 545, {s: 52, w: 500, c: C.mute}, seg(t, m.end + .3, m.end + 1), q);
}

/* 단계 지도: 시간표 위를 낮게 훑고, 이름이 차례로 내려앉는다 (graze-face-tour) */
const STEPS = [["환경 준비", 3], ["탐색 실행", 2], ["OOM", 6], ["CPU Spike", 6], ["Deadlock", 8], ["원인 분석", 6], ["보너스 (선택)", 4], ["리포트·Issue", 3]];
const HOURS = STEPS.reduce((s, x) => s + x[1], 0);
const stepX = i => L + (R - L) * STEPS.slice(0, i).reduce((s, x) => s + x[1], 0) / HOURS;
const dropAt = i => .75 + i * .52, MAP_Y = 620, FLOAT = 78;
function stepLabel(i, c) {
  const [name, h] = STEPS[i], core = i > 1 && i < 5, up = i % 2 === 0, al = i === 7 ? "right" : "left", x = i === 7 ? R : stepX(i) - 12;
  text(name, x, MAP_Y + (up ? -74 : 100), {s: core ? 48 : 38, w: 700, c: c ?? (core ? C.before : C.ink), al});
  text(`${i + 1}단계 · ${h}시간`, x, MAP_Y + (up ? -36 : 142), {s: 27, w: 500, c: c ?? C.mute, al});
}
function mapFloor(t, dive, y, fade, cam) {
  if (dive > .01) {
    g.save(); g.globalAlpha = dive;
    box(L - 90, MAP_Y - 260, R - L + 180, 520, 34, C.white, C.line, 2);
    for (let h = 0; h <= HOURS; h++) { const x = L + (R - L) * h / HOURS, big = h % 5 === 0; box(x - 1, MAP_Y + 16, 2, big ? 24 : 12, 0, C.line); if (big && h) text(`${h}h`, x + 8, MAP_Y + 40, {s: 17, w: 500, c: C.mute}); }
    g.restore();
  }
  const k = io(seg(t, 0, .7));
  line([[mix(0, L, k), y], [mix(W, R, k), y]], blend(C.bg, C.ink, fade), 7);
  STEPS.forEach((_, i) => {
    const s = seg(t, 6.7, 8) * HOURS - STEPS.slice(0, i).reduce((s, x) => s + x[1], 0), h = STEPS[i][1], x = stepX(i), col = i > 1 && i < 5 ? C.before : C.ink;
    if (s > 0) line([[x, y], [x + (R - L) * h / HOURS * clamp(s / h), y]], blend(C.bg, col, fade), 15);
  });
  STEPS.forEach((_, i) => {
    const p = fall(seg(t, dropAt(i), dropAt(i) + .95)), height = FLOAT * (1 - p), seen = seg(t, dropAt(i) - .6, dropAt(i) - .1);
    group(i ? fade : t < 8.9 ? 1 : 0, () => dot(stepX(i), y, 17 * out(seg(t, dropAt(i) + .75, dropAt(i) + 1.1)), i > 1 && i < 5 ? C.before : C.ink));
    if (p >= 1) group(fade, () => stepLabel(i)); else if (seen > 0) group(seen, () => castShadow(cam, height, FLOAT, () => stepLabel(i, "#1c2749")));
  });
}
function map(t) {
  const z = io(seg(t, 8.9, 10)), fade = 1 - seg(t, 8.9, 9.3), dive = io(seg(t, 0, 1.1)) * (1 - io(seg(t, 5, 6.5))), y = mix(820, MAP_Y, io(seg(t, 0, .8)));
  const go = seg(t, .5, 5.4), travel = go * go * (3 - 2 * go);
  const cam = {fx: mix(W / 2, mix(380, 1560, travel), dive), fy: mix(H / 2, 600, dive), zoom: mix(1, 2.7, dive), rz: -.24 * dive, tilt: .96 * dive, cx: W / 2, cy: mix(H / 2, 610, dive)};
  onPlane(cam, 0, () => mapFloor(t, dive, y, fade, cam));
  STEPS.forEach((_, i) => {
    const p = fall(seg(t, dropAt(i), dropAt(i) + .95)), seen = seg(t, dropAt(i) - .6, dropAt(i) - .1), x = stepX(i);
    if (p < 1 && seen > 0) onPlane(cam, FLOAT * (1 - p), () => group(seen, () => stepLabel(i)), [x - 260, MAP_Y - 130, x + 340, MAP_Y + 160]);
  });
  farHaze(dive, 520);
  heads(t, [[5.9, "수행 가이드는 증거를 남기는 순서다"], [8.9, ""]]);
  rise("막대 길이는 가이드의 권장 시간. 절반 이상을 세 장애에 쓴다.", L, 900, {s: 34, c: C.mute}, seg(t, 6.7, 7.3), seg(t, 8.7, 9));
  if (z > 0) shell(z);
}
/* 1단계 점이 컨테이너로 커진다 */
function shell(z) {
  const x = mix(L - 17, L, z), y = mix(603, 290, z), w = mix(34, R - L, z), h = mix(34, 640, z);
  box(x, y, w, h, mix(17, 36, z), blend(C.ink, C.white, clamp(z * 1.6)), C.ink, 6);
}

/* 1단계: 점검 결과가 한 장씩 쌓이며 앞 더미를 누른다 (list-stack-press) */
const FLY = .72, LANDS = D ? D.preflight.map((_, i) => 1.9 + i * .52) : [];
function checkCard(name, marks, t, land) {
  text(name, 34, 50, {s: 32, w: 600});
  marks.forEach((m, j) => {
    const k = out(seg(t, land + .1 + j * .035, land + .38 + j * .035)), x = 660 + j * 50, ok = m === "OK"; if (k <= 0) return;
    dot(x, 38, 18 * k, ok ? C.after : C.white, ok ? null : C.before, 4);
    if (k > .5 && ok) line([[x - 8, 38], [x - 2, 44], [x + 8, 32]], C.white, 4);
    if (k > .5 && !ok) { text("!", x, 48, {s: 27, w: 800, c: C.before, al: "center"}); text("파일 형식 확인 필요", x + 34, 48, {s: 26, c: C.mute, a: k}); }
  });
}
function prep(t) {
  const q = seg(t, 9.9, 10.4), z = 1 - io(seg(t, 10.1, 11)), X = L + 46, CW = 1130, CH = 76, PITCH = 88, TOP_Y = 372;
  heads(t, [[.1, "1단계. 격리된 리눅스에서 조건부터 맞춘다"], [9.9, ""]]);
  command(t, [[.7, "$ scripts/setup-agent-home.sh && scripts/preflight.sh"], [9.9, ""]]);
  shell(z); if (z < .98) return;
  g.save(); g.globalAlpha = 1 - q;
  text("Ubuntu 24.04 컨테이너, 일반 사용자 ubuntu", X, 346, {s: 28, c: C.mute, a: seg(t, .3, .8)});
  g.beginPath(); g.roundRect(L + 3, 293, R - L - 6, 634, 33); g.clip();
  const place = i => TOP_Y + i * PITCH - pressOf(t, LANDS, i);
  D.preflight.forEach(([name, marks], i) => {
    const x = seg(t, LANDS[i] - FLY, LANDS[i]), k = reelEase(x); if (x <= 0) return;
    const air = 1 - unit(k), s = 1 + .06 * air;
    g.save(); g.translate(X + CW / 2, place(i) + CH / 2 + (1 - k) * 600); g.rotate((i % 2 ? 1 : -1) * .035 * air); g.scale(s, s); g.translate(-CW / 2, -CH / 2);
    g.save(); g.shadowColor = `rgba(24,36,90,${mix(.12, .24, air)})`; g.shadowBlur = mix(8, 60, air); g.shadowOffsetY = mix(3, 34, air); box(0, 0, CW, CH, 18, "#f8faff"); g.restore();
    box(0, 0, CW, CH, 18, null, C.line, 2); checkCard(name, marks, t, LANDS[i]); g.restore();
  });
  /* 마지막 장이 자리 잡으면 빛이 더미 전체를 한 번 훑는다 */
  const sweep = seg(t, LANDS.at(-1) + .3, LANDS.at(-1) + 1.1);
  if (sweep > 0 && sweep < 1) {
    g.save(); g.beginPath(); D.preflight.forEach((_, i) => g.roundRect(X, place(i), CW, CH, 18)); g.clip();
    g.translate(mix(X - 320, X + CW + 320, io(sweep)), 640); g.rotate(.24); const m = g.createLinearGradient(-180, 0, 180, 0); m.addColorStop(0, "rgba(18,64,224,0)"); m.addColorStop(.5, "rgba(18,64,224,.16)"); m.addColorStop(1, "rgba(18,64,224,0)"); g.fillStyle = m; g.fillRect(-180, -500, 360, 1000); g.restore();
  }
  const all = D.preflight.flatMap(p => p[1]), bad = all.includes("FAIL"), count = D.preflight.reduce((s, p, i) => s + p[1].filter(m => m === "OK").length * io(seg(t, LANDS[i] - .03, LANDS[i] + .4)), 0);
  const ready = seg(t, .9, 1.3);
  group(ready, () => { odometer(count, 2, 0, 0, {s: 190, w: 800, c: C.after}); text("항목 통과", -4, 62, {s: 36, w: 600, al: "right"}); }, 1716, 610, mix(.94, 1, out(ready)));
  rise(bad ? "PREFLIGHT FAIL" : "PREFLIGHT PASS", 1716, 800, {s: 38, w: 700, m: 1, c: bad ? C.before : C.after, al: "right"}, seg(t, 6, 6.5));
  g.restore();
}

/* 2단계: 유리 입력창(glass-pill) → 카드 한 장만 들어 올려 값을 바꾼다 (element-body-moves) */
const KNOBS = [["oom", 50, 512, "MB"], ["cpu", 10, 100, "%"], ["deadlock", 0, 1, ""]];
const EXPLORE = "$ scripts/run-scenario.sh explore-default";
const LOOSE = ["512", "100", "false"], ACTS = [4.5, 6.6, 8.7], CARD = {w: 500, h: 470, y: 330, lift: 100};
const cardX = i => L + i * 570;
const share = (i, v) => { const [, a, b] = KNOBS[i], n = v === "true" ? 1 : v === "false" ? 0 : +v; return (n - a) / (b - a); };
function knobCard(i, u) {
  const [c, , , unitName] = KNOBS[i], x = cardX(i), on = u > .1 && u < 2, after = u >= 1.15;
  const free = share(i, LOOSE[i]), b = share(i, val(c, "before")), a = share(i, val(c, "after"));
  const at = !on ? free : mix(mix(mix(free, b, io(seg(u, .25, .7))), a, io(seg(u, .95, 1.35))), free, io(seg(u, 1.7, 1.95)));
  const shown = !on || u < .5 || u > 1.82 ? LOOSE[i] : after ? val(c, "after") : val(c, "before"), col = !on || u < .5 || u > 1.82 ? C.mute : after ? C.after : C.before;
  box(x, CARD.y, CARD.w, CARD.h, 30, C.white, on ? blend(C.line, col, .7) : C.line, 3);
  text(["케이스 A", "케이스 B", "케이스 C"][i], x + 44, CARD.y + 70, {s: 28, w: 600, c: C.mute}); text(["OOM", "CPU Spike", "Deadlock"][i], x + 44, CARD.y + 124, {s: 50, w: 800});
  text(VAR[c], x + 44, CARD.y + 172, {s: 26, m: 1, c: C.mute}); text(shown + unitName, x + 44, CARD.y + 312, {s: 100, w: 800, c: col});
  const y = CARD.y + 392, x0 = x + 48, x1 = x + CARD.w - 48;
  line([[x0, y], [x1, y]], C.line, 8); line([[x0, y], [mix(x0, x1, at), y]], col, 8); dot(mix(x0, x1, at), y, 18, C.white, col, 8);
}
function design(t) {
  const flat = io(seg(t, 10.9, 11.7)), leave = seg(t, 11.5, 12), carry = io(seg(t, 11.8, 12.9)), pillOut = io(seg(t, 3.1, 3.6));
  heads(t, [[.1, "2단계. 기본값으로 한 번 돌려 로그부터 읽는다"], [3.6, "한 번에 값 하나만 바꾼다"], [11.8, ""]]);
  if (t < 3.6) group(1 - pillOut, () => glassPill(t - .2, EXPLORE, 580 - 60 * pillOut, 1330, 136));
  const cam = {fx: W / 2, fy: 565, zoom: 1, rz: 0, tilt: .44 * (1 - flat), cx: W / 2, cy: 565};
  const height = i => { const u = t - ACTS[i], deal = 260 * (1 - fall(seg(t, 3.4 + i * .12, 4.1 + i * .12))); return deal + CARD.lift * reelEase(seg(u, 0, .4)) * (1 - seg(u, 1.72, 1.97) ** 3); };
  const seen = i => seg(t, 3.4 + i * .12, 3.7 + i * .12) * (1 - leave);
  if (t > 3.4 && leave < 1) {
    onPlane(cam, 0, () => KNOBS.forEach((_, i) => {
      const h = height(i), k = unit(h / CARD.lift), shape = c => box(cardX(i), CARD.y, CARD.w, CARD.h, 30, c);
      group(seen(i) * (1 - flat), () => { g.save(); g.filter = `blur(${mix(5, 26, k)}px)`; g.globalAlpha *= mix(.3, .16, k); g.translate(0, 5 + 14 * k); shape("#1a2658"); g.restore(); g.save(); g.filter = `blur(${mix(14, 54, k)}px)`; g.globalAlpha *= mix(.08, .22, k); g.translate(46 * k, 14 + 60 * k); shape("#1a2658"); g.restore(); });
    }));
    KNOBS.forEach((_, i) => { const u = t - ACTS[i], sit = 1 - .012 * Math.sin(Math.PI * seg(u, 1.97, 2.2)), cx = cardX(i) + CARD.w / 2, cy = CARD.y + CARD.h / 2;
      onPlane(cam, height(i), () => group(seen(i), () => { g.translate(cx, cy); g.scale(sit, sit); g.translate(-cx, -cy); knobCard(i, u); }), [cardX(i) - 20, CARD.y - 20, cardX(i) + CARD.w + 20, CARD.y + CARD.h + 20]); });
  }
  rise("나머지 둘은 가장 느슨하게 고정한다. 그래야 결과의 원인이 하나로 남는다.", L, 950, {s: 34, c: C.mute}, seg(t, 4.6, 5.2), seg(t, 11.3, 11.6));
  /* 케이스 A 의 눈금이 다음 장면의 한도선이 된다 */
  if (leave > 0) { const y = mix(CARD.y + 392, chartY(+val("oom", "before"), 0), carry); g.save(); g.globalAlpha = leave; line([[mix(L + 48, L, carry), y], [mix(L + CARD.w - 48, R, carry), y]], blend(C.line, C.ink, carry), mix(8, 5, carry), carry > .6 ? [18, 14] : null); g.restore(); }
}

/* 결과: 증거 필름과 이어달리는 말 (word-relay-filmstrip). 문구는 기록에서 고른다 */
const CUTS = [0, 3, 5.7, 8.4], STRIP = {x: L, w: 880, h: 520, pitch: 590}, CASE_NAMES = [["oom", "OOM"], ["cpu", "CPU Spike"], ["deadlock", "Deadlock"]];
const how = r => r.stopped ? "운영자가 종료" : r.code ? `${SIG[r.code] ?? "exit " + r.code}${r.code === 143 ? "으로" : "로"} 종료` : "정상 완료";
const gain = c => { const b = run(`${c}-before`), a = run(`${c}-after`); if (!a.stopped && a.code === 0) return b.code === 0 && !b.stopped ? "그대로다" : "끝까지 갔다"; if (a.stopped && !b.stopped) return "종료를 막았다"; return a.alive > b.alive ? "시간을 벌었다" : "못 바꿨다"; };
const LONGEST = Math.max(...CASE_NAMES.flatMap(([c]) => [run(`${c}-before`).alive, run(`${c}-after`).alive]));
function lane(c, phase, x, y, len, k, dark, w = 14) {
  const r = run(`${c}-${phase}`), col = (dark ? LIGHT : C)[phase], end = x + len * r.alive / LONGEST * k, halt = x + len * run(`${c}-before`).app.at(-1)[0] / LONGEST;
  if (k <= 0) return;
  if (c === "deadlock" && phase === "before") { line([[x, y], [Math.min(end, halt), y]], col, w); if (end > halt + 10) line([[halt + 10, y], [end, y]], col, w * .4, [10, 10]); } else line([[x, y], [end, y]], col, w);
  dot(end, y, w, r.stopped ? (dark ? C.ink : C.white) : col, col, 4);
}
function resultCard(i, t) {
  const dark = i % 2 === 1, ink = dark ? C.white : C.ink, mute = dark ? LIGHT.mute : C.mute, at = CUTS[i] + .55;
  box(0, 0, STRIP.w, STRIP.h, 30, dark ? C.ink : C.white, dark ? C.ink : C.line, 3);
  if (i === 3) {
    text("같은 눈금으로 본 생존 시간", 56, 84, {s: 34, w: 700, c: ink});
    CASE_NAMES.forEach(([c, name], j) => { const y = 170 + j * 122; text(name, 56, y + 22, {s: 36, w: 700, c: ink}); ["before", "after"].forEach((p, n) => { const k = io(seg(t, at + j * .12, at + .7 + j * .12)); lane(c, p, 300, y + n * 40 - 8, 400, k, dark, 11); text(secs(run(`${c}-${p}`).alive), 300 + 400 * run(`${c}-${p}`).alive / LONGEST + 28, y + n * 40 + 2, {s: 27, w: 600, c: ink, a: seg(k, .7, 1)}); }); });
    return;
  }
  const [c, name] = CASE_NAMES[i];
  text(name, 56, 96, {s: 56, w: 800, c: ink}); text(VAR[c], 56, 142, {s: 27, m: 1, c: mute});
  ["before", "after"].forEach((p, n) => {
    const r = run(`${c}-${p}`), y = 242 + n * 138, k = io(seg(t, at + n * .3, at + .9 + n * .3)), col = (dark ? LIGHT : C)[p];
    text(p === "before" ? "Before" : "After", 56, y, {s: 28, w: 700, c: col}); text(val(c, p), 170, y, {s: 28, w: 600, m: 1, c: ink});
    text(`${secs(r.alive)}, ${c === "deadlock" && p === "before" ? "로그 정지 후 " : ""}${how(r)}`, STRIP.w - 56, y, {s: 30, w: 600, c: ink, al: "right", a: seg(k, .6, 1)});
    line([[58, y + 46], [STRIP.w - 58, y + 46]], dark ? LIGHT.line : C.pale, 4); lane(c, p, 58, y + 46, STRIP.w - 116, k, dark);
  });
}
/* 낱말을 글자마다 조금씩 늦게 올린다. 먼저 있던 말이 완전히 나간 뒤에 들어온다 */
function relay(s, x, y, o, k, q) {
  if (k <= 0 || q >= 1) return; const z = o.s;
  g.save(); g.beginPath(); g.rect(x - 10, y - z * 1.02, W, z * 1.3); g.clip();
  [...s].forEach((ch, i) => text(ch, x + width(s.slice(0, i), o), y + (1 - out(clamp(k * 1.5 - i * .06))) * z * 1.35 - q ** 2 * z * 1.35, {...o, c: q > 0 ? C.mute : o.c})); g.restore();
}
function result(t) {
  const enter = out(seg(t, 0, .8)), q = seg(t, 11.4, 11.9), p = CUTS.slice(1).reduce((s, c) => s + io(seg(t, c - .1, c + .5)), 0), now = CUTS.findLastIndex(c => t >= c), x = 1150, mid = H / 2;
  const speed = Math.abs(((p % 1) + 1) % 1 - .5) < .5 && p % 1 ? 1 : 0;
  group(1 - q, () => {
    CUTS.forEach((_, i) => {
      const off = i - p, d = Math.min(1, Math.abs(off)); if (Math.abs(off) > 1.5) return;
      const s = 1 - .06 * d; g.save(); g.translate(STRIP.x + STRIP.w / 2, mid + off * STRIP.pitch + (1 - enter) * 500); g.scale(s, s); g.translate(-STRIP.w / 2, -STRIP.h / 2);
      if (d > .02) g.filter = `blur(${(3 * d + speed).toFixed(2)}px)`; g.globalAlpha *= 1 - .62 * d;
      const card = layer("card", STRIP.w + 40, STRIP.h + 40, () => { g.translate(20, 20); resultCard(i, t); });
      g.shadowColor = "rgba(24,36,90,.2)"; g.shadowBlur = 44; g.shadowOffsetY = 20; g.drawImage(card, -20, -20); g.restore();
    });
    [[0, 90, 0], [1000, 890, 1]].forEach(([solid, clear, y]) => { const m = g.createLinearGradient(0, solid, 0, clear); m.addColorStop(0, C.bg); m.addColorStop(1, C.bg + "00"); g.fillStyle = m; g.fillRect(0, y ? clear : 0, STRIP.x + STRIP.w + 60, y ? H - clear : clear); });
    const c = CUTS[now], cut = CUTS[now + 1] ?? 1e9, reach = out(seg(t, c + .55, c + 1.05)) * (1 - io(seg(t, cut - .3, cut - .1))), x0 = STRIP.x + STRIP.w + 14;
    if (reach > 0) { dot(x0, mid, 7 * reach, C.after); line([[x0, mid], [mix(x0, x - 28, reach), mid]], C.after, 4); }
    rise("값 하나로", x, mid - 22, {s: 96, w: 800, c: C.mute}, seg(t, .3, .9));
    CUTS.forEach((c, i) => {
      const next = CUTS[i + 1] ?? 1e9, k = seg(t, c + .15, c + .85), out_ = seg(t, next - .2, next + .1); if (t < c || out_ >= 1) return;
      const word = i < 3 ? gain(CASE_NAMES[i][0]) : "고칠 순 없다", note = i < 3 ? `${val(CASE_NAMES[i][0], "before")} → ${val(CASE_NAMES[i][0], "after")}` : "근본 원인은 코드에 남아 있다";
      relay(word, x, mid + 96, {s: 96, w: 800, c: i < 3 ? C.after : C.before}, k, out_);
      text(`0${i + 1} / 0${CUTS.length}`, x + 4, mid - 144, {s: 28, w: 600, m: 1, c: C.mute, a: k * (1 - out_)}); rise(note, x + 4, mid + 176, {s: 36, w: 500, m: i < 3, c: C.mute}, seg(t, c + .6, c + 1.1), out_);
    });
  });
}

/* 6~8단계: 로그 조각이 리포트로 넘어가고, 증거 다섯이 한꺼번에 이어진다 (integration-hub-map) */
const FLIP = 1.7, PAGE = {x: W / 2, y: 595, w: 740, h: 640};
const SOURCES = [["app.log", 270, 370], ["monitor.log", 270, 595], ["summary.txt", 270, 820], ["ps", W - 270, 450], ["top", W - 270, 740]];
function sourceIcon(name, x, y, k, lit) {
  if (k <= 0) return; const s = mix(.5, 1, reelEase(k)), c = blend(C.ink, C.after, lit);
  group(clamp(k * 3), () => {
    g.save(); g.shadowColor = `rgba(18,64,224,${.12 + .22 * lit})`; g.shadowBlur = 34; g.shadowOffsetY = 12; box(-58, -58, 116, 116, 30, C.white); g.restore(); box(-58, -58, 116, 116, 30, null, blend(C.line, C.after, lit), 3);
    if (name === "app.log") [44, 58, 34].forEach((w, i) => box(-29, -26 + i * 20, w, 8, 4, c));
    if (name === "monitor.log") line([[-32, 20], [-14, 4], [2, 10], [30, -24]], c, 8);
    if (name === "summary.txt") { line([[-28, 2], [-10, 20], [28, -20]], c, 10); }
    if (name === "ps") { dot(-22, 0, 9, c); [-22, 0, 22].forEach(y => { line([[-22, 0], [16, y]], c, 5); dot(20, y, 8, c); }); }
    if (name === "top") [18, 32, 24, 50].forEach((h, i) => box(-30 + i * 17, 25 - h, 10, h, 4, c));
    text(name, 0, 104, {s: 30, w: 600, m: 1, al: "center"});
  }, x, y, s);
}
function logPage() {
  box(0, 0, PAGE.w, PAGE.h, 28, C.white, C.line, 3); text("흩어진 로그", 48, 72, {s: 34, w: 700, c: C.mute});
  g.save(); g.beginPath(); g.rect(40, 90, PAGE.w - 80, PAGE.h - 130); g.clip();
  const pick = ["oom-before", "cpu-before", "deadlock-before"].flatMap(n => run(n).app.slice(-5).map(a => a[1]));
  pick.forEach((s, i) => text(s, 48, 130 + i * 33, {s: 21, w: 500, m: 1, c: /CRITICAL|WARN/.test(s) ? C.before : C.mute})); g.restore();
}
function reportPage(t, lit) {
  const S = [["Description", "무엇이 언제 일어났나"], ["Evidence & Logs", "관제 수치와 로그 원문"], ["Root Cause Analysis", "OS 동작 원리로 설명"], ["Workaround & Verification", "Before와 After 비교"]];
  box(0, 0, PAGE.w, PAGE.h, 28, C.white, blend(C.ink, C.after, lit), 4);
  S.forEach(([h, s], i) => { const y = 88 + i * 112, k = i === 1 ? lit : 0; text(`${i + 1}. ${h}`, 56, y, {s: 44, w: 700, c: blend(C.ink, C.after, k)}); text(s, 56, y + 42, {s: 28, c: C.mute}); });
  text(`증거 ${SOURCES.length}종`, PAGE.w - 56, 200, {s: 32, w: 700, c: C.after, al: "right", a: lit});
  CASE_NAMES.forEach(([, s], i) => { const k = out(seg(t, 6.5 + i * .3, 6.9 + i * .3)), w = 204, x = 56 + i * 212; if (k <= .02) return; box(x, 536 + (1 - k) * 20, w, 60, 30, null, C.after, 4 * k); text(`[Bug] ${s}`, x + w / 2, 575 + (1 - k) * 20, {s: 23, w: 700, c: C.after, al: "center", a: k}); });
}
function report(t) {
  const q = seg(t, 11.3, 11.8), turn = Math.PI * (1 - (1 - seg(t, FLIP, FLIP + 1.17)) ** 3), lit = io(seg(t, FLIP + 1.75, FLIP + 2.05)), enter = out(seg(t, .1, .7));
  heads(t, [[.1, "6단계. 흩어진 로그를 원인으로 묶는다"], [5.9, "8단계. 리포트 3건을 GitHub Issue로 올린다"], [11.3, ""]]);
  group((1 - q) * enter, () => {
    const grow = seg(t, FLIP + 1.6, FLIP + 1.9), flow = Math.max(0, t - FLIP - 1.9), breath = 1 + .006 * lit * Math.sin(flow * 2.4);
    SOURCES.forEach(([, x, y], i) => { const left = x < W / 2, edge = PAGE.x + (left ? -1 : 1) * PAGE.w / 2; pipe([x + (left ? 60 : -60), y], [edge, 471 + (y - 595) * .2], out(grow), flow, i * 41); });
    g.save(); g.translate(PAGE.x, PAGE.y + (1 - enter) * 60); g.scale(breath, breath); g.shadowColor = turn > 0 && turn < 3.1415 ? "transparent" : "rgba(24,36,90,.16)"; g.shadowBlur = 50; g.shadowOffsetY = 20;
    flipCard(0, 0, PAGE.w, PAGE.h, turn > 3.1415 ? Math.PI : turn, logPage, () => reportPage(t, lit)); g.restore();
    /* 옆날이 보이는 순간만 번쩍인다 */
    const edge = Math.max(0, 1 - Math.abs(turn - Math.PI / 2) / .55); if (edge > 0) { g.save(); g.globalAlpha *= edge; g.shadowColor = C.after; g.shadowBlur = 60; box(PAGE.x - 5, PAGE.y - PAGE.h / 2 - 20, 10, PAGE.h + 40, 5, "#dfe7ff"); g.restore(); }
    SOURCES.forEach(([name, x, y]) => sourceIcon(name, x, y, seg(t, FLIP + 1.25, FLIP + 1.65), lit));
  });
}

/* 마무리: 끝말만 굴러간다 (vertical-word-roll-blur-cycle) */
const anyMock = Object.values(D?.mock ?? {}).some(Boolean);
const WORDS = ["메모리 누수", "CPU 과점유", "순환 대기", "진짜 원인"], ROLLS = [1.5, 2.55, 3.6];
function ending(t) {
  const o = {s: 116, w: 800}, stem = "증거로 밝히는", k = seg(t, .3, 1), shown = seg(t, .8, 1.3);
  lifeline(t, 930, .8 * io(seg(t, 0, 1)), 0, W * out(seg(t, 0, 1.4)), C.after);
  rise(stem, L, 400, o, k); if (shown > 0) group(shown, () => reel(WORDS, reelPos(t, ROLLS, .55), L + width(stem, o) + 40, 400, 116, 150, "#8f99b8", C.after));
  const at = ROLLS.at(-1) + .9;
  rise("내레이션은 AI가 합성한 음성이다.", L, 756, {s: 30, c: C.mute}, seg(t, at + .5, at + 1.1));
  if (anyMock) { rise("이 영상의 수치는 모의 프로세스로 돌린 리허설 기록이다.", L, 640, {s: 38, c: C.mute}, seg(t, at, at + .6)); rise("다음 할 일: agent-leak-app 을 실행해 실제 증거로 바꾸기", L, 698, {s: 38, w: 700}, seg(t, at + .3, at + .9)); }
  else rise("모든 수치는 agent-leak-app 실행 기록에서 읽었다.", L, 640, {s: 38, c: C.mute}, seg(t, at, at + .6));
}
