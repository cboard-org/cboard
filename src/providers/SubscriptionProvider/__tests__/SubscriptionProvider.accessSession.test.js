import configureMockStore from 'redux-mock-store';
import thunk from 'redux-thunk';
import subscriptionReducer from '../SubscriptionProvider.reducer';
import {
  startAccessSession,
  endAccessSession
} from '../SubscriptionProvider.actions';
import {
  hasOwnPremium,
  isAccessSessionActive,
  isPremiumSponsoredByAccess
} from '../SubscriptionProvider.selectors';
import {
  START_ACCESS_SESSION,
  END_ACCESS_SESSION
} from '../SubscriptionProvider.constants';
import { CHANGE_VOICE } from '../../SpeechProvider/SpeechProvider.constants';
import { LOGOUT } from '../../../components/Account/Login/Login.constants';

jest.mock('../../../api', () => ({}));

const mockStore = configureMockStore([thunk]);

const previousVoice = { voiceURI: 'local-voice', lang: 'es-ES' };

const createState = ({
  accessSession = { active: false, previousVoice: null },
  isCloud = null,
  ownPremium = false
} = {}) => ({
  subscription: {
    isInFreeCountry: ownPremium,
    isSubscribed: false,
    isOnTrialPeriod: false,
    accessSession
  },
  speech: {
    voices: [{ voiceURI: 'local-voice', voiceSource: 'local' }],
    options: { voiceURI: 'cloud-voice', lang: 'en-US', isCloud }
  }
});

describe('access session reducer', () => {
  it('starts a session storing the previous voice', () => {
    const state = subscriptionReducer(undefined, {
      type: START_ACCESS_SESSION,
      previousVoice
    });
    expect(state.accessSession).toEqual({ active: true, previousVoice });
  });

  it('keeps the original previous voice when the session is already active', () => {
    const started = subscriptionReducer(undefined, {
      type: START_ACCESS_SESSION,
      previousVoice
    });
    const restarted = subscriptionReducer(started, {
      type: START_ACCESS_SESSION,
      previousVoice: { voiceURI: 'cloud-voice', lang: 'en-US' }
    });
    expect(restarted.accessSession.previousVoice).toEqual(previousVoice);
  });

  it('ends the session', () => {
    const started = subscriptionReducer(undefined, {
      type: START_ACCESS_SESSION,
      previousVoice
    });
    const ended = subscriptionReducer(started, { type: END_ACCESS_SESSION });
    expect(ended.accessSession).toEqual({ active: false, previousVoice: null });
  });

  it('keeps the session on logout', () => {
    const started = subscriptionReducer(undefined, {
      type: START_ACCESS_SESSION,
      previousVoice
    });
    const loggedOut = subscriptionReducer(started, { type: LOGOUT });
    expect(loggedOut.accessSession).toEqual({ active: true, previousVoice });
  });
});

describe('access session selectors', () => {
  it('detects own premium', () => {
    expect(hasOwnPremium(createState({ ownPremium: true }))).toBe(true);
    expect(hasOwnPremium(createState())).toBe(false);
  });

  it('sponsors premium only for active sessions without own premium', () => {
    const accessSession = { active: true, previousVoice };
    expect(isAccessSessionActive(createState({ accessSession }))).toBe(true);
    expect(isPremiumSponsoredByAccess(createState({ accessSession }))).toBe(
      true
    );
    expect(
      isPremiumSponsoredByAccess(
        createState({ accessSession, ownPremium: true })
      )
    ).toBe(false);
    expect(isPremiumSponsoredByAccess(createState())).toBe(false);
  });
});

describe('access session actions', () => {
  it('starts a session with the current voice', () => {
    const store = mockStore(createState());
    store.dispatch(startAccessSession());
    expect(store.getActions()).toEqual([
      {
        type: START_ACCESS_SESSION,
        previousVoice: { voiceURI: 'cloud-voice', lang: 'en-US' }
      }
    ]);
  });

  it('does nothing when no session is active', () => {
    const store = mockStore(createState({ isCloud: true }));
    store.dispatch(endAccessSession());
    expect(store.getActions()).toEqual([]);
  });

  it('restores the previous voice when a sponsored cloud voice is in use', () => {
    const store = mockStore(
      createState({
        accessSession: { active: true, previousVoice },
        isCloud: true
      })
    );
    store.dispatch(endAccessSession());
    expect(store.getActions()).toEqual([
      {
        type: CHANGE_VOICE,
        voiceURI: 'local-voice',
        lang: 'es-ES',
        isCloud: false
      },
      { type: END_ACCESS_SESSION }
    ]);
  });

  it('keeps the cloud voice when the user has own premium', () => {
    const store = mockStore(
      createState({
        accessSession: { active: true, previousVoice },
        isCloud: true,
        ownPremium: true
      })
    );
    store.dispatch(endAccessSession());
    expect(store.getActions()).toEqual([{ type: END_ACCESS_SESSION }]);
  });

  it('keeps a local voice selected during the session', () => {
    const store = mockStore(
      createState({ accessSession: { active: true, previousVoice } })
    );
    store.dispatch(endAccessSession());
    expect(store.getActions()).toEqual([{ type: END_ACCESS_SESSION }]);
  });
});
