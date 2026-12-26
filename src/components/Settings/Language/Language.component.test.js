import React from 'react';
import { Provider } from 'react-redux';
import { IntlProvider } from 'react-intl';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LanguageContainer } from './Language.container';

rs.mock('../../../api', () => ({ updateSettings: rs.fn() }));
rs.mock('../../../cordova-util', () => ({
  ...rs.requireActual('../../../cordova-util'),
  isAndroid: () => false,
  isCordova: () => false,
  onAndroidPause: rs.fn()
}));
rs.mock('../../../idb/arasaac/arasaacdb', () => ({
  getArasaacDB: () => ({ initTextStore: rs.fn() })
}));

function renderLanguageContainer(overrides = {}) {
  const history = { length: 2, goBack: rs.fn(), push: rs.fn() };
  const store = {
    getState: () => ({
      language: { lang: 'en-US' },
      app: { displaySettings: {} }
    }),
    subscribe: () => () => {},
    dispatch: rs.fn()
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
          onLangChange={rs.fn()}
          setTtsEngine={rs.fn()}
          getVoices={rs.fn()}
          updateLangSpeechStatus={rs.fn()}
          setDownloadingLang={rs.fn()}
          getTtsEngines={rs.fn()}
          showNotification={rs.fn()}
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
    global.fetch = rs.fn(() =>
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
