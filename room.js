'use strict';

{
  const room = document.getElementById('room');
  const message = document.getElementById('room-message');
  const light = document.getElementById('lamp-toggle');
  const bell = document.getElementById('service-bell');
  const tap = document.getElementById('beer-tap');
  const tapLabel = tap.firstElementChild;
  const radio = document.getElementById('radio');
  const sign = document.getElementById('pub-sign');
  const coaster = document.getElementById('coaster');
  const cat = document.getElementById('pub-cat');
  const clues = document.getElementById('toggle-labels');
  const fullscreen = document.getElementById('toggle-fullscreen');

  const say = (text) => { message.textContent = text; };
  for (const button of [light, bell, tap, radio, sign, coaster, clues]) button.hidden = false;

  light.addEventListener('click', () => {
    const dim = room.toggleAttribute('data-dark');
    light.setAttribute('aria-pressed', String(!dim));
    ambience?.setLamp(!dim);
    say(dim ? 'The dark comes closer.' : 'The dark keeps its distance.');
  });

  let audio;
  function roomAudio() {
    if (!window.AudioContext) return null;
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume().catch(() => {});
    return audio;
  }

  let ambience;
  let airBuffer;
  function startAmbience(context, lit) {
    if (!airBuffer) {
      airBuffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
      const samples = airBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const noise = context.createBufferSource();
    noise.buffer = airBuffer;
    noise.loop = true;

    const wind = context.createBiquadFilter();
    wind.type = 'bandpass';
    wind.frequency.value = 180;
    wind.Q.value = .68;
    const windCut = context.createBiquadFilter();
    windCut.type = 'lowpass';
    windCut.frequency.value = 410;
    windCut.Q.value = .5;
    const windLevel = context.createGain();
    windLevel.gain.value = .14;

    const sway = context.createOscillator();
    sway.frequency.value = .078;
    const depth = context.createGain();
    depth.gain.value = .034;
    sway.connect(depth).connect(windLevel.gain);

    const hiss = context.createBiquadFilter();
    hiss.type = 'bandpass';
    hiss.frequency.value = 1140;
    hiss.Q.value = 1.05;
    const lampLevel = context.createGain();
    const hissVolume = .033;
    lampLevel.gain.value = lit ? hissVolume : 0;

    const master = context.createGain();
    const now = context.currentTime;
    master.gain.setValueAtTime(0, now);
    master.gain.setTargetAtTime(1, now, .21);
    noise.connect(wind).connect(windCut).connect(windLevel).connect(master);
    noise.connect(hiss).connect(lampLevel).connect(master);
    master.connect(context.destination);
    noise.start(now);
    sway.start(now);
    noise.onended = () => { master.disconnect(); depth.disconnect(); };

    return {
      setLamp(on) {
        lampLevel.gain.setTargetAtTime(on ? hissVolume : 0, context.currentTime, .15);
      },
      stop() {
        const time = context.currentTime;
        master.gain.setTargetAtTime(0, time, .07);
        noise.stop(time + .32);
        sway.stop(time + .32);
      },
    };
  }

  const ambienceToggle = document.getElementById('toggle-ambience');
  let ambienceEnabled = false;
  function syncAmbience() {
    if (!ambienceEnabled || document.hidden) {
      ambience?.stop();
      ambience = null;
    } else if (!ambience) {
      ambience = startAmbience(roomAudio(), !room.hasAttribute('data-dark'));
    }
  }

  if (window.AudioContext) {
    ambienceToggle.hidden = false;
    ambienceToggle.addEventListener('click', () => {
      ambienceEnabled = !ambienceEnabled;
      ambienceToggle.setAttribute('aria-pressed', String(ambienceEnabled));
      ambienceToggle.firstElementChild.textContent = ambienceEnabled ? 'on' : 'off';
      syncAmbience();
    });
    document.addEventListener('visibilitychange', syncAmbience);
  }

  const bellPartials = [[1261, .07, .6], [2099, .025, .22]];
  function chime() {
    const context = roomAudio();
    if (!context) return;
    const now = context.currentTime;
    for (const [pitch, gain, decay] of bellPartials) {
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.frequency.value = pitch;
      volume.gain.setValueAtTime(.001, now);
      volume.gain.exponentialRampToValueAtTime(gain, now + .004);
      volume.gain.exponentialRampToValueAtTime(.001, now + decay);
      tone.connect(volume).connect(context.destination);
      tone.start(now);
      tone.stop(now + decay + .01);
      tone.onended = () => volume.disconnect();
    }
  }

  let strikes = 0;
  let ringTimer;
  const bellReplies = [
    'No bartender. This is a serve-yourself establishment.',
    'Still nobody. Try once more?',
    'You’ve summoned the regular. Check under the bar.',
    'The cat does not take requests.',
  ];
  bell.addEventListener('click', () => {
    if (++strikes === 3) {
      room.setAttribute('data-visitor', '');
      cat.hidden = false;
    }
    say(bellReplies[Math.min(strikes, bellReplies.length) - 1]);
    room.dataset.ring = performance.now();
    clearTimeout(ringTimer);
    ringTimer = setTimeout(() => room.removeAttribute('data-ring'), 440);
    chime();
  });

  let petTimer;
  cat.addEventListener('click', () => {
    room.setAttribute('data-pet', '');
    clearTimeout(petTimer);
    petTimer = setTimeout(() => room.removeAttribute('data-pet'), 700);
    say('A slow blink. You’ve been accepted.');
  });

  let tuner;
  function playStatic(channel) {
    const context = roomAudio();
    if (!context) return;
    if (!tuner) {
      tuner = context.createBuffer(1, Math.ceil(context.sampleRate * .23), context.sampleRate);
      const samples = tuner.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const noise = context.createBufferSource();
    noise.buffer = tuner;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 500 + channel * 320;
    const volume = context.createGain();
    const now = context.currentTime;
    volume.gain.setValueAtTime(0, now);
    volume.gain.linearRampToValueAtTime(.13, now + .025);
    volume.gain.linearRampToValueAtTime(0, now + .21);
    noise.connect(filter).connect(volume).connect(context.destination);
    noise.onended = () => { filter.disconnect(); volume.disconnect(); };
    noise.start();
  }

  let channel = 0;
  const stations = [
    'Off air.',
    'A weather report: nothing, continuing overnight.',
    'Through the static: four, zero, four.',
    'An empty frequency. Someone left it on.',
  ];
  radio.addEventListener('click', () => {
    channel = (channel + 1) % stations.length;
    if (channel) {
      room.dataset.radio = channel;
      playStatic(channel);
    } else {
      room.removeAttribute('data-radio');
    }
    say(stations[channel]);
  });

  sign.addEventListener('click', () => {
    const shut = room.toggleAttribute('data-shut');
    sign.setAttribute('aria-label', shut ? 'Sign: flip to open' : 'Sign: flip to closed');
    say(shut ? 'Closed. You can stay anyway.' : 'Open late. Very late.');
  });

  coaster.addEventListener('click', () => {
    const flipped = room.toggleAttribute('data-flipped');
    say(flipped ? 'A tiny face drawn on the back.' : 'A ring left by someone’s pint.');
  });

  const fillTime = 3900;
  let startedAt;
  let pourFrame;

  function drawPint(fraction) {
    const height = String(Math.floor(Math.min(1, Math.max(0, fraction)) * 21));
    if (room.dataset.pint !== height) room.dataset.pint = height;
  }

  function stopPour(fraction) {
    const overflow = fraction >= 1;
    room.dataset.pour = overflow ? 'overflow' : 'served';
    tapLabel.textContent = 'Tap';
    tap.setAttribute('aria-label', 'Tap: pour another pint');
    if (overflow) say('That one’s for the drip tray. Tap to try again.');
    else if (fraction < .55) say('A tasting measure. Tap to try again.');
    else if (fraction >= .76 && fraction <= .93) say('A proper pint. Nicely done.');
    else say('Good enough for this pub.');
  }

  function pour(now) {
    const fraction = (now - startedAt) / fillTime;
    drawPint(fraction);
    if (fraction >= 1) stopPour(fraction);
    else pourFrame = requestAnimationFrame(pour);
  }

  tap.addEventListener('click', () => {
    if (room.dataset.pour === 'running') {
      cancelAnimationFrame(pourFrame);
      const fraction = (performance.now() - startedAt) / fillTime;
      drawPint(fraction);
      stopPour(fraction);
      return;
    }
    room.dataset.pour = 'running';
    tapLabel.textContent = 'Stop';
    tap.setAttribute('aria-label', 'Tap: stop pouring');
    say('Tap again to stop before the pint overflows.');
    drawPint(0);
    startedAt = performance.now();
    pourFrame = requestAnimationFrame(pour);
  });

  clues.addEventListener('click', () => {
    const shown = room.toggleAttribute('data-clues');
    clues.setAttribute('aria-pressed', String(shown));
    clues.firstElementChild.textContent = shown ? 'on' : 'off';
  });

  if (document.fullscreenEnabled) {
    fullscreen.hidden = false;
    fullscreen.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        say('Full screen isn’t available here.');
      }
    });
    document.addEventListener('fullscreenchange', () => {
      const label = document.fullscreenElement ? 'Exit full screen' : 'Enter full screen';
      fullscreen.setAttribute('aria-label', label);
      fullscreen.title = label;
    });
  }
}
