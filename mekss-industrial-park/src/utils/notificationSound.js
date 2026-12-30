/**
 * The app's notification chime, synthesised so there is no audio file to load. Browsers only allow
 * sound after the person has touched the page once; `primeNotificationSound` waits for that.
 */
let context = null;
let lastPlayed = 0;

const audio = () => {
  const AudioContext = typeof window !== 'undefined' && (window.AudioContext || /** @type {any} */ (window).webkitAudioContext);
  if (!AudioContext) return null;
  context ||= new AudioContext();
  return context;
};

export const primeNotificationSound = () => {
  const unlock = () => { audio()?.resume?.().catch(() => {}); };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  return () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
};

export const playNotificationSound = () => {
  const ctx = audio();
  // The push message and the poll may both report the same arrival.
  if (!ctx || Date.now() - lastPlayed < 3000) return;
  lastPlayed = Date.now();
  ctx.resume?.().catch(() => {});
  [[880, 0], [1318.5, 0.16]].forEach(([frequency, delay]) => {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + delay;
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.35, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.5);
  });
  navigator.vibrate?.([180, 80, 180]);
};
