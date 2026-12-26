/* 항목 1과 2: 기록, 비교, 도구. 수치는 모두 기록 파일에서 읽은 D.runs, D.samples, D.extra 에서 가져온다 */
const X = D.extra, topCpu = n => Math.max(...run(n).mon.map(m => m[2]).filter(v => v != null));
const rateOf = n => { const m = run(n).mon, a = m[0], b = m.at(-1); return (b[1] - a[1]) / (b[0] - a[0]); };

/* 1-1: 관제 표본 하나가 막대 하나 */
function bars(t, S) {
  const r = run("oom-before"), limit = +val("oom", "before"), base = 930, top = 390, y = v => base - (base - top) * v / limit;
  const list = r.mon.map(m => m[1]), step = 1080 / (list.length + 1), drops = list.slice(1).filter((v, i) => v < list[i]).length;
  line([[L, y(limit)], [L + 1100, y(limit)]], C.ink, 4, [18, 14]); text(`MEMORY_LIMIT ${limit}MB`, L, y(limit) - 16, {s: 30, w: 700});
  list.forEach((v, i) => { const k = show(t, S[0] + .2 + i * .22, .5); box(L + i * step, base - (base - y(v)) * k, step - 14, (base - y(v)) * k, 8, C.beforeT); text(v.toFixed(0), L + i * step + (step - 14) / 2, y(v) - 12, {s: 24, w: 600, c: C.mute, al: "center", a: seg(k, .8, 1)}); });
  const k = show(t, S[1], .5), i = list.length; if (k > 0) { box(L + i * step, base - (base - y(r.lastRss)) * k, step - 14, (base - y(r.lastRss)) * k, 8, C.before); text(r.lastRss.toFixed(1), L + i * step + (step - 14) / 2, base + 36, {s: 26, w: 700, c: C.before, al: "center", a: k}); }
  line([[L, base], [L + 1100, base]], C.ink, 4); text("RSS(MB), 왼쪽부터 시간 순서", L, base + 36, {s: 26, c: C.mute});
  const x = 1310, w = R - x;
  group(show(t, S[0] + 1) * (1 - seg(t, S[2] - .1, S[2] + .2)), () => { text(`표본 ${list.length}개`, x, 416, {s: 36, w: 600, c: C.mute}); text(`감소 ${drops}회`, x, 510, {s: 76, w: 800}); });
  group(show(t, S[1] + .3) * (1 - seg(t, S[2] - .1, S[2] + .2)), () => { card(x, 570, w, 330); text("앱 로그 마지막 줄", x + 32, 622, {s: 26, w: 600, c: C.mute}); const e = para(r.app.at(-1)[1], x + 32, 672, w - 64, {s: 26, m: 1}); text(`exit ${r.code}`, x + 32, e + 66, {s: 40, w: 700, m: 1, c: C.before}); text(`128 + ${r.code - 128} (${SIG[r.code]})`, x + 32, e + 108, {s: 26, m: 1, c: C.mute}); });
  group(show(t, S[2] + .1), () => { card(x, 430, w, 400); mark(x + 54, 500, true, show(t, S[2] + .2)); text("모의 실행 기록", x + 96, 512, {s: 36, w: 700}); text("패턴과 형식 확인", x + 96, 560, {s: 28, c: C.mute}); mark(x + 54, 680, false, show(t, S[2] + .6)); text("실제 앱 기록", x + 96, 692, {s: 36, w: 700}); text("아직 실행하지 않음", x + 96, 740, {s: 28, c: C.mute}); });
}

