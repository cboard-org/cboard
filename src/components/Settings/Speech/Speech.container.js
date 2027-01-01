import React, { Component } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import debounce from 'lodash/debounce';
import { injectIntl } from 'react-intl';

import {
  speak,
  cancelSpeech,
  changeVoice,
  changePitch,
  changeRate,
  changeElevenLabsStability,
  changeElevenLabsSimilarity,
  changeElevenLabsStyle,
  resetElevenLabsSettings,
  changeAzureStyle,
  changeAzureStyleDegree,
  changeAzureRole,
  resetAzureSettings,
  changeElevenLabsApiKey,
  getVoices
} from '../../../providers/SpeechProvider/SpeechProvider.actions';
import Speech from './Speech.component';
import messages from './Speech.messages';
import { stripRegionCode } from '../../../i18n';
import API from '../../../api';
import { DEFAULT_LANG } from '../../App/App.constants';
import {
  EMPTY_VOICES,
  ELEVEN_LABS
} from '../../../providers/SpeechProvider/SpeechProvider.constants';
import { validateApiKeyFormat } from '../../../providers/SpeechProvider/engine/elevenlabs';
import tts from '../../../providers/SpeechProvider/tts';

export class SpeechContainer extends Component {
  static propTypes = {
    /**
     * Active language
     */
    lang: PropTypes.string,
    /**
     * Current full speech state
     */
    speech: PropTypes.object,
    /**
     * Current full voices state
     */
    voices: PropTypes.array,
    elevenLabsApiKey: PropTypes.string,
    cancelSpeech: PropTypes.func.isRequired,
    changeVoice: PropTypes.func.isRequired,
    changePitch: PropTypes.func.isRequired,
    changeRate: PropTypes.func.isRequired,
    history: PropTypes.object.isRequired
  };

  state = {
    selectedVoiceIndex: 0,
    isVoiceOpen: false,
    anchorEl: undefined,
    elevenLabsApiKeyInput: '',
    elevenLabsConnected: false,
    elevenLabsValidating: false,
    elevenLabsConnectionError: null
  };

  componentDidMount() {
    const { elevenLabsApiKey } = this.props;
    if (elevenLabsApiKey) {
      this.setState({ elevenLabsApiKeyInput: elevenLabsApiKey });
    }
  }

  componentDidUpdate(prevProps) {
    const { elevenLabsApiKey } = this.props;
    if (
      elevenLabsApiKey !== prevProps.elevenLabsApiKey &&
      elevenLabsApiKey !== this.state.elevenLabsApiKeyInput
    ) {
      this.setState({ elevenLabsApiKeyInput: elevenLabsApiKey || '' });
    }
  }

  validateElevenLabsApiKey = debounce(async (apiKey) => {
    const { changeElevenLabsApiKey, getVoices } = this.props;

    if (!apiKey) {
      tts.initElevenLabsInstance(null);
      this.setState({
        elevenLabsConnected: false,
        elevenLabsValidating: false,
        elevenLabsConnectionError: null
      });
      changeElevenLabsApiKey(null);
      await this.updateSettings('elevenLabsApiKey', null);
      getVoices();
      return;
    }

    if (!validateApiKeyFormat(apiKey)) {
      this.setState({
        elevenLabsConnected: false,
        elevenLabsValidating: false,
        elevenLabsConnectionError: 'INVALID_FORMAT'
      });
      return;
    }

    this.setState({
      elevenLabsValidating: true,
      elevenLabsConnectionError: null
    });

    tts.initElevenLabsInstance(apiKey);
    const result = await tts.testElevenLabsConnection();

    if (result.isValid) {
      this.setState({
        elevenLabsConnected: true,
        elevenLabsValidating: false,
        elevenLabsConnectionError: null
      });
      changeElevenLabsApiKey(apiKey);
      await this.updateSettings('elevenLabsApiKey', apiKey);
      getVoices();
    } else {
      this.setState({
        elevenLabsConnected: false,
        elevenLabsValidating: false,
        elevenLabsConnectionError: result.error
      });
    }
  }, 500);

