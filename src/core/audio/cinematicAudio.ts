// LOCKED CONTRACT FILE — Orca 전용 (Aside 수정 금지)
// 장르별 Web Audio API 시네마틱 앰비언트 OST & UI 효과음 엔진 (외부 오디오 파일 의존성 0)

import type { GenreId } from '@/contracts/schema';

const GENRE_CHORDS: Record<GenreId, readonly (readonly number[])[]> = {
  // 감성 로맨스: Am9 → Fmaj7 → Cmaj7 → G6
  romance: [
    [220.0, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
    [261.63, 329.63, 392.0, 493.88],
    [196.0, 246.94, 293.66, 392.0],
  ],
  // 긴장감 복수극: Dm → Bb → Gm → A7
  revenge: [
    [146.83, 174.61, 220.0, 293.66],
    [116.54, 174.61, 233.08, 293.66],
    [196.0, 233.08, 293.66, 392.0],
    [110.0, 164.81, 207.65, 277.18],
  ],
  // 미스터리 스릴러: 낮은 서스펜스 드론 & 반음 텐션
  thriller: [
    [110.0, 130.81, 164.81, 233.08],
    [103.83, 130.81, 155.56, 220.0],
    [110.0, 138.59, 164.81, 246.94],
    [98.0, 123.47, 155.56, 207.65],
  ],
  // 따뜻한 가족극: Cmaj7 → Em7 → Fmaj7 → G7sus4
  family: [
    [261.63, 329.63, 392.0, 493.88],
    [164.81, 246.94, 293.66, 392.0],
    [174.61, 220.0, 261.63, 329.63],
    [196.0, 261.63, 293.66, 392.0],
  ],
};

class CinematicAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private stepTimer: number | null = null;
  private currentKey: string | null = null;
  private chordIndex = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.08;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playChord(genre: GenreId): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const progression = GENRE_CHORDS[genre] ?? GENRE_CHORDS.romance;
    const notes = progression[this.chordIndex % progression.length];
    this.chordIndex += 1;

    const now = ctx.currentTime;
    const oscType: OscillatorType = genre === 'thriller' ? 'triangle' : 'sine';
    const noteDur = genre === 'thriller' ? 2.6 : 2.3;

    notes.forEach((freq, i) => {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = oscType;
        osc.frequency.setValueAtTime(freq, now + i * 0.06);

        gain.gain.setValueAtTime(0.0001, now + i * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.18 / notes.length, now + i * 0.06 + 0.35);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.06 + noteDur);

        osc.connect(gain);
        gain.connect(this.masterGain!);

        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + noteDur + 0.05);
      } catch {
        // ignore oscillator errors
      }
    });
  }

  startAmbient(key: string, genre: GenreId): void {
    if (this.currentKey === key && this.stepTimer !== null) {
      this.ensureContext();
      return;
    }
    this.stopAmbient();
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.currentKey = key;
    this.chordIndex = 0;
    this.playChord(genre);
    this.stepTimer = window.setInterval(() => {
      this.playChord(genre);
    }, 2400);
  }

  stopAmbient(): void {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    this.currentKey = null;
  }

  playHeartPopSfx(isMuted: boolean): void {
    if (isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.16);
    } catch {
      // ignore
    }
  }
}

export const cinematicAudio = new CinematicAudioEngine();
