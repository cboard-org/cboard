import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import VoiceRecorder from '../VoiceRecorder.component';

function renderVoiceRecorder(props = {}) {
  const onChange = rs.fn();
  const { unmount } = render(
    <IntlProvider locale="en">
      <VoiceRecorder onChange={onChange} {...props} />
    </IntlProvider>
  );
  return { onChange, unmount };
}

describe('VoiceRecorder', () => {
  afterEach(() => {
    cleanup();
    rs.restoreAllMocks();
  });

  it('offers only recording when there is no recording yet', () => {
    renderVoiceRecorder();

    expect(screen.getByRole('button', { name: 'Record' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Play recording' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Clear recording' })
    ).not.toBeInTheDocument();
  });

  it('plays the recording', async () => {
    const user = userEvent.setup();
    // jsdom does not implement media playback.
    const play = rs
      .spyOn(window.HTMLMediaElement.prototype, 'play')
      .mockResolvedValue();
    rs.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(
      () => {}
    );
    renderVoiceRecorder({ src: 'data:audio/ogg;base64,AAAA' });

    await user.click(screen.getByRole('button', { name: 'Play recording' }));

    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.instances[0].src).toBe('data:audio/ogg;base64,AAAA');
  });

  it('pauses active playback when unmounted', async () => {
    const user = userEvent.setup();
    const play = rs
      .spyOn(window.HTMLMediaElement.prototype, 'play')
      .mockResolvedValue();
    const pause = rs
      .spyOn(window.HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {});
    const { unmount } = renderVoiceRecorder({
      src: 'data:audio/ogg;base64,AAAA'
    });

    await user.click(screen.getByRole('button', { name: 'Play recording' }));
    const audio = play.mock.instances[0];

    unmount();

    expect(pause).toHaveBeenCalledTimes(1);
    expect(audio.onended).toBeNull();
    expect(audio.onerror).toBeNull();
  });

  it('pauses the previous audio when Play is pressed again', async () => {
    const user = userEvent.setup();
    const play = rs
      .spyOn(window.HTMLMediaElement.prototype, 'play')
      .mockResolvedValue();
    const pause = rs
      .spyOn(window.HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {});
    renderVoiceRecorder({ src: 'data:audio/ogg;base64,AAAA' });
    const playButton = screen.getByRole('button', { name: 'Play recording' });

    await user.click(playButton);
    const firstAudio = play.mock.instances[0];
    await user.click(playButton);
    const secondAudio = play.mock.instances[1];

    expect(pause).toHaveBeenCalledTimes(1);
    expect(pause.mock.instances[0]).toBe(firstAudio);
    expect(firstAudio.onended).toBeNull();

    // Ending the second audio resets the playing indicator.
    expect(playButton.querySelector('svg')).toHaveStyle({ color: 'green' });
    act(() => {
      secondAudio.onended();
    });
    expect(playButton.querySelector('svg')).toHaveStyle({ color: 'grey' });
  });

  it('pauses active playback when Clear is clicked', async () => {
    const user = userEvent.setup();
    rs.spyOn(window.HTMLMediaElement.prototype, 'play').mockResolvedValue();
    const pause = rs
      .spyOn(window.HTMLMediaElement.prototype, 'pause')
      .mockImplementation(() => {});
    const { onChange } = renderVoiceRecorder({
      src: 'data:audio/ogg;base64,AAAA'
    });

    await user.click(screen.getByRole('button', { name: 'Play recording' }));
    await user.click(screen.getByRole('button', { name: 'Clear recording' }));

    expect(pause).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('resets playing state when audio.play() rejects', async () => {
    const user = userEvent.setup();
    rs.spyOn(window.HTMLMediaElement.prototype, 'play').mockRejectedValueOnce(
      new Error('Autoplay blocked')
    );
    renderVoiceRecorder({ src: 'data:audio/ogg;base64,AAAA' });
    const playButton = screen.getByRole('button', { name: 'Play recording' });

    await user.click(playButton);

    await waitFor(() =>
      expect(playButton.querySelector('svg')).toHaveStyle({ color: 'grey' })
    );
  });

  it('resets playing state when audio emits an error', async () => {
    const user = userEvent.setup();
    const play = rs
      .spyOn(window.HTMLMediaElement.prototype, 'play')
      .mockResolvedValue();
    renderVoiceRecorder({ src: 'data:audio/ogg;base64,AAAA' });
    const playButton = screen.getByRole('button', { name: 'Play recording' });

    await user.click(playButton);
    expect(playButton.querySelector('svg')).toHaveStyle({ color: 'green' });

    act(() => {
      play.mock.instances[0].onerror();
    });
    expect(playButton.querySelector('svg')).toHaveStyle({ color: 'grey' });
  });

  it('clears the recording', async () => {
    const user = userEvent.setup();
    const { onChange } = renderVoiceRecorder({
      src: 'data:audio/ogg;base64,AAAA'
    });

    await user.click(screen.getByRole('button', { name: 'Clear recording' }));

    expect(onChange).toHaveBeenCalledWith('');
  });

  describe('recording', () => {
    const originalMediaRecorder = window.MediaRecorder;
    let recorder;
    let track;

    beforeEach(() => {
      track = { stop: rs.fn() };
      const stream = { getTracks: () => [track] };
      // jsdom has no microphone or MediaRecorder; replace the stand-ins
      // src/setupTests.js puts on navigator and window.
      rs.spyOn(navigator.mediaDevices, 'getUserMedia').mockResolvedValue(
        stream
      );
      window.MediaRecorder = rs.fn(function () {
        this.start = rs.fn();
        this.stop = rs.fn();
        recorder = this;
      });
    });

    afterEach(() => {
      window.MediaRecorder = originalMediaRecorder;
    });

    it('records from the microphone and reports the new recording', async () => {
      const user = userEvent.setup();
      const { onChange } = renderVoiceRecorder({
        src: 'data:audio/ogg;base64,AAAA'
      });

      await user.click(screen.getByRole('button', { name: 'Record' }));

      expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({
        audio: true
      });
      expect(recorder.start).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('progressbar')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Play recording' })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Clear recording' })
      ).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Record' }));

      expect(recorder.stop).toHaveBeenCalledTimes(1);
      expect(track.stop).toHaveBeenCalledTimes(1);

      // Stand in for the browser delivering the recorded audio.
      act(() => {
        recorder.ondataavailable({
          data: new Blob(['audio'], { type: 'audio/ogg' })
        });
        recorder.onstop();
      });

      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      await waitFor(() =>
        expect(onChange).toHaveBeenCalledWith(
          expect.stringMatching(/^data:audio\/ogg;base64,/)
        )
      );
    });

    describe('when Record is pressed again before the microphone is ready', () => {
      function requestMicrophone() {
        const requestedTrack = { stop: rs.fn() };
        let resolveStream;
        navigator.mediaDevices.getUserMedia.mockReturnValueOnce(
          new Promise((resolve) => {
            resolveStream = resolve;
          })
        );
        const allow = () =>
          act(async () => {
            resolveStream({ getTracks: () => [requestedTrack] });
          });
        return { track: requestedTrack, allow };
      }

      it('keeps one microphone on, and none after unmount', async () => {
        const first = requestMicrophone();
        const second = requestMicrophone();
        const user = userEvent.setup();
        const { unmount } = renderVoiceRecorder();
        const recordButton = screen.getByRole('button', { name: 'Record' });

        await user.click(recordButton);
        await user.click(recordButton);
        await first.allow();
        await second.allow();

        expect(window.MediaRecorder).toHaveBeenCalledTimes(1);
        expect(first.track.stop).toHaveBeenCalledTimes(1);
        expect(second.track.stop).not.toHaveBeenCalled();

        unmount();

        expect(second.track.stop).toHaveBeenCalledTimes(1);
      });

      it('records even if the first permission prompt was ignored', async () => {
        const ignored = requestMicrophone();
        const second = requestMicrophone();
        const user = userEvent.setup();
        renderVoiceRecorder();
        const recordButton = screen.getByRole('button', { name: 'Record' });

        await user.click(recordButton);
        await user.click(recordButton);
        await second.allow();

        expect(screen.getByRole('progressbar')).toBeInTheDocument();

        await ignored.allow();

        expect(ignored.track.stop).toHaveBeenCalledTimes(1);
        expect(second.track.stop).not.toHaveBeenCalled();
      });
    });

    it('releases the microphone when the recorder fails, and can record again', async () => {
      rs.spyOn(console, 'log').mockImplementation(() => {});
      window.MediaRecorder.mockImplementationOnce(function () {
        throw new Error('Not supported');
      });
      const user = userEvent.setup();
      renderVoiceRecorder();
      const recordButton = screen.getByRole('button', { name: 'Record' });

      await user.click(recordButton);

      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();

      await user.click(recordButton);

      expect(recorder.start).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('progressbar')).toBeInTheDocument();
    });

    it('asks for the microphone again after permission was denied', async () => {
      rs.spyOn(console, 'log').mockImplementation(() => {});
      navigator.mediaDevices.getUserMedia.mockRejectedValueOnce(
        new Error('Permission denied')
      );
      const user = userEvent.setup();
      renderVoiceRecorder();
      const recordButton = screen.getByRole('button', { name: 'Record' });

      await user.click(recordButton);
      await user.click(recordButton);

      expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(2);
      expect(recorder.start).toHaveBeenCalledTimes(1);
    });

    it('stops tracks if unmounted while getUserMedia permission is pending', async () => {
      let resolveStream;
      navigator.mediaDevices.getUserMedia.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveStream = resolve;
          })
      );

      const user = userEvent.setup();
      const onChange = rs.fn();
      const { unmount } = render(
        <IntlProvider locale="en">
          <VoiceRecorder onChange={onChange} />
        </IntlProvider>
      );

      await user.click(screen.getByRole('button', { name: 'Record' }));
      unmount();

      await act(async () => {
        resolveStream({ getTracks: () => [track] });
      });

      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(window.MediaRecorder).not.toHaveBeenCalled();
      expect(onChange).not.toHaveBeenCalled();
    });

    it('stops the recorder and tracks and detaches handlers when unmounted while recording', async () => {
      const user = userEvent.setup();
      const onChange = rs.fn();
      const { unmount } = render(
        <IntlProvider locale="en">
          <VoiceRecorder onChange={onChange} />
        </IntlProvider>
      );

      await user.click(screen.getByRole('button', { name: 'Record' }));
      expect(screen.getByRole('progressbar')).toBeInTheDocument();

      unmount();

      expect(recorder.stop).toHaveBeenCalledTimes(1);
      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(recorder.ondataavailable).toBeNull();
      expect(recorder.onstop).toBeNull();
      expect(onChange).not.toHaveBeenCalled();
    });

    it('captures audio when MediaRecorder.stop() dispatches events synchronously', async () => {
      window.MediaRecorder.mockImplementationOnce(function () {
        this.start = rs.fn();
        this.stop = rs.fn(() => {
          if (this.ondataavailable) {
            this.ondataavailable({
              data: new Blob(['sync-audio'], { type: 'audio/ogg' })
            });
          }
          if (this.onstop) {
            this.onstop();
          }
        });
        recorder = this;
      });
      const user = userEvent.setup();
      const { onChange } = renderVoiceRecorder();
      const recordButton = screen.getByRole('button', { name: 'Record' });

      await user.click(recordButton);
      await user.click(recordButton);

      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      await waitFor(() =>
        expect(onChange).toHaveBeenCalledWith(
          expect.stringMatching(/^data:audio\/ogg;base64,/)
        )
      );
    });

    it('resets recording state without throwing if onstop fires with no audio chunk', async () => {
      const user = userEvent.setup();
      const { onChange } = renderVoiceRecorder();
      const recordButton = screen.getByRole('button', { name: 'Record' });

      await user.click(recordButton);
      await user.click(recordButton);

      expect(() => {
        act(() => {
          recorder.onstop();
        });
      }).not.toThrow();

      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      expect(onChange).not.toHaveBeenCalled();
    });

    it('ignores an empty audio blob in onstop without calling onChange', async () => {
      const user = userEvent.setup();
      const { onChange } = renderVoiceRecorder({
        src: 'data:audio/ogg;base64,AAAA'
      });
      const recordButton = screen.getByRole('button', { name: 'Record' });

      await user.click(recordButton);
      await user.click(recordButton);

      act(() => {
        recorder.ondataavailable({
          data: new Blob([], { type: 'audio/ogg' })
        });
        recorder.onstop();
      });

      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      expect(onChange).not.toHaveBeenCalled();
    });

    it('pauses active playback when starting a new recording', async () => {
      const user = userEvent.setup();
      rs.spyOn(window.HTMLMediaElement.prototype, 'play').mockResolvedValue();
      const pause = rs
        .spyOn(window.HTMLMediaElement.prototype, 'pause')
        .mockImplementation(() => {});
      renderVoiceRecorder({ src: 'data:audio/ogg;base64,AAAA' });

      await user.click(screen.getByRole('button', { name: 'Play recording' }));
      await user.click(screen.getByRole('button', { name: 'Record' }));

      expect(pause).toHaveBeenCalledTimes(1);
    });
  });
});
