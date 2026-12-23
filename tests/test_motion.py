"""모션 그래픽이 기록 파일과 같은 수치를 쓰는지 확인한다 (stdlib only, 렌더링은 하지 않는다)."""

import re
import shutil
import sys
import tempfile
import unittest
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RECORDINGS = ROOT / "demo" / "player" / "recordings"
sys.path.insert(0, str(ROOT / "demo" / "motion"))

import build_motion  # noqa: E402
import sound  # noqa: E402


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
        self.assertNotIn("/*DATA*/null", html)
        self.assertEqual(html.count("</script>"), 1)

    def test_sound_has_requested_length_and_silence_between_cues(self):
        path = self.folder / "sound.wav"
        sound.write_wav(path, [[0.1, "hit"], [2.0, "ramp", 2.5, 110, 330]], 3)
        with wave.open(str(path)) as file:
            self.assertEqual(file.getnframes(), 3 * sound.RATE)
            file.setpos(int(1.2 * sound.RATE))
            self.assertEqual(set(file.readframes(1000)), {0})


if __name__ == "__main__":
    unittest.main()