/* 1-2, 1-4, 1-6: 같은 표에서 바꾼 값, 버틴 시간, 끝난 방식, 그대로인 것을 차례로 본다 */
const COL = [L + 36, 640, 1230];
function compare(t, S, name, rows, last) {
  const b = run(`${name}-before`), a = run(`${name}-after`), longest = Math.max(b.alive, a.alive), H0 = 340;
  card(L, H0, R - L, 610);
  group(show(t, S[0], .5), () => { text("Before", COL[1], H0 + 66, {s: 38, w: 800, c: C.before}); text("After", COL[2], H0 + 66, {s: 38, w: 800, c: C.after}); });
  line([[L + 36, H0 + 96], [R - 36, H0 + 96]], C.line, 3);
  const all = [[VAR[name], val(name, "before") + rows.unit, val(name, "after") + rows.unit, 1], ["버틴 시간", secs(b.alive), secs(a.alive)], ["끝난 방식", ...rows.ended], [last[0], last[1], last[2]]];
  all.forEach(([label, p, q, mono], i) => {
    const at = i < 3 ? S[0] + .3 + i * 1.1 : S[1] + .2, k = show(t, at), y = H0 + 160 + i * 124; if (k <= 0) return;
    if (i === 3) box(L + 14, y - 58, R - L - 28, 104, 16, C.pale);
    group(k, () => { text(label, COL[0], y + 8, {s: mono ? 28 : 32, w: 600, m: mono, c: C.mute}); [p, q].forEach((v, j) => text(v, COL[j + 1], y + 10, {s: 42, w: 700})); }, 0, 16 * (1 - k));
    if (i === 1) [b, a].forEach((r, j) => box(COL[j + 1], y + 28, Math.max(10, 480 * r.alive / longest) * io(seg(t, at + .2, at + 1.2)), 14, 7, j ? C.after : C.before));
  });
}
const compareOom = (t, S) => compare(t, S, "oom", {unit: "MB", ended: ["before", "after"].map(p => `강제 종료 (${run("oom-" + p).code})`)}, ["누수 속도", ...["before", "after"].map(p => `초당 ${rateOf("oom-" + p).toFixed(1)}MB`)]);
const compareCpu = (t, S) => compare(t, S, "cpu", {unit: "%", ended: ["before", "after"].map(p => run("cpu-" + p).stopped ? "운영자가 멈춤" : `스스로 종료 (${run("cpu-" + p).code})`)}, ["최고 사용률", ...["before", "after"].map(p => `${topCpu("cpu-" + p).toFixed(0)}%`)]);
const compareDeadlock = (t, S) => compare(t, S, "deadlock", {unit: "", ended: ["before", "after"].map(p => run("deadlock-" + p).stopped ? "운영자가 멈춤" : `정상 완료 (${run("deadlock-" + p).code})`)}, ["스레드", "여럿, 병렬 처리", "하나, 병렬 처리 없음"]);

/* 1-3: 한도를 넘은 로그가 한 장씩 쌓이며 앞 더미를 누른다 (list-stack-press) */
function streak(t, S) {
  const r = run("cpu-before"), logs = r.app.slice(1), hits = logs.slice(0, -1), lands = logs.map((_, i) => i < hits.length ? S[0] + .8 + i * 1 : S[1] + .8), wide = 1100;
  text(`CPU_MAX_OCCUPY ${val("cpu", "before")}%`, L, 372, {s: 32, w: 700, a: show(t, S[0])});
  logs.forEach(([at, s], i) => {
    const x = seg(t, lands[i] - .6, lands[i]), k = reelEase(x), end = i === hits.length; if (x <= 0) return;
    const y = 400 + i * 128 - pressOf(t, lands, i), air = 1 - unit(k);
    g.save(); g.translate(L + wide / 2, y + 55 + (1 - k) * 500); g.rotate((i % 2 ? 1 : -1) * .03 * air); g.translate(-wide / 2, -55);
    card(0, 0, wide, end ? 130 : 110, {lift: air, stroke: end ? C.before : C.line, sw: end ? 4 : 2.5});
    text(`+${at.toFixed(1)}초`, 32, 66, {s: 28, w: 600, m: 1, c: C.mute});
    if (end) para(s, 190, 54, wide - 230, {s: 28, w: 600, m: 1, c: C.before});
    else { text(s.match(/usage=\S+/)[0], 190, 68, {s: 36, w: 700, m: 1}); text("한도 초과", 780, 66, {s: 28, c: C.mute}); [0, 1, 2].forEach(j => dot(950 + j * 46, 56, 15, j <= i ? C.before : C.white, j <= i ? C.before : C.line, 4)); }
    g.restore();
  });
  group(show(t, S[1] + 1.2), () => { const x = 1330; text("종료 코드", x, 500, {s: 34, w: 600, c: C.mute}); text(String(r.code), x, 650, {s: 150, w: 800, c: C.before}); text(`128 + ${r.code - 128} = ${SIG[r.code]}`, x, 712, {s: 30, m: 1, c: C.mute}); });
}

