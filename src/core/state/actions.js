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