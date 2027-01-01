import React, { PureComponent } from 'react';
import PropTypes from 'prop-types';

import ClearIcon from '@material-ui/icons/Clear';
import IconButton from '@material-ui/core/IconButton';
import FormControlLabel from '@material-ui/core/FormControlLabel';
import Switch from '@material-ui/core/Switch';

import Symbol from '../../Symbol';
import BackspaceButton from './BackspaceButton';
import ClearButton from './ClearButton';
import messages from '../../Board.messages';
import PhraseShare from '../PhraseShare';
import Scroll from './Scroll';
import { LiveRegion } from '../../../UI/Dashboard';
import './SymbolOutput.css';
import { injectIntl } from 'react-intl';

class SymbolOutput extends PureComponent {
  constructor(props) {
    super(props);
    this.scrollContainerRef = React.createRef();
    this.state = {
      openPhraseShareDialog: false,
      announcement: ''
    };
  }

  onShareClick = () => {
    this.setState({ openPhraseShareDialog: true });
  };

  onShareClose = () => {
    this.setState({ openPhraseShareDialog: false });
  };

  static propTypes = {
    /**
     * Symbols to output
     */
    symbols: PropTypes.arrayOf(
      PropTypes.shape({
        /**
         * Image to display
         */
        image: PropTypes.string,
        /**
         * Label to display
         */
        label: PropTypes.oneOfType([PropTypes.string, PropTypes.node])
      })
    )
  };

  static defaultProps = {
    symbols: []
  };

  scrollToLastSymbol = () => {
    try {
      const lastOutputSymbol =
        this.scrollContainerRef.current?.lastElementChild;

      if (lastOutputSymbol && lastOutputSymbol.scrollIntoView)
        lastOutputSymbol.scrollIntoView({
          inline: 'end'
        });
    } catch (err) {
      console.error('Error during autoScroll of output bar', err);
    }
  };

  pendingSymbols = [];

  announce = (symbols) => {
    // Symbols added before the timer fires join the same announcement.
    this.pendingSymbols.push(...symbols);
    if (this.announceTimer) return;
    // Screen readers only speak a change, so clear the text first: otherwise
    // the same symbol selected twice would be announced once.
    this.setState({ announcement: '' });
    this.announceTimer = window.setTimeout(() => {
      const announcement = this.pendingSymbols
        .map(({ label }) => label)
        .join(' ')
        .trim();
      this.cancelAnnouncement();
      this.setState({ announcement });
    }, 50);
  };

  cancelAnnouncement = () => {
    window.clearTimeout(this.announceTimer);
    this.announceTimer = null;
    this.pendingSymbols = [];
  };

  componentDidMount() {
    this.scrollToLastSymbol();
  }

  componentWillUnmount() {
    this.cancelAnnouncement();
  }

  componentDidUpdate(prevProps) {
    const { symbols, navigationSettings } = this.props;
    const prevLength = prevProps.symbols.length;
    if (prevLength === symbols.length) return;

    if (prevLength < symbols.length) {
      this.scrollToLastSymbol();
      // Skip the tiles Cboard speaks itself, or both voices would overlap. It
      // never speaks spelling keys ('+' actions), only plays their recording.
      const unspoken = symbols
        .map(({ label, action, sound }, index) => ({
          label,
          action,
          sound,
          index
        }))
        .slice(prevLength)
        .filter(
          ({ action, sound }) =>
            navigationSettings.quietBuilderMode ||
            (!sound && action?.startsWith('+'))
        );
      if (unspoken.length) {
        this.announce(unspoken);
      }
    } else {
      // Symbols still waiting before the removed one stay in the bar, so they
      // still have to be announced. The container copies the symbols on every
      // change, so compare their labels.
      const removedAt = prevProps.symbols.findIndex(
        ({ label }, index) =>
          index >= symbols.length || label !== symbols[index].label
      );
      this.pendingSymbols = this.pendingSymbols.filter(
        ({ index }) => index < removedAt
      );
      if (!this.pendingSymbols.length) this.cancelAnnouncement();
      this.setState({ announcement: '' });
    }
  }

