"""Carry one recently scheduled call across Pages deployments."""
from datetime import datetime, timedelta
import json
from pathlib import Path
import sys


def carry_previous(current, previous):
    now = datetime.fromisoformat(current["updatedAt"])
    calls = current["movements"]
    revised = {(s["name"], s["direction"]) for s in calls}
    recent = []
    for ship in previous["movements"]:
        when = datetime.fromisoformat(ship["time"])
        if (ship["name"], ship["direction"]) in revised:
            continue
        if now - timedelta(hours=24) < when < now:
            recent.append(ship)
    if recent:
        calls.append(max(recent, key=lambda s: datetime.fromisoformat(s["time"])))
        calls.sort(key=lambda s: datetime.fromisoformat(s["time"]))


if __name__ == "__main__":
    path = Path(sys.argv[1])
    current = json.loads(path.read_text())
    # Initialise from the last 15:45 schedule before the feature shipped.
    # The dated seed automatically expires under the same 24-hour rule.
    seed = Path(__file__).parent / "fixtures" / "initial-previous.json"
    previous = json.loads(seed.read_text())
    try:
        published = json.loads(Path(sys.argv[2]).read_text())
        previous["movements"].extend(published["movements"])
        carry_previous(current, previous)
    except (OSError, KeyError, TypeError, ValueError) as err:
        print(f"Previous schedule unavailable: {err}", file=sys.stderr)
    path.write_text(json.dumps(current, ensure_ascii=False, indent=2))
