import React, { Fragment, useEffect, useState } from 'react';
import { Link, useParams, useHistory } from 'react-router-dom';
import { activate } from './Activate.actions';
import './Activate.css';

import { FormattedMessage } from 'react-intl';
import messages from './Activate.messages';

function ActivateContainer() {
  const [isActivating, setIsActivating] = useState(true);
  const [isErrorActivating, setIsErrorActivating] = useState(false);

  const { url } = useParams();
  const history = useHistory();

  useEffect(() => {
    const activateAccount = async () => {
      setIsActivating(true);
      try {
        const status = await activate(url);
        setIsErrorActivating(!status?.success);
      } catch (error) {
        setIsErrorActivating(true);
      }
      setIsActivating(false);
    };
    activateAccount();
  }, [url]);

  useEffect(() => {
    if (isActivating) return;
    const timer = setTimeout(() => history.replace('/login-signup'), 2000);
    return () => clearTimeout(timer);
  }, [history, isActivating]);

  return (
    <div className="Activate">
      {isActivating ? (
        <FormattedMessage {...messages.activating} />
      ) : (
        <Fragment>
          {isErrorActivating ? (
            <FormattedMessage {...messages.error} />
          ) : (
            <FormattedMessage {...messages.success} />
          )}
          <br />
          <Link replace to="/login-signup" className="Activate_home">
            <FormattedMessage {...messages.loginSignUpPage} />
          </Link>
        </Fragment>
      )}
    </div>
  );
}

export default ActivateContainer;
