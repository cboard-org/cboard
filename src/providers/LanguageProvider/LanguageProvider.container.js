import React, { Component } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { IntlProvider } from 'react-intl';

import { DEFAULT_LANG } from '../../components/App/App.constants';
import { changeLangKeepingVoice } from './LanguageProvider.actions';
import { getDir } from './LanguageProvider.reducer';
import { showNotification } from '../../components/Notifications/Notifications.actions';
import { importTranslation } from '../../i18n';

export const LoadedLanguageContext = React.createContext(null);

export class LanguageProvider extends Component {
  static propTypes = {
    /**
     * Active language
     */
    lang: PropTypes.string.isRequired,
    children: PropTypes.node.isRequired
  };

  state = {
    loadedLanguage: null,
    messages: null
  };

  latestRequestId = 0;

  componentDidMount() {
    const { lang } = this.props;

    if (lang) {
      this.fetchMessages(lang);
    } else {
      this.fetchMessages(DEFAULT_LANG);
    }
  }

  componentDidUpdate(prevProps) {
    if (prevProps.lang !== this.props.lang) {
      this.fetchMessages(this.props.lang);
    }
  }

  componentWillUnmount() {
    this.latestRequestId += 1;
  }

  fetchMessages(lang) {
    const { changeLang, showNotification } = this.props;
    const requestId = ++this.latestRequestId;

    importTranslation(lang)
      .then((messages) => {
        if (requestId !== this.latestRequestId) {
          return;
        }
        this.setState({
          loadedLanguage: {
            lang,
            dir: getDir(lang)
          },
          messages
        });
      })
      .catch(() => {
        if (requestId !== this.latestRequestId) {
          return;
        }
        changeLang(DEFAULT_LANG);
        showNotification(`A ${lang} translation was not found!.
          Go to Settings if you want to change language.`);
      });
  }

  render() {
    const { children } = this.props;
    const { loadedLanguage, messages } = this.state;

    if (!loadedLanguage || !messages) {
      return null;
    }

    const locale = loadedLanguage.lang.slice(0, 2);

    return (
      <LoadedLanguageContext.Provider value={loadedLanguage}>
        <IntlProvider
          locale={locale}
          key={loadedLanguage.lang}
          messages={messages}
        >
          {React.Children.only(children)}
        </IntlProvider>
      </LoadedLanguageContext.Provider>
    );
  }
}

const mapStateToProps = (state) => ({
  lang: state.language.lang
});

const mapDispatchToProps = {
  changeLang: changeLangKeepingVoice,
  showNotification
};

export default connect(mapStateToProps, mapDispatchToProps)(LanguageProvider);
