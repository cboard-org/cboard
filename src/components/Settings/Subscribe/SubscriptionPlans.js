import React from 'react';
import Grid from '@material-ui/core/Grid';
import Card from '@material-ui/core/Card';
import Box from '@material-ui/core/Box';
import CardContent from '@material-ui/core/CardContent';
import Typography from '@material-ui/core/Typography';
import PropTypes from 'prop-types';
import { makeStyles } from '@material-ui/core/styles';
import { FormattedMessage } from 'react-intl';
import { PayPalButtons } from '@paypal/react-paypal-js';

import {
  INCLUDED_FEATURES,
  EMPTY_PRODUCT,
  ERROR,
  ON_TRIAL_PERIOD,
  PRIVACY_POLICY_URL,
  TERMS_OF_SERVICE_URL,
  APPLE_STANDARD_EULA_URL
} from './Subscribe.constants';
import { formatDuration, formatTitle } from './Subscribe.helpers';
import { isAndroid, isCordova, isElectron, isIOS } from '../../../cordova-util';
import { CircularProgress } from '@material-ui/core';

import { Link } from 'react-router-dom';
import MuiLink from '@material-ui/core/Link';
import RefreshIcon from '@material-ui/icons/Refresh';

import {
  EXPIRED,
  NOT_SUBSCRIBED,
  PROCCESING,
  ON_HOLD,
  SUSPENDED,
  UNVERIFIED
} from '../../../providers/SubscriptionProvider/SubscriptionProvider.constants';
import Button from '@material-ui/core/Button';
import IconButton from '@material-ui/core/IconButton';
import List from '@material-ui/core/List';
import ListItem from '@material-ui/core/ListItem';
import ListItemText from '@material-ui/core/ListItemText';
import ListItemIcon from '@material-ui/core/ListItemIcon';
import CheckCircleIcon from '@material-ui/icons/CheckCircle';
import Alert from '@material-ui/lab/Alert';

import messages from './Subscribe.messages';
import './Subscribe.css';

const propTypes = {
  subscription: PropTypes.object.isRequired,
  onRefreshSubscription: PropTypes.func.isRequired,
  isLogged: PropTypes.bool.isRequired,
  onSubscribe: PropTypes.func.isRequired,
  onSubscribeCancel: PropTypes.func.isRequired,
  onPaypalApprove: PropTypes.func.isRequired
};

const useStyles = makeStyles({
  root: {
    width: '100%',
    maxWidth: 360
  },
  titles: {
    fontWeight: 'bold',
    fontSize: '1.2rem'
  },
  icon: {
    color: 'green'
  }
});

