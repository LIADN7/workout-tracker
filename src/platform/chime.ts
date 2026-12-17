/** Short notification sound, synthesised in the browser: no audio file and no external service. */
export interface Chime {
  /**
   * Browsers allow sound only after a user gesture. Call this from a click handler so that a
   * later `play` without a gesture is permitted.
   */
  unlock(): void;
  play(): void;
}

const NOTES = [
  { frequency: 659.25, at: 0 },
  { frequency: 880, at: 0.18 },
] as const;
const PEAK_GAIN = 0.12;
const NOTE_SECONDS = 0.5;

export class WebAudioChime implements Chime {
  #context: AudioContext | null = null;

  unlock(): void {
    try {
      this.#context ??= new AudioContext();
      if (this.#context.state !== 'running') void this.#context.resume().catch(() => undefined);
    } catch {
      // No audio support: the timer still finishes visibly.
    }
  }

  play(): void {
    const context = this.#context;
    if (context?.state !== 'running') return;
    for (const { frequency, at } of NOTES) {
      const start = context.currentTime + at;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(PEAK_GAIN, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + NOTE_SECONDS);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + NOTE_SECONDS);
    }
  }
}
