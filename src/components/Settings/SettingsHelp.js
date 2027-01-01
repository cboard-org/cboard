import React from 'react';
import PropTypes from 'prop-types';
import Divider from '@material-ui/core/Divider';
import blue from '@material-ui/core/colors/blue';
import { makeStyles } from '@material-ui/core/styles';

const useStyles = makeStyles((theme) => ({
  root: {
    ...theme.typography.body1,
    padding: theme.spacing(2),
    '& a[href]': {
      color:
        theme.palette.type === 'dark' ? blue[200] : theme.palette.primary.main,
      textDecoration: 'underline',
      textUnderlineOffset: '0.15em'
    }
  }
}));

export default function SettingsHelp({ children, divider = false }) {
  const classes = useStyles();
  return (
    <>
      {divider && <Divider />}
      <div className={classes.root}>{children}</div>
    </>
  );
}

SettingsHelp.propTypes = {
  children: PropTypes.node.isRequired,
  divider: PropTypes.bool
};
