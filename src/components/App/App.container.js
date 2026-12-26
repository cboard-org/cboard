import React, { Component } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { injectIntl, intlShape } from 'react-intl';

import registerServiceWorker from '../../registerServiceWorker';
import { showNotification } from '../Notifications/Notifications.actions';
import { isFirstVisit, isLogged } from './App.selectors';
import messages from './App.messages';
import App from './App.component';
import { DISPLAY_SIZE_STANDARD } from '../Settings/Display/Display.constants';

import {
  updateUserDataFromAPI,
  updateLoggedUserLocation,
  updateUnloggedUserLocation,
  updateConnectivity
} from '../App/App.actions';
import { getApiObjects } from '../Board/Board.actions';
import {
  isCordova,
  isElectron,
  onCvaResume,
  cleanUpCvaOnResume
} from '../../cordova-util';
import { appInsights } from '../../appInsights';
import { LoadedLanguageContext } from '../../providers/LanguageProvider/LanguageProvider.container';

// Module-scoped so the sync throttle survives AppContainer remounts but still
// resets on a real app launch.
let lastSyncTime = null;

export const resetSyncThrottle = () => {
  lastSyncTime = null;
};

export class AppContainer extends Component {
  static contextType = LoadedLanguageContext;
  static propTypes = {
    /**
     * App language direction
     */
    dir: PropTypes.string.isRequired,
    /**
     * @ignore
     */
    intl: intlShape.isRequired,
    /**
     * If 'true', user first visit
     */
    isFirstVisit: PropTypes.bool,
    /**
     * If 'true', user is logged in
     */
    isLogged: PropTypes.bool,
    /**
     * App language
     */
    lang: PropTypes.string.isRequired,
    displaySettings: PropTypes.object.isRequired,
    /**
     * User Id
     */
    userId: PropTypes.string,
    /**
     * Get API objects (boards and communicators)
     */
    getApiObjects: PropTypes.func.isRequired
  };

  componentDidMount() {
    const localizeUser = () => {
      const {
        isLogged,
        updateUserDataFromAPI,
        updateLoggedUserLocation,
        updateUnloggedUserLocation
      } = this.props;

      if (isLogged) return loggedActions();
      return updateUnloggedUserLocation();

      async function loggedActions() {
        await updateUserDataFromAPI();
        updateLoggedUserLocation();
      }
    };

    const initGoogleAnalytics = () => {
      const { isLogged, userId } = this.props;
      if (isCordova() && !isElectron()) {
        try {
          if (isLogged) {
            window.FirebasePlugin.setUserId(userId);
          }
          window.FirebasePlugin.logEvent('page_view');
        } catch (err) {
          console.error(err);
        }
        return;
      }

      if (!isCordova() && typeof window?.gtag === 'function') {
        window.gtag('set', { user_id: userId });
      }
    };

    const initAppInsightsUserContext = () => {
      const { isLogged, userId } = this.props;
      // The App Insights authenticated user context is per-session, so it must
      // be re-applied on each launch for returning users. Use the Mongo user
      // _id (never the email, which is PII).
      if (isLogged && userId) {
        try {
          appInsights.setAuthenticatedUserContext(userId);
        } catch (err) {
          console.error(err);
        }
      }
    };

    registerServiceWorker(
      this.handleNewContentAvailable,
      this.handleContentCached
    );

    localizeUser();

    initGoogleAnalytics();

    initAppInsightsUserContext();

    // Set initial connection status and register event listeners
    if (!navigator.onLine) {
      this.handleOffline();
    } else {
      this.props.updateConnectivity({ isConnected: true });
    }
    window.addEventListener('offline', this.handleOffline);
    window.addEventListener('online', this.handleOnline);

    onCvaResume(this.handleCvaResume);
    document.addEventListener(
      'visibilitychange',
      this.handleWebVisibilityChange
    );

    this.handleDataRefresh('App started');
  }

  componentWillUnmount() {
    cleanUpCvaOnResume(this.handleCvaResume);
    document.removeEventListener(
      'visibilitychange',
      this.handleWebVisibilityChange
    );
    window.removeEventListener('online', this.handleOnline);
    window.removeEventListener('offline', this.handleOffline);
  }

  isSyncRecentlyExecuted = () => {
    const THROTTLE_MS = 1000 * 30;
    return lastSyncTime && Date.now() - lastSyncTime < THROTTLE_MS;
  };

  handleDataRefresh = (source = 'Unknown') => {
    const { isLogged } = this.props;

    if (!isLogged) {
      return;
    }

    if (!window.navigator.onLine) {
      console.log('Sync skipped - Device is offline');
      return;
    }

    if (this.isSyncRecentlyExecuted()) {
      console.log(`Sync skipped - throttled (${source})`);
      return;
    }

    lastSyncTime = Date.now();
    this.props.getApiObjects(source);
  };

  handleOffline = () => {
    if (navigator.onLine) {
      return;
    }
    this.props.updateConnectivity({ isConnected: false });
  };

  handleOnline = () => {
    if (!navigator.onLine) {
      return;
    }
    this.props.updateConnectivity({ isConnected: true });
    this.handleDataRefresh('Connection restored');
  };

  handleWebVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      this.handleDataRefresh('Tab focused');
    }
  };

  handleCvaResume = () => this.handleDataRefresh('App resumed');

  handleNewContentAvailable = () => {
    const { intl, showNotification } = this.props;
    showNotification(
      intl.formatMessage(messages.newContentAvailable),
      'refresh'
    ); //send the kind of notification.
  };

  handleContentCached = () => {
    const { intl, showNotification } = this.props;
    showNotification(intl.formatMessage(messages.contentIsCached));
  };

  render() {
    const {
      dir,
      isFirstVisit,
      isLogged,
      lang,
      displaySettings,
      isDownloadingLang
    } = this.props;
    const effectiveLang = this.context ? this.context.lang : lang;
    const effectiveDir = this.context ? this.context.dir : dir;

    const uiSize = displaySettings.uiSize || DISPLAY_SIZE_STANDARD;
    const fontSize = displaySettings.fontSize || DISPLAY_SIZE_STANDARD;
    const classes = [
      'Cboard__DisplaySettings',
      `Cboard__UISize__${uiSize}`,
      `Cboard__FontSize__${fontSize}`
    ];

    const htmlElement = document.getElementsByTagName('html')[0];
    htmlElement.className = classes.join(' ');

    return (
      <App
        dir={effectiveDir}
        isFirstVisit={isFirstVisit}
        isLogged={isLogged}
        lang={effectiveLang}
        dark={displaySettings.darkThemeActive}
        isDownloadingLang={isDownloadingLang}
      />
    );
  }
}

const mapStateToProps = (state) => ({
  dir: state.language.dir,
  isFirstVisit: isFirstVisit(state),
  isLogged: isLogged(state),
  lang: state.language.lang,
  displaySettings: state.app.displaySettings,
  isDownloadingLang: state.language.downloadingLang.isdownloading,
  userId: state.app.userData.id
});

const mapDispatchToProps = {
  showNotification,
  updateUserDataFromAPI,
  updateLoggedUserLocation,
  updateUnloggedUserLocation,
  updateConnectivity,
  getApiObjects
};

export default connect(
  mapStateToProps,
  mapDispatchToProps
)(injectIntl(AppContainer));
