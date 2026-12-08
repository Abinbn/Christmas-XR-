import * as THREE from 'three';

interface CarolNote {
  midi: number;
  beats: number;
}

interface CarolTrack {
  title: string;
  tempoBpm: number;
  notes: CarolNote[];
}

// Classic Holiday Carol Melodies (MIDI note numbers, 0 = rest)
const CAROL_TRACKS: CarolTrack[] = [
  {
    title: 'Jingle Bells',
    tempoBpm: 126,
    notes: [
      {midi: 64, beats: 1}, {midi: 64, beats: 1}, {midi: 64, beats: 2},
      {midi: 64, beats: 1}, {midi: 64, beats: 1}, {midi: 64, beats: 2},
      {midi: 64, beats: 1}, {midi: 67, beats: 1}, {midi: 60, beats: 1.5}, {midi: 62, beats: 0.5},
      {midi: 64, beats: 4},
      {midi: 65, beats: 1}, {midi: 65, beats: 1}, {midi: 65, beats: 1.5}, {midi: 65, beats: 0.5},
      {midi: 65, beats: 1}, {midi: 64, beats: 1}, {midi: 64, beats: 1}, {midi: 64, beats: 0.5}, {midi: 64, beats: 0.5},
      {midi: 64, beats: 1}, {midi: 62, beats: 1}, {midi: 62, beats: 1}, {midi: 64, beats: 1},
      {midi: 62, beats: 2}, {midi: 67, beats: 2},
    ],
  },
  {
    title: 'Silent Night',
    tempoBpm: 88,
    notes: [
      {midi: 67, beats: 1.5}, {midi: 69, beats: 0.5}, {midi: 67, beats: 1}, {midi: 64, beats: 3},
      {midi: 67, beats: 1.5}, {midi: 69, beats: 0.5}, {midi: 67, beats: 1}, {midi: 64, beats: 3},
      {midi: 74, beats: 2}, {midi: 74, beats: 1}, {midi: 71, beats: 3},
      {midi: 72, beats: 2}, {midi: 72, beats: 1}, {midi: 67, beats: 3},
      {midi: 69, beats: 2}, {midi: 69, beats: 1}, {midi: 72, beats: 1.5}, {midi: 71, beats: 0.5}, {midi: 69, beats: 1},
      {midi: 67, beats: 1.5}, {midi: 69, beats: 0.5}, {midi: 67, beats: 1}, {midi: 64, beats: 3},
    ],
  },
  {
    title: 'Deck the Halls',
    tempoBpm: 122,
    notes: [
      {midi: 72, beats: 1.5}, {midi: 71, beats: 0.5}, {midi: 69, beats: 1}, {midi: 67, beats: 1},
      {midi: 65, beats: 1}, {midi: 67, beats: 1}, {midi: 69, beats: 1}, {midi: 65, beats: 1},
      {midi: 67, beats: 0.5}, {midi: 69, beats: 0.5}, {midi: 71, beats: 0.5}, {midi: 67, beats: 0.5},
      {midi: 69, beats: 1.5}, {midi: 67, beats: 0.5}, {midi: 65, beats: 1}, {midi: 64, beats: 1},
      {midi: 65, beats: 3}, {midi: 0, beats: 1},
    ],
  },
];

