import { setImmediate } from 'timers';

const mockGetAzureVoices = rs.fn();
const mockAzure = {
  properties: { setProperty: rs.fn() },
  speakTextAsync: rs.fn(),
  speakSsmlAsync: rs.fn()
};
let mockSpeech;
let mockPlatform;

rs.mock('../../api', () => ({ getAzureVoices: mockGetAzureVoices }));
rs.mock('../../store', () => ({
  getStore: () => ({
    getState: () => ({ speech: mockSpeech, app: { isConnected: true } })
  })
}));
rs.mock('../../cordova-util', () => ({
  ...rs.requireActual('../../cordova-util'),
  isAndroid: () => mockPlatform === 'Android'
}));
rs.mock('../../constants', () => ({
  ...rs.requireActual('../../constants'),
  IS_BROWSING_FROM_APPLE: ['Safari', 'iOS'].includes(mockPlatform),
  IS_BROWSING_FROM_SAFARI: mockPlatform === 'Safari',
  IS_BROWSING_FROM_APPLE_TOUCH: mockPlatform === 'iOS'
}));
rs.mock('microsoft-cognitiveservices-speech-sdk', () => ({
  ResultReason: { SynthesizingAudioCompleted: 'done' },
  SpeechConfig: { fromSubscription: () => ({}) },
  SpeechSynthesizer: function () {
    return mockAzure;
  }
}));

const apiKey = `sk_${'0'.repeat(48)}`;
const english = { voiceURI: 'en', name: 'English', lang: 'en-US' };
const azure = { voiceURI: 'jenny', lang: 'en-US', voiceSource: 'cloud' };
const eleven = {
  voiceURI: 'mine',
  voice_id: 'mine',
  voiceSource: 'elevenlabs',
  lang: 'en-US'
};
let synth;
let audio;

// tts captures the browser APIs and creates the shared audio queue on import.
function load(platform) {
  mockPlatform = platform;
  rs.resetModules();
  return require('./tts').default;
}

const speak = (tts, text, { voiceURI }, options) =>
  tts.speak(text, { voiceURI, onend: rs.fn(), ...options }, () => {});

beforeEach(() => {
  rs.useFakeTimers();
  for (const level of ['log', 'warn', 'error']) {
    rs.spyOn(console, level).mockImplementation(() => {});
  }
  mockGetAzureVoices.mockResolvedValue([]);
  mockSpeech = {
    voices: [azure, eleven],
    options: {},
    elevenLabsVoiceSettings: {}
  };
  synth = {
    getVoices: () => [english],
    onvoiceschanged: null,
    addEventListener: rs.fn(),
    removeEventListener: rs.fn(),
    speak: rs.fn(),
    cancel: rs.fn()
  };
  window.speechSynthesis = synth;
  global.SpeechSynthesisUtterance = rs.fn();
  global.fetch = rs.fn().mockResolvedValue({
    ok: true,
    blob: async () => new Blob(['audio'])
  });
  audio = {
    paused: true,
    play: rs.fn(async () => {
      audio.paused = false;
    }),
    pause: rs.fn(() => {
      audio.paused = true;
    })
  };
  global.Audio = rs.fn(() => audio);
  // Use distinct payload sizes to identify the audio behind each URL.
  URL.createObjectURL = (blob) => `blob:${blob.size}`;
  URL.revokeObjectURL = rs.fn();
});

afterEach(() => {
  rs.restoreAllMocks();
  rs.useRealTimers();
});

