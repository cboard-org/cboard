import * as actions from '../App.actions';
import * as types from '../App.constants';
import {
  getUser,
  isFirstVisit,
  isLogged,
  isUnauthEditModalDismissed
} from '../App.selectors';

describe('actions', () => {
  it('getUser and isFirstVisit read the app state', () => {
    const state = {
      app: {
        userData: {
          email: 'test'
        },
        isFirstVisit: true
      }
    };
    const user = getUser(state);
    expect(user).toEqual(state.app.userData);
    const firstVisit = isFirstVisit(state);
    expect(firstVisit).toBeTruthy();
  });
  it.each([
    ['a user with a name and an email', { name: 'Ada', email: 'a@b.c' }, true],
    ['a user with an empty name', { name: '', email: 'a@b.c' }, true],
    ['a guest', {}, false],
    ['no user data', null, false],
    ['a user without an email', { id: 'u1', name: 'Ada' }, false],
    ['a user without a name', { id: 'u1', email: 'a@b.c' }, false]
  ])('isLogged for %s', (_, userData, expected) => {
    expect(isLogged({ app: { userData } })).toBe(expected);
  });
  it('should create an action to update display settings', () => {
    const payload = {};
    const expectedAction = {
      type: types.UPDATE_DISPLAY_SETTINGS,
      payload
    };
    expect(actions.updateDisplaySettings(payload)).toEqual(expectedAction);
  });

  it('should create an action to update display settings - default payload', () => {
    const expectedAction = {
      type: types.UPDATE_DISPLAY_SETTINGS,
      payload: {}
    };
    expect(actions.updateDisplaySettings()).toEqual(expectedAction);
  });

  it('should create an action to update navigation settings', () => {
    const payload = {};
    const expectedAction = {
      type: types.UPDATE_NAVIGATION_SETTINGS,
      payload
    };
    expect(actions.updateNavigationSettings(payload)).toEqual(expectedAction);
  });

  it('should create an action to update navigation settings - default payload', () => {
    const expectedAction = {
      type: types.UPDATE_NAVIGATION_SETTINGS,
      payload: {}
    };
    expect(actions.updateNavigationSettings()).toEqual(expectedAction);
  });

  it('should create an action to finish first user visit', () => {
    const expectedAction = {
      type: types.FINISH_FIRST_VISIT
    };
    expect(actions.finishFirstVisit()).toEqual(expectedAction);
  });

  it('should create an action to dismiss the unauth edit modal', () => {
    const expectedAction = {
      type: types.SET_UNAUTH_EDIT_MODAL_DISMISSED,
      payload: true
    };
    expect(actions.setUnauthEditModalDismissed(true)).toEqual(expectedAction);
  });

  it('should default the unauth edit modal dismiss payload to true', () => {
    const expectedAction = {
      type: types.SET_UNAUTH_EDIT_MODAL_DISMISSED,
      payload: true
    };
    expect(actions.setUnauthEditModalDismissed()).toEqual(expectedAction);
  });

  it('isUnauthEditModalDismissed reads the app flag', () => {
    expect(
      isUnauthEditModalDismissed({ app: { unauthEditModalDismissed: true } })
    ).toBe(true);
    expect(
      isUnauthEditModalDismissed({ app: { unauthEditModalDismissed: false } })
    ).toBe(false);
  });
});