  render() {
    const {
      intl,
      onBackspaceClick,
      onClearClick,
      getPhraseToShare,
      onCopyClick,
      onRemoveClick,
      onSwitchLiveMode,
      onWriteSymbol,
      symbols,
      navigationSettings,
      phrase,
      isLiveMode,
      increaseOutputButtons,
      ...other
    } = this.props;

    const clearButtonStyle = {
      visibility: symbols.length ? 'visible' : 'hidden'
    };

    const copyButtonStyle = {
      visibility: symbols.length ? 'visible' : 'hidden'
    };

    const removeButtonStyle = {
      visibility: navigationSettings.removeOutputActive ? 'visible' : 'hidden'
    };

    const backspaceButtonStyle = {
      visibility: navigationSettings.removeOutputActive ? 'hidden' : 'visible'
    };

    return (
      <div className="SymbolOutput">
        <Scroll scrollContainerReference={this.scrollContainerRef} {...other}>
          {symbols.map(({ image, label, type, keyPath }, index) => (
            <div
              className={
                type === 'live'
                  ? 'LiveSymbolOutput__value'
                  : 'SymbolOutput__value'
              }
              key={index}
            >
              <Symbol
                className="SymbolOutput__symbol"
                image={image}
                keyPath={keyPath}
                label={label}
                type={type}
                labelpos="Below"
                cacheRemoteImage
                onWrite={onWriteSymbol(index)}
                intl={intl}
              />
              <div className="SymbolOutput__value__IconButton">
                <IconButton
                  color="inherit"
                  size={'small'}
                  onClick={onRemoveClick(index)}
                  disabled={!navigationSettings.removeOutputActive}
                  style={removeButtonStyle}
                >
                  <ClearIcon />
                </IconButton>
              </div>
            </div>
          ))}
        </Scroll>
        <LiveRegion message={this.state.announcement} />
        <div
          style={{
            display: 'flex',
            marginLeft: 'auto',
            minWidth: 'fit-content'
          }}
        >
          {navigationSettings.shareShowActive && (
            <PhraseShare
              label={intl.formatMessage(messages.share)}
              intl={this.props.intl}
              onShareClick={this.onShareClick}
              onShareClose={this.onShareClose}
              publishBoard={this.publishBoard}
              onCopyPhrase={onCopyClick}
              open={this.state.openPhraseShareDialog}
              phrase={this.props.phrase}
              style={copyButtonStyle}
              hidden={!symbols.length}
              increaseOutputButtons={increaseOutputButtons}
            />
          )}

          {!navigationSettings.removeOutputActive && (
            <BackspaceButton
              color="inherit"
              onClick={onBackspaceClick}
              style={backspaceButtonStyle}
              hidden={navigationSettings.removeOutputActive}
              increaseOutputButtons={increaseOutputButtons}
            />
          )}
          <div
            className={
              increaseOutputButtons
                ? 'SymbolOutput__right__btns__lg'
                : 'SymbolOutput__right__btns'
            }
          >
            {navigationSettings.liveMode && (
              <FormControlLabel
                value="bottom"
                className={increaseOutputButtons ? 'Live__switch_lg' : null}
                control={
                  <Switch
                    size="small"
                    checked={isLiveMode}
                    color="primary"
                    onChange={onSwitchLiveMode}
                  />
                }
                label={intl.formatMessage(messages.live)}
                labelPlacement="bottom"
              />
            )}
            <ClearButton
              color="inherit"
              onClick={onClearClick}
              style={clearButtonStyle}
              hidden={!symbols.length}
              increaseOutputButtons={increaseOutputButtons}
            />
          </div>
        </div>
      </div>
    );
  }
}

export default injectIntl(SymbolOutput);
