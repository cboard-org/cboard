import { applyMiddleware, createStore } from 'redux';
import thunk from 'redux-thunk';

import API from '../../../api/api';
import createReducer from '../../../reducers';
import { changeLang } from '../../../providers/LanguageProvider/LanguageProvider.actions';
import { updateNavigationSettings } from '../../App/App.actions';
import { LOGIN_SUCCESS, LOGOUT } from '../../Account/Login/Login.constants';
import { changeOutput } from '../Board.actions';

rs.mock('../../../api/api', () => ({
  __esModule: true,
  default: { improvePhrase: rs.fn() },
  improvePhraseAbortController: { abort: rs.fn() }
}));

// Simulate a reply already on the way when the next edit aborts the request.
function pendingReply() {
  let finish;
  API.improvePhrase.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  return async (phrase) => {
    finish({ phrase });
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
}

const enable = (improvePhraseActive) =>
  updateNavigationSettings({ improvePhraseActive });

describe('Improve Phrase', () => {
  let store;
  const board = () => store.getState().board;
  const change = (...labels) =>
    store.dispatch(changeOutput(labels.map((label) => ({ label }))));

  beforeEach(() => {
    API.improvePhrase.mockReset();
    store = createStore(createReducer(), applyMiddleware(thunk));
    store.dispatch(changeLang('en-US'));
    store.dispatch(enable(true));
  });

  it('hides the previous suggestion as soon as the user adds a refusal', async () => {
    const first = pendingReply();
    change('call', 'me');
    await first('Call me.');
    expect(board().improvedPhrase).toBe('Call me.');

    const second = pendingReply();
    change('do not', 'call', 'me');
    expect(board().improvedPhrase).toBe('');
    expect(API.improvePhrase).toHaveBeenLastCalledWith({
      phrase: 'do not call me',
      language: 'en-US'
    });
    await second('Do not call me.');
    expect(board().improvedPhrase).toBe('Do not call me.');
  });

  it.each(['Call me.', ''])(
    'ignores a late reply of "%s" after re-entering the same tiles',
    async (reply) => {
      const first = pendingReply();
      const second = pendingReply();
      change('call', 'me');
      change();
      change('call', 'me');
      await second('Please call me.');
      await first(reply);
      expect(board().improvedPhrase).toBe('Please call me.');
    }
  );

  it.each([
    ['a clear', []],
    ['deleting all but one tile', ['wait']]
  ])('keeps the suggestion empty after %s', async (_, labels) => {
    const first = pendingReply();
    change('call', 'me');
    change(...labels);
    await first('Call me.');
    expect(board().improvedPhrase).toBe('');
    expect(API.improvePhrase).toHaveBeenCalledTimes(1);
  });

  it('preserves a pending reply across unrelated settings changes', async () => {
    const reply = pendingReply();
    change('call', 'me');
    store.dispatch(updateNavigationSettings({ shareShowActive: true }));
    await reply('Call me.');
    expect(board().improvedPhrase).toBe('Call me.');
  });

  const transitions = [
    ['disabling and re-enabling', [enable(false), enable(true)]],
    [
      'switching languages and back',
      [changeLang('fr-FR'), changeLang('en-US')]
    ],
    ['logging in', [{ type: LOGIN_SUCCESS, payload: { id: 'new' } }]],
    [
      'replacing local boards on login',
      [
        {
          type: LOGIN_SUCCESS,
          payload: { id: 'new', discardLocalChanges: true }
        }
      ]
    ]
  ];

  it.each(transitions)(
    'clears the suggestion but keeps the tiles after %s',
    async (_, actions) => {
      const reply = pendingReply();
      change('call', 'me');
      await reply('Call me.');
      const tiles = board().output;
      actions.forEach((action) => store.dispatch(action));
      expect(board().improvedPhrase).toBe('');
      expect(board().output).toEqual(tiles);
    }
  );

  it.each([...transitions, ['logging out', [{ type: LOGOUT }]]])(
    'drops a pending reply after %s',
    async (_, actions) => {
      const reply = pendingReply();
      change('call', 'me');
      actions.forEach((action) => store.dispatch(action));
      await reply('Call me.');
      expect(board().improvedPhrase).toBe('');
    }
  );
});
