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
});
