export function chargeCueShape(progress) {
  const amount = Math.min(1, Math.max(0, progress));
  return { pitch: 350 + amount * 480, interval: .43 - amount * .23 };
}

const audioBaseUrl = `${import.meta.env?.BASE_URL ?? '/'}assets/audio/`;
const missionCompleteFanfareUrl = `${audioBaseUrl}mission-complete-fanfare.mp3`;
const phoneRingUrl = `${audioBaseUrl}cellphone-ringing.mp3`;

export function createMissionSound(
  AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext,
  AudioClass = globalThis.Audio,
) {
  let context, master, fanfareGain;
  let phoneRingLoad, phoneRingBuffer, phoneRingGain, phoneRingSource;
  let volume = 1;
  let charging = false;
  let nextBoopAt = 0;
  const missionCompleteFanfare = AudioClass ? new AudioClass(missionCompleteFanfareUrl) : null;
  if (missionCompleteFanfare) missionCompleteFanfare.volume = .75;

  function ready() {
    if (!AudioContextClass) return null;
    if (!context) {
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = volume;
      master.connect(context.destination);
    }
    if (context.state !== 'running') context.resume().catch(() => {});
    return context;
  }

  function note(time, pitch, duration, volume, type = 'sine') {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = pitch;
    gain.gain.setValueAtTime(.001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + .012);
    gain.gain.exponentialRampToValueAtTime(.001, time + duration);
    oscillator.connect(gain).connect(master);
    oscillator.start(time);
    oscillator.stop(time + duration + .01);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  }

  return {
    setVolume(value) {
      volume = value;
      if (master) master.gain.value = volume;
      if (missionCompleteFanfare && !fanfareGain) missionCompleteFanfare.volume = .75 * volume;
    },
    unlock() {
      if (!ready() || phoneRingLoad) return;
      phoneRingLoad = fetch(phoneRingUrl)
        .then(response => {
          if (!response.ok) throw new Error(`Could not load the ringtone (${response.status})`);
          return response.arrayBuffer();
        })
        .then(bytes => context.decodeAudioData(bytes))
        .then(buffer => { phoneRingBuffer = buffer; })
        .catch(() => { phoneRingLoad = null; });
    },
    playPhoneRing() {
      if (!phoneRingBuffer || phoneRingSource || !ready()) return;
      if (!phoneRingGain) {
        phoneRingGain = context.createGain();
        phoneRingGain.gain.value = .5;
        phoneRingGain.connect(master);
      }
      const source = context.createBufferSource();
      source.buffer = phoneRingBuffer;
      source.connect(phoneRingGain);
      source.onended = () => {
        source.disconnect();
        if (phoneRingSource === source) phoneRingSource = null;
      };
      phoneRingSource = source;
      source.start();
    },
    stopPhoneRing() {
      phoneRingSource?.stop();
      phoneRingSource = null;
    },
    playCall() {
      if (!ready()) return;
      const time = context.currentTime + .01;
      note(time, 660, .19, .18, 'triangle');
      note(time + .23, 880, .22, .19, 'triangle');
    },
    playCollect() {
      if (!ready()) return;
      const time = context.currentTime + .005;
      note(time, 1047, .4, .15);
      note(time + .015, 1568, .32, .07);
    },
    playMissionComplete() {
      if (!missionCompleteFanfare) return;
      if (ready() && !fanfareGain) {
        fanfareGain = context.createGain();
        fanfareGain.gain.value = .75;
        missionCompleteFanfare.volume = 1;
        context.createMediaElementSource(missionCompleteFanfare).connect(fanfareGain).connect(master);
      }
      missionCompleteFanfare.currentTime = 0;
      missionCompleteFanfare.play().catch(() => {});
    },
    updateCharge(active, progress = 0) {
      if (!active) { charging = false; nextBoopAt = 0; return; }
      if (!ready()) return;
      if (!charging) { charging = true; nextBoopAt = context.currentTime; }
      if (context.currentTime < nextBoopAt) return;
      const { pitch, interval } = chargeCueShape(progress);
      note(context.currentTime + .005, pitch, .105, .105, 'sine');
      nextBoopAt = context.currentTime + interval;
    },
    stopCharge() { charging = false; nextBoopAt = 0; },
  };
}