  handleUpdateElevenLabsApiKey = (apiKey) => {
    this.setState({ elevenLabsApiKeyInput: apiKey || '' });
    this.validateElevenLabsApiKey(apiKey);
  };

  speakSample = debounce(() => {
    const { cancelSpeech, intl, speak } = this.props;
    const text = intl.formatMessage(messages.sampleSentence);
    cancelSpeech();
    speak(text);
  }, 500);

  handleClickListItem = (event) => {
    this.setState({ isVoiceOpen: true, anchorEl: event.currentTarget });
  };

  handleMenuItemClick = async ({ voiceURI, lang }, index) => {
    const { changeVoice } = this.props;
    changeVoice(voiceURI, lang);
    this.speakSample();
    await this.updateSettings('voiceURI', voiceURI);
    this.setState({ isVoiceOpen: false, selectedVoiceIndex: index });
  };

  updateSettings(property, value) {
    if (this.updateSettingsTimeout) {
      clearTimeout(this.updateSettingsTimeout);
    }

    this.updateSettingsTimeout = setTimeout(async () => {
      const {
        speech: {
          options: { voiceURI, pitch, rate },
          elevenLabsVoiceSettings
        },
        elevenLabsApiKey
      } = this.props;

      const speech = {
        voiceURI,
        pitch,
        rate,
        elevenLabsApiKey,
        elevenLabsVoiceSettings,
        [property]: value
      };

      try {
        await API.updateSettings({ speech });
      } catch (e) {}
    }, 500);
  }

  handleChangePitch = async (event, value) => {
    const { changePitch } = this.props;
    await this.updateSettings('pitch', value);
    changePitch(value);
    this.speakSample();
  };

  handleChangeRate = async (event, value) => {
    const { changeRate } = this.props;
    await this.updateSettings('rate', value);
    changeRate(value);
    this.speakSample();
  };

  getCurrentElevenLabsVoice = () => {
    const {
      speech: {
        voices,
        options: { voiceURI }
      }
    } = this.props;
    const voice = voices.find((v) => v.voiceURI === voiceURI);
    return voice?.voiceSource === ELEVEN_LABS ? voice : null;
  };

  handleChangeElevenLabsStability = async (event, value) => {
    const { changeElevenLabsStability } = this.props;
    await this.updateSettings('elevenLabsStability', value);
    changeElevenLabsStability(value);
    this.speakSample();
  };

  handleChangeElevenLabsSimilarity = async (event, value) => {
    const { changeElevenLabsSimilarity } = this.props;
    await this.updateSettings('elevenLabsSimilarity', value);
    changeElevenLabsSimilarity(value);
    this.speakSample();
  };

  handleChangeElevenLabsStyle = async (event, value) => {
    const { changeElevenLabsStyle } = this.props;
    await this.updateSettings('elevenLabsStyle', value);
    changeElevenLabsStyle(value);
    this.speakSample();
  };

  handleResetElevenLabsSettings = async () => {
    const { resetElevenLabsSettings } = this.props;
    resetElevenLabsSettings();
    await this.updateSettings('elevenLabsStability', 0.5);
    await this.updateSettings('elevenLabsSimilarity', 0.75);
    await this.updateSettings('elevenLabsStyle', 0.0);
    await this.updateSettings('rate', 1.0);
    this.speakSample();
  };

  handleVoiceClose = () => {
    this.setState({ isVoiceOpen: false });
  };

  handleChangeAzureStyle = (event) => {
    this.props.changeAzureStyle(event.target.value);
    this.speakSample();
  };

  handleChangeAzureStyleDegree = (event, value) => {
    this.props.changeAzureStyleDegree(value);
    this.speakSample();
  };

  handleChangeAzureRole = (event) => {
    this.props.changeAzureRole(event.target.value);
    this.speakSample();
  };

