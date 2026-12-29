import React from 'react';

// A touch release may be followed by compatibility mouse events and a
// delayed click. Only keep this short history for inputs that have ended.
const CLICK_WINDOW_MS = 1000;

function recent(state) {
  const cutoff = performance.now() - CLICK_WINDOW_MS;
  state.ended = state.ended.filter((press) => press.time >= cutoff);
  return state.ended;
}

// When another button stays down, primary button transitions arrive as
// pointermove. Ordinary motion has button -1.
function primaryChange(event) {
  return (
    event.pointerType !== 'touch' &&
    event.button === 0 &&
    (event.buttons & ~1) !== 0
  );
}

// A tap's compatibility mouse events can arrive while a physical mouse
// stays down. On older devices with no source flag, a second down during
// the same mouse press is the clue that this pair belongs to the tap.
function sourceOf(state, event, tap) {
  const { type, sourceCapabilities, pointerType, changedTouches } = event;
  if (type === 'mousedown' || type === 'mouseup') {
    const paired =
      type === 'mousedown'
        ? tap && state.down.has('mouse')
        : state.down.has('compat');
    if (sourceCapabilities?.firesTouchEvents ?? paired) return 'compat';
  }
  if (pointerType) return pointerType;
  if (changedTouches || sourceCapabilities?.firesTouchEvents) return 'touch';
  if (event.pointerId != null && sourceCapabilities?.firesTouchEvents == null)
    return 'unknown';
  return 'mouse';
}

function track(state, event) {
  const { type, pointerId, touches, changedTouches } = event;
  if (event.isPrimary === false || event.button > 0) return;
  // Only a tap that already ended can generate this mouse pair.
  const tap =
    type === 'mousedown' &&
    event.nativeEvent.sourceCapabilities?.firesTouchEvents !== false &&
    recent(state).find((p) => p.source === 'touch' && !p.used && !p.cancelled);
  const source = sourceOf(state, event.nativeEvent, tap);
  const fromTouch = event.nativeEvent.sourceCapabilities?.firesTouchEvents;
  const key = pointerId ?? source;
  const id = pointerId ?? changedTouches?.[0]?.identifier;
  const press = state.down.get(key);
  const chord = type === 'pointermove';
  if (chord && !primaryChange(event)) return;

  if (touches?.length > 1) {
    if (press) press.stale = true;
    return;
  }
  if (
    type.endsWith('down') ||
    type === 'touchstart' ||
    (chord && event.buttons & 1)
  ) {
    // Retire a drag that didn't produce a mouse click. A tap can
    // still be waiting for its click when the same pointer presses
    // again, including a pen that may generate touch events.
    if (source !== 'touch' && source !== 'compat') {
      state.ended = recent(state).filter(
        (p) =>
          p.pointerId !== pointerId ||
          p.source === 'touch' ||
          p.source === 'compat' ||
          p.fromTouch ||
          (p.fromTouch == null &&
            (p.source === 'pen' || p.source === 'unknown'))
      );
    }
    state.down.set(key, {
      id,
      source,
      fromTouch,
      pointerId,
      tap,
      element: event.currentTarget
    });
    return;
  }
  if (!press || press.id !== id) return;
  state.down.delete(key);
  const ended = recent(state);
  if (press.tap && !press.tap.used && ended.includes(press.tap)) {
    if (press.stale) press.tap.stale = true;
    return;
  }
  // A device can report the input type on only one end of a press.
  if (press.source === 'unknown') press.source = source;
  press.fromTouch ??= fromTouch;
  press.cancelled = type.endsWith('cancel');
  press.time = performance.now();
  ended.push(press);
}

