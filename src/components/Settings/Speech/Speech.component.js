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
import Select from '@material-ui/core/Select';
import Chip from '@material-ui/core/Chip';
import { CircularProgress, Button } from '@material-ui/core';
import CloudIcon from '@material-ui/icons/Cloud';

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
  INCREMENT_ELEVENLABS_STYLE,
  MIN_AZURE_PITCH,
  MAX_AZURE_PITCH,
  INCREMENT_AZURE_PITCH,
  MIN_AZURE_RATE,
  MAX_AZURE_RATE,
  INCREMENT_AZURE_RATE,
  MIN_AZURE_STYLE_DEGREE,
  MAX_AZURE_STYLE_DEGREE,
  INCREMENT_AZURE_STYLE_DEGREE,
  DEFAULT_AZURE_STYLE_DEGREE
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
  selectedVoiceIndex: PropTypes.number,
  isVoiceOpen: PropTypes.bool.isRequired,
  voice: PropTypes.object.isRequired,
  elevenLabsSettings: PropTypes.object,
  elevenLabsApiKey: PropTypes.string,
  elevenLabsApiKeyConfigured: PropTypes.bool,
  handleUpdateElevenLabsApiKey: PropTypes.func,
  elevenLabsConnected: PropTypes.bool,
  elevenLabsValidating: PropTypes.bool,
  elevenLabsConnectionError: PropTypes.string,
  azureSettings: PropTypes.shape({
    style: PropTypes.string,
    styleDegree: PropTypes.number,
    role: PropTypes.string
  }),
  handleChangeAzureStyle: PropTypes.func,
  handleChangeAzureStyleDegree: PropTypes.func,
  handleChangeAzureRole: PropTypes.func,
  handleResetAzureSettings: PropTypes.func
};

const clampValue = (value, min, max) => Math.min(Math.max(value, min), max);

