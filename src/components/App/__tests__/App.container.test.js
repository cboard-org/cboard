import { AppContainer, resetSyncThrottle } from '../App.container';
import { LoadedLanguageContext } from '../../../providers/LanguageProvider/LanguageProvider.container';

rs.mock('../App.component', () => () => null);

describe('AppContainer.handleDataRefresh', () => {
  const buildInstance = (props = {}) => {
    const instance = new AppContainer();
    instance.props = {
      isLogged: true,
      getApiObjects: rs.fn(() => Promise.resolve()),
      ...props
    };
    return instance;
  };

  const originalOnLine = window.navigator.onLine;

  beforeEach(() => {
    resetSyncThrottle();
    Object.defineProperty(window.navigator, 'onLine', {
      value: true,
      configurable: true
    });
    rs.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    Object.defineProperty(window.navigator, 'onLine', {
      value: originalOnLine,
      configurable: true
    });
    rs.restoreAllMocks();
  });

  it('syncs once, skips repeats for 30 seconds, then syncs again', () => {
    const now = rs.spyOn(Date, 'now').mockReturnValue(1000000);
    const getApiObjects = rs.fn(() => Promise.resolve());
    const instance = buildInstance({ getApiObjects });

    instance.handleDataRefresh('App started');
    instance.handleDataRefresh('Tab focused');

    expect(getApiObjects).toHaveBeenCalledTimes(1);

    now.mockReturnValue(1000000 + 29999);
    instance.handleDataRefresh('Tab focused');

    expect(getApiObjects).toHaveBeenCalledTimes(1);

    now.mockReturnValue(1000000 + 30001);
    instance.handleDataRefresh('Tab focused');

    expect(getApiObjects).toHaveBeenCalledTimes(2);
  });

  it('syncs when the connection returns', () => {
    const getApiObjects = rs.fn(() => Promise.resolve());
    const instance = buildInstance({
      getApiObjects,
      updateConnectivity: rs.fn()
    });

    instance.handleOnline();

    expect(getApiObjects).toHaveBeenCalledWith('Connection restored');
  });

  it('keeps the throttle across a remount (new instance)', () => {
    const getApiObjects = rs.fn(() => Promise.resolve());
    const firstMount = buildInstance({ getApiObjects });
    firstMount.handleDataRefresh('App started');

    const secondMount = buildInstance({ getApiObjects });
    secondMount.handleDataRefresh('App started');

    expect(getApiObjects).toHaveBeenCalledTimes(1);
  });

  it('skips sync when offline', () => {
    Object.defineProperty(window.navigator, 'onLine', {
      value: false,
      configurable: true
    });
    const getApiObjects = rs.fn();
    const instance = buildInstance({ getApiObjects });

    instance.handleDataRefresh('App started');

    expect(getApiObjects).not.toHaveBeenCalled();
  });

  it('skips sync when not logged in', () => {
    const getApiObjects = rs.fn();
    const instance = buildInstance({ isLogged: false, getApiObjects });

    instance.handleDataRefresh('App started');

    expect(getApiObjects).not.toHaveBeenCalled();
  });
});

describe('AppContainer.render language and direction source', () => {
  it('prefers LoadedLanguageContext over pending Redux lang and dir props', () => {
    const instance = new AppContainer({
      lang: 'ar-SA',
      dir: 'rtl',
      isFirstVisit: false,
      isLogged: false,
      displaySettings: {},
      isDownloadingLang: false,
      getApiObjects: rs.fn()
    });
    instance.context = { lang: 'es-ES', dir: 'ltr' };

    const element = instance.render();

    expect(element.props.lang).toBe('es-ES');
    expect(element.props.dir).toBe('ltr');
  });

  it('falls back to lang and dir props when LoadedLanguageContext is absent', () => {
    expect(AppContainer.contextType).toBe(LoadedLanguageContext);
    const instance = new AppContainer({
      lang: 'en-US',
      dir: 'ltr',
      isFirstVisit: false,
      isLogged: false,
      displaySettings: {},
      isDownloadingLang: false,
      getApiObjects: rs.fn()
    });
    instance.context = null;

    const element = instance.render();

    expect(element.props.lang).toBe('en-US');
    expect(element.props.dir).toBe('ltr');
  });
});
