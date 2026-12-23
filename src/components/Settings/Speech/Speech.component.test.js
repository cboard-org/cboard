import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';

import Speech from './Speech.component';
import { SpeechContainer } from './Speech.container';
import messages from './Speech.messages';

// A Redux container; it is not what this screen's tests are about.
jest.mock(
  '../../PremiumFeature',
  () =>
    ({ children }) =>
      children
);

jest.mock('../../../providers/SpeechProvider/tts', () => ({
  initElevenLabsInstance: jest.fn(),
  testElevenLabsConnection: jest.fn()
}));

const SpeechContainerWithIntl = injectIntl(SpeechContainer);
const SpeechWithIntl = injectIntl(Speech);

const LOCAL_VOICE = {
  name: 'Samantha',
  voiceURI: 'com.apple.samantha',
  lang: 'en-US'
};
const CLOUD_VOICE = {
  name: 'Azure Jenny',
  voiceURI: 'azure-jenny',
  lang: 'en-US',
  voiceSource: 'cloud'
};
const ELEVEN_LABS_VOICE = {
  name: 'Rachel',
  voiceURI: 'elevenlabs-rachel',
  lang: 'en-US',
  voiceSource: 'elevenlabs'
};

function renderSpeech(props = {}, translations) {
  const callbacks = {
    handleChangePitch: jest.fn(),
    handleChangeRate: jest.fn(),
    handleChangeElevenLabsStability: jest.fn(),
    handleChangeElevenLabsSimilarity: jest.fn(),
    handleChangeElevenLabsStyle: jest.fn(),
    handleResetElevenLabsSettings: jest.fn(),
    handleClickListItem: jest.fn(),
    onMenuItemClick: jest.fn(),
    handleVoiceClose: jest.fn(),
    handleUpdateElevenLabsApiKey: jest.fn(),
    onClose: jest.fn()
  };
  render(
    <IntlProvider locale="en" messages={translations}>
      <SpeechWithIntl
        isVoiceOpen={false}
        voice={LOCAL_VOICE}
        langVoices={[LOCAL_VOICE, CLOUD_VOICE, ELEVEN_LABS_VOICE]}
        pitch={1}
        rate={1}
        {...callbacks}
        {...props}
      />
    </IntlProvider>
  );
  return callbacks;
}

function getSlider(name) {
  return screen.getByRole('slider', { name });
}

// A disabled MUI slider has no aria-disabled; it just cannot take focus, so
// the key press goes nowhere.
async function nudge(user, name) {
  getSlider(name).focus();
  await user.keyboard('{ArrowRight}');
}

