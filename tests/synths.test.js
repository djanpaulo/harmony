import { afterEach, describe, expect, it, vi } from 'vitest';
import { audioEngine } from '../src/core/audio/engine.js';
import { playBassTone, playKeyboardNote } from '../src/core/audio/synths.js';

function createAudioParam() {
  return {
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn()
  };
}

function createNode() {
  return {
    gain: createAudioParam(),
    frequency: createAudioParam(),
    detune: createAudioParam(),
    Q: createAudioParam(),
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    setPeriodicWave: vi.fn()
  };
}

function mockAudioContext() {
  const oscillators = [];
  const sources = [];
  const context = {
    currentTime: 10,
    sampleRate: 48000,
    createGain: vi.fn(createNode),
    createBiquadFilter: vi.fn(() => {
      const filter = createNode();
      filter.type = '';
      return filter;
    }),
    createOscillator: vi.fn(() => {
      const oscillator = createNode();
      oscillators.push(oscillator);
      return oscillator;
    }),
    createBufferSource: vi.fn(() => {
      const source = createNode();
      sources.push(source);
      return source;
    }),
    createBuffer: vi.fn((channels, frames) => ({
      getChannelData: () => new Float32Array(frames)
    })),
    createPeriodicWave: vi.fn(() => ({}))
  };
  const bus = createNode();
  const getBus = vi.spyOn(audioEngine, 'getBus').mockReturnValue(bus);
  vi.spyOn(audioEngine, 'getContext').mockReturnValue(context);
  const track = vi.spyOn(audioEngine, 'track').mockImplementation(node => node);

  return { context, oscillators, sources, getBus, track };
}

afterEach(() => vi.restoreAllMocks());

describe('instrument voices', () => {
  it('uses grand-piano as the default global voice with hammer transient', () => {
    const audio = mockAudioContext();

    const sources = playKeyboardNote(60, { duration: 0.5, when: 10.1 });

    expect(audio.context.createOscillator).toHaveBeenCalledTimes(6);
    expect(audio.sources).toHaveLength(1);
    expect(sources).toHaveLength(7);
    expect(audio.oscillators[0].type).toBe('triangle');
    expect(audio.oscillators.slice(1).every(osc => osc.type === 'sine')).toBe(true);
    expect(audio.oscillators[0].start).toHaveBeenCalledWith(10.1);
    expect(audio.track).toHaveBeenCalledTimes(7);
    expect(audio.getBus).toHaveBeenCalledWith('global');
  });

  it('synthesizes explicit grand-piano preset identically to default', () => {
    const audio = mockAudioContext();

    const sources = playKeyboardNote(69, { duration: 0.4, when: 10.2, voice: 'grand-piano' });

    expect(audio.context.createOscillator).toHaveBeenCalledTimes(6);
    expect(sources).toHaveLength(7);
    expect(audio.getBus).toHaveBeenCalledWith('global');
  });

  it.each([
    ['steel', 8, 'sawtooth'],
    ['nylon', 5, 'triangle']
  ])('synthesizes %s guitar voice with its harmonic profile', (voice, partialCount, waveform) => {
    const audio = mockAudioContext();

    const sources = playKeyboardNote(69, { duration: 0.4, when: 10.25, voice });

    expect(audio.context.createOscillator).toHaveBeenCalledTimes(partialCount);
    expect(audio.sources).toHaveLength(1);
    expect(sources).toHaveLength(partialCount + 1);
    expect(audio.oscillators.every(osc => osc.type === waveform)).toBe(true);
    expect(audio.oscillators.every(osc => osc.start.mock.calls.length === 1)).toBe(true);
    expect(audio.track).toHaveBeenCalledTimes(partialCount + 1);
    expect(audio.oscillators[0].start).toHaveBeenCalledWith(10.25);
    expect(audio.getBus).toHaveBeenCalledWith('global');
  });

  it('routes the global bass voice through the bass synthesizer and global bus', () => {
    const audio = mockAudioContext();

    const sources = playKeyboardNote(40, { duration: 0.35, voice: 'bass' });

    expect(audio.context.createPeriodicWave).toHaveBeenCalledOnce();
    expect(audio.getBus).toHaveBeenCalledWith('global');
    expect(audio.context.createBiquadFilter).toHaveBeenCalledTimes(2);
    expect(audio.track).toHaveBeenCalledTimes(2);
    expect(sources).toHaveLength(2);
  });

  it('keeps bass training notes on the dedicated bass mixer bus', () => {
    const audio = mockAudioContext();

    playBassTone(40, { duration: 0.35 });

    expect(audio.getBus).toHaveBeenCalledWith('bass');
  });

  it('stops only the supplied tracked audio sources', () => {
    const selected = { stop: vi.fn() };
    const unrelated = { stop: vi.fn() };
    audioEngine.track(selected);
    audioEngine.track(unrelated);

    audioEngine.stopSources([selected]);

    expect(selected.stop).toHaveBeenCalledOnce();
    expect(unrelated.stop).not.toHaveBeenCalled();
    audioEngine.stopAllSources();
  });
});