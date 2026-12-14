import { createMiddleware } from 'redux-beacon';
import GoogleAnalyticsGtag from '@redux-beacon/google-analytics-gtag';
import offlineWeb from '@redux-beacon/offline-web';
import { matchPath } from 'react-router-dom';
import { isPackagedApp } from './cordova-util';
import boardEventsMap from './components/Board/Board.analytics';
import speechEventsMap from './providers/SpeechProvider/SpeechProvider.analytics';

const isConnected = (state) => state.app.isConnected;
const offlineStorage = offlineWeb(isConnected);

const eventsMap = {
  ...boardEventsMap,
  ...speechEventsMap
};

const measurementId = 'G-60S79265FY';
const sensitiveRoutes = [
  '/activate',
  '/reset',
  '/login/:type/callback',
  '/access'
];
let sendEvents;

function loadGoogleTag() {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () {
    window.dataLayer.push(arguments);
  };
  window.gtag('js', new Date());
  window.gtag('config', measurementId);
  sendEvents = GoogleAnalyticsGtag('UA-108091601-1');

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
  document.head.appendChild(script);
}

function isSensitive({ pathname, hash }) {
  const hashPath = hash.slice(1).split('?')[0];
  return (
    matchPath(pathname, sensitiveRoutes) || matchPath(hashPath, sensitiveRoutes)
  );
}

function hasSensitiveReferrer() {
  if (!document.referrer) return false;
  try {
    const { pathname } = new URL(document.referrer);
    return !!matchPath(decodeURI(pathname), sensitiveRoutes);
  } catch {
    return true;
  }
}

export function initializeGoogleAnalytics(history) {
  // The tag reads document.referrer even after the router replaces the URL.
  if (isPackagedApp() || hasSensitiveReferrer()) return;

  if (!isSensitive(history.location)) {
    loadGoogleTag();
    return;
  }

  // Sensitive web links open a new document. Only a replacement removes
  // the sensitive entry from history so Back can't expose it to the tag.
  const stop = history.listen((location, action) => {
    if (action === 'REPLACE' && isSensitive(location)) return;
    stop();
    if (action === 'REPLACE') loadGoogleTag();
  });
}

const track = (events) => sendEvents?.(events);
const gaMiddleware = createMiddleware(eventsMap, track, { offlineStorage });

const analyticsMiddleware = (store) => (next) => {
  const dispatch = gaMiddleware(store)(next);
  // Native event mappers report to Firebase independently of the web tag.
  if (isPackagedApp()) return dispatch;

  // Redux Beacon drains the offline queue on any connected action. Leave it
  // intact until the web tag can accept events.
  return (action) => (sendEvents ? dispatch(action) : next(action));
};

export default analyticsMiddleware;
