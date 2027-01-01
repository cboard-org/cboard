import React from 'react';
import { fireEvent, render } from '@testing-library/react';

import ImprovePhraseOutput from './ImprovePhraseOutput';

function suggestion(phrase) {
  const speak = rs.fn();
  const view = (text) => (
    <ImprovePhraseOutput improvedPhrase={text} speak={speak} />
  );
  const { container, rerender } = render(view(phrase));
  const bar = () => container.firstElementChild;
  return {
    speak,
    bar,
    show: (text) => rerender(view(text)),
    press: () => fireEvent.pointerDown(bar()),
    release: () => {
      fireEvent.pointerUp(bar());
      fireEvent.click(bar(), { detail: 1 });
    }
  };
}

// This version of jsdom has no PointerEvent constructor.
function pointer(bar, name, pointerId) {
  const event = new MouseEvent(name, { bubbles: true, detail: 1 });
  Object.assign(event, {
    pointerId,
    pointerType: pointerId === 1 ? 'mouse' : 'touch'
  });
  fireEvent(bar(), event);
}

function mousePointer(bar, identified = true, pointerType = 'mouse') {
  return (type, button, buttons, element = bar()) => {
    const event = new MouseEvent(type, {
      bubbles: true,
      button,
      buttons,
      detail: 1
    });
    if (identified) Object.assign(event, { pointerType, pointerId: 1 });
    fireEvent(element, event);
  };
}

function touch(bar, phase, identifier) {
  const finger = { identifier };
  fireEvent[phase](bar(), {
    touches: phase === 'touchStart' ? [finger] : [],
    changedTouches: [finger]
  });
}

function legacyInput(bar, tagged = true) {
  return (type, fromTouch) => {
    const event = new MouseEvent(type, { bubbles: true, detail: 1 });
    if (tagged)
      Object.defineProperty(event, 'sourceCapabilities', {
        value: { firesTouchEvents: fromTouch }
      });
    fireEvent(bar(), event);
  };
}

function mouse(bar) {
  fireEvent.mouseDown(bar());
  fireEvent.mouseUp(bar());
  fireEvent.click(bar(), { detail: 1 });
}

