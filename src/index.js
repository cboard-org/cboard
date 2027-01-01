import React from 'react';
import ReactDOM from 'react-dom';
import 'fontsource-roboto';
import { Provider } from 'react-redux';
import { Router, Route } from 'react-router-dom';
import { TouchBackend } from 'react-dnd-touch-backend';
import { DndProvider } from 'react-dnd';
import { PersistGate } from 'redux-persist/es/integration/react';
import { PayPalScriptProvider } from '@paypal/react-paypal-js';

import App from './components/App';
import ErrorBoundary from './components/ErrorBoundary';
import RouterErrorBoundary from './components/ErrorBoundary/RouterErrorBoundary';
import {
  isCordova,
  onCordovaReady,
  initCordovaPlugins,
  initDeepLinking
} from './cordova-util';
import history from './history';
import './index.css';
import LanguageProvider from './providers/LanguageProvider';
import SpeechProvider from './providers/SpeechProvider';
import ThemeProvider from './providers/ThemeProvider';
import configureStore, { getStore } from './store';
import SubscriptionProvider from './providers/SubscriptionProvider';
import { PAYPAL_CLIENT_ID } from './constants';
import { initializeAppInsights } from './appInsights';

initializeAppInsights();
const { persistor } = configureStore();
const store = getStore();
const dndOptions = {
  enableTouchEvents: true,
  enableMouseEvents: true,
  enableKeyboardEvents: true
};

// PayPal configuration
const paypalOptions = {
  'client-id': PAYPAL_CLIENT_ID,
  currency: 'USD',
  vault: true,
  intent: 'subscription'
};

const renderApp = () => {
  if (isCordova()) {
    initCordovaPlugins();
    initDeepLinking(history);
  }
  ReactDOM.render(
    <ErrorBoundary>
      <Provider store={store}>
        <PersistGate persistor={persistor}>
          <PayPalScriptProvider options={paypalOptions}>
            <SpeechProvider>
              <LanguageProvider>
                <ThemeProvider>
                  <SubscriptionProvider>
                    <RouterErrorBoundary>
                      <Router history={history}>
                        <DndProvider
                          backend={TouchBackend}
                          options={dndOptions}
                        >
                          <Route path="/" component={App} />
                        </DndProvider>
                      </Router>
                    </RouterErrorBoundary>
                  </SubscriptionProvider>
                </ThemeProvider>
              </LanguageProvider>
            </SpeechProvider>
          </PayPalScriptProvider>
        </PersistGate>
      </Provider>
    </ErrorBoundary>,
    document.getElementById('root')
  );
};

isCordova() ? onCordovaReady(renderApp) : renderApp();
