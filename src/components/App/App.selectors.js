export const getUser = (state) => state.app.userData;
// Check for the keys, not their values: the name of an account can be empty.
export const isLogged = (state) => {
  const user = getUser(state);
  return !!user && 'name' in user && 'email' in user;
};
export const isFirstVisit = (state) => state.app.isFirstVisit;
export const isUnauthEditModalDismissed = (state) =>
  state.app.unauthEditModalDismissed;
