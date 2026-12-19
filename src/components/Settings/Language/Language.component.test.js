import React from 'react';
import { Provider } from 'react-redux';
import { IntlProvider } from 'react-intl';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LanguageContainer } from './Language.container';

jest.mock('../../../api', () => ({ updateSettings: jest.fn() }));
jest.mock('../../../cordova-util', () => ({
  ...jest.requireActual('../../../cordova-util'),
  isAndroid: () => false,
  isCordova: () => false,
  onAndroidPause: jest.fn()
}));
jest.mock('../../../idb/arasaac/arasaacdb', () => ({
  getArasaacDB: () => ({ initTextStore: jest.fn() })
}));

function renderLanguageContainer(overrides = {}) {
  const history = { length: 2, goBack: jest.fn(), push: jest.fn() };
  const store = {
    getState: () => ({
      language: { lang: 'en-US' },
      app: { displaySettings: {} }
    }),
    subscribe: () => () => {},
    dispatch: jest.fn()
  };

  render(
    <Provider store={store}>
      <IntlProvider locale="en">
        <LanguageContainer
          lang="en-US"
          langs={[]}
          localLangs={[]}
          langsFetched
          ttsEngines={[]}
          ttsEngine={{ name: '' }}
          downloadingLang={{ isdownloading: false }}
          onLangChange={jest.fn()}
          setTtsEngine={jest.fn()}
          getVoices={jest.fn()}
          updateLangSpeechStatus={jest.fn()}
          setDownloadingLang={jest.fn()}
          getTtsEngines={jest.fn()}
          showNotification={jest.fn()}
          history={history}
          {...overrides}
        />
      </IntlProvider>
    </Provider>
  );

  return { history };
}

describe('Language no-voices state', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn(() =>
      Promise.resolve({ text: () => Promise.resolve('') })
    );
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('stops the loading spinner and shows a no voices available message when langsFetched is true and langs is empty', async () => {
    const user = userEvent.setup();
    const { history } = renderLanguageContainer();

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByText('No voices available')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Go back' }));
    expect(history.goBack).toHaveBeenCalledTimes(1);
  });

  it('keeps showing the loading spinner while langsFetched is false', () => {
    renderLanguageContainer({ langsFetched: false });

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByText('No voices available')).not.toBeInTheDocument();
  });
});