/* 1-5: 한 번이 아니라 세 번. 표본 카드가 필름처럼 이어진다 (word-relay-filmstrip) */
const clock = s => s.split(":").reduce((sum, v) => sum * 60 + +v, 0);
function stalled(t, S) {
  group(show(t, S[0]), () => { card(L, 330, R - L, 100); mark(L + 56, 380, true, show(t, S[0] + .3)); text(`ps -ef    PID ${run("deadlock-before").pid} 있음, 스레드 ${X.threads}개`, L + 104, 392, {s: 34, w: 600, m: 1}); });
  const list = D.samples.slice(0, 3), w = 520, gap = 40;
  list.forEach((s, i) => {
    const k = show(t, S[1] + .2 + i * .8, .7), x = L + i * (w + gap), spent = s.threads.map(v => v[4]); if (k <= 0) return;
    group(k, () => {
      card(x, 466, w, 270); text(`${i + 1}번째  ${s.time}`, x + 32, 516, {s: 28, w: 600, m: 1, c: C.after});
      [["메모리(RSS)", s.rss.replace(" kB", "KB")], ["문맥 전환", `${s.ctxt}회`], ["쓴 CPU 시간", spent.includes("-") ? "기준" : `${Math.max(...spent.map(Number)).toFixed(2)}초`]].forEach(([a, b], j) => { text(a, x + 32, 580 + j * 56, {s: 28, c: C.mute}); text(b, x + w - 32, 580 + j * 56, {s: 36, w: 700, al: "right"}); });
    }, 120 * (1 - k));
  });
  const y = 850, a = clock(X.lastLog), z = clock(list.at(-1).time), at = s => mix(L + 60, R - 90, (s - a) / (z - a)), k = seg(t, S[2], S[2] + 1.1);
  if (k <= 0) return;
  line([[at(a), y], [mix(at(a), at(z), io(k)), y]], C.line, 8, [4, 14]); dot(at(a), y, 18 * show(t, S[2]), C.before); text(`마지막 로그 ${X.lastLog}`, at(a) - 18, y + 62, {s: 32, w: 700, c: C.before, a: show(t, S[2])});
  list.forEach((s, i) => { const p = show(t, S[2] + .7 + i * .15); dot(at(clock(s.time)), y, 14 * p, C.after); text(`${i + 1}번째`, at(clock(s.time)), y + 58, {s: 28, w: 600, c: C.after, al: "center", a: p}); });
  text(`${clock(list[0].time) - a}초 동안 새 로그 없음`, (at(a) + at(clock(list[0].time))) / 2, y - 30, {s: 32, w: 600, al: "center", a: show(t, S[2] + 1)});
}

/* 1-7: 앞면은 갖춘 구조, 뒷면은 비어 있는 자리 (integration-hub-map 의 카드 뒤집기) */
const PARTS = [["현상", "Description"], ["증거", "Evidence & Logs"], ["원인", "Root Cause Analysis"], ["조치", "Workaround & Verification"]];
function reports(t, S) {
  const w = 510, h = 580, names = ["OOM", "CPU Spike", "Deadlock"];
  names.forEach((name, n) => {
    const k = show(t, S[0] + n * .15), x = L + n * (w + 55), turn = Math.PI * io(seg(t, S[1] + .2 + n * .18, S[1] + 1.1 + n * .18)); if (k <= 0) return;
    const title = () => { box(0, 0, w, h, 26, C.white, C.line, 3); text(`[Bug] ${name}`, 36, 68, {s: 38, w: 800}); };
    group(k, () => flipCard(x + w / 2, 350 + h / 2 + 30 * (1 - k), w, h, turn,
      () => { title(); PARTS.forEach(([ko, en], i) => { const y = 160 + i * 108; mark(56, y - 6, true, show(t, S[0] + .8 + i * .5 + n * .1)); text(`${i + 1}. ${ko}`, 96, y, {s: 36, w: 700}); text(en, 96, y + 38, {s: 25, m: 1, c: C.mute}); }); },
      () => { title(); ["발생 시각", "버틴 시간", "종료 로그", "Before / After"].forEach((s, i) => { const y = 130 + i * 108; text(s, 36, y + 6, {s: 27, w: 600, c: C.mute}); g.save(); g.setLineDash([12, 10]); box(36, y + 22, w - 72, 56, 12, null, C.before, 3); g.restore(); text("실행 후 채움", w / 2, y + 60, {s: 26, w: 600, c: C.before, al: "center"}); }); }));
  });
}

