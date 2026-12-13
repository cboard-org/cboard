import scannerProviderReducer from '../ScannerProvider.reducer';
import {
  ACTIVATE_SCANNER,
  TOGGLE_SCANNER,
  DEACTIVATE_SCANNER,
  UPDATE_SCANNER_SETTINGS
} from '../ScannerProvider.constants';
import {
  SCANNING_METHOD_AUTOMATIC,
  SCANNING_METHOD_MANUAL
} from '../../../components/Settings/Scanning/Scanning.constants';
import { LOGIN_SUCCESS } from '../../../components/Account/Login/Login.constants';

let mockScanner, initialState;

describe('reducer', () => {
  beforeEach(() => {
    initialState = {
      active: false,
      delay: 2000,
      strategy: SCANNING_METHOD_AUTOMATIC
    };
    mockScanner = {
      active: true,
      delay: 4000,
      strategy: SCANNING_METHOD_MANUAL
    };
  });
  it('should return the initial state', () => {
    expect(scannerProviderReducer(undefined, {})).toEqual(initialState);
  });
  it('restores saved scanning settings on login', () => {
    const login = {
      type: LOGIN_SUCCESS,
      payload: { settings: { scanning: mockScanner } }
    };
    expect(scannerProviderReducer(initialState, login)).toEqual(mockScanner);
  });
  it('keeps the scanning settings on login when the account has none saved', () => {
    expect(
      scannerProviderReducer(mockScanner, { type: LOGIN_SUCCESS, payload: {} })
    ).toEqual(mockScanner);
  });
  it('should handle updateScannerSettings ', () => {
    const updateScannerSettings = {
      type: UPDATE_SCANNER_SETTINGS,
      payload: mockScanner
    };
    expect(scannerProviderReducer(initialState, updateScannerSettings)).toEqual(
      mockScanner
    );
  });
  it('should handle deactivateScanner ', () => {
    const deactivateScanner = {
      type: DEACTIVATE_SCANNER
    };
    expect(scannerProviderReducer(mockScanner, deactivateScanner)).toEqual({
      ...mockScanner,
      active: false
    });
  });
  it('should handle activateScanner ', () => {
    const activateScanner = {
      type: ACTIVATE_SCANNER
    };
    expect(scannerProviderReducer(initialState, activateScanner)).toEqual({
      ...initialState,
      active: true
    });
  });
  it('toggles scanning on and off', () => {
    const toggleScanner = {
      type: TOGGLE_SCANNER
    };
    const on = scannerProviderReducer(initialState, toggleScanner);
    expect(on).toEqual({
      ...initialState,
      active: true
    });
    expect(scannerProviderReducer(on, toggleScanner)).toEqual(initialState);
  });
});
