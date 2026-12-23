import * as azureSdk from 'microsoft-cognitiveservices-speech-sdk';
import tts from './tts';
import { ElevenLabsEngine } from './engine/elevenlabs';
import { ELEVEN_LABS } from './SpeechProvider.constants';

const mockState = {
  speech: { voices: [], options: {}, elevenLabsVoiceSettings: {} },
  app: { isConnected: true }
};
const mockSpeakTextAsync = jest.fn();

jest.mock('../../api', () => ({ getAzureVoices: async () => [] }));
jest.mock('../../store', () => ({
  getStore: () => ({ getState: () => mockState })
}));
jest.mock('microsoft-cognitiveservices-speech-sdk', () => ({
  ResultReason: { Canceled: 1, SynthesizingAudioCompleted: 9 },
  SpeechConfig: { fromSubscription: () => ({}) },
  SpeechSynthesizer: function () {
    this.properties = { setProperty: () => {} };
    this.speakTextAsync = (...args) => mockSpeakTextAsync.apply(this, args);
    this.close = () => {};
  }
}));

let speak;

beforeEach(() => {
  // setupTests.js gives jsdom a speechSynthesis with voices, but no speak()
  // and no SpeechSynthesisUtterance.
  speak = jest.fn();
  window.speechSynthesis.speak = speak;
  global.SpeechSynthesisUtterance = function (text) {
    this.text = text;
  };
});

describe('tts.speak with a device voice', () => {
  it('speaks the text with the chosen voice, pitch, rate and volume', async () => {
    await tts.speak('hello', {
      voiceURI: 'Google US English',
      pitch: 1.5,
      rate: 0.75,
      volume: 0.5
    });

    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak.mock.calls[0][0]).toMatchObject({
      text: 'hello',
      voice: expect.objectContaining({ voiceURI: 'Google US English' }),
      lang: 'en-US',
      pitch: 1.5,
      rate: 0.75,
      volume: 0.5
    });
  });

  it('tells the caller when the utterance ends', async () => {
    const onend = jest.fn();

    await tts.speak('hello', { voiceURI: 'Google US English', onend });
    speak.mock.calls[0][0].onend();

    expect(onend).toHaveBeenCalledTimes(1);
  });

  it('says nothing when the chosen voice is not on the device', async () => {
    const onend = jest.fn();

    await tts.speak('hello', { voiceURI: 'missing voice', onend });

    // Current behaviour, not the wanted one: onend never fires, so a sentence
    // that is waiting for it keeps waiting (audit item E-03).
    expect(speak).not.toHaveBeenCalled();
    expect(onend).not.toHaveBeenCalled();
  });
});

