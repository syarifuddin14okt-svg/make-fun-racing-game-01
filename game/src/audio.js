// Every sound is synthesized with Web Audio: no audio files, nothing to
// fetch. An engine hum that follows the player's speed, a skid when the
// car slides, beeps for the countdown, a chime for a lap, a short fanfare
// for the finish, and a thud for a bump. Created on the first gesture, so
// the browser's autoplay rules never block it.
export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    skidGain: null,
    muted: false,
  };

  audio.ensure = () => {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    audio.ctx = ctx;
    audio.master = ctx.createGain();
    audio.master.gain.value = 0.5;
    audio.master.connect(ctx.destination);

    // Engine: two detuned saws through a low-pass, pitched by speed.
    audio.engineOsc = ctx.createOscillator();
    audio.engineOsc.type = 'sawtooth';
    audio.engineOsc.frequency.value = 55;
    audio.engineOsc2 = ctx.createOscillator();
    audio.engineOsc2.type = 'square';
    audio.engineOsc2.frequency.value = 110;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 700;
    audio.engineGain = ctx.createGain();
    audio.engineGain.gain.value = 0;
    audio.engineOsc.connect(engineFilter);
    audio.engineOsc2.connect(engineFilter);
    engineFilter.connect(audio.engineGain);
    audio.engineGain.connect(audio.master);
    audio.engineOsc.start();
    audio.engineOsc2.start();

    // Skid: looped noise through a band-pass.
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 900;
    skidFilter.Q.value = 1.2;
    audio.skidGain = ctx.createGain();
    audio.skidGain.gain.value = 0;
    noise.connect(skidFilter);
    skidFilter.connect(audio.skidGain);
    audio.skidGain.connect(audio.master);
    noise.start();
  };

  audio.toggleMute = () => {
    audio.muted = !audio.muted;
    if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
    return audio.muted;
  };

  audio.engine = (speedRatio, throttle, racing) => {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const target = racing ? 0.045 + throttle * 0.035 : 0;
    audio.engineGain.gain.setTargetAtTime(target, t, 0.08);
    const freq = 52 + speedRatio * 165;
    audio.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    audio.engineOsc2.frequency.setTargetAtTime(freq * 2.02, t, 0.06);
  };

  audio.skid = (amount) => {
    if (!audio.ctx || audio.muted) return;
    audio.skidGain.gain.setTargetAtTime(Math.min(0.12, amount * 0.12), audio.ctx.currentTime, 0.05);
  };

  function tone(freq, startIn, dur, type, vol) {
    if (!audio.ctx || audio.muted) return;
    const ctx = audio.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    const t0 = ctx.currentTime + startIn;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  audio.beep = (high) => tone(high ? 880 : 440, 0, high ? 0.5 : 0.22, 'sine', 0.25);
  audio.chime = () => {
    tone(660, 0, 0.18, 'sine', 0.22);
    tone(990, 0.12, 0.3, 'sine', 0.22);
  };
  audio.fanfare = () => {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.35, 'triangle', 0.25));
  };
  audio.thud = () => {
    if (!audio.ctx || audio.muted) return;
    const ctx = audio.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(50, ctx.currentTime + 0.12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
  };
  return audio;
}
