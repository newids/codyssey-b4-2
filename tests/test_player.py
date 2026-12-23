"""시연 재생기가 기록 파일과 같은 내용을 보여 주는지 확인한다.

    python3 -m unittest discover -s tests
"""

import contextlib
import io
import os
import shutil
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
PLAYER = ROOT / "demo" / "player"
RECORDINGS = PLAYER / "recordings"
sys.path.insert(0, str(PLAYER))

import build_player  # noqa: E402

AREAS = {"check": "account range path port", "live": "stat chart log", "compare": "chart cmp", "table": "cmp",
         "threads": "thr smp", "locks": "graph"}


def steps(data):
    return [step for chapter in data["chapters"] for cmd in chapter["cmds"] for step in cmd["steps"]]


class PlayerTest(unittest.TestCase):
    def setUp(self):
        self.evidence = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.evidence)

    def build_mock(self):
        return build_player.build(evidence=self.evidence)

    def copy_case(self, case):
        """기록을 실제 증거 폴더 배치로 복사해 '실제 증거가 있는' 상황을 만든다."""
        folder = self.evidence / case
        folder.mkdir()
        for path in RECORDINGS.glob(f"{case}-*"):
            name = "evidence-20260101-000000.txt" if path.name.endswith("evidence.txt") else path.name
            shutil.copy(path, folder / name)
        return folder

    def test_app_log_lines_are_verbatim(self):
        for name, run in self.build_mock()["runs"].items():
            source = (RECORDINGS / f"{name}-app.log").read_text(encoding="utf-8").splitlines()
            self.assertEqual([line for _, line in run["app"]], source, name)

    def test_monitor_samples_match_log(self):
        for name, run in self.build_mock()["runs"].items():
            source = (RECORDINGS / f"{name}-monitor.log").read_text(encoding="utf-8")
            self.assertEqual(len(run["mon"]), source.count("RSS:"), name)
            for _, rss, _, text in run["mon"]:
                self.assertIn(text, source)
                self.assertIn(f"RSS:{rss}MB", text)

    def test_every_step_has_text_and_valid_focus(self):
        for step in steps(self.build_mock()):
            self.assertTrue(step["cap"] and step["why"] and step["out"])
            for area, tag in step["at"]:
                self.assertIn(area, ["cmd", *AREAS[step["scene"]].split()], step["cap"])
                self.assertTrue(tag)

    def test_all_result_criteria_are_covered(self):
        items = " ".join(step["item"] for step in steps(self.build_mock()))
        for criterion in ("[OOM] 선형 증가", "[OOM] Before & After", "[CPU] 임계치", "[CPU] Before & After",
                          "[Deadlock] PID", "[Deadlock] 재현/회피", "항목 2", "항목 3", "항목 4"):
            self.assertIn(criterion, items)

    def test_mock_records_are_labelled_until_real_evidence_is_complete(self):
        self.assertEqual(self.build_mock()["mock"], {"oom": True, "cpu": True, "deadlock": True})
        folder = self.copy_case("oom")
        self.copy_case("deadlock")
        data = self.build_mock()
        self.assertEqual(data["mock"], {"oom": False, "cpu": True, "deadlock": False})
        self.assertTrue(data["runs"]["deadlock-ordered"]["mock"])
        self.assertIn("scripts/run-scenario.sh oom-before", str(data["chapters"]))
        (folder / "oom-after-summary.txt").unlink()
        self.assertTrue(self.build_mock()["mock"]["oom"])

    def test_real_cpu_case_works_without_top_capture(self):
        folder = self.copy_case("cpu")
        for path in folder.glob("*-top.txt"):
            path.unlink()
        self.assertFalse(self.build_mock()["mock"]["cpu"])

    def edit(self, path, *pairs):
        text = path.read_text(encoding="utf-8")
        for old, new in pairs:
            self.assertIn(old, text)
            text = text.replace(old, new)
        path.write_text(text, encoding="utf-8")

    def build_quiet(self):
        """실제 기록을 쓰지 않은 이유(stderr)와 함께 빌드 결과를 돌려준다."""
        with contextlib.redirect_stderr(io.StringIO()) as captured:
            data = self.build_mock()
        return data, captured.getvalue()

    def test_lock_graph_follows_names_and_needs_closed_cycle(self):
        folder = self.copy_case("deadlock")
        log = folder / "deadlock-before-app.log"
        self.edit(log, ("lock-A", "Shared_Memory"))
        graph = [s for s in steps(self.build_mock()) if s["scene"] == "locks"]
        self.assertEqual(graph[-1]["s"]["nodes"], ["worker-1", "Shared_Memory", "worker-2", "lock-B"])
        self.edit(log, ("[worker-2] waiting for", "[worker-2] other"))
        data = self.build_mock()
        self.assertFalse(data["mock"]["deadlock"])
        self.assertNotIn("locks", {step["scene"] for step in steps(data)})

    def test_real_runs_that_do_not_show_the_failure_are_rejected_with_reason(self):
        cases = [("oom", "oom-before-summary.txt", [("stopped_by_user: 0", "stopped_by_user: 1")], "oom-before"),
                 ("oom", "oom-after-summary.txt", [("alive:     63s", "alive:     3s")], "생존 시간"),
                 ("oom", "oom-before-monitor.log", [("RSS:", "MEMORY:")], "관제 표본"),
                 ("oom", "oom-before-summary.txt", [("exit_code:", "code:")], "exit_code"),
                 ("oom", "oom-before-app.log", [("2026-12-23 ", "")], "타임스탬프"),
                 ("cpu", "cpu-after-monitor.log", [("CPU:100.0%", "CPU:NA%"), ("CPU:99.0%", "CPU:NA%")], "CPU 관제 값"),
                 ("deadlock", "deadlock-before-summary.txt", [("pid:       227", "pid:       999")], "PID 999")]
        for case, name, pairs, reason in cases:
            with self.subTest(name=name, reason=reason):
                folder = self.copy_case(case)
                self.edit(folder / name, *pairs)
                data, message = self.build_quiet()
                self.assertTrue(data["mock"][case])
                self.assertIn(reason, message)
                shutil.rmtree(folder)

    def test_thread_seen_only_in_last_sample_does_not_break_build(self):
        folder = self.copy_case("deadlock")
        path = next(folder.glob("evidence-*.txt"))
        head, last = path.read_text(encoding="utf-8").split("===== 3-3.")
        path.write_text(head + "===== 3-3." + last.replace("0.00\n", "-\n", 1), encoding="utf-8")
        text = str(steps(self.build_mock()))
        self.assertNotIn("CPU 시간도 늘지 않았습니다", text)

    def test_build_does_not_depend_on_local_timezone(self):
        self.addCleanup(time.tzset)
        pages = []
        for zone in ("UTC", "Asia/Seoul"):
            with mock.patch.dict(os.environ, {"TZ": zone}):
                time.tzset()
                pages.append(build_player.render(evidence=self.evidence))
        self.assertTrue(pages[0] == pages[1])

    def test_generated_html_is_up_to_date(self):
        html = (PLAYER / "index.html").read_text(encoding="utf-8")
        self.assertTrue(html == build_player.render(), "python3 demo/player/build_player.py 를 다시 실행하세요")


if __name__ == "__main__":
    unittest.main()
