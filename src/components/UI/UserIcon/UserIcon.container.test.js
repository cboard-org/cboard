import React from 'react';
import { mount } from 'enzyme';
import { act } from 'react-dom/test-utils';
import { combineReducers, createStore } from 'redux';
import { Provider } from 'react-redux';
import { IntlProvider } from 'react-intl';

import appReducer from '../../App/App.reducer';
import { LOGIN_SUCCESS, LOGOUT } from '../../Account/Login/Login.constants';
import UserIconContainer from './UserIcon.container';
import messages from './UserIcon.messages';

// src/__mocks__/react-intl.js replaces IntlProvider with a stub that renders
// nothing, so use the real library to mount the full tree.
jest.unmock('react-intl');

const LOGIN_LABEL = messages.login.defaultMessage;

// Renders the connected component under a real <Provider>, so it exercises
// connect() and the store subscription instead of the unconnected export.
const render = (store) =>
  mount(
    <Provider store={store}>
      <IntlProvider locale="en" messages={{ [messages.login.id]: LOGIN_LABEL }}>
        <UserIconContainer />
      </IntlProvider>
    </Provider>
  );

const label = (wrapper) => wrapper.find('button').prop('aria-label');

describe('UserIcon.container', () => {
  let store;
  let wrapper;

  beforeEach(() => {
    store = createStore(combineReducers({ app: appReducer }));
    wrapper = render(store);
  });

  afterEach(() => {
    wrapper.unmount();
  });

  test('maps an empty userData to no user', () => {
    expect(label(wrapper)).toBe(LOGIN_LABEL);
    expect(wrapper.find('.UserIcon__Avatar').exists()).toBe(false);
  });

  test('re-renders when the store changes', () => {
    act(() => {
      store.dispatch({
        type: LOGIN_SUCCESS,
        payload: { email: 'user@example.com', name: 'Some Name' }
      });
    });
    wrapper.update();

    expect(label(wrapper)).toBe('Some Name');
    expect(wrapper.find('div.UserIcon__Avatar').text()).toBe('SN');

    act(() => {
      store.dispatch({ type: LOGOUT });
    });
    wrapper.update();

    expect(label(wrapper)).toBe(LOGIN_LABEL);
    expect(wrapper.find('.UserIcon__Avatar').exists()).toBe(false);
  });
});
