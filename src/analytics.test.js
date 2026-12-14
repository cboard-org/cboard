import boardEventsMap from './components/Board/Board.analytics';
import speechEventsMap from './providers/SpeechProvider/SpeechProvider.analytics';
import { cvaTrackEvent, isCordova } from './cordova-util';
import {
  CREATE_BOARD,
  CHANGE_BOARD,
  CREATE_TILE,
  DELETE_TILES,
  EDIT_TILES,
  CLICK_SYMBOL,
  CLICK_OUTPUT
} from './components/Board/Board.constants';
import {
  CHANGE_VOICE,
  CHANGE_PITCH,
  CHANGE_RATE,
  START_SPEECH,
  ELEVEN_LABS
} from './providers/SpeechProvider/SpeechProvider.constants';

// Hand back each event as its mapper wrote it, so that a `label` key counts even
// when the sample action below leaves its value undefined.
jest.mock('@redux-beacon/google-analytics-gtag', () => ({
  trackEvent: (eventDef) => eventDef
}));

jest.mock('./cordova-util', () => ({
  ...jest.requireActual('./cordova-util'),
  isCordova: jest.fn(),
  cvaTrackEvent: jest.fn()
}));

// Analytics events go to Google Analytics on the web and to Firebase in the
// Android and iOS apps. What people say with Cboard must not go with them, so
// an event may only carry a label if its action is listed here, and only after
// checking that the label can't hold the user's own words or identify them.
const EVENTS_ALLOWED_A_LABEL = [
  'Changed Voice',
  'Changed Pitch',
  'Changed Rate'
];

const ALLOWED_EVENT_KEYS = ['category', 'action', 'label'];

// src/analytics.js merges these two maps. A map added there must be added here.
const eventsMap = { ...boardEventsMap, ...speechEventsMap };

// Stands in for anything the user wrote: a phrase, a tile label, a board name.
const USER_TEXT = 'zorblat-user-text';
const SYSTEM_VOICE = `${USER_TEXT} banked voice`;
const AZURE_VOICE = 'en-US-JennyNeural';
const ELEVEN_LABS_VOICE_ID = 'zorblat-voice-id';

const board = {
  id: 'board-1',
  name: USER_TEXT,
  nameKey: USER_TEXT,
  tiles: [{ id: 'tile-1', label: USER_TEXT, labelKey: USER_TEXT }]
};

const state = {
  board: { boards: [board] },
  speech: {
    voices: [
      { voiceURI: SYSTEM_VOICE, voiceSource: 'local' },
      { voiceURI: AZURE_VOICE, voiceSource: 'cloud' },
      { voiceURI: ELEVEN_LABS_VOICE_ID, voiceSource: ELEVEN_LABS }
    ]
  }
};

// One action per mapped type. Fill every field the action can carry with the
// user's text, so that a mapper reading it is caught.
const actions = {
  [CREATE_BOARD]: {
    boardId: board.id,
    boardName: USER_TEXT,
    boardNameKey: USER_TEXT
  },
  [CHANGE_BOARD]: { boardId: board.id },
  [CREATE_TILE]: { boardId: board.id, tile: board.tiles[0] },
  [DELETE_TILES]: { boardId: board.id, tiles: ['tile-1'] },
  [EDIT_TILES]: { boardId: board.id, tiles: board.tiles },
  [CLICK_SYMBOL]: { symbolLabel: USER_TEXT },
  [CLICK_OUTPUT]: { outputPhrase: USER_TEXT },
  [START_SPEECH]: { text: USER_TEXT },
  [CHANGE_VOICE]: { voiceURI: SYSTEM_VOICE, lang: 'en-US', isCloud: false },
  [CHANGE_PITCH]: { pitch: 1.5 },
  [CHANGE_RATE]: { rate: 0.75 }
};

const track = (type, action = actions[type]) => {
  cvaTrackEvent.mockClear();
  return eventsMap[type]({ type, ...action }, state, state);
};

describe('analytics events', () => {
  beforeEach(() => {
    isCordova.mockReturnValue(true);
  });

  it('has a sample action for every mapped event', () => {
    expect(Object.keys(actions).sort()).toEqual(Object.keys(eventsMap).sort());
  });

  describe.each(Object.keys(eventsMap))('%s', (type) => {
    it('sends only allowed keys, and a label only if allowlisted', () => {
      const event = track(type);

      expect(typeof event.action).toBe('string');
      expect(typeof event.category).toBe('string');
      const allowedKeys = EVENTS_ALLOWED_A_LABEL.includes(event.action)
        ? ALLOWED_EVENT_KEYS
        : ALLOWED_EVENT_KEYS.filter((key) => key !== 'label');
      expect(allowedKeys).toEqual(expect.arrayContaining(Object.keys(event)));
      expect(JSON.stringify(event)).not.toContain(USER_TEXT);
    });

    it('logs the same category, action and label to Firebase', () => {
      const event = track(type);

      expect(cvaTrackEvent).toHaveBeenCalledTimes(1);
      const args = cvaTrackEvent.mock.calls[0];
      expect(args.slice(0, 2)).toEqual([event.category, event.action]);
      // A third argument is a label, even when its value is undefined.
      const maxArgs = EVENTS_ALLOWED_A_LABEL.includes(event.action) ? 3 : 2;
      expect(args.length).toBeLessThanOrEqual(maxArgs);
      expect(args[2]).toBe(event.label);
    });

    it('does not log to Firebase outside the packaged apps', () => {
      isCordova.mockReturnValue(false);
      track(type);

      expect(cvaTrackEvent).not.toHaveBeenCalled();
    });
  });

  it('keeps the category and action of every event', () => {
    const sent = Object.keys(eventsMap).map((type) => {
      const { category, action } = track(type);
      return `${category} / ${action}`;
    });

    expect(sent.sort()).toEqual([
      'Editing / Create Board',
      'Editing / Create Tile',
      'Editing / Delete Tiles',
      'Editing / Edit Tiles',
      'Navigation / Change Board',
      'Navigation / Click Symbol',
      'Speech / Changed Pitch',
      'Speech / Changed Rate',
      'Speech / Changed Voice',
      'Speech / Click Output',
      'Speech / Start Speech'
    ]);
  });

  describe('labels that are allowed', () => {
    it('sends the pitch and the rate', () => {
      expect(track(CHANGE_PITCH).label).toBe(1.5);
      expect(track(CHANGE_RATE).label).toBe(0.75);
    });

    it.each([
      ['the name of an Azure voice', AZURE_VOICE, AZURE_VOICE],
      ['the source of a voice installed on the device', SYSTEM_VOICE, 'local'],
      ['the source of an ElevenLabs voice', ELEVEN_LABS_VOICE_ID, ELEVEN_LABS]
    ])('sends %s', (_, voiceURI, label) => {
      expect(track(CHANGE_VOICE, { voiceURI }).label).toBe(label);
      expect(cvaTrackEvent).toHaveBeenCalledWith(
        'Speech',
        'Changed Voice',
        label
      );
    });

    it('sends no label for a voice that is not in the loaded list', () => {
      const event = track(CHANGE_VOICE, { voiceURI: `${USER_TEXT} unknown` });

      expect(event).not.toHaveProperty('label');
      expect(cvaTrackEvent.mock.calls[0][2]).toBeUndefined();
    });
  });
});
