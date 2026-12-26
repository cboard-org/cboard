import register from './registerServiceWorker';

describe('registerServiceWorker', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalPublicUrl = process.env.PUBLIC_URL;
  const originalRegister = navigator.serviceWorker.register;
  let addEventListenerSpy;

  beforeEach(() => {
    process.env.NODE_ENV = 'production';
    process.env.PUBLIC_URL = '';
    navigator.serviceWorker.register = jest.fn(() => Promise.resolve({}));
    addEventListenerSpy = jest.spyOn(window, 'addEventListener');
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    process.env.PUBLIC_URL = originalPublicUrl;
    navigator.serviceWorker.register = originalRegister;
    delete document.readyState;
    for (const [event, handler] of addEventListenerSpy.mock.calls) {
      if (event === 'load') {
        window.removeEventListener('load', handler);
      }
    }
    jest.restoreAllMocks();
  });

  it('registers immediately in production when document is already complete', () => {
    Object.defineProperty(document, 'readyState', {
      configurable: true,
      value: 'complete'
    });

    register();

    expect(navigator.serviceWorker.register).toHaveBeenCalledWith(
      '/service-worker.js'
    );
  });

  it('waits for load event in production when document is still loading', () => {
    Object.defineProperty(document, 'readyState', {
      configurable: true,
      value: 'loading'
    });

    register();

    expect(navigator.serviceWorker.register).not.toHaveBeenCalled();

    window.dispatchEvent(new Event('load'));

    expect(navigator.serviceWorker.register).toHaveBeenCalledWith(
      '/service-worker.js'
    );
  });

  it('does nothing outside production even when document is complete', () => {
    process.env.NODE_ENV = 'test';
    Object.defineProperty(document, 'readyState', {
      configurable: true,
      value: 'complete'
    });

    register();

    expect(navigator.serviceWorker.register).not.toHaveBeenCalled();
  });
});
