const deviceVoice = {
  voiceURI: 'device',
  name: 'Device voice',
  lang: 'en-US'
};
const mockCloudVoice = {
  voiceURI: 'cloud-voice',
  voice_id: 'cloud-voice',
  voiceSource: require('../SpeechProvider.constants').ELEVEN_LABS,
  lang: 'en-US'
};

jest.mock('../../../store', () => ({
  getStore: () => ({
    getState: () => ({
      speech: {
        voices: [mockCloudVoice],
        options: {},
        elevenLabsVoiceSettings: {}
      }
    })
  })
}));
jest.mock('../../../api', () => ({
  getAzureVoices: async () => []
}));

it('falls back to the device voice after the ElevenLabs response stalls', async () => {
  jest.useFakeTimers();
  const speechSynthesis = window.speechSynthesis;
  const SpeechSynthesisUtterance = window.SpeechSynthesisUtterance;
  const fetch = global.fetch;
  const speak = jest.fn();
  window.speechSynthesis = { getVoices: () => [deviceVoice], speak };
  window.SpeechSynthesisUtterance = jest.fn();
  global.fetch = jest.fn(
    (_url, { signal }) =>
      new Promise((_, reject) => {
        signal.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError'))
        );
      })
  );
  try {
    const tts = require('../tts').default;
    tts.initElevenLabsInstance('sk_' + 'a'.repeat(48));
    await tts.getPlatformVoicesAsync();
    const onend = jest.fn();
    const pending = tts.speak(
      'Hello',
      { voiceURI: mockCloudVoice.voiceURI, onend },
      () => setTimeout(jest.fn(), 60_000)
    );
    expect(global.fetch).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(9_999);
    expect(speak).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    await pending;

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][1].signal.aborted).toBe(true);
    expect(speak).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Hello', voice: deviceVoice, onend })
    );
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    window.speechSynthesis = speechSynthesis;
    window.SpeechSynthesisUtterance = SpeechSynthesisUtterance;
    global.fetch = fetch;
    jest.useRealTimers();
  }
});
