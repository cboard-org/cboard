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
  selectedVoiceIndex: PropTypes.number,
  isVoiceOpen: PropTypes.bool.isRequired,
  voice: PropTypes.object.isRequired,
  elevenLabsSettings: PropTypes.object,
  elevenLabsApiKey: PropTypes.string,
  handleUpdateElevenLabsApiKey: PropTypes.func,
  elevenLabsConnected: PropTypes.bool,
  elevenLabsValidating: PropTypes.bool,
  elevenLabsConnectionError: PropTypes.string
};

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
          <ListItem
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
              primary={<FormattedMessage {...messages.pitch} />}
              primaryTypographyProps={{ id: 'speech-pitch-label' }}
              secondary={<FormattedMessage {...messages.pitchDescription} />}
            />
            <div className={classes.container}>
              <Slider
                color="secondary"
                value={pitch}
                min={MIN_PITCH}
                max={MAX_PITCH}
                step={INCREMENT_PITCH}
                onChange={handleChangePitch}
                aria-labelledby="speech-pitch-label"
                disabled={
                  voice &&
                  (voice.voiceSource === 'cloud' ||
                    voice.voiceSource === ELEVEN_LABS)
                    ? true
                    : false
                }
              />
            </div>
          </ListItem>
          <ListItem
            disabled={voice && voice.voiceSource === 'cloud' ? true : false}
            divider
          >
            <ListItemText
              className="Speech__ListItemText"
              primary={<FormattedMessage {...messages.rate} />}
              primaryTypographyProps={{ id: 'speech-rate-label' }}
              secondary={<FormattedMessage {...messages.rateDescription} />}
            />
            <div className={classes.container}>
              <Slider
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
                aria-labelledby="speech-rate-label"
                disabled={voice && voice.voiceSource === 'cloud' ? true : false}
              />
            </div>
          </ListItem>

          {voice?.voiceSource === ELEVEN_LABS && (
            <>
              <ListItem divider>
                <ListItemText
                  className="Speech__ListItemText"
                  primary={
                    <FormattedMessage {...messages.elevenLabsStability} />
                  }
                  primaryTypographyProps={{
                    id: 'speech-elevenlabs-stability-label'
                  }}
                  secondary={
                    <FormattedMessage
                      {...messages.elevenLabsStabilityDescription}
                    />
                  }
                />
                <div className={classes.container}>
                  <Slider
                    color="secondary"
                    value={elevenLabsSettings?.stability ?? 0.5}
                    min={MIN_ELEVENLABS_STABILITY}
                    max={MAX_ELEVENLABS_STABILITY}
                    step={INCREMENT_ELEVENLABS_STABILITY}
                    onChange={handleChangeElevenLabsStability}
                    aria-labelledby="speech-elevenlabs-stability-label"
                  />
                </div>
              </ListItem>
              <ListItem divider>
                <ListItemText
                  className="Speech__ListItemText"
                  primary={
                    <FormattedMessage {...messages.elevenLabsSimilarity} />
                  }
                  primaryTypographyProps={{
                    id: 'speech-elevenlabs-similarity-label'
                  }}
                  secondary={
                    <FormattedMessage
                      {...messages.elevenLabsSimilarityDescription}
                    />
                  }
                />
                <div className={classes.container}>
                  <Slider
                    color="secondary"
                    value={elevenLabsSettings?.similarity ?? 0.75}
                    min={MIN_ELEVENLABS_SIMILARITY}
                    max={MAX_ELEVENLABS_SIMILARITY}
                    step={INCREMENT_ELEVENLABS_SIMILARITY}
                    onChange={handleChangeElevenLabsSimilarity}
                    aria-labelledby="speech-elevenlabs-similarity-label"
                  />
                </div>
              </ListItem>
              <ListItem divider>
                <ListItemText
                  className="Speech__ListItemText"
                  primary={<FormattedMessage {...messages.elevenLabsStyle} />}
                  primaryTypographyProps={{
                    id: 'speech-elevenlabs-style-label'
                  }}
                  secondary={
                    <FormattedMessage
                      {...messages.elevenLabsStyleDescription}
                    />
                  }
                />
                <div className={classes.container}>
                  <Slider
                    color="secondary"
                    value={elevenLabsSettings?.style ?? 0.0}
                    min={MIN_ELEVENLABS_STYLE}
                    max={MAX_ELEVENLABS_STYLE}
                    step={INCREMENT_ELEVENLABS_STYLE}
                    onChange={handleChangeElevenLabsStyle}
                    aria-labelledby="speech-elevenlabs-style-label"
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
              primaryTypographyProps={{ id: 'speech-elevenlabs-api-key-label' }}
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
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '12px'
                  }}
                >
                  {elevenLabsValidating ? (
                    <CircularProgress
                      size={20}
                      aria-labelledby="speech-elevenlabs-api-key-label"
                    />
                  ) : (
                    <CloudIcon
                      aria-hidden="true"
                      color={elevenLabsConnected ? 'primary' : 'disabled'}
                    />
                  )}
                </span>
              </div>
              {elevenLabsConnectionError === 'INVALID_FORMAT' && (
                <div role="alert" style={{ color: '#f44336' }}>
                  <FormattedMessage {...messages.elevenLabsApiKeyInvalid} />
                </div>
              )}
              {elevenLabsConnectionError === 'UNAUTHORIZED' && (
                <div role="alert" style={{ color: '#f44336' }}>
                  <FormattedMessage
                    {...messages.elevenLabsApiKeyUnauthorized}
                  />
                </div>
              )}
              {elevenLabsConnectionError &&
                elevenLabsConnectionError !== 'UNAUTHORIZED' &&
                elevenLabsConnectionError !== 'INVALID_FORMAT' && (
                  <div role="alert" style={{ color: '#f44336' }}>
                    <FormattedMessage {...messages.elevenLabsTestError} />
                  </div>
                )}
              {elevenLabsConnected && (
                <div role="status" style={{ color: '#1976d2' }}>
                  <FormattedMessage {...messages.elevenLabsTestSuccess} />
                </div>
              )}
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

Speech.propTypes = propTypes;

export default withStyles(styles)(Speech);