describe('Speech', () => {
  it('shows the selected voice and the pitch and rate settings', () => {
    renderSpeech();

    expect(screen.getByRole('heading', { name: 'Speech' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Voice' })).toHaveTextContent(
      'Samantha'
    );
    expect(getSlider('Pitch')).toHaveAttribute('aria-valuenow', '1');
    expect(getSlider('Rate')).toHaveAttribute('aria-valuenow', '1');
    expect(
      screen.queryByRole('slider', { name: 'Stability' })
    ).not.toBeInTheDocument();
  });

  it('shows the voice URI next to the name in the apps', () => {
    window.cordova = {};
    try {
      renderSpeech();

      expect(screen.getByRole('button', { name: 'Voice' })).toHaveTextContent(
        'Samantha - com.apple.samantha'
      );
    } finally {
      delete window.cordova;
    }
  });

  it('shows only the name of a Serbian voice in the apps', () => {
    window.cordova = {};
    try {
      renderSpeech({
        voice: { name: 'Srpski', voiceURI: 'sr-uri', lang: 'sr-RS' }
      });

      const voiceButton = screen.getByRole('button', { name: 'Voice' });
      expect(voiceButton).toHaveTextContent('Srpski');
      expect(voiceButton).not.toHaveTextContent('sr-uri');
    } finally {
      delete window.cordova;
    }
  });

  it('says there is no voice when only other languages have one', () => {
    render(
      <IntlProvider locale="en">
        <SpeechContainerWithIntl
          lang="km-KH"
          voices={[LOCAL_VOICE]}
          speech={{
            voices: [LOCAL_VOICE],
            options: { voiceURI: 'empty voices', pitch: 1, rate: 1 }
          }}
          cancelSpeech={jest.fn()}
          changeVoice={jest.fn()}
          changePitch={jest.fn()}
          changeRate={jest.fn()}
          history={{ goBack: jest.fn() }}
        />
      </IntlProvider>
    );

    const voiceButton = screen.getByRole('button', { name: 'Voice' });
    expect(voiceButton).toHaveTextContent('No voice for this language');
    expect(voiceButton).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('names the voice in use when its language code has three letters', () => {
    renderSpeech({
      voice: { name: 'Mónica', voiceURI: 'monica', lang: 'spa-ESP' },
      langVoices: []
    });

    expect(screen.getByRole('button', { name: 'Voice' })).toHaveTextContent(
      'Mónica'
    );
  });

  it('opens the voice menu when the voice row is clicked', async () => {
    const user = userEvent.setup();
    const { handleClickListItem } = renderSpeech();

    await user.click(screen.getByRole('button', { name: 'Voice' }));

    expect(handleClickListItem).toHaveBeenCalledTimes(1);
  });

  it('lists the voices and picks the clicked one', async () => {
    const user = userEvent.setup();
    const { onMenuItemClick } = renderSpeech({
      isVoiceOpen: true,
      anchorEl: document.body,
      selectedVoiceIndex: 0
    });

    const items = screen.getAllByRole('menuitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('Samantha');
    // MUI marks the selected menu item with a class only, no aria-selected.
    expect(items[0]).toHaveClass('Mui-selected');
    expect(items[1]).toHaveTextContent('Azure Jennyonline');
    expect(items[2]).toHaveTextContent('RachelElevenLabsonline');

    await user.click(items[2]);

    expect(onMenuItemClick).toHaveBeenCalledWith(ELEVEN_LABS_VOICE, 2);
  });

  it('changes pitch and rate with the sliders', async () => {
    const user = userEvent.setup();
    const { handleChangePitch, handleChangeRate } = renderSpeech();

    await nudge(user, 'Pitch');
    await nudge(user, 'Rate');

    expect(handleChangePitch).toHaveBeenCalledWith(expect.anything(), 1.25);
    expect(handleChangeRate).toHaveBeenCalledWith(expect.anything(), 1.25);
  });

  it('does not let pitch or rate change for a cloud voice', async () => {
    const user = userEvent.setup();
    const { handleChangePitch, handleChangeRate } = renderSpeech({
      voice: CLOUD_VOICE
    });

    await nudge(user, 'Pitch');
    await nudge(user, 'Rate');

    expect(handleChangePitch).not.toHaveBeenCalled();
    expect(handleChangeRate).not.toHaveBeenCalled();
  });

  describe('with an ElevenLabs voice', () => {
    it('names all sliders using the translated visible labels', () => {
      const labels = {
        [messages.pitch.id]: 'Tono',
        [messages.rate.id]: 'Velocidad',
        [messages.elevenLabsStability.id]: 'Estabilidad',
        [messages.elevenLabsSimilarity.id]: 'Similitud',
        [messages.elevenLabsStyle.id]: 'Estilo'
      };
      renderSpeech({ voice: ELEVEN_LABS_VOICE }, labels);

      for (const name of Object.values(labels)) {
        expect(getSlider(name)).toBeInTheDocument();
      }
    });

    it('locks pitch and puts rate on the ElevenLabs speed range', async () => {
      const user = userEvent.setup();
      const { handleChangePitch, handleChangeRate } = renderSpeech({
        voice: ELEVEN_LABS_VOICE
      });

      expect(getSlider('Rate')).toHaveAttribute('aria-valuemin', '0.7');
      expect(getSlider('Rate')).toHaveAttribute('aria-valuemax', '1.2');

      await nudge(user, 'Pitch');
      await nudge(user, 'Rate');

      expect(handleChangePitch).not.toHaveBeenCalled();
      expect(handleChangeRate).toHaveBeenCalledWith(expect.anything(), 1.05);
    });

    it('shows the voice settings, with defaults when none are saved', () => {
      renderSpeech({ voice: ELEVEN_LABS_VOICE });

      expect(getSlider('Stability')).toHaveAttribute('aria-valuenow', '0.5');
      expect(getSlider('Similarity')).toHaveAttribute('aria-valuenow', '0.75');
      expect(getSlider('Style')).toHaveAttribute('aria-valuenow', '0');
    });

    it('changes the voice settings and resets them', async () => {
      const user = userEvent.setup();
      const {
        handleChangeElevenLabsStability,
        handleChangeElevenLabsSimilarity,
        handleChangeElevenLabsStyle,
        handleResetElevenLabsSettings
      } = renderSpeech({
        voice: ELEVEN_LABS_VOICE,
        elevenLabsSettings: { stability: 0.2, similarity: 0.3, style: 0.4 }
      });

      expect(getSlider('Stability')).toHaveAttribute('aria-valuenow', '0.2');
      expect(getSlider('Similarity')).toHaveAttribute('aria-valuenow', '0.3');
      expect(getSlider('Style')).toHaveAttribute('aria-valuenow', '0.4');
      for (const name of ['Stability', 'Similarity', 'Style']) {
        await nudge(user, name);
      }
      await user.click(
        screen.getByRole('button', { name: 'Reset to Defaults' })
      );

      expect(handleChangeElevenLabsStability).toHaveBeenCalledTimes(1);
      expect(handleChangeElevenLabsSimilarity).toHaveBeenCalledTimes(1);
      expect(handleChangeElevenLabsStyle).toHaveBeenCalledTimes(1);
      expect(handleResetElevenLabsSettings).toHaveBeenCalledTimes(1);
    });
  });

  describe('ElevenLabs API key', () => {
    // The field has no label: its aria-label lands on the wrapper, not the
    // input, so the placeholder is the only way to reach it.
    function getApiKeyInput() {
      return screen.getByPlaceholderText('sk-...');
    }

    it('explains where to get a key', () => {
      renderSpeech();

      expect(
        screen.getByText('Enter your ElevenLabs API key')
      ).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'elevenlabs.io' })
      ).toHaveAttribute('href', 'https://elevenlabs.io');
    });

    it('sends the typed key, and null once it is cleared', async () => {
      const user = userEvent.setup();
      const { handleUpdateElevenLabsApiKey } = renderSpeech({
        elevenLabsApiKey: 'k'
      });

      expect(getApiKeyInput()).toHaveValue('k');

      await user.type(getApiKeyInput(), 'x');
      expect(handleUpdateElevenLabsApiKey).toHaveBeenLastCalledWith('kx');

      await user.clear(getApiKeyInput());
      expect(handleUpdateElevenLabsApiKey).toHaveBeenLastCalledWith(null);
    });

    it('presents the disconnected indicator as status, not an unnamed button', () => {
      renderSpeech();

      expect(screen.getByRole('status')).toHaveTextContent(
        'ElevenLabs disconnected'
      );
      expect(
        screen.queryByRole('button', { name: '' })
      ).not.toBeInTheDocument();
    });

    it('reopens Speech settings with a saved, unverified key', () => {
      const settings = (
        <IntlProvider locale="en">
          <SpeechContainerWithIntl
            lang="en"
            speech={{
              voices: [LOCAL_VOICE],
              options: { voiceURI: LOCAL_VOICE.voiceURI, pitch: 1, rate: 1 }
            }}
            elevenLabsApiKey="saved-test-key"
            cancelSpeech={jest.fn()}
            changeVoice={jest.fn()}
            changePitch={jest.fn()}
            changeRate={jest.fn()}
            history={{ goBack: jest.fn() }}
          />
        </IntlProvider>
      );

      const firstOpening = render(settings);
      firstOpening.unmount();
      render(settings);

      expect(getApiKeyInput()).toHaveValue('saved-test-key');
      expect(screen.getByRole('status')).toHaveTextContent(
        /^ElevenLabs API key configured$/
      );
    });

    it('shows and announces progress while the key is being checked', () => {
      renderSpeech({ elevenLabsValidating: true });

      expect(
        screen.getByRole('progressbar', {
          name: 'Validating ElevenLabs API key'
        })
      ).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent(
        'Validating ElevenLabs API key'
      );
    });

    it('confirms a valid key', () => {
      renderSpeech({ elevenLabsConnected: true });

      expect(screen.getByRole('status')).toHaveTextContent(
        'API key validated successfully'
      );
    });

    it.each([
      ['INVALID_FORMAT', 'Invalid API key format'],
      ['UNAUTHORIZED', 'API key unauthorized or expired'],
      ['NETWORK_ERROR', 'Failed to validate API key']
    ])('explains a %s error', (error, message) => {
      renderSpeech({ elevenLabsConnectionError: error });

      expect(screen.getByRole('status')).toHaveTextContent(message);
      expect(getApiKeyInput()).toHaveAttribute('aria-invalid', 'true');
      expect(
        screen.queryByText('API key validated successfully')
      ).not.toBeInTheDocument();
    });
  });
});
