let sharedAudioCtx = null;
let ringIntervalId = null;
let vibeIntervalId = null;

export function primeAudioContext() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
  } catch {
    // ignore if browser blocks audio
  }
}

function playSingleRingBurst(ringtoneId) {
  try {
    primeAudioContext();
    if (!sharedAudioCtx) return;
    const ctx = sharedAudioCtx;
    const now = ctx.currentTime;

    if (ringtoneId === 'chime') {
      [659.25, 880, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.16);
        gain.gain.setValueAtTime(0.001, now + i * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.22, now + i * 0.16 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.16);
        osc.stop(now + i * 0.16 + 0.36);
      });
    } else if (ringtoneId === 'pulse') {
      [523.25, 659.25].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.25);
        gain.gain.setValueAtTime(0.001, now + i * 0.25);
        gain.gain.exponentialRampToValueAtTime(0.2, now + i * 0.25 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.25 + 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.25);
        osc.stop(now + i * 0.25 + 0.42);
      });
    } else {
      // classic dual-tone ring
      [0, 0.55].forEach((offset) => {
        [440, 480].forEach((freq) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + offset);
          gain.gain.setValueAtTime(0.001, now + offset);
          gain.gain.exponentialRampToValueAtTime(0.14, now + offset + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.42);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + offset);
          osc.stop(now + offset + 0.44);
        });
      });
    }
  } catch {
    // graceful failure if audio blocked
  }
}

export function startRingLoop(ringtoneId = 'classic') {
  stopRingLoop();
  playSingleRingBurst(ringtoneId);
  ringIntervalId = setInterval(() => playSingleRingBurst(ringtoneId), 2000);

  try {
    const canVibrate = !navigator.userActivation || navigator.userActivation.hasBeenActive;
    if (navigator.vibrate && canVibrate) {
      navigator.vibrate([500, 300, 500]);
      vibeIntervalId = setInterval(() => {
        try {
          if (!navigator.userActivation || navigator.userActivation.hasBeenActive) {
            navigator.vibrate([500, 300, 500]);
          }
        } catch {
          // ignore
        }
      }, 2200);
    }
  } catch {
    // ignore
  }
}

export function stopRingLoop() {
  if (ringIntervalId) {
    clearInterval(ringIntervalId);
    ringIntervalId = null;
  }
  if (vibeIntervalId) {
    clearInterval(vibeIntervalId);
    vibeIntervalId = null;
  }
  try {
    const canVibrate = !navigator.userActivation || navigator.userActivation.hasBeenActive;
    if (navigator.vibrate && canVibrate) navigator.vibrate(0);
  } catch {
    // ignore
  }
}

const FEMALE_HINTS = /swara|kalpana|heera|lekha|neerja|ananya|aditi|kajal|veena|female|woman|google हिन्दी/i;
const MALE_HINTS = /madhur|hemant|prabhat|ravi|rishi|male|man/i;

export function selectHindiVoice(gender = 'female') {
  if (!('speechSynthesis' in window)) return { voice: null, exactGenderMatch: false };
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return { voice: null, exactGenderMatch: false };

  const hindiVoices = voices.filter((v) => /^hi([-_]|$)/i.test(v.lang));
  const indianVoices = voices.filter((v) => /[-_]IN$/i.test(v.lang));
  const pool = hindiVoices.length > 0 ? hindiVoices : indianVoices.length > 0 ? indianVoices : voices;

  // Prefer Microsoft Natural / Online voices first, then Google, then local
  const sortedPool = [...pool].sort((a, b) => {
    const score = (v) =>
      (/natural|online/i.test(v.name) ? 4 : 0) +
      (/google/i.test(v.name) ? 2 : 0) +
      (/^hi/i.test(v.lang) ? 3 : 0);
    return score(b) - score(a);
  });

  const targetMatcher = gender === 'male' ? MALE_HINTS : FEMALE_HINTS;
  const exact = sortedPool.find((v) => targetMatcher.test(v.name));
  if (exact) return { voice: exact, exactGenderMatch: true };

  return { voice: sortedPool[0] || null, exactGenderMatch: false };
}

export function speakScript(text, onEnd, options = {}) {
  try {
    if (!('speechSynthesis' in window) || !text) {
      onEnd?.();
      return false;
    }

    const gender = options.gender === 'male' ? 'male' : 'female';
    window.speechSynthesis.cancel();

    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'hi-IN';

    const { voice, exactGenderMatch } = selectHindiVoice(gender);
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang || 'hi-IN';
    }

    // Natural conversational pace & subtle pitch adjustment if browser only has single-gender Hindi voice
    utter.rate = 0.94;
    if (exactGenderMatch) {
      utter.pitch = 1.0;
    } else {
      utter.pitch = gender === 'male' ? 0.82 : 1.08;
    }

    utter.onend = () => onEnd?.();
    utter.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}

export function stopSpeech() {
  try {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}
