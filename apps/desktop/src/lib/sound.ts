// All audio is generated with the Web Audio API, so there is nothing to download.
const tunes = { right: [523, 784], wrong: [330, 294], win: [523, 659, 784, 1047] };
// A slow pentatonic phrase: no two neighbouring notes clash.
const melody = [262, 330, 392, 440, 392, 330, 294, 330];
const KEY = "sound-off";
let context: AudioContext | undefined;
let levels = { sound: 70, music: 0 };
let musicTimer: ReturnType<typeof setInterval> | undefined;

export const soundOn = () => localStorage.getItem(KEY) !== "1";
export const soundVolume = () => (soundOn() ? levels.sound / 100 : 0);

function note(frequency: number, delay: number, length: number, volume: number) {
  if (volume <= 0 || typeof AudioContext === "undefined") return;
  context ??= new AudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const at = context.currentTime + delay;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(at);
  oscillator.stop(at + length);
}

function updateMusic() {
  if (!soundOn() || levels.music <= 0) {
    clearInterval(musicTimer);
    musicTimer = undefined;
  } else if (!musicTimer) {
    let step = 0;
    musicTimer = setInterval(() => {
      if (document.visibilityState === "visible") {
        note(melody[step++ % melody.length], 0, 0.9, (levels.music / 100) * 0.06);
      }
    }, 700);
  }
}

/** The volumes a parent chose for the child now playing. Zeros mean silence. */
export function setLevels(sound: number, music: number) {
  levels = { sound, music };
  updateMusic();
}

/** The child's own mute button, which covers effects, music and reading aloud. */
export function setSoundOn(on: boolean) {
  localStorage.setItem(KEY, on ? "0" : "1");
  if (!on) window.speechSynthesis?.cancel();
  updateMusic();
}

export function play(tune: keyof typeof tunes) {
  tunes[tune].forEach((frequency, i) => note(frequency, i * 0.12, 0.2, soundVolume() * 0.17));
}

/** Uses only voices installed on this computer, so it works offline. */
export function speak(text: string) {
  const voice = window.speechSynthesis.getVoices().find((v) => v.localService && v.lang.startsWith("en"));
  if (!voice || !soundVolume()) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.volume = soundVolume();
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
}