  handleResetAzureSettings = async () => {
    const { resetAzureSettings } = this.props;
    resetAzureSettings();
    await this.updateSettings('pitch', 1.0);
    await this.updateSettings('rate', 1.0);
    this.speakSample();
  };

  getAzureSettings() {
    const {
      speech: {
        options: { azureStyle, azureStyleDegree, azureRole }
      }
    } = this.props;

    return {
      style: azureStyle ?? '',
      styleDegree: azureStyleDegree ?? 1,
      role: azureRole ?? ''
    };
  }

  getElevenLabsSettings() {
    const {
      speech: {
        options: { elevenLabsStability, elevenLabsSimilarity, elevenLabsStyle }
      }
    } = this.props;

    return {
      stability: elevenLabsStability ?? 0.5,
      similarity: elevenLabsSimilarity ?? 0.75,
      style: elevenLabsStyle ?? 0.0
    };
  }

  render() {
    const {
      history,
      intl,
      lang,
      elevenLabsApiKey,
      speech: {
        voices,
        options: { voiceURI, pitch, rate }
      }
    } = this.props;

    const locale = stripRegionCode(lang);
    const langVoices = voices.filter(
      (voice) => stripRegionCode(voice.lang) === locale
    );
    // typically, voice should be found
    let voice = voices.find((v) => voiceURI === v.voiceURI);
    // handle exceptional cases
    if (!voice && voices && voices.length) {
      // rare case
      voice = voices[0];
    } else if (!voice && !voices) {
      // should never happen
      voice = {
        lang: DEFAULT_LANG,
        voiceURI: EMPTY_VOICES,
        voiceSource: 'local',
        name: EMPTY_VOICES
      };
    }

    const elevenLabsSettings = this.getElevenLabsSettings();

    return (
      <Speech
        {...this.state}
        handleChangePitch={this.handleChangePitch}
        handleChangeRate={this.handleChangeRate}
        handleChangeElevenLabsStability={this.handleChangeElevenLabsStability}
        handleChangeElevenLabsSimilarity={this.handleChangeElevenLabsSimilarity}
        handleChangeElevenLabsStyle={this.handleChangeElevenLabsStyle}
        handleResetElevenLabsSettings={this.handleResetElevenLabsSettings}
        handleClickListItem={this.handleClickListItem}
        onMenuItemClick={this.handleMenuItemClick}
        handleVoiceClose={this.handleVoiceClose}
        intl={intl}
        langVoices={langVoices}
        onClose={history.goBack}
        pitch={pitch}
        rate={rate}
        voice={voice}
        elevenLabsSettings={elevenLabsSettings}
        azureSettings={this.getAzureSettings()}
        handleChangeAzureStyle={this.handleChangeAzureStyle}
        handleChangeAzureStyleDegree={this.handleChangeAzureStyleDegree}
        handleChangeAzureRole={this.handleChangeAzureRole}
        handleResetAzureSettings={this.handleResetAzureSettings}
        elevenLabsApiKey={this.state.elevenLabsApiKeyInput}
        elevenLabsApiKeyConfigured={Boolean(elevenLabsApiKey)}
        handleUpdateElevenLabsApiKey={this.handleUpdateElevenLabsApiKey}
      />
    );
  }
}

const mapStateToProps = (state) => ({
  lang: state.language.lang,
  voices: state.speech.voices,
  speech: state.speech,
  isConnected: state.app.isConnected,
  elevenLabsApiKey: state.speech.elevenLabsApiKey
});

const mapDispatchToProps = {
  cancelSpeech,
  changeVoice,
  changePitch,
  changeRate,
  changeElevenLabsStability,
  changeElevenLabsSimilarity,
  changeElevenLabsStyle,
  resetElevenLabsSettings,
  changeAzureStyle,
  changeAzureStyleDegree,
  changeAzureRole,
  resetAzureSettings,
  changeElevenLabsApiKey,
  speak,
  getVoices
};

const EnhancedSpeechContainer = injectIntl(SpeechContainer);

export default connect(
  mapStateToProps,
  mapDispatchToProps
)(EnhancedSpeechContainer);
