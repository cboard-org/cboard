import { reportError } from './reportError';
import { appInsights } from '../appInsights';

jest.mock('../appInsights', () => ({
  appInsights: {
    trackException: jest.fn(),
    flush: jest.fn()
  }
}));

describe('reportError', () => {
  let consoleErrorSpy;

  beforeEach(() => {
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('forwards an Error instance and context properties to Application Insights', () => {
    const error = new Error('render boom');
    const context = { boundary: 'root', componentStack: '\n    in Broken' };

    reportError(error, context);

    expect(appInsights.trackException).toHaveBeenCalledTimes(1);
    expect(appInsights.trackException).toHaveBeenCalledWith({
      exception: error,
      properties: { boundary: 'root', componentStack: '\n    in Broken' }
    });
    expect(appInsights.flush).not.toHaveBeenCalled();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('flushes after tracking when asked to', () => {
    reportError(new Error('render boom'), {}, { flush: true });

    expect(appInsights.trackException).toHaveBeenCalledTimes(1);
    expect(appInsights.flush).toHaveBeenCalledTimes(1);
    expect(appInsights.flush.mock.invocationCallOrder[0]).toBeGreaterThan(
      appInsights.trackException.mock.invocationCallOrder[0]
    );
  });

  it('does not throw when appInsights.flush throws', () => {
    const sdkError = new Error('SDK not loaded');
    appInsights.flush.mockImplementation(() => {
      throw sdkError;
    });

    expect(() =>
      reportError(new Error('render boom'), {}, { flush: true })
    ).not.toThrow();
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      'Error reporting failed:',
      sdkError
    );
  });

  it('wraps non-Error values in an Error instance', () => {
    reportError('plain string failure', { boundary: 'root' });

    expect(appInsights.trackException).toHaveBeenCalledTimes(1);
    const [{ exception, properties }] =
      appInsights.trackException.mock.calls[0];
    expect(exception).toBeInstanceOf(Error);
    expect(exception.message).toBe('plain string failure');
    expect(properties).toEqual({ boundary: 'root' });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['omitted', undefined],
    ['null', null],
    ['a primitive', 'context'],
    ['an array', ['a', 'b']]
  ])('uses empty properties when context is %s', (_, context) => {
    const error = new Error('boom');

    reportError(error, context);

    expect(appInsights.trackException).toHaveBeenCalledWith({
      exception: error,
      properties: {}
    });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('does not throw when appInsights.trackException throws', () => {
    const sdkError = new Error('SDK not loaded');
    appInsights.trackException.mockImplementation(() => {
      throw sdkError;
    });

    expect(() =>
      reportError(new Error('render boom'), { boundary: 'root' })
    ).not.toThrow();
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      'Error reporting failed:',
      sdkError
    );
  });

  it('reports a fallback Error when converting a non-Error value throws', () => {
    const unstringifiable = {
      toString() {
        throw new Error('cannot stringify');
      }
    };

    expect(() =>
      reportError(unstringifiable, { boundary: 'root' })
    ).not.toThrow();
    expect(appInsights.trackException).toHaveBeenCalledTimes(1);
    const [{ exception, properties }] =
      appInsights.trackException.mock.calls[0];
    expect(exception).toBeInstanceOf(Error);
    expect(exception.message).toBe('Unknown error');
    expect(properties).toEqual({ boundary: 'root' });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
