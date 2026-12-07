import { OutputContainer } from './Output.container';

jest.mock('../../../store');
jest.mock('./SymbolOutput', () => () => null);

// Minimal HTMLAudioElement stand-in. Each instance records the order in which
// sources start and finish, and behaves according to the mode set for its src.
const audioModes = {};
let events = [];

class FakeAudio {
  play() {
    const src = this.src;
    events.push(`play ${src}`);
    const mode = audioModes[src];

    if (mode === 'reject') {
      return Promise.reject(new Error(`Cannot play ${src}`));
    }

    if (mode === 'error') {
      setTimeout(() => this.onerror && this.onerror(new Event('error')));
      return Promise.resolve();
    }

    setTimeout(() => {
      events.push(`ended ${src}`);
      this.onended && this.onended();
    });
    return Promise.resolve();
  }
}

const createContainer = (output) => {
  const speak = jest.fn((text, onend) => {
    events.push(`speak ${text}`);
    onend();
  });
  const container = new OutputContainer({
    output,
    intl: { messages: {} },
    clickOutput: jest.fn(),
    cancelSpeech: jest.fn(),
    speak
  });
  container.state = { translatedOutput: output };
  return container;
};

// Resolves to 'done' if play() settles, or 'timeout' if it is still pending.
const playOutput = (container) =>
  Promise.race([
    container.play().then(() => 'done'),
    new Promise((resolve) => setTimeout(() => resolve('timeout'), 200))
  ]);

describe('OutputContainer.play', () => {
  const originalAudio = window.Audio;

  beforeEach(() => {
    events = [];
    Object.keys(audioModes).forEach((src) => delete audioModes[src]);
    window.Audio = FakeAudio;
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    window.Audio = originalAudio;
    console.error.mockRestore();
  });

  it('plays a tile sound before speaking the following labels', async () => {
    const container = createContainer([
      { label: 'dog', sound: 'dog.webm' },
      { label: 'want' },
      { label: 'eat' }
    ]);

    expect(await playOutput(container)).toBe('done');
    expect(events).toEqual([
      'play dog.webm',
      'ended dog.webm',
      'speak    want eat'
    ]);
  });

  it('keeps speaking when a tile sound cannot be played', async () => {
    audioModes['dog.ogg'] = 'reject';
    const container = createContainer([
      { label: 'dog', sound: 'dog.ogg' },
      { label: 'want' },
      { label: 'eat' }
    ]);

    expect(await playOutput(container)).toBe('done');
    expect(events).toEqual(['play dog.ogg', 'speak    want eat']);
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(console.error.mock.calls[0][0].message).toBe('Cannot play dog.ogg');
  });

  it('keeps speaking when a tile sound fails while loading', async () => {
    audioModes['dog.webm'] = 'error';
    const container = createContainer([
      { label: 'dog', sound: 'dog.webm' },
      { label: 'want' }
    ]);

    expect(await playOutput(container)).toBe('done');
    expect(events).toEqual(['play dog.webm', 'speak   want']);
  });

  it('plays the next sound in a row when one of them fails', async () => {
    audioModes['dog.ogg'] = 'reject';
    const container = createContainer([
      { label: 'dog', sound: 'dog.ogg' },
      { label: 'cat', sound: 'cat.webm' },
      { label: 'run' }
    ]);

    expect(await playOutput(container)).toBe('done');
    expect(events).toEqual([
      'play dog.ogg',
      'play cat.webm',
      'ended cat.webm',
      'speak   run'
    ]);
  });
});
