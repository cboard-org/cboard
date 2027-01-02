import React from 'react';
import PropTypes from 'prop-types';
import { FormattedMessage } from 'react-intl';
import Typography from '@material-ui/core/Typography';
import { useTheme } from '@material-ui/core/styles';
import Link from '@material-ui/core/Link';
import Paper from '@material-ui/core/Paper';

import messages from './About.messages';
import FullScreenDialog, {
  FullScreenDialogContent
} from '../../UI/FullScreenDialog';
import './About.css';
import { isPackagedApp } from '../../../cordova-util';

const itemData = [
  {
    img: isPackagedApp()
      ? './images/sponsers/unicef.png'
      : '/images/sponsers/unicef.png',
    title: 'UNICEF'
  },
  {
    img: isPackagedApp()
      ? './images/sponsers/microsoft.png'
      : '/images/sponsers/microsoft.png',
    title: 'Microsoft'
  }
];

About.propTypes = {
  history: PropTypes.object.isRequired
};

function About({ history }) {
  const dark = useTheme().palette.type === 'dark';
  const logo = dark ? 'logo-white.svg' : 'logo-violet.svg';
  return (
    <FullScreenDialog
      open
      title={<FormattedMessage {...messages.about} />}
      onClose={history.goBack}
    >
      <Paper>
        <FullScreenDialogContent className="About">
          <img
            className="About__logo"
            alt="Cboard Logo"
            src={isPackagedApp() ? `./images/${logo}` : `/images/${logo}`}
          />
          <Typography variant="body1">
            <FormattedMessage {...messages.intro} />
          </Typography>
          <Typography variant="body2" color="textSecondary" paragraph>
            <FormattedMessage {...messages.copyright} />
          </Typography>
          <Typography component="h2" variant="body1">
            <FormattedMessage {...messages.contribute} />
          </Typography>
          <Typography variant="body1" paragraph>
            <FormattedMessage {...messages.contributeText} />{' '}
            <Link
              href="https://github.com/cboard-org/cboard/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Cboard GitHub
            </Link>
          </Typography>
          <Typography component="h2" variant="body1">
            <FormattedMessage {...messages.license} />
          </Typography>
          <Typography variant="body1" component="div">
            <ul>
              <li>
                Code -{' '}
                <Link
                  href="https://github.com/cboard-org/cboard/blob/master/LICENSE.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  GPLv3
                </Link>
              </li>
              <li>
                Mulberry Symbols -{' '}
                <Link
                  href="https://creativecommons.org/licenses/by-sa/2.0/uk/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  CC BY-SA
                </Link>
              </li>
              <li>
                ARASAAC Symbols -{' '}
                <Link
                  href="https://arasaac.org/terms-of-use/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  CC BY-NC-SA
                </Link>
              </li>
            </ul>
          </Typography>
          <Typography component="h2" variant="body1">
            <FormattedMessage {...messages.thanks} />
          </Typography>
          <Typography variant="body1" component="div">
            <FormattedMessage {...messages.thanksBody} />
          </Typography>
          <div className="About__partners">
            {itemData.map((item) => (
              <img key={item.title} src={item.img} alt={item.title} />
            ))}
          </div>
        </FullScreenDialogContent>
      </Paper>
    </FullScreenDialog>
  );
}

export default About;
