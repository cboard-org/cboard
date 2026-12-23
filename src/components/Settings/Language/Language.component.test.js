import React from 'react';
import { Provider } from 'react-redux';
import { IntlProvider } from 'react-intl';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import API from '../../../api';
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
  const onLangChange = jest.fn();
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
          onLangChange={onLangChange}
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

  return { history, onLangChange };
}

describe('Language list', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn(() =>
      Promise.resolve({ text: () => Promise.resolve('') })
    );
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('lists languages without a voice last and lets the user save one', async () => {
    const user = userEvent.setup();
    const { onLangChange } = renderLanguageContainer({
      langs: ['de-DE', 'en-GB', 'en-US', 'fr-FR', 'km-KH'],
      localLangs: ['en-US'],
      voiceLangs: ['en-US', 'fr-FR']
    });

    const items = screen
      .getAllByRole('button')
      .filter(({ id }) => id === 'language-list-item');
    expect(items.map(({ textContent }) => textContent)).toEqual([
      expect.stringMatching(/^English \(en-US\)English$/),
      expect.stringMatching(/^English \(en-GB\)English$/),
      expect.stringMatching(/^Français .*online$/),
      expect.stringMatching(/^Deutsch .*No voice$/),
      expect.stringMatching(/No voice$/)
    ]);

    await user.click(items[4]);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onLangChange).toHaveBeenCalledWith('km-KH', false);
    expect(API.updateSettings).toHaveBeenCalledWith({
      language: { lang: 'km-KH' }
    });
  });

  it('keeps showing the loading spinner while langsFetched is false', () => {
    renderLanguageContainer({ langsFetched: false });

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByText('No voice')).not.toBeInTheDocument();
  });
});
