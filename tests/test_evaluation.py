"""평가 답변 영상의 대본, 시간표, 플레이어. 화면을 그리지 않고 확인할 수 있는 부분만 본다."""

import copy
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "demo" / "evaluation"))

import build_evaluation as evaluation  # noqa: E402
import plan  # noqa: E402

RECORDINGS = ROOT / "demo" / "player" / "recordings"


def original_questions():
    """평가항목 문서의 (번호, 질문). 링크는 보이는 글자만 남긴다."""
    found, group = [], 0
    for line in (ROOT / "B4-2 평가항목.md").read_text(encoding="utf-8").splitlines():
        if head := re.match(r"\*\*항목 (\d+)\*\*", line.strip()):
            group, count = int(head.group(1)), 0
        elif line.startswith("- "):
            count += 1
            found.append((f"{group}-{count}", re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", line[2:]).strip()))
    return found


class ContentTest(unittest.TestCase):
    def setUp(self):
        self.content = plan.load_content()
        self.items = {item["id"]: item for item in self.content["items"]}

    def answer(self, name):
        return " ".join(step["text"] for step in self.items[name]["steps"])

    def test_every_original_question_is_answered_in_order_and_verbatim(self):
        self.assertEqual([(item["id"], item["question"]) for item in self.content["items"]], original_questions())
        self.assertEqual(len(self.items), 21)

    def test_basis_files_exist(self):
        for item in self.items.values():
            for path in item["basis"]:
                self.assertTrue((ROOT / path).exists(), path)

    def test_spoken_numbers_match_the_recordings(self):
        runs = evaluation.load_records()["runs"]
        oom, cpu = self.answer("1-2"), self.answer("1-4")
        for run in (runs["oom-before"], runs["oom-after"]):
            self.assertIn(f"{run['env']['MEMORY_LIMIT']}MB", oom)
            self.assertIn(f"{run['alive']}초", oom)
        for run in (runs["cpu-before"], runs["cpu-after"]):
            self.assertIn(f"{run['env']['CPU_MAX_OCCUPY']}%", cpu)
            self.assertIn(f"{run['alive']}초", cpu)
        self.assertIn(str(runs["oom-before"]["code"]), self.answer("1-1"))
        self.assertIn(str(runs["cpu-before"]["code"]), self.answer("1-3"))
        self.assertIn(f"{runs['deadlock-after']['alive']}초", self.answer("1-6"))

    def test_rss_never_decreases_and_leak_rate_is_unchanged(self):
        runs = evaluation.load_records()["runs"]
        rates = []
        for name in ("oom-before", "oom-after"):
            rss = [sample[1] for sample in runs[name]["mon"]]
            self.assertEqual(rss, sorted(rss))
            first, last = runs[name]["mon"][0], runs[name]["mon"][-1]
            rates.append((last[1] - first[1]) / (last[0] - first[0]))
        self.assertAlmostEqual(rates[0], rates[1], delta=0.1)

    def test_same_lock_order_run_finished_normally(self):
        self.assertEqual(evaluation.load_records()["extra"]["ordered"]["code"], 0)

    def test_three_reports_share_the_four_sections(self):
        heads = [re.findall(r"^## \d\. ([\w &]+?) \(", path.read_text(encoding="utf-8"), re.M) for path in sorted((ROOT / "docs" / "issues").glob("0[123]-*.md"))]
        self.assertEqual(heads, [["Description", "Evidence & Logs", "Root Cause Analysis", "Workaround & Verification"]] * 3)


class PlanTest(unittest.TestCase):
    def setUp(self):
        self.content = plan.load_content()
        self.lengths = plan.read_lengths(self.content)
        self.plan = plan.make_plan(self.content, self.lengths)

    def test_changed_script_without_new_voice_is_rejected(self):
        changed = copy.deepcopy(self.content)
        changed["items"][0]["steps"][0]["text"] += " 고친 문장."
        with self.assertRaisesRegex(plan.PlanError, "1-1-1"):
            plan.read_lengths(changed)

    def test_every_line_has_a_voice_file(self):
        names = {path.stem for path in plan.VOICE.glob("*.m4a")}
        self.assertEqual(names, {line["id"] for line in plan.spoken(self.content)})

    def test_lines_never_overlap(self):
        voices = self.plan["voices"]
        for now, after in zip(voices, voices[1:]):
            self.assertLessEqual(now["at"] + self.lengths[now["id"]], after["at"], after["id"])
        self.assertLess(voices[-1]["at"] + self.lengths[voices[-1]["id"]], self.plan["duration"])

    def test_question_stays_long_enough_to_read(self):
        questions = {item["id"]: item["question"] for item in self.content["items"]}
        for scene in self.plan["scenes"]:
            if scene["id"] in questions:
                self.assertGreaterEqual(scene["fold"], round(len(questions[scene["id"]]) / plan.READ_CPS, 2))


class PlayerTest(unittest.TestCase):
    def test_generated_player_is_up_to_date(self):
        html = (plan.HERE / "index.html").read_text(encoding="utf-8")
        self.assertTrue(html == evaluation.render_player(*evaluation.load_plan()), "python3 demo/evaluation/build_evaluation.py 를 다시 실행하세요")

    def test_stage_fills_every_slot(self):
        html = evaluation.render_stage(*evaluation.load_plan())
        self.assertFalse(re.findall(r"/\*[A-Z]+\*/", html))

    def test_video_is_ignored_and_cache_key_covers_shared_files(self):
        self.assertIn("demo/evaluation/evaluation.mp4", (ROOT / ".gitignore").read_text(encoding="utf-8"))
        key = next(line for line in (ROOT / ".github" / "workflows" / "pages.yml").read_text(encoding="utf-8").splitlines() if "key: evaluation-" in line)
        for path in ("demo/evaluation/narration/**", "demo/video/tools.js", "demo/video/moves.js", "demo/video/music.py", "demo/video/soundtrack.py", "demo/video/fonts/**", "demo/player/recordings/**"):
            self.assertIn(f"'{path}'", key)


if __name__ == "__main__":
    unittest.main()
