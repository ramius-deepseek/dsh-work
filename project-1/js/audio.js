/* Fury Birds — procedural Web Audio sound effects and a tiny looping tune.
   No audio files: every sound is synthesised, so the game works offline. */
(function (global) {
  'use strict';

  var FB = (global.FB = global.FB || {});

  var ctx = null;
  var master = null;
  var sfx = null;
  var music = null;
  var noiseBuf = null;
  var enabled = FB.Storage ? FB.Storage.getSound() : true;
  var musicTimer = null;
  var musicStep = 0;
  var nextNoteTime = 0;
  var musicDucked = false;

  var STEP_DUR = 0.29; // ~103 BPM eighth notes

  function ensure() {
    if (ctx) return true;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = enabled ? 1 : 0;
      master.connect(ctx.destination);

      sfx = ctx.createGain();
      sfx.gain.value = 0.95;
      sfx.connect(master);

      music = ctx.createGain();
      music.gain.value = 0.16;
      music.connect(master);

      // 1 second of white noise reused by every percussive sound
      var len = Math.floor(ctx.sampleRate * 1.0);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var ch = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      return true;
    } catch (err) {
      ctx = null;
      return false;
    }
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') {
      try { ctx.resume(); } catch (err) { /* ignore */ }
    }
  }

  /* ---------- primitives ---------- */

  function tone(freq, dur, o) {
    o = o || {};
    if (!ctx || !enabled) return;
    try {
      var t0 = ctx.currentTime + (o.delay || 0);
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (o.to) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
      }
      var vol = o.vol == null ? 0.2 : o.vol;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + (o.attack || 0.012));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(o.dest || sfx);
      osc.start(t0);
      osc.stop(t0 + dur + 0.04);
    } catch (err) { /* audio failures must never break gameplay */ }
  }

  function noise(dur, o) {
    o = o || {};
    if (!ctx || !enabled || !noiseBuf) return;
    try {
      var t0 = ctx.currentTime + (o.delay || 0);
      var src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      var filter = ctx.createBiquadFilter();
      filter.type = o.filterType || 'lowpass';
      filter.frequency.setValueAtTime(o.freq || 900, t0);
      if (o.freqTo) filter.frequency.exponentialRampToValueAtTime(Math.max(30, o.freqTo), t0 + dur);
      filter.Q.value = o.q == null ? 0.8 : o.q;
      var gain = ctx.createGain();
      var vol = o.vol == null ? 0.2 : o.vol;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + (o.attack || 0.006));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(o.dest || sfx);
      src.start(t0);
      src.stop(t0 + dur + 0.05);
    } catch (err) { /* ignore */ }
  }

  function arp(notes, gap, o) {
    notes.forEach(function (n, i) {
      tone(n, (o && o.dur) || 0.22, {
        type: (o && o.type) || 'triangle',
        vol: (o && o.vol) || 0.16,
        delay: i * gap,
        dest: (o && o.dest) || sfx
      });
    });
  }

  /* ---------- sound effects ---------- */

  var SOUNDS = {
    click: function () {
      tone(660, 0.07, { type: 'triangle', vol: 0.13, to: 920 });
    },
    launch: function () {
      noise(0.24, { freq: 2200, freqTo: 320, filterType: 'bandpass', vol: 0.24 });
      tone(240, 0.2, { type: 'sine', vol: 0.16, to: 560 });
    },
    hitWood: function () {
      noise(0.1, { freq: 820, freqTo: 300, vol: 0.24 });
      tone(130, 0.09, { type: 'square', vol: 0.1, to: 70 });
    },
    hitStone: function () {
      noise(0.09, { freq: 1500, freqTo: 500, vol: 0.26 });
      tone(90, 0.1, { type: 'square', vol: 0.12, to: 48 });
    },
    hitIce: function () {
      tone(1500, 0.13, { type: 'triangle', vol: 0.14, to: 2300 });
      noise(0.09, { freq: 3600, filterType: 'highpass', vol: 0.1 });
    },
    hitPig: function () {
      tone(190, 0.13, { type: 'sawtooth', vol: 0.13, to: 95 });
      noise(0.09, { freq: 700, vol: 0.16 });
    },
    breakWood: function () {
      noise(0.24, { freq: 900, freqTo: 180, vol: 0.32 });
      tone(150, 0.16, { type: 'square', vol: 0.11, to: 60 });
      noise(0.08, { freq: 2000, vol: 0.14, delay: 0.05 });
    },
    breakStone: function () {
      noise(0.32, { freq: 560, freqTo: 110, vol: 0.36 });
      tone(70, 0.22, { type: 'square', vol: 0.14, to: 38 });
    },
    breakIce: function () {
      noise(0.22, { freq: 4200, freqTo: 1400, filterType: 'highpass', vol: 0.24 });
      tone(1900, 0.18, { type: 'triangle', vol: 0.12, to: 2700 });
      tone(2500, 0.12, { type: 'sine', vol: 0.08, to: 3300, delay: 0.04 });
    },
    pigPop: function () {
      tone(520, 0.12, { type: 'triangle', vol: 0.22, to: 1080 });
      noise(0.09, { freq: 1100, vol: 0.13 });
      tone(950, 0.11, { type: 'sine', vol: 0.14, to: 1400, delay: 0.05 });
    },
    explosion: function () {
      noise(0.55, { freq: 260, freqTo: 55, vol: 0.5 });
      tone(95, 0.5, { type: 'sine', vol: 0.36, to: 30 });
      noise(0.2, { freq: 2000, freqTo: 350, filterType: 'bandpass', vol: 0.22, delay: 0.02 });
    },
    boost: function () {
      noise(0.3, { freq: 900, freqTo: 4800, filterType: 'bandpass', vol: 0.3 });
      tone(700, 0.24, { type: 'sawtooth', vol: 0.1, to: 1900 });
    },
    split: function () {
      arp([620, 820, 1080], 0.045, { dur: 0.12, vol: 0.14, type: 'triangle' });
      noise(0.14, { freq: 2400, filterType: 'bandpass', vol: 0.16 });
    },
    eggDrop: function () {
      tone(320, 0.18, { type: 'sine', vol: 0.16, to: 900 });
    },
    win: function () {
      arp([523.25, 659.25, 783.99, 1046.5, 1318.5], 0.11, { dur: 0.34, vol: 0.17, type: 'triangle' });
      tone(261.63, 0.7, { type: 'sine', vol: 0.12, delay: 0.05 });
      tone(392, 0.7, { type: 'sine', vol: 0.1, delay: 0.05 });
    },
    lose: function () {
      arp([392, 329.63, 261.63, 196], 0.17, { dur: 0.3, vol: 0.15, type: 'triangle' });
    },
    star: function () {
      tone(1318.5, 0.32, { type: 'sine', vol: 0.13 });
      tone(1760, 0.36, { type: 'sine', vol: 0.09, delay: 0.05 });
    }
  };

  /* ---------- background tune ---------- */

  var NOTE_FREQ = {
    C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.0,
    C6: 1046.5, D6: 1174.66, E6: 1318.51
  };

  // 32 eighth-note steps: cheerful, pentatonic-leaning loop
  var MELODY = [
    'E5', null, 'G5', 'A5', 'G5', null, 'E5', 'D5',
    'C5', null, 'D5', 'E5', 'G5', null, 'E5', null,
    'A5', null, 'G5', 'E5', 'D5', null, 'C5', 'D5',
    'E5', null, 'G5', 'A5', 'C6', null, 'A5', null
  ];
  var BASS = [
    'C3', null, null, null, 'G3', null, null, null,
    'A3', null, null, null, 'F3', null, null, null,
    'C3', null, null, null, 'G3', null, null, null,
    'A3', null, null, null, 'G3', null, null, null
  ];

  function scheduleMusicStep(step, time) {
    if (!ctx || !enabled) return;
    var melodyNote = MELODY[step];
    var bassNote = BASS[step];
    if (melodyNote) {
      var f = NOTE_FREQ[melodyNote];
      scheduleNote(f, time, 0.26, 0.075, 'sine');
      scheduleNote(f * 2, time, 0.12, 0.02, 'sine');
    }
    if (bassNote) {
      scheduleNote(NOTE_FREQ[bassNote], time, 0.55, 0.11, 'triangle');
    }
  }

  function scheduleNote(freq, time, dur, vol, type) {
    try {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, time);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(vol, time + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(gain);
      gain.connect(music);
      osc.start(time);
      osc.stop(time + dur + 0.05);
    } catch (err) { /* ignore */ }
  }

  function startMusic() {
    if (!ctx || !enabled || musicTimer) return;
    nextNoteTime = ctx.currentTime + 0.15;
    musicTimer = global.setInterval(function () {
      if (!ctx || !enabled) return;
      if (ctx.state === 'suspended') return;
      while (nextNoteTime < ctx.currentTime + 0.45) {
        scheduleMusicStep(musicStep, nextNoteTime);
        musicStep = (musicStep + 1) % MELODY.length;
        nextNoteTime += STEP_DUR;
      }
    }, 110);
  }

  function stopMusic() {
    if (musicTimer) {
      global.clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  /* ---------- public API ---------- */

  FB.Audio = {
    /* Must be called from a user gesture before browsers allow audio. */
    unlock: function () {
      if (!ensure()) return;
      resume();
      if (enabled) startMusic();
    },

    play: function (name, opts) {
      if (!enabled || !ctx) return;
      var fn = SOUNDS[name];
      if (fn) {
        try { fn(opts || {}); } catch (err) { /* ignore */ }
      }
    },

    isEnabled: function () { return enabled; },

    setEnabled: function (on) {
      enabled = !!on;
      if (on) {
        ensure();
        resume();
      }
      if (ctx && master) {
        try {
          master.gain.setTargetAtTime(enabled ? 1 : 0, ctx.currentTime, 0.02);
        } catch (err) {
          master.gain.value = enabled ? 1 : 0;
        }
      }
      if (enabled) startMusic();
      else stopMusic();
    },

    /* Lower the tune while paused so the pause screen feels calm. */
    duckMusic: function (duck) {
      musicDucked = !!duck;
      if (!ctx || !music) return;
      try {
        music.gain.setTargetAtTime(musicDucked ? 0.05 : 0.16, ctx.currentTime, 0.08);
      } catch (err) { /* ignore */ }
    }
  };
})(window);
