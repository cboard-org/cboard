import tts from '../tts';

// tts.js and the API client load the app store on import; keep the real one out.
jest.mock('../../../store');
jest.mock('../../../api', () => ({
  getAzureVoices: jest.fn().mockResolvedValue([])
}));
jest.mock('../../../constants', () => ({
  ...jest.requireActual('../../../constants'),
  IS_BROWSING_FROM_APPLE: true,
  IS_BROWSING_FROM_APPLE_TOUCH: true,
  IS_BROWSING_FROM_SAFARI: true
}));

describe('tts.speak with a device voice on Apple WebKit', () => {
  const speak = jest.fn();

  beforeAll(() => {
    Object.defineProperty(window.speechSynthesis, 'speak', { value: speak });
    window.SpeechSynthesisUtterance = function (text) {
      this.text = text;
    };
  });

  afterAll(() => {
    delete window.SpeechSynthesisUtterance;
  });

  beforeEach(() => {
    speak.mockClear();
    window.speechSynthesis.cancel.mockClear();
  });

  it('queues each utterance instead of cancelling the one playing', async () => {
    const voiceURI = 'Google US English';
    const onend = jest.fn();

    await tts.speak('yes', { voiceURI, onend });
    await tts.speak('no', { voiceURI, onend });

    expect(window.speechSynthesis.cancel).not.toHaveBeenCalled();
    expect(speak.mock.calls.map(([msg]) => msg.text)).toEqual(['yes', 'no']);
  });
});