describe('device voices', () => {
  it.each([
    ['Safari', ['cancel', 'hello']],
    ['iOS', ['cancel', 'hello']],
    ['Android', ['hello']]
  ])(
    'speaks during the tap on %s, cancelling first only on Apple',
    async (platform, expected) => {
      const tts = load(platform);
      await tts.getVoices();
      const calls = [];
      synth.cancel.mockImplementation(() => calls.push('cancel'));
      synth.speak.mockImplementation((msg) => calls.push(msg.text));

      // Deliberately synchronous. iOS ignores speech that starts after the tap.
      speak(tts, 'hello', english);
      expect(calls).toEqual(expected);
      expect(synth.speak.mock.calls[0][0]).toMatchObject(english);
    }
  );

  it('reads the Cordova voice list', async () => {
    synth.getVoices = () => ({ _list: [english] });

    expect(await load().getVoices()).toEqual([english]);
  });

  it('looks up speechSynthesis again after getVoices throws', async () => {
    window.speechSynthesis = {
      getVoices() {
        throw new Error('not ready');
      }
    };
    const tts = load();
    window.speechSynthesis = synth;

    expect(await tts.getVoices()).toEqual([]);
    expect(await tts.getVoices()).toEqual([english]);
  });

  it('waits for late voices and removes the listener once they arrive', async () => {
    synth.getVoices = () => [];
    const tts = load();
    const loading = tts.getVoices();
    const [event, onChange] = synth.addEventListener.mock.calls[0];
    expect(event).toBe('voiceschanged');
    synth.getVoices = () => [english];
    onChange();

    expect(await loading).toEqual([english]);
    expect(synth.removeEventListener).toHaveBeenCalledWith(event, onChange);
    speak(tts, 'hello', english);
    expect(synth.speak).toHaveBeenCalledTimes(1);
  });

  it('stops waiting after 7 seconds if voices never arrive', async () => {
    synth.getVoices = () => [];
    const loading = load().getVoices();
    rs.advanceTimersByTime(6999);
    expect(synth.removeEventListener).not.toHaveBeenCalled();
    rs.advanceTimersByTime(1);

    expect(await loading).toEqual([]);
    expect(synth.removeEventListener).toHaveBeenCalledTimes(1);
  });
});

describe('voice list', () => {
  let tts;
  beforeEach(() => {
    tts = load();
    tts.initElevenLabsInstance(apiKey);
    fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ voices: [{ voice_id: 'mine', name: 'Mine' }] })
    });
  });

  it('lists device voices, then ElevenLabs, then Azure', async () => {
    const jenny = { ShortName: 'jenny' };
    mockGetAzureVoices.mockResolvedValue([jenny]);

    expect(await tts.getVoices()).toMatchObject([english, eleven, jenny]);
  });

  it('keeps device and ElevenLabs voices when the Azure list fails', async () => {
    mockGetAzureVoices.mockRejectedValue(new Error('offline'));
    expect(await tts.getVoices()).toMatchObject([english, eleven]);
  });
});

describe('online audio', () => {
  function speakAzure(tts, text, size, options) {
    mockAzure.speakTextAsync.mockImplementationOnce((_, onResult) => {
      onResult({ reason: 'done', audioData: new ArrayBuffer(size) });
    });
    return speak(tts, text, azure, options);
  }

  function finishPlaying() {
    audio.paused = true;
    audio.onended();
  }

  it('plays Azure and ElevenLabs in sequence, ending each text and releasing its URL', async () => {
    const tts = load();
    tts.initElevenLabsInstance(apiKey);
    const ended = [];
    await speakAzure(tts, 'one', 3, { onend: () => ended.push('one') });
    await speak(tts, 'two', eleven, { onend: () => ended.push('two') });
    expect(mockAzure.properties.setProperty).toHaveBeenCalledWith(
      'SpeechServiceConnection_SynthVoice',
      azure.voiceURI
    );
    expect(mockAzure.speakTextAsync.mock.calls[0][0]).toBe('one');
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.src).toBe('blob:3');
    expect(ended).toEqual([]);

    finishPlaying();
    expect(ended).toEqual(['one']);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:3');
    expect(audio.play).toHaveBeenCalledTimes(2);
    expect(audio.src).toBe('blob:5');

    finishPlaying();
    expect(ended).toEqual(['one', 'two']);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:5');
  });

  it('speaks Azure with SSML only when pitch, rate, style or role change', async () => {
    mockSpeech.voices = [{ ...azure, styleList: ['cheerful'] }];
    mockAzure.speakSsmlAsync.mockImplementation((_, onResult) => {
      onResult({ reason: 'done', audioData: new ArrayBuffer(3) });
    });
    const tts = load();

    await speak(tts, 'a < b', azure, {
      pitch: 1.2,
      rate: 1.5,
      azureStyle: 'cheerful',
      azureStyleDegree: 1.5
    });

    expect(mockAzure.speakTextAsync).not.toHaveBeenCalled();
    expect(mockAzure.speakSsmlAsync.mock.calls[0][0]).toBe(
      '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" ' +
        'xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="en-US">' +
        '<voice name="jenny"><mstts:express-as style="cheerful" styledegree="1.5">' +
        '<prosody pitch="+20%" rate="1.5">a &lt; b</prosody>' +
        '</mstts:express-as></voice></speak>'
    );
  });

  it('cancels device speech, pauses playback and drops queued audio', async () => {
    const tts = load();
    await speakAzure(tts, 'one', 3);
    await speakAzure(tts, 'two', 5);
    expect(audio.play).toHaveBeenCalledTimes(1);

    tts.cancel();
    expect(audio.paused).toBe(true);
    expect(synth.cancel).toHaveBeenCalledTimes(1);

    await speakAzure(tts, 'three', 7);
    expect(audio.src).toBe('blob:7');
    expect(audio.paused).toBe(false);
  });

  it.each([
    ['Azure', azure],
    ['ElevenLabs', eleven]
  ])('unlocks %s audio only on the first Apple tap', (_, voice) => {
    // Neither service has returned any audio during these taps.
    fetch.mockReturnValue(new Promise(() => {}));
    const tts = load('iOS');
    tts.initElevenLabsInstance(apiKey);

    speak(tts, 'one', voice);
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.paused).toBe(true);
    speak(tts, 'two', voice);
    expect(audio.play).toHaveBeenCalledTimes(1);
  });
});