const _camPos = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _camQuat = new THREE.Quaternion();

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class HolidayAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private firePanner: PannerNode | null = null;
  private fireSource: AudioBufferSourceNode | null = null;

  private musicEnabled = true;
  private sfxEnabled = true;
  private masterVolume = 0.72;
  private trackIndex = 0;
  private noteIndex = 0;
  private nextNoteAt = 0;
  private nextCrackleAt = 0;
  private fireWorldPos = new THREE.Vector3(0.86, 0.36, -2.02);

  unlock() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext})
          .webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.36 : 0;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 0.75 : 0;
      this.sfxGain.connect(this.masterGain);

      this.setupHearthSpatialCrackle();
      this.nextNoteAt = this.ctx.currentTime + 0.15;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private setupHearthSpatialCrackle() {
    if (!this.ctx || !this.sfxGain) return;
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);

    // Warm filtered brownian hearth rumble
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 1.4;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 420;

    const fireAmp = this.ctx.createGain();
    fireAmp.gain.value = 0.24;

    this.firePanner = this.ctx.createPanner();
    this.firePanner.panningModel = 'HRTF';
    this.firePanner.distanceModel = 'inverse';
    this.firePanner.refDistance = 0.8;
    this.firePanner.maxDistance = 8;
    this.firePanner.rolloffFactor = 1.4;
    this.firePanner.positionX.value = this.fireWorldPos.x;
    this.firePanner.positionY.value = this.fireWorldPos.y;
    this.firePanner.positionZ.value = this.fireWorldPos.z;

    src.connect(lowpass);
    lowpass.connect(fireAmp);
    fireAmp.connect(this.firePanner);
    this.firePanner.connect(this.sfxGain);
    src.start();
    this.fireSource = src;
  }

  setFirePosition(pos: THREE.Vector3) {
    this.fireWorldPos.copy(pos);
    if (this.firePanner) {
      this.firePanner.positionX.value = pos.x;
      this.firePanner.positionY.value = pos.y;
      this.firePanner.positionZ.value = pos.z;
    }
  }

  setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(enabled ? 0.36 : 0, this.ctx.currentTime, 0.08);
    }
  }

  isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  setSfxEnabled(enabled: boolean) {
    this.sfxEnabled = enabled;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(enabled ? 0.75 : 0, this.ctx.currentTime, 0.08);
    }
  }

  isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  setMasterVolume(vol: number) {
    this.masterVolume = THREE.MathUtils.clamp(vol, 0, 1);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.05);
    }
  }

  getMasterVolume(): number {
    return this.masterVolume;
  }

  nextCarolTrack(): string {
    this.trackIndex = (this.trackIndex + 1) % CAROL_TRACKS.length;
    this.noteIndex = 0;
    return CAROL_TRACKS[this.trackIndex].title;
  }

  getCurrentTrackTitle(): string {
    return CAROL_TRACKS[this.trackIndex].title;
  }

  update(camera: THREE.Camera) {
    if (!this.ctx || this.ctx.state !== 'running') return;

    // Update Web Audio 3D listener pose from camera
    camera.getWorldPosition(_camPos);
    camera.getWorldQuaternion(_camQuat);
    _camForward.set(0, 0, -1).applyQuaternion(_camQuat).normalize();
    _camUp.set(0, 1, 0).applyQuaternion(_camQuat).normalize();

    const listener = this.ctx.listener;
    if (listener.positionX) {
      listener.positionX.value = _camPos.x;
      listener.positionY.value = _camPos.y;
      listener.positionZ.value = _camPos.z;
      listener.forwardX.value = _camForward.x;
      listener.forwardY.value = _camForward.y;
      listener.forwardZ.value = _camForward.z;
      listener.upX.value = _camUp.x;
      listener.upY.value = _camUp.y;
      listener.upZ.value = _camUp.z;
    }

    const now = this.ctx.currentTime;

    // Schedule carol music box notes
    if (this.musicEnabled && now >= this.nextNoteAt) {
      const track = CAROL_TRACKS[this.trackIndex];
      const note = track.notes[this.noteIndex];
      const secPerBeat = 60 / track.tempoBpm;
      const dur = note.beats * secPerBeat;
      if (note.midi > 0) {
        this.playMusicBoxNote(midiToFreq(note.midi), now, Math.min(dur * 1.15, 1.4));
        // Gentle warm bass harmony every 2 notes
        if (this.noteIndex % 2 === 0) {
          this.playMusicBoxNote(midiToFreq(note.midi - 12), now, Math.min(dur * 1.3, 1.6), 0.14);
        }
      }
      this.nextNoteAt = now + dur;
      this.noteIndex++;
      if (this.noteIndex >= track.notes.length) {
        this.noteIndex = 0;
        this.trackIndex = (this.trackIndex + 1) % CAROL_TRACKS.length;
        this.nextNoteAt += 0.8;
      }
    }

    // Schedule spatial hearth crackle pops
    if (this.sfxEnabled && now >= this.nextCrackleAt) {
      this.playHearthCracklePop(now);
      this.nextCrackleAt = now + 0.16 + Math.random() * 0.55;
    }
  }

  private playMusicBoxNote(freq: number, startTime: number, duration: number, gainPeak = 0.22) {
    if (!this.ctx || !this.musicGain) return;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.exponentialRampToValueAtTime(gainPeak, startTime + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.value = 0.16;

    osc1.connect(env);
    osc2.connect(overtoneGain);
    overtoneGain.connect(env);
    env.connect(this.musicGain);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.05);
    osc2.stop(startTime + duration + 0.05);
  }

  private playHearthCracklePop(startTime: number) {
    if (!this.ctx || !this.firePanner) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(900 + Math.random() * 2400, startTime);
    osc.frequency.exponentialRampToValueAtTime(180, startTime + 0.035);

    filter.type = 'bandpass';
    filter.frequency.value = 1800 + Math.random() * 1400;
    filter.Q.value = 2.5;

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(0.08 + Math.random() * 0.07, startTime + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.04);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.firePanner);
    osc.start(startTime);
    osc.stop(startTime + 0.045);
  }

  /** Spatial glass ornament tinkle sound at 3D ornament world position */
  playOrnamentTinkle(worldPos: THREE.Vector3, intensity = 0.6) {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;

    const panner = this.ctx.createPanner();
    panner.panningModel = 'equalpower';
    panner.refDistance = 0.6;
    panner.positionX.value = worldPos.x;
    panner.positionY.value = worldPos.y;
    panner.positionZ.value = worldPos.z;
    panner.connect(this.sfxGain);

    const baseFreq = 1650 + Math.random() * 850;
    const ratios = [1, 2.04, 3.12];
    ratios.forEach((r, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * r, now);
      const peak = (0.14 * THREE.MathUtils.clamp(intensity, 0.25, 1)) / (idx + 1);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42 - idx * 0.08);
      osc.connect(gain);
      gain.connect(panner);
      osc.start(now);
      osc.stop(now + 0.45);
    });
  }

  /** Ascending festive sparkle chime on placement */
  playSparkleChime(worldPos: THREE.Vector3) {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;

    const panner = this.ctx.createPanner();
    panner.panningModel = 'equalpower';
    panner.refDistance = 0.7;
    panner.positionX.value = worldPos.x;
    panner.positionY.value = worldPos.y;
    panner.positionZ.value = worldPos.z;
    panner.connect(this.sfxGain);

    const chord = [1046.5, 1318.5, 1568.0, 2093.0];
    chord.forEach((freq, idx) => {
      const t = now + idx * 0.045;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.11, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(gain);
      gain.connect(panner);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  dispose() {
    try {
      this.fireSource?.stop();
    } catch {
      // ignore if not started
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
