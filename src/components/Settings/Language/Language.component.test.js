import React from 'react';
import { Provider } from 'react-redux';
import { combineReducers, createStore } from 'redux';
import { IntlProvider } from 'react-intl';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import LanguagePage, { LanguageContainer } from './Language.container';
import appReducer from '../../App/App.reducer';
import { APP_LANGS } from '../../App/App.constants';
import languageReducer from '../../../providers/LanguageProvider/LanguageProvider.reducer';
import { setLangs } from '../../../providers/LanguageProvider/LanguageProvider.actions';
import speechReducer from '../../../providers/SpeechProvider/SpeechProvider.reducer';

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

const originalFetch = global.fetch;

beforeEach(() => {
  global.fetch = rs.fn(() =>
    Promise.resolve({ text: () => Promise.resolve('') })
  );
});

afterEach(() => {
  global.fetch = originalFetch;
});

describe('Language no-voices state', () => {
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

describe('Language page', () => {
  it('shows every language with its native and translated name', async () => {
    // zu-ZA is only for translating in Crowdin and never reaches this page.
    const langs = APP_LANGS.filter((lang) => lang !== 'zu-ZA');
    renderLanguageContainer({ langs, localLangs: langs });

    const list = await screen.findByRole('list');
    const names = within(list)
      .getAllByRole('button')
      .map((item) =>
        [...item.querySelectorAll('.MuiListItemText-root > *')].map(
          ({ textContent }) => textContent.trim()
        )
      );

    expect(names).toHaveLength(langs.length);
    names.forEach((name) =>
      expect(name).toEqual([
        expect.stringMatching(/./),
        expect.stringMatching(/./)
      ])
    );
  });

  it('lists Cantonese under its own name', async () => {
    const langs = ['yue-HK', 'zh-CN'];
    renderLanguageContainer({ langs, localLangs: langs });

    expect(
      await screen.findByRole('button', { name: '廣東話 Cantonese' })
    ).toBeInTheDocument();
  });

  it('lists Filipino separately from Finnish', async () => {
    const langs = ['fi-FI', 'fil-PH'];
    renderLanguageContainer({ langs, localLangs: langs });

    expect(
      await screen.findByRole('button', { name: /^Filipino\b/ })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /suomi Finnish/i })
    ).toBeInTheDocument();
  });

  it('remembers the language that the person picks', async () => {
    const user = userEvent.setup();
    const store = createStore(
      combineReducers({
        app: appReducer,
        language: languageReducer,
        speech: speechReducer
      })
    );
    store.dispatch(setLangs(['en-US', 'es-ES'], ['en-US', 'es-ES']));
    render(
      <Provider store={store}>
        <IntlProvider locale="en">
          <LanguagePage history={{ length: 2, goBack: rs.fn() }} />
        </IntlProvider>
      </Provider>
    );
    expect(store.getState().language.chosenLang).toBeUndefined();

    await user.click(await screen.findByText(/español/i));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(store.getState().language).toMatchObject({
      lang: 'es-ES',
      chosenLang: 'es-ES'
    });
  });
});
