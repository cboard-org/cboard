import * as azureSdk from 'microsoft-cognitiveservices-speech-sdk';
import { isAndroid } from '../../cordova-util';
import API from '../../api';
import {
  AZURE_SPEECH_SERVICE_REGION,
  AZURE_SPEECH_SUBSCR_KEY,
  IS_BROWSING_FROM_APPLE,
  IS_BROWSING_FROM_APPLE_TOUCH,
  IS_BROWSING_FROM_SAFARI
} from '../../constants';
import {
  normalizeLanguageCode,
  standardizeLanguageCode,
  stripRegionCode
} from '../../i18n';
import { getStore } from '../../store';
import { ElevenLabsEngine, validateApiKeyFormat } from './engine/elevenlabs';
import { CLOUD_SPEAK_TIMEOUT, ELEVEN_LABS } from './SpeechProvider.constants';

// this is the local synthesizer
let synth = window.speechSynthesis;

// this is the cloud synthesizer
var azureSynthesizer;

/**
 * @type {ElevenLabsEngine | null}
 */
let elevenLabsSynthesizer = null;

const audioElement = new Audio();

let appleFirstCloudPlay = IS_BROWSING_FROM_APPLE;
var speakQueue = [];
var platformVoices = [];
let firstPlatformVoicesLoad = null;

// Lets a text that waited for the device voices know if it was cancelled.
let cancelCount = 0;

// The alerts that show when an online voice takes too long.
const speakAlertTimeoutIds = new Set();

const clearSpeakAlert = (id) => {
  clearTimeout(id);
  speakAlertTimeoutIds.delete(id);
};

// The texts that Azure hasn't answered yet, oldest first. Each one is a
// function that stops waiting and speaks the text with a device voice.
const pendingAzureTexts = new Set();

const speakPendingAzureTexts = () =>
  pendingAzureTexts.forEach((speakWithoutAzure) => speakWithoutAzure());

const getStateVoices = () => {
  const store = getStore();
  const {
    speech: { voices }
  } = store.getState();
  return voices;
};

const getConnectionStatus = () => {
  const store = getStore();
  const {
    app: { isConnected }
  } = store.getState();
  return isConnected;
};

const initAzureSynthesizer = () => {
  var azureSpeechConfig = azureSdk.SpeechConfig.fromSubscription(
    AZURE_SPEECH_SUBSCR_KEY,
    AZURE_SPEECH_SERVICE_REGION
  );
  var azureAudioConfig = null;
  azureSynthesizer = new azureSdk.SpeechSynthesizer(
    azureSpeechConfig,
    azureAudioConfig
  );
};

const initElevenLabsSynthesizer = (apiKey) => {
  const getStoreApiKey = () => {
    const store = getStore();
    if (!store) {
      return null;
    }
    const {
      speech: { elevenLabsApiKey }
    } = store.getState();
    return elevenLabsApiKey;
  };

  const elevenLabsApiKey = apiKey || getStoreApiKey();

  if (elevenLabsApiKey && validateApiKeyFormat(elevenLabsApiKey)) {
    return new ElevenLabsEngine(elevenLabsApiKey);
  }
  return null;
};

const initAppleUserAgent = () => {
  if (appleFirstCloudPlay) {
    audioElement
      .play()
      .then(() => {})
      .catch(() => {})
      .finally(() => {
        console.log('Apple user Agent is ready to reproduce cloud voices');
      });
    audioElement.pause();
    // iOS ignores speech until some has started in a tap. A device voice that
    // takes over when the online voice fails starts too late for that.
    if (IS_BROWSING_FROM_APPLE_TOUCH) {
      synth.speak(new SpeechSynthesisUtterance(''));
    }
    appleFirstCloudPlay = false;
  }
};

const playQueue = () => {
  if (speakQueue.length) {
    const blob = new Blob([speakQueue[0].audioData], { type: 'audio/wav' });
    audioElement.src = window.URL.createObjectURL(blob);
    audioElement.play().catch((err) => {
      console.error(err);
    });
    audioElement.onended = () => {
      window.URL.revokeObjectURL(audioElement.src);
      if (speakQueue.length) {
        speakQueue[0].endCallback();
        speakQueue.shift();
        if (speakQueue.length) {
          playQueue();
        }
      }
    };
  }
};

const speakWithPlatformVoice = (
  text,
  voice,
  { pitch, rate, volume, onend, onerror }
) => {
  const msg = new SpeechSynthesisUtterance(text);
  msg.text = text;
  msg.voice = voice;
  msg.name = voice.name;
  msg.lang = voice.lang;
  msg.voiceURI = voice.voiceURI;
  msg.pitch = pitch;
  msg.rate = rate;
  msg.volume = volume;
  msg.onend = onend;
  msg.onerror = onerror;
  if (IS_BROWSING_FROM_SAFARI || IS_BROWSING_FROM_APPLE_TOUCH) synth.cancel();
  synth.speak(msg);
};

