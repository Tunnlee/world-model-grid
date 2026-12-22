import json

import pytest

from report_graphic import intervals, windows


def test_raw_cutoffs_are_strict_and_do_not_decide_fps():
    result = intervals([[0, v] for v in (8.3, 16.67, 16.7, 25, 25.1)])
    assert result["over_16_67_ms"] == 3
    assert result["over_25_ms"] == 1
    assert result["p99_ms"] == 25.1
    # A rounded FPS of 60 can still be under the target.
    near = intervals([[0, 16.6667]])
    assert near["fps"] == 60
    assert not near["at_least_60"]
    regular = intervals([[0, v] for v in (16.6, 16.7, 16.7)])
    assert regular["at_least_60"]
    assert regular["over_16_67_ms"] == 2


@pytest.mark.parametrize("values", [[], [0], [-1], [float("nan")]])
def test_invalid_input_is_not_silently_dropped(values):
    with pytest.raises(ValueError):
        intervals([[0, v] for v in values])


def test_windows_include_delivery_interval_and_exclude_right_edge(tmp_path):
    frames = [
        [50, 50, 1, 1], [100, 50, 2, 2], [1700, 1600, 3, 2],
        [2000, 300, 3, 2], [4700, 2700, 3, 2],
    ]
    for phase in ("idle", "1x", "4x", "collision"):
        (tmp_path / f"{phase}.json").write_text(json.dumps(frames))
    samples = dict(windows(tmp_path))
    assert samples["dream_end"] == frames[1:2]
    assert samples["reality_end"] == frames[2:4]
