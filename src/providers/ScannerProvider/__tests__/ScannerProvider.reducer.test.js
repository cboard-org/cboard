import scannerProviderReducer from '../ScannerProvider.reducer';
import * as actions from '../ScannerProvider.actions';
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
    const updateScannerSettings = actions.updateScannerSettings(mockScanner);
    expect(scannerProviderReducer(initialState, updateScannerSettings)).toEqual(
      mockScanner
    );
  });
  it('keeps scanning off when deactivated twice', () => {
    const deactivateScanner = actions.deactivateScanner();
    const off = scannerProviderReducer(mockScanner, deactivateScanner);
    expect(off).toEqual({ ...mockScanner, active: false });
    expect(scannerProviderReducer(off, deactivateScanner)).toEqual(off);
  });
  it('keeps scanning on when activated twice', () => {
    const activateScanner = actions.activateScanner();
    const on = scannerProviderReducer(initialState, activateScanner);
    expect(on).toEqual({ ...initialState, active: true });
    expect(scannerProviderReducer(on, activateScanner)).toEqual(on);
  });
  it('toggles scanning on and off', () => {
    const toggleScanner = actions.toggleScanner();
    const on = scannerProviderReducer(initialState, toggleScanner);
    expect(on).toEqual({
      ...initialState,
      active: true
    });
    expect(scannerProviderReducer(on, toggleScanner)).toEqual(initialState);
  });
});
