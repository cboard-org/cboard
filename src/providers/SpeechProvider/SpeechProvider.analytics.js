import { trackEvent } from '@redux-beacon/google-analytics-gtag';

import {
  CHANGE_VOICE,
  CHANGE_PITCH,
  CHANGE_RATE,
  START_SPEECH
} from './SpeechProvider.constants';
import { isCordova, cvaTrackEvent } from '../../cordova-util';

// Only an Azure voice is reported by name: those names come from a public
// catalogue. Any other voice is reported as its source. An ElevenLabs voice id
// names a voice in the user's own account, often a clone of their voice, and a
// voice installed on the device can be a banked voice named after its owner.
// A voice that isn't in the loaded list has no known source and gets no label.
const getVoiceLabel = (voiceURI, voices = []) => {
  const voice = voices.find((v) => v.voiceURI === voiceURI);
  if (!voice) {
    return undefined;
  }
  return voice.voiceSource === 'cloud' ? voice.voiceURI : voice.voiceSource;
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
