import React from 'react';
import { render } from '@testing-library/react';

// renderHook ships with @testing-library/react 13.1+, which needs React 18.
// Same API as that one, so tests switch by changing the import.
export function renderHook(hook, { initialProps } = {}) {
  const result = { current: undefined };

  function TestComponent({ hookProps }) {
    result.current = hook(hookProps);
    return null;
  }

  const { rerender, unmount } = render(
    <TestComponent hookProps={initialProps} />
  );

  return {
    result,
    rerender: (props) => rerender(<TestComponent hookProps={props} />),
    unmount
  };
}
