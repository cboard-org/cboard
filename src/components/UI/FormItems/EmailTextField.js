import React from 'react';
import TextField from './TextField';

// iOS capitalises the first letter of a plain text field, and the API matches
// emails exactly. These go in inputProps because Material-UI puts attributes it
// doesn't know on the wrapper, not on the input.
const inputProps = {
  autoCapitalize: 'none',
  autoCorrect: 'off',
  spellCheck: false
};

const EmailTextField = (props) => (
  <TextField {...props} type="email" inputProps={inputProps} />
);

export default EmailTextField;
