import React from 'react';
import { FormattedMessage, IntlProvider } from 'react-intl';
import { render, screen } from '@testing-library/react';

import * as i18n from '../i18n';
import { APP_LANGS } from '../components/App/App.constants';

describe('i18n', () => {
  it('should strip Region Code', () => {
    expect(i18n.stripRegionCode('es-ES')).toBe('es');
    expect(i18n.stripRegionCode('fin_FIN')).toBe('fi');
    expect(i18n.stripRegionCode('fil-PH')).toBe('fil');
  });
  it('matches a Filipino device to Filipino even when Finnish comes first', () => {
    const language = rs
      .spyOn(navigator, 'language', 'get')
      .mockReturnValue('fil-PH');
    try {
      expect(i18n.getDefaultLang(['fi-FI', 'fil-PH'])).toBe('fil-PH');
      expect(i18n.getDefaultLang(['fi-FI', 'en-US'])).toBe('en-US');
    } finally {
      language.mockRestore();
    }
  });
  it('should normalize Language Code', () => {
    expect(i18n.normalizeLanguageCode('ES-ES')).toBe('es-ES');
    expect(i18n.normalizeLanguageCode('es-es')).toBe('es-ES');
  });
  it('should normalize Language Code for two', () => {
    expect(i18n.normalizeLanguageCode('ES')).toBe('es');
    expect(i18n.normalizeLanguageCode('es')).toBe('es');
  });
});

describe('supported languages', () => {
  it.each(APP_LANGS)(
    '%s has a translation file with messages',
    async (lang) => {
      const { default: messages } = await i18n.importTranslation(lang);

      expect(Object.keys(messages).length).toBeGreaterThan(0);
    }
  );

  // react-intl ignores the translations of a language it has no data for.
  it.each(APP_LANGS)('%s shows its translations, not English', (lang) => {
    render(
      <IntlProvider
        locale={i18n.stripRegionCode(lang)}
        messages={{ greeting: 'translated' }}
      >
        <FormattedMessage id="greeting" defaultMessage="English" />
      </IntlProvider>
    );

    expect(screen.getByText('translated')).toBeInTheDocument();
  });

  it('formats Sundanese plurals like Indonesian', () => {
    render(
      <IntlProvider
        locale="su"
        messages={{ boards: '{count, plural, other {# papan}}' }}
      >
        <FormattedMessage id="boards" values={{ count: 1 }} />
      </IntlProvider>
    );

    expect(screen.getByText('1 papan')).toBeInTheDocument();
  });
});
