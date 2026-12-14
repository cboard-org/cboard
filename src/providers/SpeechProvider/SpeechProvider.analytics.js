import { trackEvent } from '@redux-beacon/google-analytics-gtag';

import {
  CHANGE_VOICE,
  CHANGE_PITCH,
  CHANGE_RATE,
  START_SPEECH,
  ELEVEN_LABS
} from './SpeechProvider.constants';
import { isCordova, cvaTrackEvent } from '../../cordova-util';

// An ElevenLabs voice id names a voice in the user's own ElevenLabs account,
// often a clone of their voice, so it is reported as the source only. A voice
// that isn't in the loaded list can't be told apart from one, so it gets no
// label. System and Azure voice names are public catalogue names.
const getVoiceLabel = (voiceURI, voices = []) => {
  const voice = voices.find((v) => v.voiceURI === voiceURI);
  if (!voice) {
    return undefined;
  }
  return voice.voiceSource === ELEVEN_LABS ? ELEVEN_LABS : voice.voiceURI;
};

const changeVoice = trackEvent((action, prevState, nextState) => {
  const gaEvent = {
    category: 'Speech',
    action: 'Changed Voice'
  };
  const label = getVoiceLabel(action.voiceURI, nextState.speech.voices);
  if (label) {
    gaEvent.label = label;
  }
  if (isCordova()) {
    cvaTrackEvent(gaEvent.category, gaEvent.action, gaEvent.label);
  }
  return gaEvent;
});

const changePitch = trackEvent((action, prevState, nextState) => {
  const gaEvent = {
    category: 'Speech',
    action: 'Changed Pitch',
    label: action.pitch
  };
  if (isCordova()) {
    cvaTrackEvent(gaEvent.category, gaEvent.action, gaEvent.label);
  }
  return gaEvent;
});

const changeRate = trackEvent((action, prevState, nextState) => {
  const gaEvent = {
    category: 'Speech',
    action: 'Changed Rate',
    label: action.rate
  };
  if (isCordova()) {
    cvaTrackEvent(gaEvent.category, gaEvent.action, gaEvent.label);
  }
  return gaEvent;
});

const startSpeech = trackEvent((action, prevState, nextState) => {
  const gaEvent = {
    category: 'Speech',
    action: 'Start Speech'
  };
  if (isCordova()) {
    cvaTrackEvent(gaEvent.category, gaEvent.action);
  }
  return gaEvent;
});

const eventsMap = {
  [CHANGE_VOICE]: changeVoice,
  [CHANGE_PITCH]: changePitch,
  [CHANGE_RATE]: changeRate,
  [START_SPEECH]: startSpeech
};

export default eventsMap;
