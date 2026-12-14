import axios from 'axios';
import history from '../history';
import { alpha2ToAlpha3T } from '@cospired/i18n-iso-languages';
import {
  API_URL,
  ARASAAC_BASE_PATH_API,
  GLOBALSYMBOLS_BASE_PATH_API,
  AZURE_VOICES_BASE_PATH_API,
  AZURE_SPEECH_SUBSCR_KEY
} from '../constants';
import { getStore } from '../store';
import {
  convertMediaUrlToCDN,
  dataURLtoBlob,
  isDataURL,
  isLocalFileURL
} from '../helpers';
import { logout } from '../components/Account/Login/Login.actions.js';
import { cvaFileToBlob, isAndroid } from '../cordova-util';
import { isLogged } from '../components/App/App.selectors';

const BASE_URL = API_URL;
const REQUEST_TIMEOUT_MS = 30_000;
const BULK_REQUEST_TIMEOUT_MS = 60_000;
const LOCAL_COMMUNICATOR_ID = 'cboard_default';

const FILE_NOT_FOUND_ERR = 1;
const FILE_ENCODING_ERR = 5;
const isUnrecoverableFileError = (error) =>
  !!error &&
  (error.code === FILE_NOT_FOUND_ERR || error.code === FILE_ENCODING_ERR);
export let improvePhraseAbortController;

let isLogoutInFlight = false;

const teardownAndroidPlugins = () => {
  if (!isAndroid()) return;
  try {
    window.FirebasePlugin?.unregister?.();
    window.facebookConnectPlugin?.logout?.(
      (msg) => console.log('disconnect facebook msg' + msg),
      (msg) => console.log('error facebook disconnect msg' + msg)
    );
  } catch (err) {
    console.error(err);
  }
};

const getUserData = () => {
  const store = getStore();
  const {
    app: { userData }
  } = store.getState();

  return userData;
};

const getSubscriberId = () => {
  const store = getStore();
  const {
    subscription: { subscriberId }
  } = store.getState();
  return subscriberId;
};

const getAuthToken = () => {
  const userData = getUserData() || {};
  return userData.authToken || null;
};

