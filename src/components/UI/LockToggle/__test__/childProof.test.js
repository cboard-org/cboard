import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import withChildProof from '../childProof';

function Toggle({ onClick }) {
  return (
    <button type="button" onClick={onClick}>
      Toggle lock
    </button>
  );
}

const ChildProofToggle = withChildProof(Toggle);

function renderToggle(props) {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  const onClick = jest.fn();
  const onLockTick = jest.fn();
  const view = render(
    <ChildProofToggle
      locked
      onClick={onClick}
      onLockTick={onLockTick}
      {...props}
    />
  );

  return { ...view, user, onClick, onLockTick };
}

const getButton = () => screen.getByRole('button', { name: 'Toggle lock' });

async function clickTimes(user, times) {
  for (let i = 0; i < times; i++) {
    await user.click(getButton());
  }
}

describe('withChildProof', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('unlocks on the fourth click and counts down on each click', async () => {
    const { user, onClick, onLockTick } = renderToggle();

    await clickTimes(user, 3);
    expect(onClick).not.toHaveBeenCalled();

    await user.click(getButton());

    expect(onLockTick.mock.calls).toEqual([[3], [2], [1], [0]]);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('restarts the count after 2 seconds without a click', async () => {
    const { user, onClick, onLockTick } = renderToggle();

    await clickTimes(user, 3);
    jest.advanceTimersByTime(2000);
    await user.click(getButton());

    expect(onLockTick).toHaveBeenLastCalledWith(3);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('locks on a single click when unlocked', async () => {
    const { user, onClick, onLockTick } = renderToggle({ locked: false });

    await user.click(getButton());

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onLockTick).not.toHaveBeenCalled();
  });

  it('ignores clicks for 1 second after unlocking', async () => {
    const { user, onClick, onLockTick, rerender } = renderToggle();

    await clickTimes(user, 4);
    rerender(
      <ChildProofToggle
        locked={false}
        onClick={onClick}
        onLockTick={onLockTick}
      />
    );

    await user.click(getButton());
    expect(onClick).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(1000);
    await user.click(getButton());
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('requires the full gesture again when the parent stays locked', async () => {
    const { user, onClick, onLockTick } = renderToggle();

    await clickTimes(user, 4);
    jest.advanceTimersByTime(1000);
    await user.click(getButton());

    expect(onLockTick).toHaveBeenLastCalledWith(3);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
