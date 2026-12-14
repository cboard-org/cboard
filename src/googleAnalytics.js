import { createLocation } from 'history';
import { matchPath } from 'react-router-dom';
import { isPackagedApp } from './cordova-util';

const measurementId = 'G-60S79265FY';
const sensitiveHistoryKey = 'cboard.sensitiveHistory';

function isSensitive({ pathname, hash }) {
  const routes = ['/activate', '/reset', '/login/:type/callback', '/access'];
  try {
    const paths = [pathname];
    if (hash.startsWith('#/')) {
      paths.push(createLocation(hash.slice(1)).pathname);
    }
    return paths.some((path) => matchPath(path, routes));
  } catch {
    return true;
  }
}

function hasSensitiveHistory() {
  try {
    if (sessionStorage.getItem(sensitiveHistoryKey) === '1') return true;
    // A read can succeed even when a full store prevented saving the flag.
    sessionStorage.setItem(sensitiveHistoryKey, '0');
    if (!document.referrer) return false;
    return isSensitive(createLocation(new URL(document.referrer).pathname));
  } catch {
    return true;
  }
}

export function initializeGoogleAnalytics(history, onConfigured) {
  const packaged = isPackagedApp();

  function start() {
    if (!packaged && hasSensitiveHistory()) return;

    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', measurementId);

    const script = document.createElement('script');
    script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
    document.head.appendChild(script);
    onConfigured();
  }

  if (packaged || !isSensitive(history.location)) return start();

  const stop = history.listen((location, action) => {
    if (action === 'REPLACE' && isSensitive(location)) return;
    stop();
    if (action === 'REPLACE') return start();

    // Back or Forward can restore the sensitive entry even after a reload.
    try {
      sessionStorage.setItem(sensitiveHistoryKey, '1');
    } catch {
      // Keep tracking off in this document if storage is full or blocked.
    }
  });
}
