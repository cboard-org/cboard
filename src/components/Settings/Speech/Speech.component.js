import React from 'react';
import { FormattedMessage, intlShape } from 'react-intl';
import PropTypes from 'prop-types';
import { withStyles } from '@material-ui/core/styles';
import Paper from '@material-ui/core/Paper';
import List from '@material-ui/core/List';
import ListItem from '@material-ui/core/ListItem';
import ListItemText from '@material-ui/core/ListItemText';
import Menu from '@material-ui/core/Menu';
import MenuItem from '@material-ui/core/MenuItem';
import Slider from '@material-ui/core/Slider';
import Typography from '@material-ui/core/Typography';
import Chip from '@material-ui/core/Chip';
import { CircularProgress, Button } from '@material-ui/core';
import ArrowDropDownIcon from '@material-ui/icons/ArrowDropDown';
import CheckIcon from '@material-ui/icons/Check';
import CloudIcon from '@material-ui/icons/Cloud';

import languageMessages from '../Language/Language.messages';
import FullScreenDialog from '../../UI/FullScreenDialog';
import ApiKeyTextField from '../../UI/FormItems/ApiKeyTextField';
import { isCordova } from '../../../cordova-util';
import {
  MIN_PITCH,
  MAX_PITCH,
  INCREMENT_PITCH,
  MIN_RATE,
  MAX_RATE,
  INCREMENT_RATE,
  MIN_ELEVENLABS_SPEED,
  MAX_ELEVENLABS_SPEED,
  INCREMENT_ELEVENLABS_SPEED,
  MIN_ELEVENLABS_STABILITY,
  MAX_ELEVENLABS_STABILITY,
  INCREMENT_ELEVENLABS_STABILITY,
  MIN_ELEVENLABS_SIMILARITY,
  MAX_ELEVENLABS_SIMILARITY,
  INCREMENT_ELEVENLABS_SIMILARITY,
  MIN_ELEVENLABS_STYLE,
  MAX_ELEVENLABS_STYLE,
  INCREMENT_ELEVENLABS_STYLE
} from './Speech.constants';
import messages from './Speech.messages';
import './Speech.css';
import PremiumFeature from '../../PremiumFeature';
import { ELEVEN_LABS } from '../../../providers/SpeechProvider/SpeechProvider.constants';

const propTypes = {
  handleChangePitch: PropTypes.func,
  handleChangeRate: PropTypes.func,
  handleChangeElevenLabsStability: PropTypes.func,
  handleChangeElevenLabsSimilarity: PropTypes.func,
  handleChangeElevenLabsStyle: PropTypes.func,
  handleResetElevenLabsSettings: PropTypes.func,
  handleClickListItem: PropTypes.func,
  onMenuItemClick: PropTypes.func,
  handleVoiceClose: PropTypes.func,
  intl: intlShape.isRequired,
  langVoices: PropTypes.arrayOf(PropTypes.object),
  onClose: PropTypes.func,
  pitch: PropTypes.number,
  rate: PropTypes.number,
  isVoiceOpen: PropTypes.bool.isRequired,
  voice: PropTypes.object,
  elevenLabsSettings: PropTypes.object,
  elevenLabsApiKey: PropTypes.string,
  elevenLabsApiKeyConfigured: PropTypes.bool,
  handleUpdateElevenLabsApiKey: PropTypes.func,
  elevenLabsConnected: PropTypes.bool,
  elevenLabsValidating: PropTypes.bool,
  elevenLabsConnectionError: PropTypes.string
};

const styles = (theme) => ({
  stacked: {
    flexDirection: 'column',
    alignItems: 'stretch'
  },
  container: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(2),
    paddingInline: theme.spacing(1),
    '& > .MuiTypography-root': {
      flex: '0 0 25%',
      overflowWrap: 'anywhere',
      '&:last-child': { textAlign: 'end' }
    },
    [theme.breakpoints.down('xs')]: {
      display: 'grid',
      gridTemplateColumns: 'auto auto',
      rowGap: 0,
      '& > .MuiSlider-root': {
        gridColumn: '1 / -1',
        gridRow: 1
      }
    }
  },
  connectionIndicator: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing(1.5)
  },
  visuallyHidden: {
    position: 'absolute',
    width: 1,
    height: 1,
    padding: 0,
    margin: -1,
    overflow: 'hidden',
    clip: 'rect(0 0 0 0)',
    whiteSpace: 'nowrap',
    border: 0
  },
  apiKeyInput: {
    flex: 1,
    minWidth: 0
  }
});

