"""Generate the original exhibition bell with Python's standard library."""

import math
import struct
import wave
from pathlib import Path

with wave.open(str(Path(__file__).with_name("carillon.wav")), "wb") as output:
    output.setparams((1, 2, 22050, 0, "NONE", "not compressed"))
    samples = bytearray()
    for i in range(33075):
        t = i / 22050
        value = sum(
            amplitude * math.sin(2 * math.pi * frequency * t) * math.exp(-decay * t)
            for frequency, amplitude, decay in [
                (440, 0.4, 5),
                (1117, 0.22, 8),
                (1794, 0.1, 12),
            ]
        )
        samples.extend(struct.pack("<h", round(32760 * value * min(t * 150, 1))))
    output.writeframes(samples)
