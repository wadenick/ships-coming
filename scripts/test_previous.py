from copy import deepcopy
from pathlib import Path
import json
import unittest
from previous import carry_previous


class ScheduleTest(unittest.TestCase):
    def setUp(self):
        self.old = json.loads((Path(__file__).parent / "fixtures/initial-previous.json").read_text())
        self.current = dict(updatedAt="2026-12-13T16:30:00+11:00", movements=[])

    def test_latest_past_call_only(self):
        movement = self.old["movements"][0]
        self.old["movements"].extend([
            dict(movement, name="Earlier", time="2026-12-13T15:00:00+11:00"),
            dict(movement, name="Later", time="2026-12-13T17:00:00+11:00")])
        carry_previous(self.current, self.old)
        self.assertEqual(self.current["movements"], [movement])

    def test_delay_replaces_old_call(self):
        delayed = deepcopy(self.old["movements"][0])
        delayed["time"] = "2026-12-13T17:00:00+11:00"
        self.current["movements"].append(delayed)
        carry_previous(self.current, self.old)
        self.assertEqual(self.current["movements"], [delayed])

    def test_expiry(self):
        self.current["updatedAt"] = "2026-12-14T16:01:00+11:00"
        carry_previous(self.current, self.old)
        self.assertEqual(self.current["movements"], [])
