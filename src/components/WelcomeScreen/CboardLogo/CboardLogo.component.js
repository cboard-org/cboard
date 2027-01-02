import React, { useState, useEffect } from 'react';
import { CSSTransition } from 'react-transition-group';

import { isPackagedApp } from '../../../cordova-util';

import './CboardLogo.css';

// Packaged-app asset paths must be relative (served over file://).
const logo = isPackagedApp()
  ? './images/logo-white-slogan.png'
  : '/images/logo-white-slogan.png';

const CboardLogo = () => {
  const [showLogo, setShowLogo] = useState(false);

  useEffect(() => {
    setShowLogo(true);
  }, []);

  return (
    <CSSTransition
      in={showLogo}
      timeout={5000}
      classNames="transition"
      appear={true}
    >
      <img className="CboardLogo" src={logo} alt="Cboard Logo" />
    </CSSTransition>
  );
};

export default CboardLogo;
