export function setHarmonyContext(s, { key, mode, accidental, bpm }) {
  const patch = {};
  if (key !== undefined) patch.key = key;
  if (mode !== undefined) patch.mode = mode;
  if (accidental !== undefined) patch.accidental = accidental;
  if (bpm !== undefined) patch.bpm = bpm;
  s.set(patch);
}

export function updateProgression(s, progression) {
  s.set({ progression: Array.isArray(progression) ? progression : [] });
}

export function setActiveTab(s, activeTab) {
  s.set({ activeTab });
}

export function setPreferences(s, { theme, globalVoice, globalLoop }) {
  const patch = {};
  if (theme !== undefined) patch.theme = theme;
  if (globalVoice !== undefined) patch.globalVoice = globalVoice;
  if (globalLoop !== undefined) patch.globalLoop = Boolean(globalLoop);
  s.set(patch);
}

export function updateBassSettings(s, patch) {
  s.updateBass(patch);
}

export function sendProgressionToBass(s) {
  return s.sendProgressionToBass();
}

export function savePreset(s, { name, melody = [] } = {}) {
  const state = s.getAll();
  const label = String(name || '').trim() || `Preset ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  const preset = {
    id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: label,
    createdAt: new Date().toISOString(),
    key: state.key,
    mode: state.mode,
    accidental: state.accidental,
    bpm: state.bpm,
    progression: state.progression,
    melody: Array.isArray(melody) ? melody : []
  };
  const next = [preset, ...(Array.isArray(state.presets) ? state.presets : [])].slice(0, 30);
  s.set({ presets: next });
  return preset;
}

export function loadPreset(s, presetId) {
  const presets = s.get('presets') || [];
  const preset = presets.find(p => p.id === presetId);
  if (!preset) return null;
  s.set({
    key: preset.key,
    mode: preset.mode,
    accidental: preset.accidental,
    bpm: preset.bpm,
    progression: Array.isArray(preset.progression) ? preset.progression : []
  });
  return preset;
}

export function deletePreset(s, presetId) {
  const presets = s.get('presets') || [];
  const next = presets.filter(p => p.id !== presetId);
  if (next.length === presets.length) return false;
  s.set({ presets: next });
  return true;
}