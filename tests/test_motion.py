"""모션 그래픽이 기록 파일과 같은 수치를 쓰는지 확인한다 (stdlib only, 렌더링은 하지 않는다)."""

import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RECORDINGS = ROOT / "demo" / "player" / "recordings"
sys.path.insert(0, str(ROOT / "demo" / "video"))

import build_motion  # noqa: E402
import music  # noqa: E402
import sound  # noqa: E402
import soundtrack  # noqa: E402


class MotionTest(unittest.TestCase):
    def setUp(self):
        self.folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.folder)

    def load(self, **folders):
        return build_motion.load_data(**{"evidence": self.folder, **folders})

    def test_run_numbers_match_summary_and_monitor(self):
        for name, run in self.load()["runs"].items():
            summary = (RECORDINGS / f"{name}-summary.txt").read_text(encoding="utf-8")
            monitor = (RECORDINGS / f"{name}-monitor.log").read_text(encoding="utf-8")
            self.assertIn(f"alive:     {run['alive']}s", summary)
            self.assertIn(f"exit_code: {run['code']} ", summary)
            for _, rss, _ in run["mon"]:
                self.assertIn(f"RSS:{rss}MB", monitor)

    def test_log_lines_are_substrings_of_source(self):
        for name, run in self.load()["runs"].items():
            source = (RECORDINGS / f"{name}-app.log").read_text(encoding="utf-8")
            for _, line in run["app"]:
                self.assertIn(line, source)

    def test_preflight_marks_match_source(self):
        text = (RECORDINGS / "oom-before-preflight.txt").read_text(encoding="utf-8")
        marks = [mark for _, group in self.load()["preflight"] for mark in group]
        self.assertEqual(marks, re.findall(r"\[(OK|WARN|FAIL)\]", text))

    def test_locks_form_a_cycle(self):
        locks = self.load()["locks"]
        holding = {thread: lock for thread, kind, lock in locks if kind == "holding"}
        waiting = {thread: lock for thread, kind, lock in locks if kind != "holding"}
        first, second = holding
        self.assertEqual((waiting[first], waiting[second]), (holding[second], holding[first]))

    def test_marks_mock_until_real_evidence_exists(self):
        self.assertTrue(self.load()["mock"]["oom"])
        folder = self.folder / "oom"
        folder.mkdir()
        for path in RECORDINGS.glob("oom-*"):
            shutil.copy(path, folder / path.name)
        self.assertEqual(self.load()["mock"], {"oom": False, "cpu": True, "deadlock": True})

    def test_rejects_deadlock_log_without_lock_events(self):
        copy = self.folder / "recordings"
        shutil.copytree(RECORDINGS, copy)
        path = copy / "deadlock-before-app.log"
        path.write_text(path.read_text(encoding="utf-8").replace("holding", "took"), encoding="utf-8")
        with self.assertRaises(build_motion.RecordError):
            self.load(recordings=copy)

    def test_html_embeds_data_without_closing_script(self):
        html = build_motion.render_html({"line": "</script>"})
        for slot in ("/*DATA*/null", "/*MOVES*/", "/*SCENES*/"):
            self.assertNotIn(slot, html)
        self.assertEqual(html.count("</script>"), 1)

    def test_html_embeds_every_font_so_no_installed_font_is_needed(self):
        html = build_motion.render_html({})
        self.assertNotIn("/*FONTS*/", html)
        self.assertEqual(html.count("@font-face"), len(build_motion.FONTS))
        self.assertEqual(html.count(";base64,"), len(build_motion.FONTS))

    def test_sound_has_requested_length_and_silence_between_cues(self):
        path = self.folder / "sound.wav"
        sound.write_wav(path, [[0.1, "hit"], [2.0, "ramp", 2.5, 110, 330]], 3)
        with wave.open(str(path)) as file:
            self.assertEqual(file.getnframes(), 3 * sound.RATE)
            file.setpos(int(1.2 * sound.RATE))
            self.assertEqual(set(file.readframes(1000)), {0})


