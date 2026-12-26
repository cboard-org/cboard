import React from 'react';
import { render } from '@testing-library/react';
import { IntlProvider } from 'react-intl';

import { requestCvaCameraPermission } from '../../../cordova-util';
import GazeController from '../GazeController';
import GazeSwitchProvider from '../GazeSwitchProvider.component';

rs.mock('../../../cordova-util', () => ({
  requestCvaCameraPermission: rs.fn()
}));
rs.mock('../GazeController', () => ({
  __esModule: true,
  default: rs.fn(),
  GAZE_STATUS: {
    IDLE: 'idle',
    LOADING: 'loading',
    READY: 'ready',
    NO_FACE: 'no-face',
    ERROR: 'error'
  }
}));

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const widget = (props) => (
  <IntlProvider locale="en">
    <GazeSwitchProvider active scannerActive {...props} />
  </IntlProvider>
);

describe('GazeSwitchProvider', () => {
  let controller;
  let allowCamera;

  beforeEach(() => {
    controller = { start: rs.fn(), stop: rs.fn(), setOptions: rs.fn() };
    GazeController.mockImplementation(function () {
      return controller;
    });
    requestCvaCameraPermission.mockImplementation(
      () =>
        new Promise((resolve) => {
          allowCamera = resolve;
        })
    );
  });

  it('starts eye control once the camera is allowed', async () => {
    const { container } = render(widget());
    allowCamera(true);
    await flush();

    expect(controller.start).toHaveBeenCalledTimes(1);
    expect(controller.start).toHaveBeenCalledWith(
      container.querySelector('video')
    );
  });

  it('does not start eye control when the camera is refused', async () => {
    render(widget());
    allowCamera(false);
    await flush();

    expect(controller.start).not.toHaveBeenCalled();
  });

  it('does not start eye control after the widget is gone', async () => {
    const { unmount } = render(widget());
    unmount();
    allowCamera(true);
    await flush();

    expect(controller.stop).toHaveBeenCalledTimes(1);
    expect(controller.start).not.toHaveBeenCalled();
  });

  it('does not start eye control after scanning is switched off', async () => {
    const { rerender } = render(widget());
    rerender(widget({ scannerActive: false }));
    allowCamera(true);
    await flush();

    expect(controller.start).not.toHaveBeenCalled();
  });

  describe('when scanning is switched off and on while waiting', () => {
    let container;
    let answerFirst;
    let answerSecond;

    beforeEach(() => {
      const { container: root, rerender } = render(widget());
      container = root;
      answerFirst = allowCamera;
      rerender(widget({ scannerActive: false }));
      rerender(widget());
      answerSecond = allowCamera;
    });

    it('starts eye control only for the second request', async () => {
      answerFirst(true);
      await flush();
      expect(controller.start).not.toHaveBeenCalled();

      answerSecond(true);
      await flush();
      expect(controller.start).toHaveBeenCalledTimes(1);
      expect(controller.start).toHaveBeenCalledWith(
        container.querySelector('video')
      );
    });

    it('does not show an error when the first request is refused late', async () => {
      answerSecond(true);
      await flush();
      answerFirst(false);
      await flush();

      expect(controller.start).toHaveBeenCalledTimes(1);
      expect(
        container.querySelector('.GazeSwitchWidget__dot--error')
      ).toBeNull();
    });
  });
});
