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

  return { ...view, onClick, onLockTick };
}

describe('withChildProof', () => {
  let user;

  beforeEach(() => {
    jest.useFakeTimers();
    user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const button = () => screen.getByRole('button', { name: 'Toggle lock' });

  async function clickTimes(times) {
    for (let i = 0; i < times; i++) {
      await user.click(button());
    }
  }

  test('unlocks on the fourth click and counts down on each click', async () => {
    const { onClick, onLockTick } = renderToggle();

    await clickTimes(3);
    expect(onClick).not.toHaveBeenCalled();

    await user.click(button());

    expect(onLockTick.mock.calls).toEqual([[3], [2], [1], [0]]);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test('restarts the count after 2 seconds without a click', async () => {
    const { onClick, onLockTick } = renderToggle();

    await clickTimes(3);
    jest.advanceTimersByTime(2000);
    await user.click(button());

    expect(onLockTick).toHaveBeenLastCalledWith(3);
    expect(onClick).not.toHaveBeenCalled();
  });

  test('keeps the count when the next click comes within 2 seconds', async () => {
    const { onClick } = renderToggle();

    await clickTimes(3);
    jest.advanceTimersByTime(1999);
    await user.click(button());

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test('locks on a single click when unlocked', async () => {
    const { onClick, onLockTick } = renderToggle({ locked: false });

    await user.click(button());

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onLockTick).not.toHaveBeenCalled();
  });

  test('ignores clicks for 1 second after unlocking', async () => {
    const { onClick, onLockTick, rerender } = renderToggle();

    await clickTimes(4);
    rerender(
      <ChildProofToggle
        locked={false}
        onClick={onClick}
        onLockTick={onLockTick}
      />
    );

    await user.click(button());
    expect(onClick).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(1000);
    await user.click(button());
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  test('requires the full gesture again when the parent stays locked', async () => {
    const { onClick, onLockTick } = renderToggle();

    await clickTimes(4);
    jest.advanceTimersByTime(1000);
    onLockTick.mockClear();

    await user.click(button());

    expect(onLockTick).toHaveBeenCalledWith(3);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