describe('tts.speak with an online voice that cannot be used', () => {
  const azureVoice = {
    voiceURI: 'en-US-JennyNeural',
    lang: 'en-US',
    voiceSource: 'cloud'
  };
  const elevenLabsVoice = {
    voiceURI: 'eleven',
    voice_id: 'eleven',
    lang: 'en',
    voiceSource: ELEVEN_LABS
  };
  const cancelAzure = (text, onResult) =>
    onResult({ reason: azureSdk.ResultReason.Canceled });
  const failAzure = (text, onResult, onError) => onError('no connection');

  let deviceVoices;
  let onend;
  let alertTimeout;

  const speakAs = async (voice, { text = 'hello', ...options } = {}) => {
    await tts.getPlatformVoicesAsync();
    await tts.speak(text, { voiceURI: voice.voiceURI, onend, ...options }, () =>
      setTimeout(alertTimeout, 5000)
    );
  };
  const spokenVoice = () => speak.mock.calls[0][0].voiceURI;
  const spokenTexts = () => speak.mock.calls.map(([msg]) => msg.text);
  // Azure answers one text at a time. Returns the callbacks still waiting.
  const queueInAzure = () => {
    const queue = [];
    mockSpeakTextAsync.mockImplementation((text, onResult, onError) =>
      queue.push({ onResult, onError })
    );
    return queue;
  };
  const cancelNext = (queue) =>
    queue.shift().onResult({ reason: azureSdk.ResultReason.Canceled });

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest
      .spyOn(tts, '_getPlatformVoices')
      .mockImplementation(() => deviceVoices);
    mockSpeakTextAsync.mockReset();
    onend = jest.fn();
    alertTimeout = jest.fn();
    mockState.speech.voices = [azureVoice];
    mockState.app.isConnected = true;
    deviceVoices = [
      { voiceURI: 'german', lang: 'de-DE' },
      { voiceURI: 'american', lang: 'en-US' }
    ];
  });

  afterEach(() => {
    // Texts still waiting for Azure would be spoken in the next test.
    tts.cancel();
    tts.initElevenLabsInstance();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('speaks with a device voice, without calling Azure, when offline', async () => {
    mockState.app.isConnected = false;

    await speakAs(azureVoice, { pitch: 1.5, rate: 0.75, volume: 0.5 });

    expect(mockSpeakTextAsync).not.toHaveBeenCalled();
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak.mock.calls[0][0]).toMatchObject({
      text: 'hello',
      voiceURI: 'american',
      pitch: 1.5,
      rate: 0.75,
      volume: 0.5,
      onend
    });
    expect(onend).not.toHaveBeenCalled();
  });

  it('speaks with a device voice after an offline launch, when the Azure voice is not listed', async () => {
    mockState.app.isConnected = false;
    mockState.speech.voices = [];

    await speakAs(azureVoice, { lang: 'en-US', isCloud: true });

    expect(spokenVoice()).toBe('american');
  });

  // isCloud can be left over from an Azure voice used earlier.
  it('does not send a text to Azure when the voice is not listed', async () => {
    mockState.speech.voices = [];

    await speakAs(
      { voiceURI: 'removed device voice' },
      { lang: 'en-US', isCloud: true }
    );

    expect(mockSpeakTextAsync).not.toHaveBeenCalled();
    expect(spokenVoice()).toBe('american');
  });

  it.each([
    ['cancels the request', cancelAzure],
    ['reports an error', failAzure]
  ])('speaks with a device voice when Azure %s', async (_, azureFailure) => {
    mockSpeakTextAsync.mockImplementation(azureFailure);

    await speakAs(azureVoice);
    jest.advanceTimersByTime(5000);

    expect(speak).toHaveBeenCalledTimes(1);
    expect(spokenVoice()).toBe('american');
    expect(onend).not.toHaveBeenCalled();
    expect(alertTimeout).not.toHaveBeenCalled();
  });

  // After a failure the SDK can stop answering the texts queued behind the
  // failed one, and every later one.
  it('speaks every queued text and uses a new synthesizer after one fails', async () => {
    const queue = queueInAzure();

    await speakAs(azureVoice, { text: 'one' });
    await speakAs(azureVoice, { text: 'two' });
    await speakAs(azureVoice, { text: 'three' });
    cancelNext(queue);
    await speakAs(azureVoice, { text: 'four' });

    expect(spokenTexts()).toEqual(['one', 'two', 'three']);
    const [one, two, three, four] = mockSpeakTextAsync.mock.instances;
    expect(two).toBe(one);
    expect(three).toBe(one);
    expect(four).not.toBe(one);
  });

  it('speaks every text queued in Azure when its synthesizer is replaced', async () => {
    const queue = queueInAzure();

    await speakAs(azureVoice, { text: 'one' });
    await speakAs(azureVoice, { text: 'two' });
    queue[0].onError('disposed');

    expect(spokenTexts()).toEqual(['one', 'two']);
  });

  it('keeps waiting for Azure when a replaced synthesizer reports another error', async () => {
    const queue = queueInAzure();

    await speakAs(azureVoice, { text: 'one' });
    await speakAs(azureVoice, { text: 'two' });
    queue[0].onError('disposed');
    await speakAs(azureVoice, { text: 'three' });
    queue[1].onError('disposed');

    expect(spokenTexts()).toEqual(['one', 'two']);
  });

  it('speaks the texts waiting in Azure first, and only once, after going offline', async () => {
    const queue = queueInAzure();

    await speakAs(azureVoice, { text: 'one' });
    await speakAs(azureVoice, { text: 'two' });
    mockState.app.isConnected = false;
    await speakAs(azureVoice, { text: 'three' });
    while (queue.length) cancelNext(queue);
    jest.advanceTimersByTime(5000);

    expect(spokenTexts()).toEqual(['one', 'two', 'three']);
    expect(alertTimeout).not.toHaveBeenCalled();
  });

  it('reports an error instead of speaking a text that failed after the alert', async () => {
    const queue = queueInAzure();

    await speakAs(azureVoice, { text: 'old' });
    jest.advanceTimersByTime(4000);
    await speakAs(azureVoice, { text: 'recent' });
    jest.advanceTimersByTime(1000);
    expect(alertTimeout).toHaveBeenCalledTimes(1);
    while (queue.length) cancelNext(queue);

    expect(spokenTexts()).toEqual(['recent']);
    expect(onend).toHaveBeenCalledTimes(1);
    expect(onend).toHaveBeenCalledWith({ error: true });
  });

  it('does not speak, report or alert about a text that was cancelled while waiting in Azure', async () => {
    const queue = queueInAzure();

    await speakAs(azureVoice);
    tts.cancel();
    jest.advanceTimersByTime(5000);
    expect(alertTimeout).not.toHaveBeenCalled();
    cancelNext(queue);

    expect(speak).not.toHaveBeenCalled();
    expect(onend).not.toHaveBeenCalled();
  });

  it('forgets the alert of a text once it is done', async () => {
    mockSpeakTextAsync.mockImplementation(cancelAzure);
    await speakAs(azureVoice);
    const clearTimeoutSpy = jest.spyOn(global, 'clearTimeout');

    tts.cancel();

    expect(clearTimeoutSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['fails', undefined, true],
    ['fails with a reason', { error: 'synthesis-failed' }, true],
    ['is cancelled', { error: 'canceled' }, false],
    ['is interrupted', { error: 'interrupted' }, false]
  ])(
    'reports an error only for a failure when the device voice %s',
    async (_, event, isReported) => {
      mockState.app.isConnected = false;

      await speakAs(azureVoice);
      speak.mock.calls[0][0].onerror(event);

      expect(onend.mock.calls).toEqual(isReported ? [[{ error: true }]] : []);
    }
  );

  const loadNoDeviceVoices = async () => {
    deviceVoices = [];
    window.speechSynthesis.addEventListener = jest.fn();
    window.speechSynthesis.removeEventListener = jest.fn();
    const loadingVoices = tts.getPlatformVoicesAsync();
    jest.advanceTimersByTime(7000);
    await loadingVoices;
  };

  it.each([
    ['fallback', azureVoice.voiceURI],
    ['device', 'american']
  ])(
    'does not speak with a %s voice after a cancel while the voices load',
    async (_, voiceURI) => {
      mockState.app.isConnected = false;
      const loadedVoices = deviceVoices;
      await loadNoDeviceVoices();
      deviceVoices = loadedVoices;

      const cancelled = tts.speak('cancelled', { voiceURI, onend });
      tts.cancel();
      const next = tts.speak('next', { voiceURI, onend });
      await Promise.all([cancelled, next]);

      expect(spokenTexts()).toEqual(['next']);
      expect(onend).not.toHaveBeenCalled();
    }
  );

  it('reports an error right away on a device without voices', async () => {
    mockState.app.isConnected = false;
    await loadNoDeviceVoices();

    await tts.speak('hello', { voiceURI: azureVoice.voiceURI, onend });

    expect(onend).toHaveBeenCalledWith({ error: true });
  });

  it('prefers a device voice of the same region', async () => {
    mockState.app.isConnected = false;
    deviceVoices = [
      { voiceURI: 'british', lang: 'en-GB' },
      { voiceURI: 'american', lang: 'en_US' }
    ];

    await speakAs(azureVoice);

    expect(spokenVoice()).toBe('american');
  });

  it('prefers a voice that works offline', async () => {
    mockState.app.isConnected = false;
    deviceVoices = [
      { voiceURI: 'network', lang: 'en-US', localService: false },
      { voiceURI: 'on-device', lang: 'en-GB', localService: true }
    ];

    await speakAs(azureVoice);

    expect(spokenVoice()).toBe('on-device');
  });

  it('uses a voice that needs a connection only when online', async () => {
    deviceVoices = [
      { voiceURI: 'network', lang: 'en-US', localService: false }
    ];
    mockSpeakTextAsync.mockImplementation(cancelAzure);

    await speakAs(azureVoice);
    expect(spokenVoice()).toBe('network');

    mockState.app.isConnected = false;
    await speakAs(azureVoice);
    expect(speak).toHaveBeenCalledTimes(1);
    expect(onend).toHaveBeenCalledWith({ error: true });
  });

  it('finds a device voice listed with three-letter codes', async () => {
    mockState.app.isConnected = false;
    deviceVoices = [{ voiceURI: 'british', lang: 'eng_GBR' }];

    await speakAs(azureVoice);

    expect(spokenVoice()).toBe('british');
  });

  // Filipino is "fil", so its first two letters are the code for Finnish.
  it.each([
    ['en-US', 'de-DE'],
    ['fi-FI', 'fil-PH'],
    ['fil-PH', 'fi-FI']
  ])('does not speak %s with a %s voice', async (lang, deviceLang) => {
    mockState.app.isConnected = false;
    mockState.speech.voices = [{ ...azureVoice, lang }];
    deviceVoices = [{ voiceURI: 'other', lang: deviceLang }];

    await speakAs(azureVoice);

    expect(speak).not.toHaveBeenCalled();
    expect(onend).toHaveBeenCalledWith({ error: true });
  });

  it('starts speech during the first tap on iOS, so a later fallback is heard', async () => {
    jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    jest.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue();
    let iosTts;
    jest.isolateModules(() => {
      jest.doMock('../../constants', () => ({
        ...jest.requireActual('../../constants'),
        IS_BROWSING_FROM_APPLE: true,
        IS_BROWSING_FROM_APPLE_TOUCH: true
      }));
      iosTts = require('./tts').default;
      jest.dontMock('../../constants');
    });
    await iosTts.getPlatformVoicesAsync();
    const queue = queueInAzure();
    const tap = (text) => iosTts.speak(text, azureVoice, () => {});

    // Not awaited: iOS only accepts speech that starts within the tap.
    tap('one');
    expect(spokenTexts()).toEqual(['']);

    tap('two');
    cancelNext(queue);
    cancelNext(queue);
    expect(spokenTexts()).toEqual(['', 'one', 'two']);
  });

  it('does not alert about a text that was cancelled while waiting for ElevenLabs', () => {
    jest
      .spyOn(ElevenLabsEngine.prototype, 'synthesizeSpeechElevenLabs')
      .mockReturnValue(new Promise(() => {}));
    tts.initElevenLabsInstance(`sk_${'0'.repeat(48)}`);
    mockState.speech.voices = [elevenLabsVoice];

    tts.speak('hello', { voiceURI: elevenLabsVoice.voiceURI, onend }, () =>
      setTimeout(alertTimeout, 5000)
    );
    tts.cancel();
    jest.advanceTimersByTime(5000);

    expect(alertTimeout).not.toHaveBeenCalled();
  });

  it('speaks with a device voice when ElevenLabs fails', async () => {
    mockState.speech.voices = [elevenLabsVoice];

    // No API key is set, so synthesis throws right away.
    await speakAs(elevenLabsVoice);

    expect(spokenVoice()).toBe('american');
    expect(onend).not.toHaveBeenCalled();
  });
});
