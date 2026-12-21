import { describe, expect, it } from 'vitest';
import { buildCompositionTimeline } from '../src/views/composition-player.js';

const progression = [
  { root: 0, quality: 'maj' },
  { root: 7, quality: 'maj' }
];

describe('composition playback timeline', () => {
  it('repeats the harmony by bar and aligns it with the melody at the shared tempo', () => {
    const timeline = buildCompositionTimeline({
      mode: 'both',
      progression,
      melody: [
        { pitch: 60, bar: 0, beat: 0, duration: 1 },
        { pitch: 65, bar: 3, beat: 2, duration: 0.5 }
      ],
      bpm: 120,
      bars: 4
    });

    expect(timeline.durationMs).toBe(8000);
    expect(timeline.events.filter(event => event.type === 'harmony').map(event => event.atMs))
      .toEqual([0, 2000, 4000, 6000]);
    expect(timeline.events.filter(event => event.type === 'harmony').map(event => event.index))
      .toEqual([0, 1, 0, 1]);
    expect(timeline.events.filter(event => event.type === 'melody').map(event => event.atMs))
      .toEqual([0, 7000]);
  });

  it('plays a progression once in harmony-only mode', () => {
    const timeline = buildCompositionTimeline({
      mode: 'harmony',
      progression,
      melody: [{ pitch: 60, bar: 7, beat: 0, duration: 1 }],
      bpm: 120,
      bars: 8
    });

    expect(timeline.durationMs).toBe(4000);
    expect(timeline.events.map(event => event.type)).toEqual(['harmony', 'harmony']);
  });

  it('keeps melody-only playback independent of the harmony progression', () => {
    const timeline = buildCompositionTimeline({
      mode: 'melody',
      progression: [],
      melody: [{ pitch: 60, bar: 1, beat: 0, duration: 1 }],
      bpm: 120,
      bars: 2
    });

    expect(timeline.durationMs).toBe(4000);
    expect(timeline.events.map(event => event.type)).toEqual(['melody']);
    expect(timeline.events[0].atMs).toBe(2000);
  });
});