const getVoiceLabel = (voice) => {
  if (!voice) {
    return undefined;
  }
  if (voice.name === 'srpski Crna Gora') {
    return voice.voiceURI;
  }
  const isSerbianVoice = voice.lang?.startsWith('sr');
  return isCordova() && !isSerbianVoice
    ? voice.name + ' - ' + voice.voiceURI
    : voice.name;
};

const Speech = ({
  anchorEl,
  classes,
  handleChangePitch,
  handleChangeRate,
  handleChangeElevenLabsStability,
  handleChangeElevenLabsSimilarity,
  handleChangeElevenLabsStyle,
  handleResetElevenLabsSettings,
  handleClickListItem,
  onMenuItemClick,
  handleVoiceClose,
  intl,
  langVoices,
  onClose,
  pitch,
  rate,
  isVoiceOpen,
  voice,
  elevenLabsSettings,
  elevenLabsApiKey,
  elevenLabsApiKeyConfigured,
  handleUpdateElevenLabsApiKey,
  elevenLabsConnected,
  elevenLabsValidating,
  elevenLabsConnectionError
}) => (
  <div className="Speech">
    <FullScreenDialog
      open
      title={<FormattedMessage {...messages.speech} />}
      onClose={onClose}
    >
      <Paper>
        <List>
          <ListItem
            button
            divider
            aria-haspopup="true"
            disabled={!langVoices.length}
            aria-controls={
              isVoiceOpen && langVoices.length ? 'voice-menu' : undefined
            }
            aria-label={intl.formatMessage(messages.voice)}
            aria-expanded={isVoiceOpen && langVoices.length > 0}
            aria-describedby="speech-voice-name"
            onClick={handleClickListItem}
          >
            <ListItemText
              className="Speech__ListItemText"
              primary={<FormattedMessage {...messages.voice} />}
              secondaryTypographyProps={{ id: 'speech-voice-name' }}
              secondary={
                langVoices.length
                  ? getVoiceLabel(voice)
                  : intl.formatMessage(languageMessages.noVoicesAvailable)
              }
            />
            <ArrowDropDownIcon color="action" />
          </ListItem>
          <ListItem
            className={classes.stacked}
            disabled={
              voice &&
              (voice.voiceSource === 'cloud' ||
                voice.voiceSource === ELEVEN_LABS)
                ? true
                : false
            }
            divider
          >
            <ListItemText
              primary={
                <span className="Speech__Value">
                  <FormattedMessage {...messages.pitch} />
                  <span aria-hidden="true">{intl.formatNumber(pitch)}</span>
                </span>
              }
            />
            <div className={classes.container}>
              <Typography variant="body2" color="textSecondary">
                <FormattedMessage {...messages.lower} />
              </Typography>
              <Slider
                aria-label={intl.formatMessage(messages.pitch)}
                color="secondary"
                value={pitch}
                min={MIN_PITCH}
                max={MAX_PITCH}
                step={INCREMENT_PITCH}
                onChange={handleChangePitch}
                disabled={
                  voice &&
                  (voice.voiceSource === 'cloud' ||
                    voice.voiceSource === ELEVEN_LABS)
                    ? true
                    : false
                }
              />
              <Typography variant="body2" color="textSecondary">
                <FormattedMessage {...messages.higher} />
              </Typography>
            </div>
          </ListItem>
          <ListItem
            className={classes.stacked}
            disabled={voice && voice.voiceSource === 'cloud' ? true : false}
            divider
          >
            <ListItemText
              primary={
                <span className="Speech__Value">
                  <FormattedMessage {...messages.rate} />
                  <span aria-hidden="true">{intl.formatNumber(rate)}</span>
                </span>
              }
            />
            <div className={classes.container}>
              <Typography variant="body2" color="textSecondary">
                <FormattedMessage {...messages.slower} />
              </Typography>
              <Slider
                aria-label={intl.formatMessage(messages.rate)}
                color="secondary"
                value={rate}
                min={
                  voice && voice.voiceSource === ELEVEN_LABS
                    ? MIN_ELEVENLABS_SPEED
                    : MIN_RATE
                }
                max={
                  voice && voice.voiceSource === ELEVEN_LABS
                    ? MAX_ELEVENLABS_SPEED
                    : MAX_RATE
                }
                step={
                  voice && voice.voiceSource === ELEVEN_LABS
                    ? INCREMENT_ELEVENLABS_SPEED
                    : INCREMENT_RATE
                }
                onChange={handleChangeRate}
                disabled={voice && voice.voiceSource === 'cloud' ? true : false}
              />
              <Typography variant="body2" color="textSecondary">
                <FormattedMessage {...messages.faster} />
              </Typography>
            </div>
          </ListItem>

          {voice?.voiceSource === ELEVEN_LABS && (
            <>
              <ListItem className={classes.stacked} divider>
                <ListItemText
                  primary={
                    <FormattedMessage {...messages.elevenLabsStability} />
                  }
                  secondary={
                    <FormattedMessage
                      {...messages.elevenLabsStabilityDescription}
                    />
                  }
                />
                <div className={classes.container}>
                  <Slider
                    aria-label={intl.formatMessage(
                      messages.elevenLabsStability
                    )}
                    color="secondary"
                    value={elevenLabsSettings?.stability ?? 0.5}
                    min={MIN_ELEVENLABS_STABILITY}
                    max={MAX_ELEVENLABS_STABILITY}
                    step={INCREMENT_ELEVENLABS_STABILITY}
                    onChange={handleChangeElevenLabsStability}
                  />
                </div>
              </ListItem>
              <ListItem className={classes.stacked} divider>
                <ListItemText
                  primary={
                    <FormattedMessage {...messages.elevenLabsSimilarity} />
                  }
                  secondary={
                    <FormattedMessage
                      {...messages.elevenLabsSimilarityDescription}
                    />
                  }
                />
                <div className={classes.container}>
                  <Slider
                    aria-label={intl.formatMessage(
                      messages.elevenLabsSimilarity
                    )}
                    color="secondary"
                    value={elevenLabsSettings?.similarity ?? 0.75}
                    min={MIN_ELEVENLABS_SIMILARITY}
                    max={MAX_ELEVENLABS_SIMILARITY}
                    step={INCREMENT_ELEVENLABS_SIMILARITY}
                    onChange={handleChangeElevenLabsSimilarity}
                  />
                </div>
              </ListItem>
              <ListItem className={classes.stacked} divider>
                <ListItemText
                  primary={<FormattedMessage {...messages.elevenLabsStyle} />}
                  secondary={
                    <FormattedMessage
                      {...messages.elevenLabsStyleDescription}
                    />
                  }
                />
                <div className={classes.container}>
                  <Slider
                    aria-label={intl.formatMessage(messages.elevenLabsStyle)}
                    color="secondary"
                    value={elevenLabsSettings?.style ?? 0.0}
                    min={MIN_ELEVENLABS_STYLE}
                    max={MAX_ELEVENLABS_STYLE}
                    step={INCREMENT_ELEVENLABS_STYLE}
                    onChange={handleChangeElevenLabsStyle}
                  />
                </div>
              </ListItem>
              <ListItem>
                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    justifyContent: 'center',
                    padding: '16px 0'
                  }}
                >
                  <Button
                    variant="outlined"
                    color="secondary"
                    onClick={handleResetElevenLabsSettings}
                    size="small"
                  >
                    <FormattedMessage {...messages.resetToDefaults} />
                  </Button>
                </div>
              </ListItem>
            </>
          )}
        </List>
      </Paper>
      <Paper style={{ marginTop: 8 }}>
        <List>
          <ListItem className={classes.stacked}>
            <ListItemText
              primary={<FormattedMessage {...messages.elevenLabsApiKey} />}
              secondary={
                <FormattedMessage {...messages.elevenLabsApiKeyDescription} />
              }
            />
            <div>
              <div
                style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                <div className={classes.apiKeyInput}>
                  <ApiKeyTextField
                    ariaLabel={intl.formatMessage(
                      messages.elevenLabsApiKeyDescription
                    )}
                    name="elevenlabs-api-key"
                    value={elevenLabsApiKey || ''}
                    onChange={(e) => {
                      handleUpdateElevenLabsApiKey(e.target.value || null);
                    }}
                    placeholder="sk-..."
                    error={!!elevenLabsConnectionError}
                  />
                </div>
                <span className={classes.connectionIndicator}>
                  {elevenLabsValidating ? (
                    <CircularProgress
                      size={20}
                      aria-label={intl.formatMessage(
                        messages.elevenLabsValidating
                      )}
                    />
                  ) : (
                    <CloudIcon
                      color={elevenLabsConnected ? 'primary' : 'disabled'}
                      aria-hidden="true"
                    />
                  )}
                </span>
              </div>
              <div role="status" aria-atomic="true">
                {elevenLabsValidating ? (
                  <span className={classes.visuallyHidden}>
                    <FormattedMessage {...messages.elevenLabsValidating} />
                  </span>
                ) : elevenLabsConnectionError ? (
                  <div style={{ color: '#f44336' }}>
                    <FormattedMessage
                      {...(elevenLabsConnectionError === 'INVALID_FORMAT'
                        ? messages.elevenLabsApiKeyInvalid
                        : elevenLabsConnectionError === 'UNAUTHORIZED'
                          ? messages.elevenLabsApiKeyUnauthorized
                          : messages.elevenLabsTestError)}
                    />
                  </div>
                ) : elevenLabsConnected ? (
                  <div style={{ color: '#1976d2' }}>
                    <FormattedMessage {...messages.elevenLabsTestSuccess} />
                  </div>
                ) : (
                  <span className={classes.visuallyHidden}>
                    <FormattedMessage
                      {...(elevenLabsApiKeyConfigured
                        ? messages.elevenLabsApiKeyConfigured
                        : messages.elevenLabsDisconnected)}
                    />
                  </span>
                )}
              </div>
            </div>
          </ListItem>
        </List>
        <div className="Speech__HelpText">
          <FormattedMessage
            {...messages.elevenLabsApiKeyHelp}
            values={{
              elevenLabsLink: (
                <a
                  href="https://elevenlabs.io"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#1976d2', textDecoration: 'none' }}
                >
                  elevenlabs.io
                </a>
              )
            }}
          />
        </div>
      </Paper>
      {langVoices.length > 0 && (
        <Menu
          id="voice-menu"
          anchorEl={anchorEl}
          open={isVoiceOpen}
          onClose={handleVoiceClose}
        >
          {langVoices.map((option, index) => {
            const selected = option === voice;
            const key = option.voiceURI || index;
            const isPremium = option.voiceSource === 'cloud';
            const isOnline =
              option.voiceSource === 'cloud' ||
              option.voiceSource === 'elevenlabs';

            const VoiceItem = (
              <MenuItem
                key={key}
                role="menuitemradio"
                aria-checked={selected}
                selected={selected}
                onClick={() => onMenuItemClick(option)}
              >
                <div className="Speech__VoiceMenuItemText">
                  <div className="Speech__VoiceLabel">
                    {getVoiceLabel(option)}
                  </div>
                  <div className="Speech__VoiceChips">
                    {option.voiceSource === 'elevenlabs' && (
                      <Chip label="ElevenLabs" size="small" color="primary" />
                    )}
                    {isOnline && (
                      <Chip label="online" size="small" color="secondary" />
                    )}
                  </div>
                  {selected && <CheckIcon />}
                </div>
              </MenuItem>
            );

            return isPremium ? (
              <PremiumFeature key={key}>{VoiceItem}</PremiumFeature>
            ) : (
              VoiceItem
            );
          })}
        </Menu>
      )}
    </FullScreenDialog>
  </div>
);

Speech.propTypes = propTypes;

export default withStyles(styles)(Speech);