// Android and Chrome also list voices that need a connection
// (localService: false), so those are the last choice, and only when online.
const findFallbackVoice = (lang) => {
  const normalize = (code) =>
    normalizeLanguageCode(standardizeLanguageCode(code));
  const wanted = normalize(lang);
  const sameLanguage = platformVoices.filter(
    (voice) =>
      voice.lang &&
      stripRegionCode(normalize(voice.lang)) === stripRegionCode(wanted)
  );
  const onDevice = sameLanguage.filter((voice) => voice.localService !== false);

  return (
    onDevice.find((voice) => normalize(voice.lang) === wanted) ||
    onDevice[0] ||
    (getConnectionStatus() ? sameLanguage[0] : undefined)
  );
};

initAzureSynthesizer();

const tts = {
  isSupported() {
    return 'speechSynthesis' in window;
  },

  initElevenLabsInstance(apiKey) {
    elevenLabsSynthesizer = null;
    elevenLabsSynthesizer = initElevenLabsSynthesizer(apiKey);
  },

  async testElevenLabsConnection() {
    if (!elevenLabsSynthesizer) {
      return { isValid: false, error: 'NOT_INITIALIZED' };
    }
    try {
      const result = await elevenLabsSynthesizer.testConnection();
      return result;
    } catch (error) {
      return { isValid: false, error: error.message };
    }
  },

  getVoiceByVoiceURI(VoiceURI) {
    const voices = getStateVoices();
    return voices.find((voice) => voice.voiceURI === VoiceURI);
  },

  isConnected() {
    return getConnectionStatus();
  },

  getLocalVoiceByVoiceURI(VoiceURI) {
    return platformVoices.find((voice) => voice.voiceURI === VoiceURI);
  },

  _getPlatformVoices() {
    try {
      const voices = synth.getVoices();
      // On Cordova, voice results are under `._list`
      const voiceList = voices._list || voices;
      return Array.isArray(voiceList) ? voiceList : [];
    } catch (err) {
      console.error('Error getting platform voices:', err.message);
      synth = window.speechSynthesis;
      return [];
    }
  },
  async fetchAzureVoices() {
    try {
      return await API.getAzureVoices();
    } catch (err) {
      console.error('Error fetching Azure voices:', err.message);
      return [];
    }
  },
  async fetchElevenLabsVoices() {
    if (!elevenLabsSynthesizer) {
      return [];
    }

    try {
      const voices = await elevenLabsSynthesizer.getElevenLabsPersonalVoices();
      return voices.map((voice) => ({
        voiceURI: voice.voice_id,
        lang: voice.labels?.language || 'en-US',
        name: voice.name,
        voiceSource: ELEVEN_LABS,
        voice_id: voice.voice_id,
        category: voice.category,
        description: voice.description,
        labels: voice.labels,
        settings: {
          stability: 0.5,
          use_speaker_boost: true,
          similarity_boost: 0.75,
          style: 0,
          speed: 1
        }
      }));
    } catch (err) {
      console.error('Error fetching ElevenLabs voices:', err.message);
      return [];
    }
  },
  async getPlatformVoicesAsync() {
    const load = new Promise((resolve) => {
      const VOICES_TIMEOUT = 7000;

      const resolveWithVoices = () => {
        const voices = this._getPlatformVoices();
        platformVoices = voices;
        resolve(voices);
      };

      const supportsVoicesChanged = 'onvoiceschanged' in synth;
      const initialVoices = this._getPlatformVoices();

      if (initialVoices.length > 0 || !supportsVoicesChanged) {
        platformVoices = initialVoices;
        resolve(initialVoices);
        return;
      }

      const timeoutId = setTimeout(() => {
        synth.removeEventListener('voiceschanged', handleVoicesChanged);
        resolveWithVoices();
      }, VOICES_TIMEOUT);

      const handleVoicesChanged = () => {
        clearTimeout(timeoutId);
        synth.removeEventListener('voiceschanged', handleVoicesChanged);
        resolveWithVoices();
      };

      synth.addEventListener('voiceschanged', handleVoicesChanged);
    });
    firstPlatformVoicesLoad = firstPlatformVoicesLoad || load;
    return load;
  },

  async getVoices() {
    const [azureResult, elevenLabsResult, platformResult] =
      await Promise.allSettled([
        this.fetchAzureVoices(),
        this.fetchElevenLabsVoices(),
        this.getPlatformVoicesAsync()
      ]);

    const azureVoices =
      azureResult.status === 'fulfilled' && Array.isArray(azureResult.value)
        ? azureResult.value
        : [];
    const elevenLabsVoices =
      elevenLabsResult.status === 'fulfilled' &&
      Array.isArray(elevenLabsResult.value)
        ? elevenLabsResult.value
        : [];
    const platformVoices =
      platformResult.status === 'fulfilled' &&
      Array.isArray(platformResult.value)
        ? platformResult.value
        : [];

    return platformVoices.concat(elevenLabsVoices).concat(azureVoices);
  },

  setTtsEngine(ttsEngineName) {
    if (!isAndroid()) {
      return Promise.resolve([]);
    }

    if (synth === undefined) {
      synth = window.speechSynthesis;
    }

    console.log('[TTS] Setting engine to:', ttsEngineName);
    return new Promise((resolve, reject) => {
      let callbackExecuted = false;

      const timeoutId = setTimeout(() => {
        if (!callbackExecuted) {
          callbackExecuted = true;
          console.warn('[TTS] setEngine timeout after 7 seconds, rejecting');
          reject(new Error('TTS engine setup timeout after 7 seconds'));
        }
      }, 7000);

      synth.setEngine(ttsEngineName, function (voicesData) {
        if (callbackExecuted) return;
        callbackExecuted = true;
        clearTimeout(timeoutId);

        console.log(
          '[TTS] setEngine callback received, voices:',
          voicesData ? voicesData.length : 0
        );

        if (voicesData && voicesData.length) {
          return resolve(voicesData);
        }

        return reject(new Error('TTS engine did not return valid voices'));
      });
    });
  },

  //Use getTTsEngine only in Android
  getTtsEngines() {
    if (!isAndroid()) {
      return [];
    } else {
      if (synth === undefined) {
        synth = window.speechSynthesis;
      }
      const ttsEngs = synth.getEngines() || {};
      return ttsEngs._list || [];
    }
  },
  //Use getTTsDefaultEngine only in Android
  getTtsDefaultEngine() {
    if (!isAndroid()) {
      return;
    } else {
      const ttsDefaultEng = synth.getDefaultEngine() || {};
      return ttsDefaultEng;
    }
  },

  cancel() {
    audioElement.pause();
    speakQueue = [];
    pendingAzureTexts.clear();
    speakAlertTimeoutIds.forEach(clearSpeakAlert);
    cancelCount++;
    synth.cancel();
  },

  // Speaks with a device voice when an online voice can't be used.
  async speakWithFallbackVoice(text, lang, speechOptions) {
    const cancelCountAtStart = cancelCount;
    if (!platformVoices.length) {
      try {
        // Only wait for the first load. A device without voices would take
        // seconds to load again for every text.
        await (firstPlatformVoicesLoad || this.getPlatformVoicesAsync());
        platformVoices = this._getPlatformVoices();
      } catch (err) {
        console.error('Failed to get voices for fallback:', err.message);
      }
    }

    if (cancelCount !== cancelCountAtStart) return;

    const fallbackVoice = lang && findFallbackVoice(lang);
    if (fallbackVoice) {
      const onerror = (event) => {
        // cancel() causes these two, so they aren't failures.
        if (event?.error === 'canceled' || event?.error === 'interrupted') {
          return;
        }
        speechOptions.onend({ error: true });
      };
      speakWithPlatformVoice(text, fallbackVoice, {
        ...speechOptions,
        onerror
      });
    } else {
      speechOptions.onend({ error: true });
    }
  },

  async speak(
    text,
    { voiceURI, lang, isCloud, pitch = 1, rate = 1, volume = 1, onend },
    setCloudSpeakAlertTimeout
  ) {
    const voice = this.getVoiceByVoiceURI(voiceURI);
    const speechOptions = { pitch, rate, volume, onend };
    // After an offline launch the Azure voices are missing from the list.
    const isAzureVoice = voice ? voice.voiceSource === 'cloud' : isCloud;

    if (voice && voice.voiceSource === ELEVEN_LABS) {
      initAppleUserAgent();
      const speakAlertTimeoutId = setCloudSpeakAlertTimeout();
      speakAlertTimeoutIds.add(speakAlertTimeoutId);

      const MAX_RETRIES = 2;

      const isRetryableError = (error) => {
        const message = error.message.toLowerCase();
        const retryableErrors = [
          'rate limit',
          '429',
          'network',
          'fetch',
          'timeout',
          '500',
          '502',
          '503',
          '504'
        ];

        return retryableErrors.some((errorType) => message.includes(errorType));
      };

      const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

      const store = getStore();
      const {
        speech: { options, elevenLabsVoiceSettings }
      } = store.getState();

      const voiceId = voice.voice_id;
      const voiceSettings = elevenLabsVoiceSettings[voiceId] || {};

      const elevenLabsSettings = {
        stability:
          voiceSettings.stability ?? options.elevenLabsStability ?? 0.5,
        similarity_boost:
          voiceSettings.similarity_boost ??
          options.elevenLabsSimilarity ??
          0.75,
        style: voiceSettings.style ?? options.elevenLabsStyle ?? 0.0,
        speed: rate ?? 1.0
      };

      let success = false;
      for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        try {
          if (attempt > 0) {
            const backoffMs = Math.pow(2, attempt) * 300;
            await delay(backoffMs);
          }

          const audioBlob =
            await elevenLabsSynthesizer.synthesizeSpeechElevenLabs(
              text,
              voiceURI,
              elevenLabsSettings
            );
          clearSpeakAlert(speakAlertTimeoutId);

          const result = {
            audioData: audioBlob,
            endCallback: onend
          };

          speakQueue.push(result);
          if (audioElement.paused) {
            playQueue();
          }
          success = true;
          break;
        } catch (err) {
          if (attempt === MAX_RETRIES || !isRetryableError(err)) {
            break;
          }
        }
      }

      if (!success) {
        clearSpeakAlert(speakAlertTimeoutId);

        await this.speakWithFallbackVoice(text, voice.lang, speechOptions);
      }
    } else if (isAzureVoice) {
      const speakWithFallback = () =>
        this.speakWithFallbackVoice(text, voice?.lang || lang, speechOptions);

      // An unlisted voice may be a device voice that was removed, so its text
      // must not go to Azure.
      if (!voice || !this.isConnected()) {
        speakPendingAzureTexts();
        await speakWithFallback();
        return;
      }

      initAppleUserAgent();
      const speakAlertTimeoutId = setCloudSpeakAlertTimeout();
      speakAlertTimeoutIds.add(speakAlertTimeoutId);
      const sentAt = Date.now();
      const speakWithoutAzure = () => {
        // Already spoken, or cancelled by the user.
        if (!pendingAzureTexts.delete(speakWithoutAzure)) return;
        clearSpeakAlert(speakAlertTimeoutId);
        // By now the user has seen the alert and may have moved on, so don't
        // surprise them with an old text.
        if (Date.now() - sentAt >= CLOUD_SPEAK_TIMEOUT) {
          onend({ error: true });
          return;
        }
        speakWithFallback();
      };
      pendingAzureTexts.add(speakWithoutAzure);
      const synthesizer = azureSynthesizer;
      // After a failure the SDK can stop answering, for the texts queued behind
      // this one and for later ones. So start over, and speak the queued texts
      // with a device voice.
      const replaceSynthesizer = () => {
        // Already replaced after an earlier failure, which also spoke its texts.
        if (synthesizer !== azureSynthesizer) return;
        initAzureSynthesizer();
        speakPendingAzureTexts();
        synthesizer.close();
      };
      // set voice to speak
      synthesizer.properties.setProperty(
        'SpeechServiceConnection_SynthVoice',
        voiceURI
      );
      synthesizer.speakTextAsync(
        text,
        function (result) {
          result.endCallback = onend;
          clearSpeakAlert(speakAlertTimeoutId);
          if (
            result.reason === azureSdk.ResultReason.SynthesizingAudioCompleted
          ) {
            if (!pendingAzureTexts.delete(speakWithoutAzure)) return;
            speakQueue.push(result);
            // if not playing, play the queue
            if (audioElement.paused) {
              playQueue();
            }
          } else if (result.reason === azureSdk.ResultReason.Canceled) {
            console.error(
              'Speech synthesis canceled, ' +
                result.errorDetails +
                '\nDid you update the subscription info?'
            );
            replaceSynthesizer();
          }
        },
        function (err) {
          clearSpeakAlert(speakAlertTimeoutId);
          console.error(err);
          replaceSynthesizer();
        }
      );
    } else {
      const cancelCountAtStart = cancelCount;
      if (!platformVoices.length) {
        try {
          await this.getVoices();
        } catch (err) {
          console.error(err.message);
        }
      }
      if (cancelCount !== cancelCountAtStart) return;
      if (platformVoices.length) {
        const localVoice = this.getLocalVoiceByVoiceURI(voiceURI);
        if (localVoice) {
          speakWithPlatformVoice(text, localVoice, speechOptions);
        }
      }
    }
  }
};

export default tts;