const SubscriptionPlans = ({
  subscription,
  onRefreshSubscription,
  isLogged,
  onSubscribe,
  onSubscribeCancel,
  onPaypalApprove
}) => {
  const {
    status,
    expiryDate,
    error,
    isOnTrialPeriod,
    isSubscribed,
    products,
    paypalFixPaymentUrl
  } = subscription;

  let plans = [];
  if (!(isAndroid() || isIOS()) && products) {
    products.forEach((product) => {
      if (product.paypalId) plans.push(product);
    });
  } else {
    plans = products;
  }

  const classes = useStyles();
  const canPurchase = [NOT_SUBSCRIBED, EXPIRED, ON_HOLD].includes(
    subscription.status
  );

  const subscriptionStatus = (function () {
    if (error.showError) return ERROR;
    if (status === UNVERIFIED) return UNVERIFIED;
    if (isOnTrialPeriod && !isSubscribed && status !== PROCCESING)
      return ON_TRIAL_PERIOD;
    if (products.length || status !== NOT_SUBSCRIBED)
      return status || NOT_SUBSCRIBED;
    return EMPTY_PRODUCT;
  })();

  const alertProps = {
    active: 'success',
    canceled: 'warning',
    in_grace_period: 'warning',
    proccesing: 'info',
    not_subscribed: 'info',
    error: 'error',
    empty_product: 'warning',
    on_trial_period: 'info',
    unverified: 'warning',

    on_hold: 'warning', //TODO
    paused: 'info', //TODO
    expired: 'warning', //TODO
    suspended: 'error'
  };

  const paypalButtonsStyle = {
    layout: 'horizontal',
    color: 'blue',
    shape: 'rect',
    label: 'subscribe',
    tagline: false
  };

  const onPaypalAction = (action, product, data = '') => {
    if (action === 'onClick') {
      onSubscribe(product, data);
    }
    if (action === 'onCancel' || action === 'onError') {
      onSubscribeCancel(product, data);
    }
    if (action === 'onApprove') {
      onPaypalApprove(product, data);
    }
  };

  const legalLinks = [
    { href: PRIVACY_POLICY_URL, message: messages.privacyPolicy },
    { href: TERMS_OF_SERVICE_URL, message: messages.termsOfService },
    // No custom EULA is set in App Store Connect, so Apple's applies.
    ...(isIOS()
      ? [{ href: APPLE_STANDARD_EULA_URL, message: messages.eula }]
      : [])
  ];

  // Electron opens target="_blank" in an app window; use the system browser.
  const onLegalLinkClick = (event) => {
    if (!isElectron()) return;
    event.preventDefault();
    window.cordova.plugins.DefaultBrowser.open(event.currentTarget.href);
  };

  const expiryDateFormated = expiryDate
    ? new Date(expiryDate).toLocaleString()
    : '';

  const getMessage = () => {
    function errorMessage() {
      if (error && error.code === '0001') {
        if (isAndroid()) return messages.googleAccountAlreadyOwns;
        if (isIOS()) return messages.appleAccountAlreadyOwns;
      }
      return messages.error;
    }
    return subscriptionStatus === ERROR
      ? errorMessage()
      : messages[subscriptionStatus] || messages.fallback;
  };

  return (
    <>
      <Alert
        severity={alertProps[subscriptionStatus]}
        className="Subscribe__Alert"
        icon={
          subscriptionStatus === PROCCESING ? (
            <CircularProgress size={20} />
          ) : (
            ''
          )
        }
        action={
          ![ERROR, EMPTY_PRODUCT, ON_TRIAL_PERIOD].includes(
            subscriptionStatus
          ) && (
            <FormattedMessage {...messages.refresh}>
              {(label) => (
                <IconButton
                  color="inherit"
                  aria-label={label}
                  onClick={onRefreshSubscription}
                >
                  <RefreshIcon />
                </IconButton>
              )}
            </FormattedMessage>
          )
        }
      >
        <Typography component="span" variant="body1">
          <FormattedMessage
            {...getMessage()}
            values={{ e: `${expiryDateFormated}` }}
          />
        </Typography>
      </Alert>
      {!isCordova() && isLogged && status === SUSPENDED && (
        <Grid
          container
          spacing={0}
          alignItems="center"
          justifyContent="center"
          style={{ padding: '16px' }}
        >
          <Button
            variant="contained"
            color="primary"
            component="a"
            href={
              paypalFixPaymentUrl || 'https://www.paypal.com/myaccount/autopay/'
            }
            target="_blank"
            rel="noopener noreferrer"
          >
            <FormattedMessage {...messages.fixPaymentOnPaypal} />
          </Button>
        </Grid>
      )}
      <Grid
        container
        spacing={0}
        alignItems="center"
        justifyContent="space-around"
      >
        {status !== SUSPENDED &&
          plans.map((product) => {
            return [
              <Grid
                key={product.id}
                item
                xs={12}
                sm={6}
                style={{ padding: '5px', maxWidth: 328 }}
              >
                <Card style={{ minWidth: 275 }} variant="outlined">
                  <CardContent>
                    <Typography
                      color="secondary"
                      gutterBottom
                      className={classes.titles}
                    >
                      {formatTitle(product.title)}
                    </Typography>
                    <Box
                      sx={{
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'baseline',
                        mb: 2
                      }}
                    >
                      <Typography
                        component="h2"
                        variant="h3"
                        color="text.primary"
                      >
                        {product.price.currencyCode} {product.price.units}
                      </Typography>
                      <Typography variant="h6" color="text.secondary">
                        /{formatDuration(product.billingPeriod)}
                      </Typography>
                    </Box>
                    {(isAndroid() || isIOS()) && (
                      <Button
                        variant="contained"
                        fullWidth={true}
                        color="primary"
                        {...(!isLogged
                          ? { component: Link, to: '/login-signup' }
                          : {
                              onClick: function () {
                                onSubscribe(product);
                              }
                            })}
                        disabled={!canPurchase}
                      >
                        <FormattedMessage {...messages.subscribe} />
                      </Button>
                    )}
                    {isElectron() && (
                      <Button
                        variant="contained"
                        fullWidth={true}
                        color="primary"
                        onClick={function () {
                          window.cordova.plugins.DefaultBrowser.open(
                            'https://app.cboard.io/settings/subscribe'
                          );
                        }}
                        disabled={!canPurchase}
                      >
                        <FormattedMessage {...messages.subscribe} />
                      </Button>
                    )}
                    {!isCordova() && !isLogged && (
                      <Button
                        variant="contained"
                        fullWidth={true}
                        color="primary"
                        component={Link}
                        to="/login-signup"
                        disabled={!canPurchase}
                      >
                        <FormattedMessage {...messages.subscribe} />
                      </Button>
                    )}
                    {!isCordova() && isLogged && (
                      <PayPalButtons
                        style={paypalButtonsStyle}
                        disabled={!canPurchase}
                        fundingSource={undefined}
                        createSubscription={(data, actions) => {
                          return actions.subscription.create({
                            plan_id: product.paypalId
                          });
                        }}
                        onClick={function (data, actions) {
                          onPaypalAction('onClick', product, data);
                        }}
                        onApprove={function (data, actions) {
                          // In theory we could get transaction details doing:
                          // actions.subscription.get().then(details=>{
                          //   console.log(details);
                          // });
                          // but doesn't work because of an issue with the
                          // paypal react library.
                          // See https://stackoverflow.com/questions/59609198/how-to-get-user-information-after-subscription
                          onPaypalAction('onApprove', product, data);
                        }}
                        onCancel={function (data, actions) {
                          onPaypalAction('onCancel', product, data);
                        }}
                        onError={function (data, actions) {
                          onPaypalAction('onError', product, data);
                        }}
                      />
                    )}
                    <Typography color="secondary">
                      <br />
                      <br />
                      <FormattedMessage {...messages.includedFeatures} />
                    </Typography>
                    <List disablePadding style={{ padding: '5px' }}>
                      {INCLUDED_FEATURES.map((feature) => {
                        return [
                          <ListItem key={feature}>
                            <ListItemIcon className={classes.icon}>
                              <CheckCircleIcon />
                            </ListItemIcon>
                            <ListItemText
                              primary={
                                <FormattedMessage
                                  {...(messages[feature] || {
                                    ...messages.fallback
                                  })}
                                />
                              }
                              secondary={null}
                            />
                          </ListItem>
                        ];
                      })}
                    </List>
                  </CardContent>
                  {/*  //TODO
                  <CardActions>
                    <Button size="small">Learn More</Button>
                  </CardActions> */}
                </Card>
              </Grid>
            ];
          })}
      </Grid>
      <Box
        display="flex"
        justifyContent="center"
        flexWrap="wrap"
        p={2}
        style={{ gap: 16 }}
      >
        {legalLinks.map(({ href, message }) => (
          <MuiLink
            variant="body1"
            key={href}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onLegalLinkClick}
          >
            <FormattedMessage {...message} />
          </MuiLink>
        ))}
      </Box>
    </>
  );
};

SubscriptionPlans.propTypes = propTypes;

export default SubscriptionPlans;