const getQueryParameters = (obj = {}) => {
  return Object.keys(obj)
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(obj[k])}`)
    .join('&');
};

class API {
  constructor(config = {}) {
    this.axiosInstance = axios.create({
      baseURL: BASE_URL,
      timeout: REQUEST_TIMEOUT_MS,
      ...config
    });
    this.axiosInstance.interceptors.response.use(
      (response) => response,
      (error) => {
        if (
          error.response?.status === 403 &&
          !isLogoutInFlight &&
          isLogged(getStore().getState()) &&
          this.isCboardApiRequest(error.config)
        ) {
          isLogoutInFlight = true;
          let logoutDone;
          try {
            teardownAndroidPlugins();
            logoutDone = getStore().dispatch(logout());
            history.push('/login-signup/');
          } catch (err) {
            console.error(err);
          }
          Promise.resolve(logoutDone)
            .catch((err) => console.error(err))
            .finally(() => {
              isLogoutInFlight = false;
            });
        }
        return Promise.reject(error);
      }
    );
  }

  // True only for requests that target the Cboard API: relative paths or
  // absolute URLs under API_URL. axios keeps the instance baseURL in
  // config even for absolute third-party URLs, so it can't be used to tell.
  isCboardApiRequest(config) {
    if (!config) return false;
    try {
      const api = new URL(BASE_URL);
      const target = new URL(this.axiosInstance.getUri(config), BASE_URL);
      return (
        target.origin === api.origin && target.pathname.startsWith(api.pathname)
      );
    } catch (err) {
      return false;
    }
  }

  async getLanguage(lang) {
    try {
      const { status, data } = await this.axiosInstance.get(
        `/languages/${lang}`
      );
      if (status === 200) return data;
      return null;
    } catch (err) {
      return null;
    }
  }

  async getAzureVoices() {
    const azureVoicesListPath = `${AZURE_VOICES_BASE_PATH_API}list`;
    const headers = {
      'Ocp-Apim-Subscription-Key': AZURE_SPEECH_SUBSCR_KEY
    };
    try {
      const { status, data } = await this.axiosInstance.get(
        azureVoicesListPath,
        { headers }
      );
      if (status === 200) return data;
      return [];
    } catch (err) {
      console.error(err.message);
      return [];
    }
  }

  async arasaacPictogramsSearch(locale, searchText) {
    const pictogSearchTextPath = `${ARASAAC_BASE_PATH_API}pictograms/${locale}/search/${searchText}`;
    try {
      const { status, data } =
        await this.axiosInstance.get(pictogSearchTextPath);
      if (status === 200) return data;
      return [];
    } catch (err) {
      return [];
    }
  }
  async arasaacPictogramsGetImageUrl(pictogGetTextPath) {
    try {
      const { status, data } = await this.axiosInstance.get(pictogGetTextPath);
      if (status === 200) return data.image;
      return '';
    } catch (err) {
      return '';
    }
  }

  async globalsymbolsPictogramsSearch(locale, searchText) {
    let language = 'eng';
    if (locale.length === 3) {
      language = locale;
    }
    if (locale.length === 2) {
      language = alpha2ToAlpha3T(locale);
    }
    const pictogSearchTextPath = `${GLOBALSYMBOLS_BASE_PATH_API}labels/search/?query=${searchText}&language=${language}&language_iso_format=639-3&limit=20`;
    try {
      const { status, data } =
        await this.axiosInstance.get(pictogSearchTextPath);
      if (status === 200) return data;
      return [];
    } catch (err) {
      return [];
    }
  }

  async login(email, password) {
    const { data } = await this.axiosInstance.post('/user/login', {
      email,
      password
    });

    return data;
  }

  async forgot(email) {
    const { data } = await this.axiosInstance.post('/user/forgot', {
      email
    });

    return data;
  }

  async storePassword(userid, password, url) {
    const { data } = await this.axiosInstance.post('/user/store-password', {
      userid: userid,
      token: url,
      password: password
    });

    return data;
  }

  async oAuthLogin(type, query) {
    if (type === 'apple' || type === 'apple-web') {
      const authCode = query?.substring(1);
      const { data } = await this.axiosInstance.post(
        `/login/${type}/callback`,
        {
          state: 'cordova',
          code: authCode
        }
      );
      return data;
    }
    const { data } = await this.axiosInstance.get(
      `/login/${type}/callback${query}`
    );
    return data;
  }

  async getUserData(userId) {
    const authToken = getAuthToken();
    const headers = {
      Authorization: `Bearer ${authToken}`
    };

    const { data } = await this.axiosInstance.get(`/user/${userId}`, {
      headers
    });
    return data;
  }

  async getBoards({
    page = 1,
    limit = 10,
    offset = 0,
    sort = '-_id',
    search = ''
  } = {}) {
    const query = getQueryParameters({ page, limit, offset, sort, search });
    const url = `/board?${query}`;
    const { data } = await this.axiosInstance.get(url);
    return data;
  }

  async getPublicBoards({
    page = 1,
    limit = 10,
    offset = 0,
    sort = '-_id',
    search = ''
  } = {}) {
    const query = getQueryParameters({ page, limit, offset, sort, search });
    const url = `/board/public?${query}`;
    const { data } = await this.axiosInstance.get(url);
    return data;
  }

  async getMyBoards({
    page = 1,
    limit = 10,
    offset = 0,
    sort = '-_id',
    search = ''
  } = {}) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    const { email } = getUserData();
    const headers = {
      Authorization: `Bearer ${authToken}`
    };

    const query = getQueryParameters({ page, limit, offset, sort, search });
    const url = `/board/byemail/${email}?${query}`;

    const { data } = await this.axiosInstance.get(url, { headers });
    return data;
  }

  // Fetch the full bodies of a specific set of boards in a single request.
  // POST (not GET) because the id list can be large enough to blow past URL
  // length limits on a fresh-device sync.
  async getBoardsByIds(ids = []) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    const headers = {
      Authorization: `Bearer ${authToken}`
    };

    const { data } = await this.axiosInstance.post(
      `/board/byids`,
      { ids },
      { headers, timeout: BULK_REQUEST_TIMEOUT_MS }
    );
    return data;
  }

  async getBoardsSync() {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    const { email } = getUserData();
    const headers = {
      Authorization: `Bearer ${authToken}`
    };

    const { data } = await this.axiosInstance.get(`/board/sync/${email}`, {
      headers
    });
    return data;
  }

  async getCommunicators({
    page = 1,
    limit = 10,
    offset = 0,
    sort = '-_id',
    search = ''
  } = {}) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    const { email } = getUserData();
    const headers = {
      Authorization: `Bearer ${authToken}`
    };

    const query = getQueryParameters({ page, limit, offset, sort, search });
    const url = `/communicator/byemail/${email}?${query}`;

    const { data } = await this.axiosInstance.get(url, { headers });
    return data;
  }

  async getBoard(id) {
    // Public boards load anonymously; the token lets owners read private boards.
    const authToken = getAuthToken();
    const headers =
      authToken && authToken.length
        ? { Authorization: `Bearer ${authToken}` }
        : undefined;
    const { data } = await this.axiosInstance.get(`/board/${id}`, {
      headers
    });
    return data;
  }

  async getCbuilderBoard(id) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request', {
        cause: 401
      });
    }
    const headers = {
      Authorization: `Bearer ${authToken}`
    };
    const { data } = await this.axiosInstance.get(`/board/cbuilder/${id}`, {
      headers
    });
    return data;
  }

  async getSettings() {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    const headers = {
      Authorization: `Bearer ${authToken}`
    };

    const { data } = await this.axiosInstance.get(`/settings`, { headers });
    return data;
  }

  async updateSettings(newSettings = {}) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    const headers = {
      Authorization: `Bearer ${authToken}`
    };

    const { data } = await this.axiosInstance.post(`/settings`, newSettings, {
      headers
    });

    return data;
  }

  async updateUser(user) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    const headers = {
      Authorization: `Bearer ${authToken}`
    };

    const { data } = await this.axiosInstance.put(`/user/${user.id}`, user, {
      headers
    });

    return data;
  }

  async createBoard(board) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }
    const headers = {
      Authorization: `Bearer ${authToken}`
    };

    const { data } = await this.axiosInstance.post(`/board`, board, {
      headers
    });
    return data;
  }

  async updateBoard(board) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    const headers = {
      Authorization: `Bearer ${authToken}`
    };

    const { data } = await this.axiosInstance.put(`/board/${board.id}`, board, {
      headers
    });

    return data;
  }

  async deleteBoard(boardId) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    const headers = {
      Authorization: `Bearer ${authToken}`
    };

    const { data } = await this.axiosInstance.delete(`/board/${boardId}`, {
      headers
    });

    return data;
  }

  async boardReport(reportedBoardData) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    const headers = {
      Authorization: `Bearer ${authToken}`
    };

    const { data } = await this.axiosInstance.post(
      `/board/report`,
      reportedBoardData,
      { headers }
    );
    return data;
  }

  async tryUploadDataURL(dataURL, filename, checkExtension = false) {
    let blob;
    try {
      blob = dataURLtoBlob(dataURL);
    } catch (e) {
      return { url: null, unrecoverable: true };
    }
    let name = filename;
    if (checkExtension) {
      const extension = (blob.type.split('/')[1] || 'png').toLowerCase();
      name = `${filename}.${extension}`;
    }
    try {
      const url = await this.uploadFile(blob, name);
      return { url, unrecoverable: false };
    } catch (e) {
      return { url: null, unrecoverable: false };
    }
  }

  async uploadFromDataURL(dataURL, filename, checkExtension = false) {
    const { url } = await this.tryUploadDataURL(
      dataURL,
      filename,
      checkExtension
    );
    return url;
  }

  async uploadTileImageMedia(tile) {
    if (isDataURL(tile.image)) {
      const { url, unrecoverable } = await this.tryUploadDataURL(
        tile.image,
        tile.id,
        true
      );
      return { attempted: true, url, unrecoverable };
    }

    if (isLocalFileURL(tile.image) && isAndroid()) {
      const resolved = await new Promise((resolve) => {
        window.resolveLocalFileSystemURL(
          tile.image,
          (fileEntry) => {
            fileEntry.file(
              (file) => resolve({ file }),
              (error) => resolve({ error })
            );
          },
          (error) => resolve({ error })
        );
      });
      if (!resolved.file) {
        return {
          attempted: true,
          url: null,
          unrecoverable: isUnrecoverableFileError(resolved.error)
        };
      }

      let realBlob;
      try {
        realBlob = await cvaFileToBlob(resolved.file, 'image/png');
      } catch (e) {
        return { attempted: true, url: null, unrecoverable: true };
      }

      try {
        const segments = tile.image.split('/');
        const name = segments[segments.length - 1] || tile.id;
        const url = await this.uploadFile(realBlob, name);
        return { attempted: true, url, unrecoverable: false };
      } catch (e) {
        return { attempted: true, url: null, unrecoverable: false };
      }
    }

    return { attempted: false, url: null, unrecoverable: false };
  }

  async uploadTileSoundMedia(tile) {
    if (isDataURL(tile.sound)) {
      const mime =
        tile.sound.match(/^data:(audio\/[^;,]+)/i)?.[1]?.toLowerCase() ??
        'audio/mpeg';
      const ext = mime === 'audio/mpeg' ? 'mp3' : mime.split('/')[1] || 'mp3';
      const { url, unrecoverable } = await this.tryUploadDataURL(
        tile.sound,
        `${tile.id}.${ext}`
      );
      return { attempted: true, url, unrecoverable };
    }

    return { attempted: false, url: null, unrecoverable: false };
  }

  async uploadBoardCaptionMedia(board) {
    if (isDataURL(board?.caption)) {
      const { url, unrecoverable } = await this.tryUploadDataURL(
        board.caption,
        board.id,
        true
      );
      return { attempted: true, url, unrecoverable };
    }

    return { attempted: false, url: null, unrecoverable: false };
  }

  async uploadBoardLocalMedia(board) {
    const tiles = board?.tiles || [];
    const targets = tiles.filter(
      (tile) =>
        isDataURL(tile?.image) ||
        isLocalFileURL(tile?.image) ||
        isDataURL(tile?.sound)
    );

    const captionIsTarget = isDataURL(board?.caption);

    if (!targets.length && !captionIsTarget) {
      return { board, hadFailure: false };
    }

    const tileUpdates = {};
    let hadFailure = false;

    const applyMedia = (result, apply) => {
      if (!result.attempted) return;
      if (result.url) apply(result.url);
      else if (result.unrecoverable) apply('');
      else hadFailure = true;
    };

    const captionPromise = captionIsTarget
      ? this.uploadBoardCaptionMedia(board)
      : null;

    const uploadTarget = async (tile) => {
      try {
        const [image, sound] = await Promise.all([
          this.uploadTileImageMedia(tile),
          this.uploadTileSoundMedia(tile)
        ]);

        const update = {};
        applyMedia(image, (url) => (update.image = url));
        applyMedia(sound, (url) => (update.sound = url));

        if (Object.keys(update).length) {
          tileUpdates[tile.id] = update;
        }
      } catch (e) {
        hadFailure = true;
      }
    };

    const CONCURRENCY = 5;
    for (let i = 0; i < targets.length; i += CONCURRENCY) {
      await Promise.all(targets.slice(i, i + CONCURRENCY).map(uploadTarget));
    }

    const sanitizedBoard = {
      ...board,
      tiles: tiles.map((tile) => {
        const update = tileUpdates[tile?.id];
        return update ? { ...tile, ...update } : tile;
      })
    };

    if (captionPromise) {
      applyMedia(await captionPromise, (url) => (sanitizedBoard.caption = url));
    }

    return { board: sanitizedBoard, hadFailure };
  }

  async uploadFile(file, filename) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    const headers = {
      Authorization: `Bearer ${authToken}`,
      'Content-Type': 'multipart/form-data'
    };

    const formData = new FormData();
    formData.append('file', file, filename);
    const response = await this.axiosInstance.post('media', formData, {
      headers,
      timeout: BULK_REQUEST_TIMEOUT_MS
    });

    const url = response.data.url;
    return (url && convertMediaUrlToCDN(url)) || url;
  }

  async createCommunicator(communicator) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    let data = {};
    let response = {};
    const headers = {
      Authorization: `Bearer ${authToken}`
    };

    const communicatorToPost = { ...communicator };
    delete communicatorToPost.id;
    const { name, email } = getUserData();
    communicatorToPost.email = email;
    communicatorToPost.author = name;
    response = await this.axiosInstance.post(
      `/communicator`,
      communicatorToPost,
      { headers }
    );
    data = response.data.communicator;
    return data;
  }

  async updateCommunicator(communicator) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    let data = {};
    let response = {};
    const headers = {
      Authorization: `Bearer ${authToken}`
    };

    const isLocalCommunicator =
      communicator.id && communicator.id === LOCAL_COMMUNICATOR_ID;

    if (isLocalCommunicator) {
      const communicatorToPost = { ...communicator };
      delete communicatorToPost.id;
      const { name, email } = getUserData();
      communicatorToPost.email = email;
      communicatorToPost.author = name;
      response = await this.axiosInstance.post(
        `/communicator`,
        communicatorToPost,
        { headers }
      );
      data = response.data.communicator;
    } else {
      response = await this.axiosInstance.put(
        `/communicator/${communicator.id}`,
        communicator,
        { headers }
      );
      data = response.data;
    }

    return data;
  }

  async analyticsReport(report) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }
    const headers = {
      Authorization: `Bearer ${authToken}`
    };

    const { data } = await this.axiosInstance.post(
      `/analytics/batchGet`,
      report,
      {
        headers
      }
    );
    return data;
  }

  async getUserLocation() {
    const { data } = await this.axiosInstance.get(`/location`);
    return data;
  }

  async getSubscriber(userId = getUserData().id, requestOrigin = 'unknown') {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }
    const headers = {
      Authorization: `Bearer ${authToken}`,
      requestOrigin,
      purchaseVersion: '1.0.0'
    };
    const { data } = await this.axiosInstance.get(`/subscriber/${userId}`, {
      headers
    });

    if (data && !data.success) {
      throw data;
    }

    return data;
  }

  async createSubscriber(subscriber = {}) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    const headers = {
      Authorization: `Bearer ${authToken}`
    };
    const { data } = await this.axiosInstance.post(`/subscriber`, subscriber, {
      headers
    });
    return data;
  }

  async cancelPlan(subscriptionId = '') {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }
    const data = { reason: 'User cancelled the subscription' };

    const headers = {
      Authorization: `Bearer ${authToken}`
    };
    const res = await this.axiosInstance.post(
      `/subscriber/cancel/${subscriptionId}`,
      { data },
      { headers }
    );
    return res;
  }

  async postTransaction(transaction = {}) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    const headers = {
      Authorization: `Bearer ${authToken}`
    };
    const subscriberId = getSubscriberId();
    if (!subscriberId) throw new Error('No subscriber id supplied');

    const { data } = await this.axiosInstance.post(
      `/subscriber/${subscriberId}/transaction`,
      transaction,
      {
        headers
      }
    );
    return data;
  }

  async updateSubscriber(subscriber = {}) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    const headers = {
      Authorization: `Bearer ${authToken}`
    };
    const subscriberId = getSubscriberId();
    if (!subscriberId) throw new Error('No subscriber id supplied');

    const { data } = await this.axiosInstance.patch(
      `/subscriber/${subscriberId}`,
      subscriber,
      {
        headers
      }
    );
    return data;
  }

  async listSubscriptions() {
    const { data } = await this.axiosInstance.get(`/subscription/list`);
    return data;
  }

  async deleteAccount() {
    const userId = getUserData().id;
    if (userId) {
      const authToken = getAuthToken();
      if (!(authToken && authToken.length)) {
        throw new Error('Need to be authenticated to perform this request');
      }

      const headers = {
        Authorization: `Bearer ${authToken}`
      };
      const { data } = await this.axiosInstance.delete(`/account/${userId}`, {
        headers
      });
      return data;
    }
  }

  async improvePhrase({ phrase, language }) {
    const authToken = getAuthToken();
    if (!(authToken && authToken.length)) {
      throw new Error('Need to be authenticated to perform this request');
    }

    try {
      const headers = {
        Authorization: `Bearer ${authToken}`
      };
      improvePhraseAbortController = new AbortController();
      const { data } = await this.axiosInstance.post(
        `/gpt/edit`,
        { phrase, language },
        {
          headers,
          signal: improvePhraseAbortController.signal
        }
      );
      return data;
    } catch (error) {
      if (error.message !== 'canceled') console.error(error);
      return { phrase: '' };
    }
  }
}

const API_INSTANCE = new API({});

export default API_INSTANCE;