describe('ElevenLabs', () => {
  it('prefers voice settings, then general settings, then defaults', async () => {
    mockSpeech.elevenLabsApiKey = apiKey;
    mockSpeech.elevenLabsVoiceSettings.mine = { stability: 0 };
    mockSpeech.options = { elevenLabsStability: 0.8, elevenLabsStyle: 0.2 };
    const tts = load();
    tts.initElevenLabsInstance();

    await speak(tts, 'hello', eleven, { rate: 1.1 });

    const [, request] = fetch.mock.calls[0];
    expect(JSON.parse(request.body)).toMatchObject({
      text: 'hello',
      voice_settings: {
        stability: 0,
        similarity_boost: 0.75,
        style: 0.2,
        speed: 1.1
      }
    });
  });

  it.each([
    [503, [0, 600, 1800]],
    [401, [0]]
  ])(
    'falls back to device speech after HTTP %i with requests at %j ms',
    async (status, expected) => {
      const tts = load();
      await tts.getVoices();
      tts.initElevenLabsInstance(apiKey);
      const start = Date.now();
      const attempts = [];
      fetch.mockImplementation(async () => {
        attempts.push(Date.now() - start);
        return { ok: false, status, text: async () => '' };
      });
      const speaking = speak(tts, 'hello', eleven);

      for (const delay of [600, 1200]) {
        // Let the fetch and response promises settle before moving the clock.
        await new Promise(setImmediate);
        rs.advanceTimersByTime(delay);
      }
      await speaking;
      expect(attempts).toEqual(expected);
      expect(synth.speak).toHaveBeenCalledWith(
        expect.objectContaining({ text: 'hello', voice: english })
      );
    }
  );

  it('stays off without a valid key', async () => {
    const tts = load();
    tts.initElevenLabsInstance('invalid');

    await expect(tts.testElevenLabsConnection()).resolves.toEqual({
      isValid: false,
      error: 'NOT_INITIALIZED'
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('Android speech engines', () => {
  it('lists engines only on Android', () => {
    synth.getEngines = () => ({ _list: [{ name: 'google' }] });
    expect(load('Android').getTtsEngines()).toEqual([{ name: 'google' }]);
    expect(load().getTtsEngines()).toEqual([]);
  });

  it('switches to the requested engine and returns its voices', async () => {
    synth.setEngine = rs.fn();
    const switching = load('Android').setTtsEngine('google');

    const [engine, onVoices] = synth.setEngine.mock.calls[0];
    expect(engine).toBe('google');
    rs.advanceTimersByTime(6999);
    onVoices([english]);
    expect(await switching).toEqual([english]);
  });

  it('rejects an engine without voices', async () => {
    synth.setEngine = (name, callback) => callback([]);
    await expect(load('Android').setTtsEngine('google')).rejects.toThrow();
  });

  it('gives up after 7 seconds without a reply', async () => {
    synth.setEngine = rs.fn();
    const switching = load('Android').setTtsEngine('google');
    rs.advanceTimersByTime(7000);

    await expect(switching).rejects.toThrow(/timeout/);
  });
});
