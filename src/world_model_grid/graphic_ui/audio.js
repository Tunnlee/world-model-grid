// Short original sound effects. User interaction starts the local audio clock.
export class Sound {
  enabled = false;
  context;

  async toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      try {
        this.context ??= new AudioContext();
        await this.context.resume();
      } catch {
        this.enabled = false;
      }
    }
    return this.enabled;
  }

  tone(time, from, to, length, volume, type = "sine") {
    const osc = this.context.createOscillator();
    const envelope = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, time);
    osc.frequency.exponentialRampToValueAtTime(to, time + length);
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(volume, time + 0.018);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + length);
    osc.connect(envelope).connect(this.context.destination);
    osc.start(time);
    osc.stop(time + length);
  }

  finish(world, predicted) {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime;
    if (world.status === "survived") {
      [392, 494, 587, 784].forEach((note, i) => this.tone(now + i * 0.11, note, note, 0.4, 0.12, "triangle"));
    } else if (world.status === "terminated") {
      this.tone(now, predicted ? 160 : 225, 52, 0.23, 0.22, "triangle");
      if (world.pig_hit) {
        this.tone(now + 0.19, 125, 75, 0.16, 0.09, "sawtooth");
        this.tone(now + 0.32, 143, 88, 0.16, 0.08, "sawtooth");
      }
    }
  }
}
