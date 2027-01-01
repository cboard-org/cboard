import React, { Component } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import ErrorBoundary from './ErrorBoundary';
import { reportError } from '../../utils/reportError';

rs.mock('../../utils/reportError', () => ({
  reportError: rs.fn()
}));

function BrokenChild({ error }) {
  throw error;
}

class UnmountErrorChild extends Component {
  componentWillUnmount() {
    throw new Error('unmount failure');
  }

  render() {
    return <div>Sibling</div>;
  }
}

describe('ErrorBoundary', () => {
  let consoleErrorSpy;
  // jsdom prints an uncaught error unless a listener cancels the event.
  const cancelError = (event) => event.preventDefault();

  beforeEach(() => {
    consoleErrorSpy = rs.spyOn(console, 'error').mockImplementation(() => {});
    window.addEventListener('error', cancelError);
  });

  afterEach(() => {
    window.removeEventListener('error', cancelError);
    consoleErrorSpy.mockRestore();
  });

  it('renders children when no error occurs', () => {
    render(
      <ErrorBoundary>
        <div>Board content</div>
      </ErrorBoundary>
    );

    expect(screen.getByText('Board content')).toBeInTheDocument();
    expect(reportError).not.toHaveBeenCalled();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('renders the fallback and reports the error with component stack once', () => {
    const error = new Error('render explosion');

    render(
      <ErrorBoundary>
        <BrokenChild error={error} />
      </ErrorBoundary>
    );

    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('lang', 'en');
    expect(main).toHaveAttribute('dir', 'ltr');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Something went wrong' })
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Reload' })).toHaveFocus();

    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError).toHaveBeenCalledWith(
      error,
      {
        boundary: 'root',
        componentStack: expect.stringContaining('BrokenChild')
      },
      { flush: true }
    );
  });

  it('reloads the page when Reload is clicked', async () => {
    const user = userEvent.setup();

    render(
      <ErrorBoundary>
        <BrokenChild error={new Error('render explosion')} />
      </ErrorBoundary>
    );

    await user.click(screen.getByRole('button', { name: 'Reload' }));

    expect(window.location.reload).toHaveBeenCalledTimes(1);
  });

  it('reports only once even if a sibling throws during unmount', () => {
    const primaryError = new Error('primary crash');

    function Wrapper({ fail }) {
      return (
        <>
          <UnmountErrorChild />
          {fail ? <BrokenChild error={primaryError} /> : <div>OK</div>}
        </>
      );
    }

    const { rerender } = render(
      <ErrorBoundary>
        <Wrapper fail={false} />
      </ErrorBoundary>
    );

    rerender(
      <ErrorBoundary>
        <Wrapper fail={true} />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload' })).toHaveFocus();
    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError).toHaveBeenCalledWith(
      primaryError,
      expect.objectContaining({ boundary: 'root' }),
      { flush: true }
    );
  });

  it('reports the provided area and flush option', () => {
    const error = new Error('settings boom');

    render(
      <ErrorBoundary
        area="settings"
        flush={false}
        fallback={<div>Fallback UI</div>}
      >
        <BrokenChild error={error} />
      </ErrorBoundary>
    );

    expect(screen.getByText('Fallback UI')).toBeInTheDocument();
    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError).toHaveBeenCalledWith(
      error,
      {
        boundary: 'settings',
        componentStack: expect.stringContaining('BrokenChild')
      },
      { flush: false }
    );
  });

  it('resets the same boundary instance and reports a second crash after reset', async () => {
    const user = userEvent.setup();
    const firstError = new Error('first crash');
    const secondError = new Error('second crash');

    function Harness() {
      const [mode, setMode] = React.useState('first');
      return (
        <div>
          <button type="button" onClick={() => setMode('second')}>
            Break again
          </button>
          <ErrorBoundary
            area="tileEditor"
            fallback={({ error, reset }) => (
              <div role="alert">
                <span>{error.message}</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('ok');
                    reset();
                  }}
                >
                  Close
                </button>
              </div>
            )}
          >
            {mode === 'first' && <BrokenChild error={firstError} />}
            {mode === 'ok' && <div>Editor OK</div>}
            {mode === 'second' && <BrokenChild error={secondError} />}
          </ErrorBoundary>
        </div>
      );
    }

    render(<Harness />);

    expect(screen.getByText('first crash')).toBeInTheDocument();
    expect(reportError).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByText('Editor OK')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Break again' }));
    expect(screen.getByText('second crash')).toBeInTheDocument();
    expect(reportError).toHaveBeenCalledTimes(2);
    expect(reportError).toHaveBeenLastCalledWith(
      secondError,
      expect.objectContaining({ boundary: 'tileEditor' }),
      { flush: true }
    );
  });

  it('resets error state and hasReported when resetKey changes', () => {
    const firstError = new Error('route crash 1');
    const secondError = new Error('route crash 2');

    const { rerender } = render(
      <ErrorBoundary
        area="settings"
        resetKey="/settings"
        fallback={({ error }) => <div>{error.message}</div>}
      >
        <BrokenChild error={firstError} />
      </ErrorBoundary>
    );

    expect(screen.getByText('route crash 1')).toBeInTheDocument();
    expect(reportError).toHaveBeenCalledTimes(1);

    rerender(
      <ErrorBoundary
        area="settings"
        resetKey="/"
        fallback={({ error }) => <div>{error.message}</div>}
      >
        <div>Board content</div>
      </ErrorBoundary>
    );

    expect(screen.getByText('Board content')).toBeInTheDocument();

    rerender(
      <ErrorBoundary
        area="settings"
        resetKey="/settings"
        fallback={({ error }) => <div>{error.message}</div>}
      >
        <BrokenChild error={secondError} />
      </ErrorBoundary>
    );

    expect(screen.getByText('route crash 2')).toBeInTheDocument();
    expect(reportError).toHaveBeenCalledTimes(2);
    expect(reportError).toHaveBeenLastCalledWith(
      secondError,
      expect.objectContaining({ boundary: 'settings' }),
      { flush: true }
    );
  });

  it('does not reset or retry when resetKey changes in the same update as a new crash', () => {
    const error = new Error('crash on key change');
    const boundaryRef = React.createRef();

    function SometimesBroken({ shouldThrow }) {
      if (shouldThrow) {
        throw error;
      }
      return <div>Healthy child</div>;
    }

    const { rerender } = render(
      <ErrorBoundary
        ref={boundaryRef}
        area="tileEditor"
        resetKey="A"
        fallback={({ error: caught }) => (
          <div role="alert">{caught.message}</div>
        )}
      >
        <SometimesBroken shouldThrow={false} />
      </ErrorBoundary>
    );

    expect(screen.getByText('Healthy child')).toBeInTheDocument();
    const resetSpy = rs.spyOn(boundaryRef.current, 'reset');

    rerender(
      <ErrorBoundary
        ref={boundaryRef}
        area="tileEditor"
        resetKey="B"
        fallback={({ error: caught }) => (
          <div role="alert">{caught.message}</div>
        )}
      >
        <SometimesBroken shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toHaveTextContent('crash on key change');
    expect(resetSpy).not.toHaveBeenCalled();
    expect(reportError).toHaveBeenCalledTimes(1);
  });
});
