import React from 'react';
import PropTypes from 'prop-types';
import Switch from '@material-ui/core/Switch';

// Native checkboxes toggle with Space but not Enter. Keyboard users who
// navigate with Tab + Enter (#919) need Enter to toggle settings switches
// too, so forward it as a click on the underlying input.
const SettingsSwitch = ({ inputProps, ...props }) => {
  const handleKeyDown = (event) => {
    if (inputProps && inputProps.onKeyDown) {
      inputProps.onKeyDown(event);
    }
    if (event.key === 'Enter' && !event.repeat) {
      event.preventDefault();
      event.currentTarget.click();
    }
  };

  return (
    <Switch
      {...props}
      inputProps={{ ...inputProps, onKeyDown: handleKeyDown }}
    />
  );
};

SettingsSwitch.propTypes = {
  inputProps: PropTypes.object
};

export default SettingsSwitch;
