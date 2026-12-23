export const selectHarmonyContext = s => ({
  key: s.get('key'),
  mode: s.get('mode'),
  accidental: s.get('accidental'),
  bpm: s.get('bpm')
});

export const selectProgression = s => s.get('progression');

export const selectPreferences = s => ({
  theme: s.get('theme'),
  globalVoice: s.get('globalVoice'),
  globalLoop: s.get('globalLoop'),
  activeTab: s.get('activeTab')
});

export const selectScaleConfig = s => ({
  instrument: s.get('scaleInstrument'),
  strategy: s.get('scaleStrategy'),
  anchorString: s.get('scaleAnchorString'),
  position: s.get('scalePosition'),
  labelMode: s.get('scaleLabelMode'),
  showFingers: s.get('showScaleFingers')
});

export const selectBassConfig = s => s.get('bass');