function canPlay(state, event) {
  if (event.detail === 0) return true;
  const { pointerType, pointerId, sourceCapabilities } = event.nativeEvent;
  const ended = recent(state);
  // Prefer a usable pointer ID even if its pointer type is missing.
  // On devices without IDs, keep tagged touch clicks separate from a mouse.
  const identified =
    pointerId > 0 ||
    (pointerId === 0 &&
      (pointerType || ended.some((p) => p.pointerId === pointerId)));
  const fromTouch = sourceCapabilities?.firesTouchEvents;
  const matching = ended.filter((p) => {
    if (identified && p.pointerId != null) return p.pointerId === pointerId;
    if (p.source === 'unknown') return true;
    if (fromTouch != null) {
      // A pen can also generate touch events. The click may be the
      // first event to report that capability.
      if (p.fromTouch != null) return p.fromTouch === fromTouch;
      if (p.source === 'pen') return true;
      return fromTouch === (p.source === 'touch' || p.source === 'compat');
    }
    return (
      !pointerType ||
      p.source === pointerType ||
      (pointerType === 'touch' && p.source === 'compat')
    );
  });
  const pending = matching.filter((p) => !p.used && !p.cancelled);

  // Older clicks have no pointer ID. If two releases could have produced
  // the click, never use one to play words the other did not confirm.
  if (pending.length) {
    // Ambiguity lasts only until the original stale input expires.
    // Retrying before then must not keep extending that deadline.
    const until = pending.reduce(
      (end, p) =>
        Math.max(end, p.stale ? p.time + CLICK_WINDOW_MS : p.until || 0),
      0
    );
    pending.forEach((p) => {
      p.until = until;
    });
    // A physical mouse click follows mouseup without the touch delay.
    const released = pending.find((p) => p.source === 'mouse') || pending[0];
    released.used = true;
    return performance.now() >= until;
  }

  const cancelled = matching.find((p) => !p.used && p.cancelled);
  if (cancelled) {
    cancelled.used = true;
    return false;
  }
  // Accept independent click-only activation, ignoring an identified
  // duplicate of a click we have already handled.
  return !identified || !matching.length;
}

export default function usePhrasePress(phrase, speak) {
  const state = React.useRef({ down: new Map(), ended: [] }).current;

  // Dragging off the bar and releasing elsewhere must not leave a
  // press for the next drag onto the bar. Leaving alone is not a release.
  React.useLayoutEffect(() => {
    const forgetOutside = (event) => {
      if (!state.down.size) return;
      if (
        event.type === 'pointermove' &&
        (!primaryChange(event) || event.buttons & 1)
      )
        return;
      if (event.type === 'mouseup' && event.button !== 0) return;
      const key = event.pointerId ?? sourceOf(state, event);
      const press = state.down.get(key);
      if (
        press &&
        press.id === event.pointerId &&
        !press.element.contains(event.target)
      ) {
        state.down.delete(key);
      }
    };
    const events = ['pointerup', 'pointercancel', 'pointermove'];
    if (!window.PointerEvent) events.push('mouseup');
    events.forEach((name) =>
      document.addEventListener(name, forgetOutside, true)
    );
    return () =>
      events.forEach((name) =>
        document.removeEventListener(name, forgetOutside, true)
      );
  }, [state]);

  React.useLayoutEffect(() => {
    // The response can arrive before release or between release and click.
    // Clearing and restoring the same words also invalidates a press.
    const invalidate = (press) => {
      press.stale = true;
    };
    state.down.forEach(invalidate);
    state.ended.forEach(invalidate);
  }, [phrase, state]);

  const handle = (event) => track(state, event);
  const handlers = {
    onPointerDown: handle,
    onPointerUp: handle,
    onPointerMove: handle,
    onPointerCancel: handle,
    onClick: (event) => {
      if (canPlay(state, event) && phrase) speak(phrase);
    }
  };
  if (window.PointerEvent) return handlers;
  return {
    ...handlers,
    onMouseDown: handle,
    onMouseUp: handle,
    onTouchStart: handle,
    onTouchEnd: handle,
    onTouchCancel: handle
  };
}
