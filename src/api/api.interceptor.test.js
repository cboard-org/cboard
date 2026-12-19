import axios from 'axios';
import thunk from 'redux-thunk';
import { createStore, applyMiddleware } from 'redux';
import createReducer from '../reducers';
import {
  LOGIN_SUCCESS,
  LOGOUT
} from '../components/Account/Login/Login.constants';
import { getApiObjects } from '../components/Board/Board.actions';
import { ADD_BOARDS } from '../components/Board/Board.constants';
import { isLogged } from '../components/App/App.selectors';
import {
  API_URL,
  ARASAAC_BASE_PATH_API,
  GLOBALSYMBOLS_BASE_PATH_API,
  AZURE_VOICES_BASE_PATH_API
} from '../constants';
import history from '../history';
import { isAndroid } from '../cordova-util';

jest.mock('../history', () => ({ push: jest.fn() }));
jest.mock('../cordova-util', () => ({
  ...jest.requireActual('../cordova-util'),
  isAndroid: jest.fn(() => false)
}));

let mockStore;
jest.mock('../store', () => ({
  getStore: () => mockStore
}));

// Imported after the store and actions so the api <-> actions import cycle
// resolves with the default export defined.
// eslint-disable-next-line import/first
import API from './index';
// eslint-disable-next-line import/first
import * as LoginActions from '../components/Account/Login/Login.actions';

const MAX_REQUESTS = 10;
const LOCAL_BOARD = { id: 'local-board', name: 'Local', tiles: [] };