describe('ImprovePhraseOutput', () => {
  it.each([
    ['a reply in a blank bar', '', ['Call me.']],
    ['a replacement', 'Do not call me.', ['Call me.']],
    ['a clear and the same reply', 'Call me.', ['', 'Call me.']]
  ])('requires a fresh press after %s', (_, first, replies) => {
    const { press, release, show, speak } = suggestion(first);
    press();
    replies.forEach(show);
    release();
    expect(speak).not.toHaveBeenCalled();

    press();
    release();
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith('Call me.');
  });

  it('keeps the removable icon out of the touch target', () => {
    const { bar, show } = suggestion('Call me.');
    const original = bar();
    expect(original.querySelector('svg').getAttribute('pointer-events')).toBe(
      'none'
    );
    show('');
    expect(bar()).toBe(original);
    expect(bar().querySelector('svg')).toBeNull();
    show('Do not call me.');
    expect(bar()).toBe(original);
    expect(bar().querySelector('svg').getAttribute('pointer-events')).toBe(
      'none'
    );
  });

  it('keeps a press across a render of the same text', () => {
    const { press, release, show, speak } = suggestion('Call me.');
    press();
    show('Call me.');
    release();
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('ignores a click after pointer cancellation', () => {
    const { press, bar, speak } = suggestion('Call me.');
    press();
    fireEvent.pointerCancel(bar());
    fireEvent.click(bar(), { detail: 1 });
    expect(speak).not.toHaveBeenCalled();
  });

  it('accepts direct activation during a cancelled press only once', () => {
    const { press, release, show, bar, speak } = suggestion('Call me.');
    press();
    show('Do not call me.');
    bar().click();
    expect(speak).toHaveBeenCalledWith('Do not call me.');
    release();
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('keeps click-only activation even with a positive click count', () => {
    const { bar, speak } = suggestion('Call me.');
    fireEvent.click(bar(), { detail: 1 });
    fireEvent.click(bar(), { detail: 1 });
    expect(speak).toHaveBeenCalledTimes(2);
  });

  it('ignores a change after release but before click', () => {
    const { bar, press, release, show, speak } = suggestion('Call me.');
    press();
    fireEvent.pointerUp(bar());
    show('Do not call me.');
    fireEvent.click(bar(), { detail: 1 });
    expect(speak).not.toHaveBeenCalled();
    press();
    release();
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith('Do not call me.');
  });

  it.each(['pointercancel', 'pointerup'])(
    'keeps a new mouse press through an old touch %s',
    (type) => {
      const { bar, show, speak } = suggestion('Call me.');
      const send = (name, id) => pointer(bar, name, id);
      send('pointerdown', 2);
      show('Do not call me.');
      send('pointerdown', 1);
      send(type, 2);
      send('pointerup', 1);
      send('click', 1);
      expect(speak).toHaveBeenCalledWith('Do not call me.');
      send('click', 2);
      send('click', 1);
      expect(speak).toHaveBeenCalledTimes(1);
    }
  );

  it('keeps a fresh release when another pointer is cancelled', () => {
    const { bar, speak } = suggestion('Call me.');
    pointer(bar, 'pointerdown', 2);
    pointer(bar, 'pointerdown', 1);
    pointer(bar, 'pointerup', 1);
    pointer(bar, 'pointercancel', 2);
    fireEvent.click(bar(), { detail: 1 });
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('accepts mouse and touch on the same legacy device', () => {
    const { bar, show, speak } = suggestion('Call me.');
    mouse(bar);
    expect(speak).toHaveBeenCalledTimes(1);
    touch(bar, 'touchStart', 1);
    touch(bar, 'touchEnd', 1);
    show('Do not call me.');
    mouse(bar); // compatibility events for the tap
    expect(speak).toHaveBeenCalledTimes(1);
    touch(bar, 'touchStart', 2);
    touch(bar, 'touchEnd', 2);
    mouse(bar);
    expect(speak).toHaveBeenCalledTimes(2);
    mouse(bar);
    expect(speak).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['first click before second release', false, false],
    ['both releases first', true, false],
    ['both releases first and compatibility mouse events', true, true]
  ])('cancels two delayed taps with %s', (_, releaseBoth, compatibility) => {
    const { bar, show, speak } = suggestion('Call me.');
    const click = () => {
      if (compatibility) mouse(bar);
      else fireEvent.click(bar(), { detail: 1 });
    };
    touch(bar, 'touchStart', 1);
    touch(bar, 'touchEnd', 1);
    touch(bar, 'touchStart', 2);
    show('Do not call me.');
    if (!releaseBoth) click();
    touch(bar, 'touchEnd', 2);
    if (releaseBoth) click();
    click();
    expect(speak).not.toHaveBeenCalled();

    touch(bar, 'touchStart', 3);
    touch(bar, 'touchEnd', 3);
    click();
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith('Do not call me.');
  });

  it('does not let a middle button replace a held left press', () => {
    const { bar, show, speak } = suggestion('Call me.');
    fireEvent.mouseDown(bar(), { button: 0 });
    show('Do not call me.');
    fireEvent.mouseDown(bar(), { button: 1 });
    fireEvent.mouseUp(bar(), { button: 1 });
    fireEvent.mouseUp(bar(), { button: 0 });
    fireEvent.click(bar(), { detail: 1 });
    expect(speak).not.toHaveBeenCalled();
    mouse(bar);
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('does not let old presses block later click-only input', () => {
    rs.useFakeTimers();
    try {
      const { bar, press, speak } = suggestion('Call me.');
      press();
      fireEvent.pointerCancel(bar());
      rs.advanceTimersByTime(5000);
      fireEvent.click(bar(), { detail: 1 });
      expect(speak).toHaveBeenCalledTimes(1);

      pointer(bar, 'pointerdown', 1);
      pointer(bar, 'pointerup', 1);
      pointer(bar, 'click', 1);
      rs.advanceTimersByTime(5000);
      pointer(bar, 'click', 1);
      expect(speak).toHaveBeenCalledTimes(3);

      touch(bar, 'touchStart', 1);
      touch(bar, 'touchCancel', 1);
      rs.advanceTimersByTime(5000);
      mouse(bar);
      expect(speak).toHaveBeenCalledTimes(4);
    } finally {
      rs.useRealTimers();
    }
  });

  it('never expires a press that is still held', () => {
    rs.useFakeTimers();
    try {
      const { press, show, release, speak } = suggestion('Call me.');
      press();
      show('Do not call me.');
      rs.advanceTimersByTime(5000);
      release();
      expect(speak).not.toHaveBeenCalled();
    } finally {
      rs.useRealTimers();
    }
  });

  it('does not renew a missed click on rapid retries', () => {
    rs.useFakeTimers();
    try {
      const { bar, show, speak } = suggestion('Call me.');
      touch(bar, 'touchStart', 1);
      touch(bar, 'touchEnd', 1);
      show('Do not call me.');
      for (const id of [2, 3, 4]) {
        rs.advanceTimersByTime(600);
        touch(bar, 'touchStart', id);
        touch(bar, 'touchEnd', id);
        fireEvent.click(bar(), { detail: 1 });
      }
      expect(speak).toHaveBeenCalledTimes(2);
      expect(speak).toHaveBeenCalledWith('Do not call me.');
    } finally {
      rs.useRealTimers();
    }
  });

  it('keeps mouse input separate after a cancelled touch', () => {
    const { bar, speak } = suggestion('Call me.');
    touch(bar, 'touchStart', 1);
    touch(bar, 'touchCancel', 1);
    mouse(bar);
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it.each(['touchEnd', 'touchCancel'])(
    'tracks a long mouse press starting just after %s',
    (phase) => {
      rs.useFakeTimers();
      try {
        const { bar, show, speak } = suggestion('Call me.');
        touch(bar, 'touchStart', 1);
        touch(bar, phase, 1);
        rs.advanceTimersByTime(100);
        fireEvent.mouseDown(bar());
        show('Do not call me.');
        rs.advanceTimersByTime(1100);
        fireEvent.mouseUp(bar());
        fireEvent.click(bar(), { detail: 1 });
        expect(speak).not.toHaveBeenCalled();
        mouse(bar);
        expect(speak).toHaveBeenCalledTimes(1);
      } finally {
        rs.useRealTimers();
      }
    }
  );

  it.each(['mouse', ''])(
    'uses the pointer ID to separate a fresh mouse click from a delayed tap (pointerType "%s")',
    (type) => {
      const { bar, show, speak } = suggestion('Call me.');
      const send = mousePointer(bar, true, type);
      pointer(bar, 'pointerdown', 2);
      show('Do not call me.');
      pointer(bar, 'pointerup', 2);
      send('pointerdown', 2, 2);
      send('pointermove', 0, 3);
      send('pointermove', 0, 2);
      send('click', 0, 2);
      expect(speak).toHaveBeenCalledWith('Do not call me.');
      pointer(bar, 'click', 2);
      expect(speak).toHaveBeenCalledTimes(1);
    }
  );

  it.each(['mouse', 'pen', ''])(
    'tracks primary contact while the second button stays down (pointerType "%s")',
    (type) => {
      const { bar, show, speak } = suggestion('Call me.');
      const send = mousePointer(bar, true, type);
      send('pointerdown', 2, 2);
      send('pointermove', 0, 3);
      show('Do not call me.');
      send('pointermove', -1, 3, document.body);
      send('pointermove', -1, 3);
      send('pointermove', 0, 2);
      send('click', 0, 2);
      expect(speak).not.toHaveBeenCalled();
      send('pointermove', 0, 3);
      send('pointermove', 0, 2);
      send('click', 0, 2);
      expect(speak).toHaveBeenCalledTimes(1);
      expect(speak).toHaveBeenCalledWith('Do not call me.');
    }
  );

  it.each([true, false])(
    'handles the pen tip lifting before the barrel button (changed: %s)',
    (changed) => {
      const { bar, show, speak } = suggestion('Call me.');
      const send = mousePointer(bar, true, 'pen');
      if (!changed) {
        send('pointerdown', 0, 1);
        send('pointerup', 0, 0);
        send('click', 0, 0);
      }
      send('pointerdown', 0, 1);
      send('pointermove', 2, 3);
      if (changed) show('Do not call me.');
      send('pointermove', 0, 2);
      send('click', 0, 2);
      expect(speak).toHaveBeenCalledTimes(changed ? 0 : 2);
      send('pointerup', 2, 0);
      send('pointerdown', 0, 1);
      send('pointerup', 0, 0);
      send('click', 0, 0);
      expect(speak).toHaveBeenCalledTimes(changed ? 1 : 3);
      expect(speak).toHaveBeenLastCalledWith(
        changed ? 'Do not call me.' : 'Call me.'
      );
    }
  );

  it('keeps a mouse held before a tap separate from its compatibility events', () => {
    const { bar, show, speak } = suggestion('Call me.');
    fireEvent.mouseDown(bar());
    touch(bar, 'touchStart', 2);
    show('Do not call me.');
    touch(bar, 'touchEnd', 2);
    fireEvent.mouseUp(bar());
    fireEvent.click(bar(), { detail: 1 });
    mouse(bar); // delayed compatibility events
    expect(speak).not.toHaveBeenCalled();

    mouse(bar);
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith('Do not call me.');
  });

  it.each([true, false])(
    'matches the click source while a touch is pending (mouse press: %s)',
    (held) => {
      const { bar, show, speak } = suggestion('Call me.');
      const send = legacyInput(bar);
      touch(bar, 'touchStart', 2);
      if (held) show('Do not call me.');
      touch(bar, 'touchEnd', 2);
      if (held) {
        send('mousedown', false);
        send('mouseup', false);
      }
      send('click', false);
      expect(speak).toHaveBeenCalledWith(held ? 'Do not call me.' : 'Call me.');

      if (!held) show('Do not call me.');
      send('mousedown', true);
      send('mouseup', true);
      send('click', true);
      expect(speak).toHaveBeenCalledTimes(1);
    }
  );

  it.each([true, false])(
    'keeps a physical mouse held past a tap and its mouse events (tagged: %s)',
    (tagged) => {
      rs.useFakeTimers();
      try {
        const { bar, show, speak } = suggestion('Call me.');
        const send = legacyInput(bar, tagged);
        send('mousedown', false);
        touch(bar, 'touchStart', 2);
        show('Do not call me.');
        touch(bar, 'touchEnd', 2);
        send('mousedown', true);
        send('mouseup', true);
        send('click', true);
        expect(speak).not.toHaveBeenCalled();

        rs.advanceTimersByTime(1100);
        send('mouseup', false);
        send('click', false);
        expect(speak).not.toHaveBeenCalled();
        mouse(bar);
        expect(speak).toHaveBeenCalledTimes(1);
        expect(speak).toHaveBeenCalledWith('Do not call me.');
      } finally {
        rs.useRealTimers();
      }
    }
  );

  it('starts a new press after releasing outside the bar', () => {
    const { bar, show, speak } = suggestion('Call me.');
    const send = mousePointer(bar);
    send('pointerdown', 0, 1);
    send('pointerup', 0, 0, document.body);
    show('Do not call me.');
    send('pointerdown', 1, 4);
    send('pointermove', 0, 5);
    send('pointermove', 0, 4);
    send('click', 0, 4);
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith('Do not call me.');
  });

  it.each(['pointer', 'mouse'])(
    'retires a return drag on the next %s press',
    (input) => {
      const { bar, show, speak } = suggestion('Call me.');
      const send = mousePointer(bar, input === 'pointer');
      send(input + 'down', 0, 1);
      send(input + 'up', 0, 0, document.body);
      show('Do not call me.');
      send(input + 'down', 0, 1, document.body);
      send(input + 'up', 0, 0);
      expect(speak).not.toHaveBeenCalled();

      for (let i = 1; i <= 2; i++) {
        send(input + 'down', 0, 1);
        send(input + 'up', 0, 0);
        send('click', 0, 0);
        expect(speak).toHaveBeenCalledTimes(i);
        expect(speak).toHaveBeenLastCalledWith('Do not call me.');
      }
    }
  );

  describe('with Pointer Events', () => {
    const original = window.PointerEvent;
    beforeEach(() => {
      window.PointerEvent = MouseEvent;
    });
    afterEach(() => {
      if (original) window.PointerEvent = original;
      else delete window.PointerEvent;
    });

    it.each([
      ['click only', false],
      ['touch', false],
      ['click only', true],
      ['touch', true]
    ])(
      'allows %s after two crossing drags (middle held: %s)',
      (input, middle) => {
        const { bar, show, speak } = suggestion('Call me.');
        const send = mousePointer(bar);
        send('pointerdown', 0, 1);
        if (middle) send('pointermove', 1, 5, document.body);
        send(
          middle ? 'pointermove' : 'pointerup',
          0,
          middle ? 4 : 0,
          document.body
        );
        show('Do not call me.');
        send(
          middle ? 'pointermove' : 'pointerdown',
          0,
          middle ? 5 : 1,
          document.body
        );
        send(middle ? 'pointermove' : 'pointerup', 0, middle ? 4 : 0);
        if (middle) send('pointerup', 1, 0);
        if (input === 'touch') {
          pointer(bar, 'pointerdown', 2);
          pointer(bar, 'pointerup', 2);
        }
        fireEvent.click(bar(), { detail: 1 });
        expect(speak).toHaveBeenCalledTimes(1);
        expect(speak).toHaveBeenCalledWith('Do not call me.');
      }
    );

    it.each(['pointerup', 'pointercancel'])(
      'keeps a click from a different pointer independent after %s',
      (end) => {
        const { bar, show, speak } = suggestion('Call me.');
        pointer(bar, 'pointerdown', 2);
        show('Do not call me.');
        pointer(bar, end, 2);
        mousePointer(bar, true, '')('click', 0, 0);
        expect(speak).toHaveBeenCalledWith('Do not call me.');
        pointer(bar, 'click', 2);
        expect(speak).toHaveBeenCalledTimes(1);
      }
    );

    it.each([
      'both',
      'pointerdown',
      'pointerup',
      'up type',
      'down type',
      'click only'
    ])(
      'matches an ID-less touch click with touch information on %s',
      (stage) => {
        const { bar, show, speak } = suggestion('Call me.');
        const send = legacyInput(bar);
        const finger = (type) => {
          const event = new MouseEvent(type, { bubbles: true, detail: 1 });
          const known =
            (stage === 'up type' && type === 'pointerup') ||
            (stage === 'down type' && type === 'pointerdown');
          Object.assign(event, {
            pointerId: 7,
            pointerType: known ? 'touch' : '',
            isPrimary: true
          });
          if (stage === 'both' || stage === type) {
            Object.defineProperty(event, 'sourceCapabilities', {
              value: { firesTouchEvents: true }
            });
          }
          fireEvent(bar(), event);
        };
        finger('pointerdown');
        show('Do not call me.');
        finger('pointerup');
        if (stage !== 'click only') send('click', false);
        expect(speak.mock.calls).toEqual(
          stage === 'click only' ? [] : [['Do not call me.']]
        );
        speak.mockClear();
        send('click', true);
        expect(speak).not.toHaveBeenCalled();
        finger('pointerdown');
        finger('pointerup');
        send('click', true);
        expect(speak).toHaveBeenCalledTimes(1);
        expect(speak).toHaveBeenCalledWith('Do not call me.');
      }
    );

    function penInput(bar, stage) {
      return (type) => {
        const event = new MouseEvent(type, {
          bubbles: true,
          detail: 1,
          buttons: type === 'pointerdown' ? 1 : 0
        });
        Object.assign(event, {
          pointerId: 7,
          pointerType: 'pen',
          isPrimary: true
        });
        if (stage === 'both' || stage === type) {
          Object.defineProperty(event, 'sourceCapabilities', {
            value: { firesTouchEvents: true }
          });
        }
        fireEvent(bar(), event);
      };
    }

    it.each(['both', 'pointerdown', 'pointerup', 'click only'])(
      'tracks a pen with a touch flag on %s and a click without an ID',
      (stage) => {
        const { bar, show, speak } = suggestion('Call me.');
        const send = legacyInput(bar);
        const pen = penInput(bar, stage);
        pen('pointerdown');
        show('Do not call me.');
        pen('pointerup');
        send('click', true);
        expect(speak).not.toHaveBeenCalled();
        pen('pointerdown');
        pen('pointerup');
        send('click', true);
        expect(speak.mock.calls).toEqual([['Do not call me.']]);
        show('Call me.');
        pointer(bar, 'pointerdown', 1);
        pointer(bar, 'pointerup', 1);
        send('click', false);
        expect(speak.mock.calls).toEqual([['Do not call me.'], ['Call me.']]);
      }
    );

    it.each([
      ['both', true, false],
      ['both', false, false],
      ['pointerup', true, true],
      ['pointerdown', false, true],
      ['click only', false, false]
    ])(
      'keeps a delayed pen click (touch flag on %s, ID %s, both released %s)',
      (stage, id, releaseBoth) => {
        const { bar, show, speak } = suggestion('Do not call me.');
        const pen = penInput(bar, stage);
        const send = legacyInput(bar);
        const click = () => (id ? pen('click') : send('click', true));
        pen('pointerdown');
        pen('pointerup');
        pen('pointerdown');
        show('Call me.');
        if (!releaseBoth) click();
        pen('pointerup');
        if (releaseBoth) click();
        click();
        expect(speak).not.toHaveBeenCalled();
        pen('pointerdown');
        pen('pointerup');
        click();
        pointer(bar, 'pointerdown', 1);
        pointer(bar, 'pointerup', 1);
        send('click', false);
        expect(speak.mock.calls).toEqual([['Call me.'], ['Call me.']]);
      }
    );

    it('preserves a held pointer with no type across another mouse activation', () => {
      rs.useFakeTimers();
      try {
        const { bar, show, speak } = suggestion('Call me.');
        const untyped = (type) => {
          const event = new MouseEvent(type, { bubbles: true, detail: 1 });
          Object.assign(event, {
            pointerId: 7,
            pointerType: '',
            isPrimary: true
          });
          fireEvent(bar(), event);
        };
        const click = () => {
          for (const type of ['pointerdown', 'pointerup', 'click'])
            pointer(bar, type, 1);
        };
        untyped('pointerdown');
        click();
        expect(speak).toHaveBeenCalledWith('Call me.');
        show('Do not call me.');
        rs.advanceTimersByTime(1100);
        untyped('pointerup');
        untyped('click');
        expect(speak).toHaveBeenCalledTimes(1);

        click();
        expect(speak).toHaveBeenCalledTimes(2);
        expect(speak).toHaveBeenLastCalledWith('Do not call me.');
      } finally {
        rs.useRealTimers();
      }
    });

    it('keeps the original press when dragging away and back before release', () => {
      const { bar, show, speak } = suggestion('Call me.');
      const send = mousePointer(bar);
      send('pointerdown', 0, 1);
      send('pointermove', -1, 1, document.body);
      show('Do not call me.');
      send('pointermove', -1, 1);
      send('pointerup', 0, 0);
      send('click', 0, 0);
      expect(speak).not.toHaveBeenCalled();
    });

    it('ignores compatibility events when pointer events are supported', () => {
      const { bar, show, speak } = suggestion('Call me.');
      const send = (name, id) => pointer(bar, name, id);
      send('pointerdown', 2);
      touch(bar, 'touchStart', 17);
      show('Do not call me.');
      send('pointerdown', 1);
      fireEvent.mouseDown(bar());
      send('pointerup', 2);
      touch(bar, 'touchEnd', 17);
      send('pointerup', 1);
      fireEvent.mouseUp(bar());
      send('click', 1);
      expect(speak).toHaveBeenCalledWith('Do not call me.');
      send('click', 2);
      expect(speak).toHaveBeenCalledTimes(1);

      // Counting the same touch twice would leave a stale release behind.
      send('pointerdown', 3);
      send('pointerup', 3);
      send('click', 3);
      expect(speak).toHaveBeenCalledTimes(2);
      expect(speak).toHaveBeenLastCalledWith('Do not call me.');
    });
  });

  it('handles legacy mouse events without pointer events', () => {
    const { bar, show, speak } = suggestion('Call me.');
    const release = () => {
      fireEvent.mouseUp(bar());
      fireEvent.click(bar(), { detail: 1 });
    };
    fireEvent.mouseDown(bar());
    show('Do not call me.');
    release();
    expect(speak).not.toHaveBeenCalled();

    fireEvent.mouseDown(bar());
    release();
    expect(speak).toHaveBeenCalledWith('Do not call me.');
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('still accepts direct activation without a pointer', () => {
    const { bar, show, speak } = suggestion('');
    bar().click();
    expect(speak).not.toHaveBeenCalled();
    show('Call me.');
    bar().click();
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith('Call me.');
  });
});
