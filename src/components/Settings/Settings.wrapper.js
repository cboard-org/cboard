import React, { Fragment } from 'react';
import { makeStyles } from '@material-ui/core/styles';
import blue from '@material-ui/core/colors/blue';
import { Route, Switch } from 'react-router-dom';

import Settings from './Settings.container';
import People from './People';
import Subscribe from './Subscribe';
import Language from './Language';
import Speech from './Speech';
import Export from './Export';
import Import from './Import';
import Display from './Display';
import About from './About';
import Scanning from './Scanning';
import Navigation from './Navigation';
import Help from './Help';
import Symbols from './Symbols';

// MUI renders these dialogs in portals. Mount their rules only on Settings routes.
const useSettingsStyles = makeStyles(({ palette }) => ({
  '@global': {
    '.MuiDialog-paperFullScreen': {
      colorScheme: palette.type
    },
    '.MuiDialog-paperFullScreen .MuiListItem-root': {
      minHeight: 48
    },
    '.MuiDialog-paperFullScreen .MuiToolbar-root .MuiIconButton-root': {
      minWidth: 48,
      minHeight: 48
    },
    '.MuiDialog-paperFullScreen .MuiToolbar-root': {
      flexWrap: 'wrap'
    },
    '.MuiDialog-paperFullScreen .FullScreenDialog__title': {
      flex: '1 1 min-content',
      minWidth: 0
    },
    '.MuiDialog-paperFullScreen .MuiToolbar-root .MuiButton-root': {
      marginInlineStart: 'auto',
      flexShrink: 0,
      maxWidth: '50%',
      overflowWrap: 'anywhere'
    },
    '.MuiDialog-paperFullScreen .FullScreenDialog__title .MuiTypography-h6': {
      whiteSpace: 'normal',
      overflowWrap: 'break-word',
      lineHeight: 1.25,
      paddingBlock: 6
    },
    '.MuiDialog-paperFullScreen .MuiSelect-select.MuiSelect-selectMenu': {
      paddingInlineEnd: 'max(24px, 1.75rem)'
    },
    '.MuiDialog-paperFullScreen .MuiTypography-body2.MuiTypography-colorTextSecondary':
      {
        fontSize: '0.9375rem',
        lineHeight: 1.5,
        color:
          palette.type === 'dark'
            ? palette.text.secondary
            : 'rgba(0, 0, 0, 0.64)'
      },
    '.MuiDialog-root .MuiButton-root': {
      textTransform: 'none',
      minHeight: 44,
      fontSize: '1rem'
    },
    '.MuiDialog-root .MuiButtonBase-root.Mui-focusVisible': {
      outline: '2px solid currentColor',
      outlineOffset: -3
    },
    '.MuiDialog-root .MuiLink-root': {
      color: palette.type === 'dark' ? blue[200] : palette.primary.main,
      textUnderlineOffset: '0.15em'
    },
    ...(palette.type === 'dark' && {
      '.MuiDialog-root .MuiAppBar-colorPrimary, .MuiDialog-root .MuiButton-containedPrimary:not(.Mui-disabled)':
        {
          backgroundColor: palette.primary.dark,
          color: palette.common.white
        },
      '.MuiDialog-root .MuiButton-outlinedPrimary:not(.Mui-disabled)': {
        color: blue[200],
        borderColor: blue[200]
      },
      '.MuiDialog-root .MuiButton-textPrimary:not(.Mui-disabled), .MuiDialog-root .MuiListSubheader-colorPrimary':
        {
          color: blue[200]
        }
    })
  }
}));

const SettingsWrapper = ({ match }) => {
  useSettingsStyles();
  return (
    <Fragment>
      <Route exact component={Settings} />
      <Switch>
        <Route path={`${match.url}/people`} component={People} />
        <Route path={`${match.url}/subscribe`} component={Subscribe} />
        <Route path={`${match.url}/language`} component={Language} />
        <Route path={`${match.url}/speech`} component={Speech} />
        <Route path={`${match.url}/export`} component={Export} />
        <Route path={`${match.url}/import`} component={Import} />
        <Route path={`${match.url}/display`} component={Display} />
        <Route path={`${match.url}/about`} component={About} />
        <Route path={`${match.url}/help`} component={Help} />
        <Route path={`${match.url}/scanning`} component={Scanning} />
        <Route path={`${match.url}/navigation`} component={Navigation} />
        <Route path={`${match.url}/symbols`} component={Symbols} />
      </Switch>
    </Fragment>
  );
};

export default SettingsWrapper;