/* 1-8: 로그 한 줄의 세 조각이 이름표로 이어진다 (integration-hub-map) */
function stamps(t, S) {
  const o = {s: 34, m: 1, w: 500}, x = L + 44, f = {...o, s: 26}, rows = [["monitor.log", X.monitor, 440], ["app.log", X.critical, 620]];
  rows.forEach(([name, s, y], i) => group(show(t, S[0] + i * .3), () => { card(L, y - 92, R - L, 148); text(name, x, y - 46, {s: 26, w: 600, c: C.mute}); text(s, x, y + 12, f); }));
  const span = (s, part, y) => { const i = s.indexOf(part); return [x + width(s.slice(0, i), f), y - 20, width(part, f), 44]; };
  const time = X.monitor.match(/\[.*?\]/)[0], pid = X.monitor.match(/PID:\d+/)[0], key = X.critical.slice(X.critical.indexOf("rss"));
  const spots = [[span(X.monitor, time, 440), "시각"], [span(X.monitor, pid, 440), "프로세스 번호"], [span(X.critical, key, 620), "핵심 메시지"]], fade = 1 - io(seg(t, S[1], S[1] + .4));
  spots.forEach(([[sx, sy, sw, sh], name], i) => {
    const k = show(t, S[0] + 1.2 + i * .7); if (k <= 0) return; box(sx - 8, sy - 2, (sw + 16) * k, sh, 10, null, C.after, 4);
    const cx = 420 + i * 540; group(k * fade, () => { box(cx - 190, 780, 380, 96, 48, C.after); text(name, cx, 842, {s: 38, w: 700, c: C.white, al: "center"}); });
  });
  group(show(t, S[1] + .4), () => [["모의 실행", "세 가지가 모두 남는 것을 확인", true], ["리포트 첨부", "실제 증거는 아직 없음", false]].forEach(([a, b, ok], i) => { const cx = L + i * 830; card(cx, 740, 810, 170); mark(cx + 70, 825, ok, show(t, S[1] + .6 + i * .5), 30); text(a, cx + 130, 812, {s: 40, w: 700}); text(b, cx + 130, 864, {s: 30, c: C.mute}); }));
}

/* 2-1: 유리 입력창에 명령을 치고(glass-pill-dictation-typing), 단위를 바꾸고, 속도를 구한다 */
function extract(t, S) {
  const m = run("oom-before").mon, a = m[0], b = m.at(-1), up = io(seg(t, S[1] - .2, S[1] + .4));
  glassPill(t - S[0] - .1, `ps -o %mem=,rss=,nlwp=,stat=,comm= -p ${run("oom-before").pid}`, mix(560, 420, up), 1500, 124);
  group(show(t, S[0] + 2.6) * (1 - up), () => { [["rss", "실제로 쓰는 메모리"], ["nlwp", "스레드 수"], ["stat", "실행 상태"]].forEach(([k, s], i) => { const x = 330 + i * 480; text(k, x, 740, {s: 38, w: 700, m: 1, c: i ? C.ink : C.after}); text(s, x, 790, {s: 30, c: C.mute}); }); });
  group(show(t, S[1] + .1), () => {
    card(L, 530, R - L, 140); const y = 616; text("RSS(KB)", L + 60, y, {s: 44, w: 700, m: 1}); text("÷ 1024", L + 330, y, {s: 44, w: 700, m: 1, c: C.after}); text("= RSS(MB)", L + 560, y, {s: 44, w: 700, m: 1});
    arrow([L + 860, y - 14], [L + 980, y - 14], show(t, S[1] + 1), C.after, 6); text("MEMORY_LIMIT(MB)와 바로 비교", L + 1020, y, {s: 36, w: 600, a: show(t, S[1] + 1.2)});
  });
  group(show(t, S[2] + .1), () => {
    card(L, 710, R - L, 230); text("grep -o 'RSS:[0-9.]*' oom-before-monitor.log", L + 60, 770, {s: 30, m: 1, c: C.mute});
    text(`(${b[1]} − ${a[1]})MB ÷ ${(b[0] - a[0]).toFixed(0)}초`, L + 60, 868, {s: 56, w: 700}); text(`= 초당 ${rateOf("oom-before").toFixed(1)}MB`, L + 900, 868, {s: 64, w: 800, c: C.after, a: show(t, S[2] + 1.4)});
  });
}

