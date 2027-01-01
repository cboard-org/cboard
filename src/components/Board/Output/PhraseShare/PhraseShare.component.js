import React from 'react';
import PropTypes from 'prop-types';
//import { Link } from 'react-router-dom';
import Dialog from '@material-ui/core/Dialog';
import DialogContent from '@material-ui/core/DialogContent';
import DialogTitle from '@material-ui/core/DialogTitle';
import { FormattedMessage } from 'react-intl';
import CopyIcon from '@material-ui/icons/FilterNone';
import CloseIcon from '@material-ui/icons/Close';
import ShareButton from '../SymbolOutput/ShareButton';
import IconButton from '../../../UI/IconButton';
import Button from '@material-ui/core/Button';
import {
  FacebookShareButton,
  FacebookIcon,
  TwitterShareButton,
  TwitterIcon,
  EmailShareButton,
  EmailIcon,
  WhatsappShareButton,
  WhatsappIcon,
  RedditShareButton,
  RedditIcon
} from 'react-share';
import messages from './PhraseShare.messages';

import './PhraseShare.css';
import PremiumFeature from '../../../PremiumFeature';

// react-share renders a real <button>, which can't go inside another <button>.
// Don't use <FormattedMessage> for its labels: react-share finds no text in it
// and gives the button an English aria-label.
const shareButtonWrapper = {
  component: 'span',
  role: 'presentation',
  tabIndex: -1
};

const PhraseShare = ({
  label,
  phrase,
  intl,
  open,
  fullScreen,
  onShareClick,
  onShareClose,
  onCopyPhrase,
  style,
  hidden,
  increaseOutputButtons
}) => (
  <React.Fragment>
    <ShareButton
      label={label}
      color="inherit"
      onClick={onShareClick}
      style={style}
      hidden={hidden}
      className={
        increaseOutputButtons ? 'Output__button__lg' : 'Output__button__sm'
      }
    />
    <Dialog
      open={open}
      onClose={onShareClose}
      fullScreen={fullScreen}
      className="SharePhraseDialog__container"
    >
      <DialogTitle className="SharePhraseDialog__title">
        <FormattedMessage {...messages.title} />

        <IconButton
          label={intl.formatMessage(messages.close)}
          onClick={onShareClose}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent className="SharePhraseDialog__content">
        <PremiumFeature>
          <div className="SharePhraseDialog__socialIcons">
            <Button onClick={onCopyPhrase} color="primary">
              <div className="SharePhraseDialog__socialIcons__copyAction">
                <div>
                  <CopyIcon />
                </div>
                <FormattedMessage {...messages.copyLink} />
              </div>
            </Button>
            <Button {...shareButtonWrapper}>
              {/* react-share adds `url` after `body`, so `url` holds the whole text. */}
              <EmailShareButton
                subject={intl.formatMessage(messages.subject)}
                url={phrase}
              >
                <EmailIcon round />
                <span>{intl.formatMessage(messages.email)}</span>
              </EmailShareButton>
            </Button>
            <Button {...shareButtonWrapper}>
              <FacebookShareButton
                url={'https://app.cboard.io'}
                onShareWindowClose={onShareClose}
              >
                <FacebookIcon round />
                <span>{intl.formatMessage(messages.facebook)}</span>
              </FacebookShareButton>
            </Button>
            <Button {...shareButtonWrapper}>
              <TwitterShareButton
                hashtags={['cboard', 'AAC']}
                via={'cboard_io'}
                url={phrase}
                onShareWindowClose={onShareClose}
              >
                <TwitterIcon round />
                <span>{intl.formatMessage(messages.twitter)}</span>
              </TwitterShareButton>
            </Button>
            <Button {...shareButtonWrapper}>
              <WhatsappShareButton
                url={phrase}
                onShareWindowClose={onShareClose}
              >
                <WhatsappIcon round />
                <span>{intl.formatMessage(messages.whatsapp)}</span>
              </WhatsappShareButton>
            </Button>
            <Button {...shareButtonWrapper}>
              <RedditShareButton
                title={phrase}
                url={'https://app.cboard.io'}
                onShareWindowClose={onShareClose}
              >
                <RedditIcon round />
                <span>{intl.formatMessage(messages.reddit)}</span>
              </RedditShareButton>
            </Button>
          </div>
        </PremiumFeature>
      </DialogContent>
    </Dialog>
  </React.Fragment>
);

PhraseShare.defaultProps = {
  open: false,
  disabled: false,
  onShareClose: () => {},
  onCopyPhrase: () => {}
};

PhraseShare.propTypes = {
  open: PropTypes.bool,
  phrase: PropTypes.string.isRequired,
  onShareClose: PropTypes.func,
  onShareClick: PropTypes.func.isRequired,
  onCopyPhrase: PropTypes.func
};

export default PhraseShare;