class SoundtrackTest(unittest.TestCase):
    """배경 음악과 내레이션의 배치."""

    STARTS = [0, 8, 18, 29, 42, 60, 73, 94, 106, 118]
    HUSH = [80.95, 88.1]

    def test_music_starts_no_note_while_the_deadlock_is_frozen(self):
        times = [note[0] for note in music.score(self.STARTS, self.HUSH, 127)]
        self.assertFalse([at for at in times if self.HUSH[0] <= at < self.HUSH[1]])
        self.assertTrue([at for at in times if at < self.HUSH[0]] and [at for at in times if at >= self.HUSH[1]])

    def test_every_line_has_a_recorded_voice_and_scene_order(self):
        lines = soundtrack.spoken_lines(True)
        for line in lines:
            self.assertTrue((soundtrack.HERE / "narration" / f"{line['id']}.m4a").is_file(), line["id"])
        begins = [self.STARTS[line["scene"]] + line["at"] for line in lines]
        self.assertEqual(begins, sorted(begins))

    def test_mock_notice_is_spoken_only_for_mock_records(self):
        self.assertIn("22-ending", [line["id"] for line in soundtrack.spoken_lines(True)])
        self.assertNotIn("22-ending", [line["id"] for line in soundtrack.spoken_lines(False)])

    def test_narration_delay_applies_to_every_channel(self):
        """:all=1 이 없으면 한쪽 채널에서 모든 문장이 처음부터 겹쳐 나온다."""
        self.assertEqual(soundtrack.mix_filter(2, self.HUSH, [400, 900], 127).count(":all=1"), 2)


@unittest.skipUnless(shutil.which("node"), "node 없음")
class MovesTest(unittest.TestCase):
    """moves.js 의 시간 함수. 화면이 없어도 계산할 수 있는 부분만 확인한다."""

    def run_js(self, expression):
        code = (ROOT / "demo" / "video" / "moves.js").read_text(encoding="utf-8")
        script = f"{code}\nconsole.log(JSON.stringify({expression}))"
        done = subprocess.run(["node", "-e", script], capture_output=True, text=True, check=True)
        return json.loads(done.stdout)

    def test_retype_types_wrong_line_then_deletes_and_types_final_line(self):
        plan = '{at: 1, wrong: "재부팅", final: "원인부터", type: .1, pause: .5, erase: .05, again: .07}'
        shown = self.run_js(f"[0, 1.25, 1.6, 1.86, 9].map(t => retype(t, {plan}).shown)")
        self.assertEqual(shown, ["", "재부", "재부팅", "재부", "원인부터"])

    def test_retype_keys_cover_every_stroke_in_order(self):
        keys = self.run_js('retypeKeys({at: 0, wrong: "가나", final: "다라마", type: .1, pause: .5, erase: .05, again: .07})')
        self.assertEqual([kind for _, kind in keys], ["key"] * 2 + ["back"] * 2 + ["key"] * 3)
        self.assertEqual([at for at, _ in keys], sorted(at for at, _ in keys))

    def test_reel_rests_on_whole_rows_between_steps(self):
        self.assertEqual(self.run_js("[0, 1.8, 3, 9].map(t => reelPos(t, [1, 2, 3.5], .55))"), [0, 1, 2, 3])

    def test_press_only_moves_stack_after_a_later_card_lands(self):
        first, later = self.run_js("[pressOf(1, [1, 2], 0), pressOf(2.08, [1, 2], 0)]")
        self.assertEqual(first, 0)
        self.assertGreater(later, 0)

    def test_plane_row_inverts_projection(self):
        cam = "{fx: 900, fy: 600, zoom: 1.8, rz: -.2, tilt: 1, cx: 960, cy: 620}"
        dy, dk = self.run_js(
            f"(() => {{ const c = {cam}, p = project(c, 1100, 640, 80), r = planeRow(c, p.y, 80);"
            " return [r.v - p.v, r.k - p.k]; })()")
        self.assertAlmostEqual(dy, 0, places=6)
        self.assertAlmostEqual(dk, 0, places=6)


if __name__ == "__main__":
    unittest.main()
