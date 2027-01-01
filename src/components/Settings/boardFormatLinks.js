import React from 'react';
import Link from '@material-ui/core/Link';

const boardFormatLinks = {
  cboardLink: (
    <Link
      color="inherit"
      underline="always"
      href="https://www.cboard.io/help/#HowdoIimportaboardintoCboard"
      target="_blank"
      rel="noopener noreferrer"
    >
      Cboard
    </Link>
  ),
  link: (
    <Link
      color="inherit"
      underline="always"
      href="https://www.openboardformat.org/"
      target="_blank"
      rel="noopener noreferrer"
    >
      OpenBoard
    </Link>
  )
};

export default boardFormatLinks;