/* 2-2: 명령을 조각으로 나눠 뜻을 붙인다 */
function options(t, S) {
  const parts = [["top", "순간값 도구", 190], ["-b", "파일로 남길 글자 출력", 330], ["-n 2", "화면 두 번", 290], ["-d 1", "1초 간격", 290], ["-p PID", "대상만", 330]]; let x = L;
  parts.forEach(([a, b, w], i) => { const k = show(t, S[0] + .1 + i * .55); group(k, () => { card(x, 340, w, 160, {stroke: i ? C.line : C.after}); text(a, x + w / 2, 412, {s: 46, w: 700, m: 1, al: "center", c: i ? C.ink : C.after}); text(b, x + w / 2, 464, {s: 26, w: 500, c: C.mute, al: "center"}); }, 0, 30 * (1 - k)); x += w + 52; });
  [["첫 번째 화면", "시작한 뒤의 평균", "버린다", false], ["두 번째 화면", "최근 1초의 순간값", "기록한다", true]].forEach(([a, b, c, ok], i) => { const k = show(t, S[1] + .1 + i * .8), cx = L + i * 830; group(k, () => { card(cx, 545, 810, 170); mark(cx + 70, 630, ok, k, 28); text(a, cx + 125, 616, {s: 38, w: 700}); text(b, cx + 125, 666, {s: 30, c: C.mute}); text(c, cx + 760, 644, {s: 42, w: 800, al: "right", c: ok ? C.after : C.before}); }, 0, 30 * (1 - k)); });
  group(show(t, S[2] + .1), () => { card(L, 760, R - L, 180); text("ps -L -o lwp,stat,wchan", L + 50, 832, {s: 40, w: 700, m: 1}); text("ps의 %CPU는 시작 이후 평균이다", L + 50, 890, {s: 30, c: C.mute}); [["stat", "스레드 상태"], ["wchan", "커널 대기 지점"]].forEach(([a, b], i) => { const cx = 1000 + i * 380; text(a, cx, 832, {s: 40, w: 700, m: 1, c: C.after}); text(b, cx, 890, {s: 30, c: C.mute}); }); });
}

/* 2-3: 네 질문이 놓인 길을 낮은 카메라로 따라간다 (graze-face-tour) */
const STOPS = () => { const th = D.samples.at(-1).threads; return [["살아 있나?", "ps -ef", `PID ${run("deadlock-before").pid} 있음`, "크래시 아님"], ["일하고 있나?", "/proc, top -H", `상태 ${th[0][1]}, CPU ${th[0][4]}초`, "무한 루프 아님"], ["무엇을 기다리나?", "wchan", th[0][2], "락 대기"], ["왜 못 받나?", "앱 로그 마지막 줄", "서로의 락을 기다림", "순환 대기"]]; };
function path(t, S, end) {
  const w = 385, pitch = 418, y0 = 420, h = 400, cx = i => L + w / 2 + i * pitch, last = S.at(-1), wide = io(seg(t, last + 2.4, last + 3.6)), now = S.slice(1).reduce((s, at) => s + io(seg(t, at - .3, at + .5)), 0), enter = show(t, S[0] - .2, .5);
  const cam = {fx: mix(cx(now), W / 2, wide), fy: 620, zoom: mix(1.62, 1, wide), rz: -.07 * (1 - wide), tilt: .62 * (1 - wide), cx: W / 2, cy: mix(640, 640, wide)};
  group(enter, () => onPlane(cam, 0, () => {
    line([[cx(0), y0 + h / 2], [cx(3), y0 + h / 2]], C.line, 10); line([[cx(0), y0 + h / 2], [cx(now), y0 + h / 2]], C.after, 10);
    STOPS().forEach(([q, cmd, seen, so], i) => {
      const on = now > i - .5, k = show(t, S[i] + .5), x = cx(i) - w / 2; box(x, y0, w, h, 24, C.white, on ? C.after : C.line, 4);
      text(`${i + 1}`, x + 30, y0 + 62, {s: 40, w: 800, c: on ? C.after : C.mute}); text(q, x + 30, y0 + 120, {s: 40, w: 800, c: on ? C.ink : C.mute});
      group(k, () => { text(cmd, x + 30, y0 + 186, {s: 27, m: 1, c: C.mute}); text(seen, x + 30, y0 + 254, {s: 33, w: 600}); box(x + 30, y0 + 300, width(so, {s: 30, w: 700}) + 48, 60, 30, C.after); text(so, x + 54, y0 + 341, {s: 30, w: 700, c: C.white}); });
    });
  }));
  const m = g.createLinearGradient(0, 300, 0, 380); m.addColorStop(0, C.bg); m.addColorStop(1, C.bg + "00"); g.fillStyle = C.bg; g.fillRect(0, 0, W, 300); g.fillStyle = m; g.fillRect(0, 300, W, 80);
}
