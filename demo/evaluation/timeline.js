/* 시간표는 plan.py 가 음성 길이로 만든 D.plan 을 따른다 */
const SCENES = {bars, compareOom, streak, compareCpu, stalled, compareDeadlock, reports, stamps, extract, options, path, memory, queue, cycle, trace, forecast, silent, prevent, order, code, again};
const PLAN = D.plan.scenes;
window.DURATION = D.plan.duration;
function draw(at) {
  let i = PLAN.length - 1; while (i && at < PLAN[i].at) i--;
  const scene = PLAN[i], t = at - scene.at;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  if (scene.scene === "intro") return intro(t, scene); if (scene.scene === "group") return groupCard(t, scene); if (scene.scene === "outro") return outro(t, scene);
  const item = itemOf(scene.id), end = scene.length - .4;
  /* 질문이 거의 사라진 뒤에 나타나야 글자가 겹치지 않는다 */
  group(seg(t, scene.fold + .4, scene.fold + .75) * (1 - seg(t, end, end + .3)), () => SCENES[item.scene](t, scene.steps, end));
  questionCard(item, t, scene.fold); folded(item, t, scene.fold); answers(item, t, scene.steps, end); progress(scene); note(item);
}
window.CUES = PLAN.flatMap(scene => {
  const c = (t, ...r) => [scene.at + t, ...r], S = scene.steps;
  if (scene.scene === "intro") return [c(.1, "whoosh"), ...ITEMS.map((_, i) => c(.4 + i * .06, "tick")), c(4.6, "soft")];
  if (scene.scene === "group") return [c(.1, "whoosh"), c(.8, "good")];
  if (scene.scene === "outro") return [c(.3, "whoosh"), c(1.9, "good"), c(2.05, "good2")];
  const own = {
    bars: () => [c(S[0] + .2, "ramp", scene.at + S[0] + 3.2, 110, 300), c(S[1], "hit"), c(S[2] + .6, "lock")],
    streak: () => [...[.8, 1.8, 2.8].map(d => c(S[0] + d, "land")), c(S[1] + .8, "hit"), c(S[1] + 1.1, "alarm")],
    stalled: () => [c(S[0] + .3, "good"), ...[0, 1, 2].map(i => c(S[1] + .2 + i * .8, "swish")), c(S[2], "down")],
    reports: () => [...[0, 1, 2, 3].map(i => c(S[0] + .8 + i * .5, "pop")), c(S[1] + .2, "whoosh")],
    stamps: () => [0, 1, 2].map(i => c(S[0] + 1.2 + i * .7, "pop")),
    extract: () => [...Array.from({length: 18}, (_, i) => c(S[0] + .4 + i * .1, "key")), c(S[1] + 1, "tick"), c(S[2] + 1.4, "good")],
    options: () => [...[0, 1, 2, 3, 4].map(i => c(S[0] + .1 + i * .55, "tick")), c(S[1] + .1, "lock"), c(S[1] + .9, "pop")],
    path: () => S.map((s, i) => c(s + .5, i === 3 ? "good" : "pop")),
    memory: () => [c(S[0] + .4, "ramp", scene.at + S[0] + 3.6, 110, 300), c(S[0] + 4.4, "hit"), c(S[1] + 2.4, "lift"), c(S[1] + 3, "good")],
    queue: () => [c(S[0] + 3, "alarm"), c(S[1] + 3.3, "lock"), c(S[1] + 3.6, "good")],
    cycle: () => [c(S[0] + .9, "lock"), c(S[0] + 2, "tick"), ...[0, 1, 2, 3].map(i => c(S[1] + .9 + i * .8, "lock")), c(S[1] + 4.2, "down"), c(S[2] + 3.8, "good")],
    trace: () => [...X.locks.map((_, i) => c(S[0] + .2 + i * .35, "tick")), ...X.locks.map((_, i) => c(S[1] + .6 + i * .5, "pop")), ...[0, 1, 2, 3].map(i => c(S[2] + .2 + i * .6, "tick")), c(S[2] + 2.6, "good")],
    forecast: () => [c(S[1] + .2, "up"), c(S[1] + 1.5, "good"), c(S[2] + .1, "tick"), c(S[2] + 1.3, "alarm")],
    silent: () => [c(S[0] + .3, "lift"), c(S[1] + .2, "alarm"), c(S[2] + 2, "down")],
    prevent: () => [S[0] + 2.4, S[1] + .9, S[2] + .9, S[2] + 2.6].map(s => c(s, "land")),
    order: () => [...S, S[2] + 2.6].map(s => c(s + .1, "lock")),
    code: () => S.flatMap(s => [c(s + 1.5, "whoosh"), c(s + 2.3, "pop")]),
    again: () => S.flatMap((_, i) => retypeKeys(typing(S, i)).filter((_, n) => n % 2 === 0).map(([at, name]) => c(at, name))),
  }[scene.scene] ?? (() => [c(S[0] + .3, "tick"), c(S[0] + 1.4, "ramp", scene.at + S[0] + 2.4, 140, 260), c(S[0] + 2.5, "lock"), c(S[1] + .2, "soft")]);
  return [c(.05, "swish"), c(scene.fold, "soft"), ...own()];
}).sort((a, b) => a[0] - b[0]);

/* 그리기 명령을 모두 모아 앞 프레임과 견준다. 완전히 같으면 다시 인코딩하지 않도록 null 을 준다 */
const LOG = {hash: 0, last: null};
const feed = v => { const s = String(v); let h = LOG.hash; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; LOG.hash = Math.imul(h ^ 59, 2246822519) >>> 0; LOG.sum = (LOG.sum * 31 + LOG.hash) % 9007199254740881; };
for (const proto of [CanvasRenderingContext2D.prototype, CanvasGradient.prototype]) for (const [name, d] of Object.entries(Object.getOwnPropertyDescriptors(proto))) {
  if (typeof d.value === "function" && name !== "measureText" && name !== "constructor") proto[name] = function (...a) { feed(name); a.forEach(v => typeof v === "object" ? feed(JSON.stringify(v) ?? "") : feed(v)); return d.value.apply(this, a); };
  else if (d.set) Object.defineProperty(proto, name, {...d, set(v) { feed(name); if (typeof v !== "object") feed(v); d.set.call(this, v); }});
}
window.frame = (t, kind) => { LOG.hash = 2166136261; LOG.sum = 0; draw(t); const now = `${LOG.hash}/${LOG.sum}/${kind}`, same = now === LOG.last; LOG.last = now; return same && kind === "image/jpeg" ? null : document.getElementById("c").toDataURL(kind, .94); };
window.ready = Promise.all([...document.fonts].map(f => f.load())).then(() => draw(0));
if (!navigator.webdriver) { const from = +location.hash.slice(1) || 0, t0 = performance.now(); (function loop() { draw((from + (performance.now() - t0) / 1000) % window.DURATION); requestAnimationFrame(loop); })(); }