const make403 = (config) =>
  new axios.AxiosError('Forbidden', 'ERR_BAD_REQUEST', config, null, {
    status: 403,
    data: {},
    headers: {},
    config
  });

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('API response interceptor on 403', () => {
  let actions;
  let requested;
  let errorsByUrl;
  let forbidden;

  const configureAdapter = (isForbidden) => {
    API.axiosInstance.defaults.adapter = async (config) => {
      const url = axios.getUri(config);
      requested.push(url);
      if (requested.length > MAX_REQUESTS) {
        throw new Error('request cap exceeded: runaway loop');
      }
      if (isForbidden(config, url)) {
        const err = make403(config);
        errorsByUrl.push(err);
        throw err;
      }
      return { status: 200, data: {}, headers: {}, config, statusText: 'OK' };
    };
  };

  const logins = () =>
    mockStore.dispatch({
      type: LOGIN_SUCCESS,
      payload: { id: 'u1', authToken: 'tok', email: 'a@b.c' }
    });

  const addLocalBoard = () =>
    mockStore.dispatch({ type: ADD_BOARDS, boards: [LOCAL_BOARD] });

  it('ends board sync when the request reaches the browser timeout', async () => {
    jest.useFakeTimers();
    const originalXhr = global.XMLHttpRequest;
    const xhr = {
      open: jest.fn(),
      setRequestHeader: jest.fn(),
      send() {
        setTimeout(() => this.ontimeout(), this.timeout);
      }
    };
    global.XMLHttpRequest = jest.fn(() => xhr);
    try {
      API.axiosInstance.defaults.adapter = 'xhr';
      logins();
      const pending = mockStore.dispatch(getApiObjects('timeout test'));
      expect(mockStore.getState().board.isSyncing).toBe(true);
      expect(xhr.timeout).toBe(30_000);
      jest.advanceTimersByTime(29_999);
      expect(mockStore.getState().board.isSyncing).toBe(true);
      jest.advanceTimersByTime(1);
      await pending;
      expect(mockStore.getState().board.isSyncing).toBe(false);
      expect(mockStore.getState().board.isFetching).toBe(false);
      expect(console.error).toHaveBeenCalledWith('timeout of 30000ms exceeded');
      expect(logoutCount()).toBe(0);
    } finally {
      global.XMLHttpRequest = originalXhr;
      jest.useRealTimers();
    }
  });

  it('allows 60 seconds for board batches and both upload entry points', async () => {
    logins();
    const adapter = jest.fn(async (config) => ({
      status: 200,
      data: { url: 'https://example.com/image.png' },
      headers: {},
      config
    }));
    API.axiosInstance.defaults.adapter = adapter;

    await API.getBoardsByIds(['board1']);
    await API.uploadFile(
      new Blob(['image'], { type: 'image/png' }),
      'image.png'
    );
    await API.uploadFromDataURL('data:image/png;base64,AAAA', 'image.png');

    expect(adapter.mock.calls.map(([config]) => config.timeout)).toEqual([
      60_000, 60_000, 60_000
    ]);
  });

  const logoutCount = () => actions.filter((t) => t === LOGOUT).length;

  beforeEach(() => {
    actions = [];
    requested = [];
    errorsByUrl = [];
    const recorder = () => (next) => (action) => {
      if (action && action.type) actions.push(action.type);
      return next(action);
    };
    mockStore = createStore(createReducer(), applyMiddleware(thunk, recorder));
    forbidden = () => false;
    configureAdapter((config, url) => forbidden(config, url));
    history.push.mockClear();
    isAndroid.mockReturnValue(false);
    delete window.FirebasePlugin;
    delete window.facebookConnectPlugin;
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const expectSessionIntact = () => {
    const { app, board } = mockStore.getState();
    expect(isLogged(mockStore.getState())).toBe(true);
    expect(app.userData.id).toBe('u1');
    expect(board.boards.map((b) => b.id)).toContain(LOCAL_BOARD.id);
    expect(board.syncMeta[LOCAL_BOARD.id]).toBeDefined();
    expect(logoutCount()).toBe(0);
    expect(history.push).not.toHaveBeenCalled();
  };

  describe('third-party hosts', () => {
    beforeEach(() => {
      logins();
      addLocalBoard();
      actions = [];
    });

    it('keeps the session when the Azure voices list returns 403', async () => {
      forbidden = (c, url) => url.startsWith(AZURE_VOICES_BASE_PATH_API);
      await expect(API.getAzureVoices()).resolves.toEqual([]);
      expect(errorsByUrl).toHaveLength(1);
      expectSessionIntact();
    });

    it('keeps the session when ARASAAC returns 403', async () => {
      const url = `${ARASAAC_BASE_PATH_API}pictograms/en/search/x`;
      forbidden = (c, u) => u === url;
      await expect(API.axiosInstance.get(url)).rejects.toBe(errorsByUrl[0]);
      expect(errorsByUrl).toHaveLength(1);
      expectSessionIntact();
    });

    it('keeps the session when Global Symbols returns 403', async () => {
      const url = `${GLOBALSYMBOLS_BASE_PATH_API}symbols/search?query=x`;
      forbidden = (c, u) => u === url;
      let caught;
      await API.axiosInstance.get(url).catch((e) => (caught = e));
      expect(caught).toBe(errorsByUrl[0]);
      expectSessionIntact();
    });

    it.each([
      ['a look-alike host', API_URL.replace('//', '//evil.') + 'user'],
      [
        'a look-alike suffix host',
        API_URL.replace(/\/$/, '') + '.evil.example/'
      ]
    ])('keeps the session for %s', async (name, url) => {
      forbidden = () => true;
      let caught;
      await API.axiosInstance.get(url).catch((e) => (caught = e));
      expect(caught).toBe(errorsByUrl[0]);
      expectSessionIntact();
    });

    it('rejects with the original error when the 403 has no config', async () => {
      const bare = new axios.AxiosError('Forbidden', 'ERR_BAD_REQUEST');
      bare.response = { status: 403, data: {}, headers: {} };
      API.axiosInstance.defaults.adapter = async () => {
        throw bare;
      };
      let caught;
      await API.axiosInstance.get('/user').catch((e) => (caught = e));
      expect(caught).toBe(bare);
      expectSessionIntact();
    });
  });

  describe('Cboard API', () => {
    it('logs out once on a relative 403 while logged in', async () => {
      logins();
      addLocalBoard();
      forbidden = (c, url) => url === `${API_URL}user`;
      let caught;
      await API.axiosInstance.get('/user').catch((e) => (caught = e));
      await flush();
      expect(caught).toBe(errorsByUrl[0]);
      expect(caught.response.status).toBe(403);
      expect(logoutCount()).toBe(1);
      const { app, board } = mockStore.getState();
      expect(app.userData).toEqual({});
      expect(board.boards.map((b) => b.id)).not.toContain(LOCAL_BOARD.id);
      expect(history.push).toHaveBeenCalledTimes(1);
      expect(history.push).toHaveBeenCalledWith('/login-signup/');
    });

    it('logs out on an absolute URL starting with API_URL', async () => {
      logins();
      forbidden = (c, url) => url === `${API_URL}user`;
      await API.axiosInstance.get(`${API_URL}user`).catch(() => {});
      await flush();
      expect(logoutCount()).toBe(1);
      expect(history.push).toHaveBeenCalledWith('/login-signup/');
    });

    it('does not log out a guest on a 403 from /location and makes one request', async () => {
      forbidden = () => true;
      await expect(API.getUserLocation()).rejects.toBe(errorsByUrl[0]);
      await flush();
      expect(logoutCount()).toBe(0);
      expect(requested).toHaveLength(1);
      expect(history.push).not.toHaveBeenCalled();
    });

    it('logs out once and does not loop when every request returns 403', async () => {
      logins();
      forbidden = () => true;
      await API.axiosInstance.get('/user').catch(() => {});
      await flush();
      expect(logoutCount()).toBe(1);
      expect(requested.filter((u) => u.endsWith('/location'))).toHaveLength(1);
      expect(requested.length).toBeLessThanOrEqual(2);
    });

    it('logs out once for overlapping 403s, and again later after a new login', async () => {
      logins();
      forbidden = (c, url) => url !== `${API_URL}location`;
      await Promise.all([
        API.axiosInstance.get('/user').catch(() => {}),
        API.axiosInstance.get('/boards').catch(() => {})
      ]);
      await flush();
      expect(logoutCount()).toBe(1);

      logins();
      await API.axiosInstance.get('/user').catch(() => {});
      await flush();
      expect(logoutCount()).toBe(2);
    });
    it('does not start a second logout while one is still pending', async () => {
      logins();
      forbidden = (c, url) => url === `${API_URL}user`;
      let release;
      const pending = new Promise((resolve) => (release = resolve));
      const logoutSpy = jest
        .spyOn(LoginActions, 'logout')
        .mockImplementation(() => () => pending);
      try {
        await API.axiosInstance.get('/user').catch(() => {});
        await API.axiosInstance.get('/user').catch(() => {});
        expect(isLogged(mockStore.getState())).toBe(true);
        expect(logoutSpy).toHaveBeenCalledTimes(1);
      } finally {
        release();
        await flush();
      }
      await API.axiosInstance.get('/user').catch(() => {});
      expect(logoutSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('Android plugin teardown', () => {
    const setup = () => {
      isAndroid.mockReturnValue(true);
      logins();
      forbidden = (c, url) => url === `${API_URL}user`;
    };
    const run = async () => {
      let caught;
      await API.axiosInstance.get('/user').catch((e) => (caught = e));
      await flush();
      return caught;
    };

    it('calls both plugins when present', async () => {
      setup();
      window.FirebasePlugin = { unregister: jest.fn() };
      window.facebookConnectPlugin = { logout: jest.fn() };
      const caught = await run();
      expect(window.FirebasePlugin.unregister).toHaveBeenCalledTimes(1);
      expect(window.facebookConnectPlugin.logout).toHaveBeenCalledTimes(1);
      expect(logoutCount()).toBe(1);
      expect(caught).toBe(errorsByUrl[0]);
    });

    it.each([
      [
        'FirebasePlugin global',
        () => ({ facebookConnectPlugin: { logout: jest.fn() } })
      ],
      [
        'facebookConnectPlugin global',
        () => ({ FirebasePlugin: { unregister: jest.fn() } })
      ],
      [
        'FirebasePlugin.unregister method',
        () => ({
          FirebasePlugin: {},
          facebookConnectPlugin: { logout: jest.fn() }
        })
      ],
      [
        'facebookConnectPlugin.logout method',
        () => ({
          FirebasePlugin: { unregister: jest.fn() },
          facebookConnectPlugin: {}
        })
      ]
    ])(
      'still logs out and rejects with the HTTP error without %s',
      async (n, plugins) => {
        setup();
        Object.assign(window, plugins());
        const caught = await run();
        expect(caught).toBe(errorsByUrl[0]);
        expect(caught).not.toBeInstanceOf(TypeError);
        expect(logoutCount()).toBe(1);
        expect(history.push).toHaveBeenCalledWith('/login-signup/');
      }
    );

    it('still logs out and keeps the HTTP error when a plugin throws', async () => {
      setup();
      window.FirebasePlugin = {
        unregister: jest.fn(() => {
          throw new Error('boom');
        })
      };
      window.facebookConnectPlugin = { logout: jest.fn() };
      const caught = await run();
      expect(caught).toBe(errorsByUrl[0]);
      expect(logoutCount()).toBe(1);
      logins();
      await run();
      expect(logoutCount()).toBe(2);
    });
  });
});
