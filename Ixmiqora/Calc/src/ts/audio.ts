// src/ts/audio.ts
// Web-Audio-API click/error sounds + speechSynthesis TTS — the exact port of
// v1.x useAudio. No external audio files are loaded; all sounds are
// synthesised on the fly. All nine audio settings are honored (UI-03):
// {enabled, volume, clickSounds, errorSounds, resultSounds, ttsEnabled,
//  ttsVoice, ttsRate, ttsVolume, ttsLanguage}.

import type { AudioSettings } from "./core/validation";

export interface AudioController {
  click(): void;
  operatorSound(): void;
  errorSound(): void;
  resultSound(): void;
  speak(text: string): void;
  voices(): SpeechSynthesisVoice[];
}

export function createAudio(getSettings: () => AudioSettings | null): AudioController {
  let ctxRef: AudioContext | null = null;
  let voices: SpeechSynthesisVoice[] = [];

  const loadVoices = () => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    voices = window.speechSynthesis.getVoices();
  };
  if (typeof window !== "undefined" && window.speechSynthesis) {
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }

  const ctx = (): AudioContext | null => {
    if (typeof window === "undefined") return null;
    if (!ctxRef) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AC) ctxRef = new AC();
    }
    return ctxRef;
  };

  const beep = (freq: number, duration = 0.08, type: OscillatorType = "sine") => {
    const settings = getSettings();
    if (!settings?.enabled) return;
    const ac = ctx();
    if (!ac) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = settings.volume * 0.3;
    osc.connect(gain);
    gain.connect(ac.destination);
    const now = ac.currentTime;
    osc.start(now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.stop(now + duration);
  };

  return {
    click() {
      const s = getSettings();
      if (s?.clickSounds === false) return; // UI-03: honored per stream
      beep(880, 0.04, "square");
    },
    operatorSound() {
      const s = getSettings();
      if (s?.clickSounds === false) return;
      beep(660, 0.05, "triangle");
    },
    errorSound() {
      const s = getSettings();
      if (!s?.errorSounds) return;
      beep(180, 0.18, "sawtooth");
    },
    resultSound() {
      const s = getSettings();
      if (!s?.resultSounds) return;
      beep(523, 0.06, "sine");
    },
    speak(text: string) {
      const s = getSettings();
      if (!s?.ttsEnabled) return;
      if (typeof window === "undefined" || !window.speechSynthesis) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = s.ttsRate;
      u.volume = s.ttsVolume; // dedicated TTS volume (was click volume)
      u.lang = s.ttsLanguage;
      if (s.ttsVoice) {
        const exact = voices.find((x) => x.name === s.ttsVoice);
        if (exact) u.voice = exact;
      }
      if (!u.voice) {
        const v = voices.find((x) =>
          x.lang.toLowerCase().startsWith(s.ttsLanguage.toLowerCase().slice(0, 2)),
        );
        if (v) u.voice = v;
      }
      window.speechSynthesis.speak(u);
    },
    voices: () => voices,
  };
}
