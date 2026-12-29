import { clamp01, easeInOut, easeOut } from './math.ts';

export interface Phase {
  id: string;
  label: string;
  seconds: number;
  ease: (t: number) => number;
}

export const PEONY_PHASES = [
  { id: 'stem', label: 'growing stem', seconds: 5, ease: easeInOut },
  { id: 'petals', label: 'forming petals', seconds: 7, ease: easeOut },
  { id: 'typeset', label: 'typesetting surface', seconds: 5, ease: (t) => t },
  { id: 'bloom', label: 'blooming', seconds: 9, ease: easeInOut },
  { id: 'release', label: 'releasing glyphs', seconds: 11, ease: (t) => t },
] as const satisfies readonly Phase[];

export type PhaseId = (typeof PEONY_PHASES)[number]['id'];

export interface TimelineSample {
  index: number;
  phase: Phase;
  /** Linear 0..1 inside the active phase. */
  phaseProgress: number;
  /** Linear 0..1 over the whole timeline. */
  progress: number;
  /** Eased 0..1 for every phase: 0 before it starts, 1 once it is over. */
  values: Record<PhaseId, number>;
}

/** Pure time-to-state mapping. It knows nothing about flowers, cameras or the DOM. */
export class Timeline {
  readonly phases: readonly (Phase & { id: PhaseId })[];
  readonly duration: number;

  constructor(phases: readonly (Phase & { id: PhaseId })[] = PEONY_PHASES) {
    this.phases = phases;
    this.duration = phases.reduce((sum, p) => sum + p.seconds, 0);
  }

  startOf(index: number): number {
    return this.phases.slice(0, index).reduce((sum, p) => sum + p.seconds, 0);
  }

  sample(time: number): TimelineSample {
    const t = Math.min(this.duration, Math.max(0, time));
    const values = {} as Record<PhaseId, number>;
    let index = 0;
    let phaseProgress = 0;
    let start = 0;
    this.phases.forEach((phase, i) => {
      const linear = clamp01((t - start) / phase.seconds);
      values[phase.id] = phase.ease(linear);
      if (t >= start) {
        index = i;
        phaseProgress = linear;
      }
      start += phase.seconds;
    });
    return { index, phase: this.phases[index], phaseProgress, progress: t / this.duration, values };
  }
}
