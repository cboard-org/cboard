import { isLogged } from '../../components/App/App.selectors';

export const isSubscriptionRequired = (state) => {
  if (!isLogged(state)) {
    return false;
  }

  const { isInFreeCountry, isSubscribed, isOnTrialPeriod } = state.subscription;
  return !isInFreeCountry && !isSubscribed && !isOnTrialPeriod;
};

export const hasOwnPremium = (state) => {
  const { isInFreeCountry, isSubscribed, isOnTrialPeriod } = state.subscription;
  return !!(isInFreeCountry || isSubscribed || isOnTrialPeriod);
};

export const isAccessSessionActive = (state) =>
  !!state.subscription.accessSession?.active;

export const isPremiumSponsoredByAccess = (state) =>
  isAccessSessionActive(state) && !hasOwnPremium(state);