const styles = (theme) => ({
  container: {
    display: 'flex',
    position: 'relative',
    justifyContent: 'center',
    flex: '0 0 40%',
    minWidth: '150px',
    [theme.breakpoints.up('sm')]: {
      flex: '0 0 50%',
      minWidth: '430px'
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
  select: {
    minWidth: '150px',
    maxWidth: '100%',
    alignSelf: 'center'
  },
  apiKeyInput: {
    width: '200px',
    [theme.breakpoints.up('sm')]: {
      width: '300px'
    },
    '& .MuiTextField-root': {
      width: '100%'
    }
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
  selectedVoiceIndex,
  isVoiceOpen,
  voice,
  elevenLabsSettings,
  elevenLabsApiKey,
  elevenLabsApiKeyConfigured,
  handleUpdateElevenLabsApiKey,
  elevenLabsConnected,
  elevenLabsValidating,
  elevenLabsConnectionError,
  azureSettings,
  handleChangeAzureStyle,
  handleChangeAzureStyleDegree,
  handleChangeAzureRole,
  handleResetAzureSettings
}) => {
  const isAzure = voice?.voiceSource === 'cloud';
  const azureStyles = (isAzure && voice.styleList) || [];
  const azureRoles = (isAzure && voice.rolePlayList) || [];
  const azureStyle = azureStyles.includes(azureSettings?.style)
    ? azureSettings.style
    : '';
  const azureRole = azureRoles.includes(azureSettings?.role)
    ? azureSettings.role
    : '';
  const azureStyleDegree =
    azureSettings?.styleDegree ?? DEFAULT_AZURE_STYLE_DEGREE;

  return (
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
              aria-controls="voice-menu"
              aria-label="Voice"
              onClick={handleClickListItem}
            >
              <ListItemText
                className="Speech__ListItemText"
                primary={<FormattedMessage {...messages.voice} />}
                secondary={getVoiceLabel(voice)}
              />
            </ListItem>
            <ListItem disabled={voice?.voiceSource === ELEVEN_LABS} divider>
              <ListItemText
                primary={<FormattedMessage {...messages.pitch} />}
                secondary={<FormattedMessage {...messages.pitchDescription} />}
              />
              <div className={classes.container}>
                <Slider
                  aria-label={intl.formatMessage(messages.pitch)}
                  color="secondary"
                  value={
                    isAzure
                      ? clampValue(pitch, MIN_AZURE_PITCH, MAX_AZURE_PITCH)
                      : pitch
                  }
                  min={isAzure ? MIN_AZURE_PITCH : MIN_PITCH}
                  max={isAzure ? MAX_AZURE_PITCH : MAX_PITCH}
                  step={isAzure ? INCREMENT_AZURE_PITCH : INCREMENT_PITCH}
                  onChange={handleChangePitch}
                  disabled={voice?.voiceSource === ELEVEN_LABS}
                />
              </div>
            </ListItem>
            <ListItem divider>
              <ListItemText
                className="Speech__ListItemText"
                primary={<FormattedMessage {...messages.rate} />}
                secondary={<FormattedMessage {...messages.rateDescription} />}
              />
              <div className={classes.container}>
                <Slider
                  aria-label={intl.formatMessage(messages.rate)}
                  color="secondary"
                  value={
                    isAzure
                      ? clampValue(rate, MIN_AZURE_RATE, MAX_AZURE_RATE)
                      : rate
                  }
                  min={
                    isAzure
                      ? MIN_AZURE_RATE
                      : voice && voice.voiceSource === ELEVEN_LABS
                        ? MIN_ELEVENLABS_SPEED
                        : MIN_RATE
                  }
                  max={
                    isAzure
                      ? MAX_AZURE_RATE
                      : voice && voice.voiceSource === ELEVEN_LABS
                        ? MAX_ELEVENLABS_SPEED
                        : MAX_RATE
                  }
                  step={
                    isAzure
                      ? INCREMENT_AZURE_RATE
                      : voice && voice.voiceSource === ELEVEN_LABS
                        ? INCREMENT_ELEVENLABS_SPEED
                        : INCREMENT_RATE
                  }
                  onChange={handleChangeRate}
                />
              </div>
            </ListItem>

            {isAzure && (
              <>
                {azureStyles.length > 0 && (
                  <>
                    <ListItem divider>
                      <ListItemText
                        className="Speech__ListItemText"
                        primary={<FormattedMessage {...messages.azureStyle} />}
                        secondary={
                          <FormattedMessage
                            {...messages.azureStyleDescription}
                          />
                        }
                      />
                      <div className={classes.container}>
                        <Select
                          className={classes.select}
                          value={azureStyle}
                          onChange={handleChangeAzureStyle}
                          inputProps={{
                            'aria-label': intl.formatMessage(
                              messages.azureStyle
                            )
                          }}
                          displayEmpty
                        >
                          <MenuItem value="">
                            <FormattedMessage
                              {...messages.azureDefaultOption}
                            />
                          </MenuItem>
                          {azureStyles.map((style) => (
                            <MenuItem key={style} value={style}>
                              {style}
                            </MenuItem>
                          ))}
                        </Select>
                      </div>
                    </ListItem>
                    <ListItem divider disabled={!azureStyle}>
                      <ListItemText
                        className="Speech__ListItemText"
                        primary={
                          <FormattedMessage {...messages.azureStyleDegree} />
                        }
                        secondary={
                          <FormattedMessage
                            {...messages.azureStyleDegreeDescription}
                          />
                        }
                      />
                      <div className={classes.container}>
                        <Slider
                          aria-label={intl.formatMessage(
                            messages.azureStyleDegree
                          )}
                          color="secondary"
                          value={clampValue(
                            azureStyleDegree,
                            MIN_AZURE_STYLE_DEGREE,
                            MAX_AZURE_STYLE_DEGREE
                          )}
                          min={MIN_AZURE_STYLE_DEGREE}
                          max={MAX_AZURE_STYLE_DEGREE}
                          step={INCREMENT_AZURE_STYLE_DEGREE}
                          onChange={handleChangeAzureStyleDegree}
                          disabled={!azureStyle}
                        />
                      </div>
                    </ListItem>
                  </>
                )}
                {azureRoles.length > 0 && (
                  <ListItem divider>
                    <ListItemText
                      className="Speech__ListItemText"
                      primary={<FormattedMessage {...messages.azureRole} />}
                      secondary={
                        <FormattedMessage {...messages.azureRoleDescription} />
                      }
                    />
                    <div className={classes.container}>
                      <Select
                        className={classes.select}
                        value={azureRole}
                        onChange={handleChangeAzureRole}
                        inputProps={{
                          'aria-label': intl.formatMessage(messages.azureRole)
                        }}
                        displayEmpty
                      >
                        <MenuItem value="">
                          <FormattedMessage {...messages.azureDefaultOption} />
                        </MenuItem>
                        {azureRoles.map((role) => (
                          <MenuItem key={role} value={role}>
                            {role}
                          </MenuItem>
                        ))}
                      </Select>
                    </div>
                  </ListItem>
                )}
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
                      onClick={handleResetAzureSettings}
                      size="small"
                    >
                      <FormattedMessage {...messages.resetToDefaults} />
                    </Button>
                  </div>
                </ListItem>
              </>
            )}

            {voice?.voiceSource === ELEVEN_LABS && (
              <>
                <ListItem divider>
                  <ListItemText
                    className="Speech__ListItemText"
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
                <ListItem divider>
                  <ListItemText
                    className="Speech__ListItemText"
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
                <ListItem divider>
                  <ListItemText
                    className="Speech__ListItemText"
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
        <Paper style={{ marginTop: 10 }}>
          <List>
            <ListItem>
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
                      label=""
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
        {langVoices.length && (
          <Menu
            id="voice-menu"
            anchorEl={anchorEl}
            open={isVoiceOpen}
            onClose={handleVoiceClose}
          >
            {langVoices.map((voice, index) => {
              const key = voice.voiceURI || index;
              const isPremium = voice.voiceSource === 'cloud';
              const isOnline =
                voice.voiceSource === 'cloud' ||
                voice.voiceSource === 'elevenlabs';

              const VoiceItem = (
                <MenuItem
                  key={key}
                  selected={index === selectedVoiceIndex}
                  onClick={() => onMenuItemClick(voice, index)}
                >
                  <div className="Speech__VoiceMenuItemText">
                    <div className="Speech__VoiceLabel">
                      {getVoiceLabel(voice)}
                    </div>
                    <div className="Speech__VoiceChips">
                      {voice.voiceSource === 'elevenlabs' && (
                        <Chip label="ElevenLabs" size="small" color="primary" />
                      )}
                      {isOnline && (
                        <Chip label="online" size="small" color="secondary" />
                      )}
                    </div>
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
};

Speech.propTypes = propTypes;

export default withStyles(styles)(Speech);
