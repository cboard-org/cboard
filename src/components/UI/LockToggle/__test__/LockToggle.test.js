import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import LockToggle from '../LockToggle';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

function renderLockToggle(props) {
  const onClick = jest.fn();
  const onLockTick = jest.fn();
  const ui = (overrides) => (
    <IntlProvider locale="en">
      <LockToggle
        locked
        onClick={onClick}
        onLockTick={onLockTick}
        {...props}
        {...overrides}
      />
    </IntlProvider>
  );
  const view = render(ui());
  const setLocked = (locked) => view.rerender(ui({ locked }));

  return { onClick, onLockTick, setLocked };
}

async function clickTimes(user, name, times) {
  for (let i = 0; i < times; i++) {
    await user.click(screen.getByRole('button', { name }));
  }
}

describe('LockToggle', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('offers to unlock when locked', () => {
    renderLockToggle({ locked: true });

    expect(screen.getByRole('button', { name: 'Unlock' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Lock' })
    ).not.toBeInTheDocument();
  });

  it('offers to lock when unlocked', () => {
    renderLockToggle({ locked: false });

    expect(screen.getByRole('button', { name: 'Lock' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Unlock' })
    ).not.toBeInTheDocument();
  });

  it('locks on a single click when unlocked', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { onClick, onLockTick } = renderLockToggle({ locked: false });

    await user.click(screen.getByRole('button', { name: 'Lock' }));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'click' })
    );
    expect(onLockTick).not.toHaveBeenCalled();
  });

  it('unlocks on the fourth click by default, counting down the clicks left', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { onClick, onLockTick } = renderLockToggle();

    await clickTimes(user, 'Unlock', 3);
    expect(onClick).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Unlock' }));

    expect(onLockTick.mock.calls).toEqual([[3], [2], [1], [0]]);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('unlocks after the number of clicks given in clicksToUnlock', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { onClick, onLockTick } = renderLockToggle({ clicksToUnlock: 2 });

    await clickTimes(user, 'Unlock', 2);

    expect(onLockTick.mock.calls).toEqual([[1], [0]]);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('lets the parent lock again once an unlock has re-armed', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { onClick, setLocked } = renderLockToggle();

    await clickTimes(user, 'Unlock', 4);
    setLocked(false);
    act(() => jest.advanceTimersByTime(1000));
    await user.click(screen.getByRole('button', { name: 'Lock' }));
    setLocked(true);

    expect(onClick).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Unlock' })).toBeInTheDocument();
  });
});
