import tts from './tts';

jest.mock('../../api', () => ({ getAzureVoices: async () => [] }));
jest.mock('../../store', () => ({
  getStore: () => ({
    getState: () => ({ speech: { voices: [] }, app: { isConnected: true } })
  })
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
