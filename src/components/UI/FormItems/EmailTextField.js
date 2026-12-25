import React from 'react';
import TextField from './TextField';

// iOS capitalises the first letter of a plain text field, and the API matches
// emails exactly. These go in inputProps because Material-UI puts attributes it
// doesn't know on the wrapper, not on the input.
const inputProps = {
  inputMode: 'email',
  autoCapitalize: 'none',
  autoCorrect: 'off',
  spellCheck: false
};

// Not type="email": Chrome rewrites addresses like ada@münchen.de in those
// fields, and Safari and Firefox don't.
const EmailTextField = (props) => (
  <TextField {...props} type="text" inputProps={inputProps} />
);

export default EmailTextField;
