import { createLocation } from 'history';
import { matchPath } from 'react-router-dom';

const measurementId = 'G-60S79265FY';

function isSensitive({ pathname, hash }) {
  const routes = ['/activate', '/reset', '/login/:type/callback', '/access'];
  try {
    const paths = [pathname];
    if (hash.startsWith('#/')) {
      paths.push(createLocation(hash.slice(1)).pathname);
    }
    if (document.referrer) {
      paths.push(decodeURI(new URL(document.referrer).pathname));
    }
    return paths.some((path) => matchPath(path, routes));
  } catch {
    return true;
  }
}

export function initializeGoogleAnalytics(history, onConfigured) {
  function start() {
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

  if (!isSensitive(history.location)) return start();

  // Only a replacement prevents Back from exposing the sensitive entry.
  const stop = history.listen((location, action) => {
    if (action === 'REPLACE' && isSensitive(location)) return;
    stop();
    if (action === 'REPLACE') start();
  });
}
