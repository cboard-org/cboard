import { createMiddleware } from 'redux-beacon';
import GoogleAnalyticsGtag from '@redux-beacon/google-analytics-gtag';
import offlineWeb from '@redux-beacon/offline-web';
import { isPackagedApp } from './cordova-util';
import { initializeGoogleAnalytics } from './googleAnalytics';
import boardEventsMap from './components/Board/Board.analytics';
import speechEventsMap from './providers/SpeechProvider/SpeechProvider.analytics';

const isConnected = (state) => state.app.isConnected;
const offlineStorage = offlineWeb(isConnected);

const eventsMap = {
  ...boardEventsMap,
  ...speechEventsMap
};

export default function createAnalyticsMiddleware(history) {
  // Native event mappers send directly to Firebase.
  if (isPackagedApp()) return createMiddleware(eventsMap, () => {});

  return (store) => (next) => {
    // Even an unrelated action can drain Redux Beacon's offline queue.
    let dispatch = next;
    initializeGoogleAnalytics(history, () => {
      const ga = GoogleAnalyticsGtag('UA-108091601-1');
      const beacon = createMiddleware(eventsMap, ga, { offlineStorage });
      dispatch = beacon(store)(next);
    });
    return (action) => dispatch(action);
  };
}
