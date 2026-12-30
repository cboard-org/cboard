import { DEFAULT_FONT_FAMILY } from '../../../providers/ThemeProvider/ThemeProvider.constants';
import { LOGIN_SUCCESS, LOGOUT } from '../../Account/Login/Login.constants';
import { DISPLAY_SIZE_STANDARD } from '../../Settings/Display/Display.constants';
import { NAVIGATION_BUTTONS_STYLE_SIDES } from '../../Settings/Navigation/Navigation.constants';
import {
  FINISH_FIRST_VISIT,
  UPDATE_CONNECTIVITY,
  UPDATE_DISPLAY_SETTINGS,
  UPDATE_NAVIGATION_SETTINGS,
  UPDATE_USER_DATA,
  SET_UNAUTH_EDIT_MODAL_DISMISSED
} from '../App.constants';
import appReducer from '../App.reducer';

let uData, initialState, customizedState;

describe('reducer', () => {
  beforeEach(() => {
    initialState = {
      isConnected: true,
      isFirstVisit: true,
      liveHelp: {
        isRootBoardTourEnabled: true,
        isUnlockedTourEnabled: true,
        isSettingsTourEnabled: true,
        communicatorTour: {
          isCommBoardsEnabled: true,
          isPublicBoardsEnabled: true,
          isAllMyBoardsEnabled: true
        },
        isAnalyticsTourEnabled: true,
        isSymbolSearchTourEnabled: true
      },
      displaySettings: {
        uiSize: DISPLAY_SIZE_STANDARD,
        fontFamily: DEFAULT_FONT_FAMILY,
        fontSize: DISPLAY_SIZE_STANDARD,
        hideOutputActive: false,
        increaseOutputButtons: false,
        labelPosition: 'Below',
        darkThemeActive: false
      },
      navigationSettings: {
        active: false,
        bigScrollButtonsActive: false,
        caBackButtonActive: false,
        navigationButtonsStyle: NAVIGATION_BUTTONS_STYLE_SIDES,
        liveMode: false,
        shareShowActive: false,
        quickUnlockActive: false,
        removeOutputActive: false,
        vocalizeFolders: false,
        quietBuilderMode: false,
        vibrateOnTilePress: false,
        improvePhraseActive: false,
        pinLockEnabled: false,
        pinCode: ''
      },
      symbolsSettings: {
        arasaacActive: false
      },
      userData: {},
      unauthEditModalDismissed: false
    };
    uData = { name: 'martin bedouret', email: 'anything@cboard.io' };
    // Non-default settings, so a merge against the defaults is visible.
    customizedState = {
      ...initialState,
      displaySettings: {
        ...initialState.displaySettings,
        labelPosition: 'Above'
      },
      navigationSettings: { ...initialState.navigationSettings, liveMode: true }
    };
  });
  it('should return the initial state', () => {
    expect(appReducer(undefined, {})).toEqual(initialState);
  });
  it('applies account settings on login', () => {
    const login = {
      type: LOGIN_SUCCESS,
      payload: {
        ...uData,
        boards: [{}],
        settings: {
          display: { darkThemeActive: true },
          navigation: { vocalizeFolders: true }
        }
      }
    };
    expect(appReducer(customizedState, login)).toEqual({
      ...customizedState,
      displaySettings: {
        ...customizedState.displaySettings,
        darkThemeActive: true
      },
      navigationSettings: {
        ...customizedState.navigationSettings,
        vocalizeFolders: true
      },
      userData: uData,
      isFirstVisit: false
    });
  });
  it('keeps the settings on login when the account has none saved', () => {
    expect(
      appReducer(customizedState, { type: LOGIN_SUCCESS, payload: uData })
    ).toEqual({ ...customizedState, userData: uData, isFirstVisit: false });
  });
  it.each([
    [LOGIN_SUCCESS, { payload: { id: 'u1', locale: 'en-US' } }],
    [UPDATE_USER_DATA, { userData: { id: 'u1', locale: 'en-US' } }]
  ])('should not store the locale of the user on %s', (type, action) => {
    expect(appReducer(initialState, { type, ...action }).userData).toEqual({
      id: 'u1'
    });
  });
  it('should clear PIN on logout', () => {
    const stateWithPin = {
      ...initialState,
      userData: uData,
      navigationSettings: {
        ...initialState.navigationSettings,
        pinLockEnabled: true,
        pinCode: '1234'
      }
    };
    expect(appReducer(stateWithPin, { type: LOGOUT })).toEqual({
      ...stateWithPin,
      userData: {},
      navigationSettings: {
        ...stateWithPin.navigationSettings,
        pinLockEnabled: false,
        pinCode: ''
      }
    });
  });
  it('should handle setUnauthEditModalDismissed', () => {
    const action = {
      type: SET_UNAUTH_EDIT_MODAL_DISMISSED,
      payload: true
    };
    expect(appReducer(initialState, action)).toEqual({
      ...initialState,
      unauthEditModalDismissed: true
    });
  });
  it('should reset unauthEditModalDismissed on logout', () => {
    const dismissedState = {
      ...initialState,
      userData: uData,
      unauthEditModalDismissed: true
    };
    expect(appReducer(dismissedState, { type: LOGOUT })).toEqual({
      ...dismissedState,
      userData: {},
      unauthEditModalDismissed: false
    });
  });
  it('merges display settings', () => {
    const updateDisplaySettings = {
      type: UPDATE_DISPLAY_SETTINGS,
      payload: { darkThemeActive: true }
    };
    expect(appReducer(customizedState, updateDisplaySettings)).toEqual({
      ...customizedState,
      displaySettings: {
        ...customizedState.displaySettings,
        darkThemeActive: true
      }
    });
  });
  it('merges navigation settings', () => {
    const updateNavigationSettings = {
      type: UPDATE_NAVIGATION_SETTINGS,
      payload: { vocalizeFolders: true }
    };
    expect(appReducer(customizedState, updateNavigationSettings)).toEqual({
      ...customizedState,
      navigationSettings: {
        ...customizedState.navigationSettings,
        vocalizeFolders: true
      }
    });
  });
  it('should handle finishFirstVisit ', () => {
    const finishFirstVisit = {
      type: FINISH_FIRST_VISIT
    };
    expect(appReducer(initialState, finishFirstVisit)).toEqual({
      ...initialState,
      isFirstVisit: false
    });
  });
  it('should handle updateConnectivity', () => {
    const updateConnectivity = {
      type: UPDATE_CONNECTIVITY,
      payload: false
    };
    expect(appReducer(initialState, updateConnectivity)).toEqual({
      ...initialState,
      isConnected: false
    });
  });
});
