let audioCtx = null;

function ensureAudioContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function createNoiseBuffer(ctx, durationSec) {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * 程序化合成清脆甲壳拍扁 + 轻微爆浆音效
 */
export function playSquashSound() {
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // 1. 低频拍击闷响 (thud)
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(165, now);
  osc.frequency.exponentialRampToValueAtTime(42, now + 0.065);
  oscGain.gain.setValueAtTime(0.32, now);
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
  osc.connect(oscGain);
  oscGain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.08);

  // 2. 甲壳碎裂脆响 (chitin crunch)
  const crunchSrc = ctx.createBufferSource();
  crunchSrc.buffer = createNoiseBuffer(ctx, 0.06);
  const crunchFilter = ctx.createBiquadFilter();
  crunchFilter.type = "bandpass";
  crunchFilter.frequency.setValueAtTime(2800 + Math.random() * 600, now);
  crunchFilter.Q.setValueAtTime(1.8, now);
  const crunchGain = ctx.createGain();
  crunchGain.gain.setValueAtTime(0.28, now);
  crunchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
  crunchSrc.connect(crunchFilter);
  crunchFilter.connect(crunchGain);
  crunchGain.connect(ctx.destination);
  crunchSrc.start(now);

  // 3. 延迟 16ms 的细微二次脆裂 + 湿润爆浆感 (squelch)
  const squelchSrc = ctx.createBufferSource();
  squelchSrc.buffer = createNoiseBuffer(ctx, 0.07);
  const squelchFilter = ctx.createBiquadFilter();
  squelchFilter.type = "bandpass";
  squelchFilter.frequency.setValueAtTime(950, now + 0.015);
  squelchFilter.frequency.exponentialRampToValueAtTime(340, now + 0.08);
  squelchFilter.Q.setValueAtTime(3.2, now + 0.015);
  const squelchGain = ctx.createGain();
  squelchGain.gain.setValueAtTime(0.001, now);
  squelchGain.gain.setValueAtTime(0.2, now + 0.016);
  squelchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.082);
  squelchSrc.connect(squelchFilter);
  squelchFilter.connect(squelchGain);
  squelchGain.connect(ctx.destination);
  squelchSrc.start(now + 0.014);
}
