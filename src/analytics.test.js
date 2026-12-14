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

// `type`, `action`, `event_category` and `event_label` are what trackEvent
// produces from an event's action, category and label.
const ALLOWED_EVENT_KEYS = ['type', 'action', 'event_category', 'event_label'];

const eventsMap = { ...boardEventsMap, ...speechEventsMap };

// Stands in for anything the user wrote: a phrase, a tile label, a board name.
const USER_TEXT = 'zorblat-user-text';
const SYSTEM_VOICE = 'Google US English';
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
      { voiceURI: ELEVEN_LABS_VOICE_ID, voiceSource: ELEVEN_LABS }
    ]
  }
};

// One action per mapped type, with the user's text in every field it can hold.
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
  const event = eventsMap[type]({ type, ...action }, state, state);
  // Drop keys trackEvent sets to undefined: they are not sent.
  return JSON.parse(JSON.stringify(event));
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

      expect(event.type).toBe('event');
      expect(typeof event.action).toBe('string');
      expect(typeof event.event_category).toBe('string');
      const allowedKeys = EVENTS_ALLOWED_A_LABEL.includes(event.action)
        ? ALLOWED_EVENT_KEYS
        : ALLOWED_EVENT_KEYS.filter((key) => key !== 'event_label');
      expect(allowedKeys).toEqual(expect.arrayContaining(Object.keys(event)));
      expect(JSON.stringify(event)).not.toContain(USER_TEXT);
    });

    it('logs the same category, action and label to Firebase', () => {
      const event = track(type);

      expect(cvaTrackEvent).toHaveBeenCalledTimes(1);
      const [category, action, label, ...rest] = cvaTrackEvent.mock.calls[0];
      expect(category).toBe(event.event_category);
      expect(action).toBe(event.action);
      expect(label).toBe(event.event_label);
      expect(rest).toEqual([]);
    });

    it('does not log to Firebase outside the packaged apps', () => {
      isCordova.mockReturnValue(false);
      track(type);

      expect(cvaTrackEvent).not.toHaveBeenCalled();
    });
  });

  it('keeps the category and action of every event', () => {
    const sent = Object.keys(eventsMap).map((type) => {
      const { event_category, action } = track(type);
      return `${event_category} / ${action}`;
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
      expect(track(CHANGE_PITCH).event_label).toBe(1.5);
      expect(track(CHANGE_RATE).event_label).toBe(0.75);
    });

    it('sends the name of a system voice', () => {
      expect(track(CHANGE_VOICE).event_label).toBe(SYSTEM_VOICE);
      expect(cvaTrackEvent).toHaveBeenCalledWith(
        'Speech',
        'Changed Voice',
        SYSTEM_VOICE
      );
    });

    it('sends the source of an ElevenLabs voice, not its id', () => {
      const event = track(CHANGE_VOICE, { voiceURI: ELEVEN_LABS_VOICE_ID });

      expect(event.event_label).toBe(ELEVEN_LABS);
      expect(cvaTrackEvent).toHaveBeenCalledWith(
        'Speech',
        'Changed Voice',
        ELEVEN_LABS
      );
    });

    it('sends no label for a voice that is not in the loaded list', () => {
      const event = track(CHANGE_VOICE, { voiceURI: 'zorblat-unknown-voice' });

      expect(event).not.toHaveProperty('event_label');
      expect(cvaTrackEvent).toHaveBeenCalledWith(
        'Speech',
        'Changed Voice',
        undefined
      );
    });
  });
});
