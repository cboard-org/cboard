import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import VoiceRecorder from '../VoiceRecorder.component';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

function renderVoiceRecorder(props = {}) {
  const onChange = jest.fn();
  const { container } = render(
    <IntlProvider locale="en">
      <VoiceRecorder onChange={onChange} {...props} />
    </IntlProvider>
  );
  return {
    audioInput: container.querySelector('input[type="file"]'),
    onChange
  };
}

describe('VoiceRecorder', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('offers recording and attaching audio when there is no recording yet', () => {
    renderVoiceRecorder();

    expect(screen.getByRole('button', { name: 'Record' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Attach audio file' })
    ).toBeInTheDocument();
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
    const play = jest
      .spyOn(window.HTMLMediaElement.prototype, 'play')
      .mockResolvedValue();
    renderVoiceRecorder({ src: 'data:audio/ogg;base64,AAAA' });

    await user.click(screen.getByRole('button', { name: 'Play recording' }));

    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.instances[0].src).toBe('data:audio/ogg;base64,AAAA');
  });

  it('clears the recording', async () => {
    const user = userEvent.setup();
    const { onChange } = renderVoiceRecorder({
      src: 'data:audio/ogg;base64,AAAA'
    });

    await user.click(screen.getByRole('button', { name: 'Clear recording' }));

    expect(onChange).toHaveBeenCalledWith('');
  });

  it('attaches a selected audio file with its original MIME type', async () => {
    const user = userEvent.setup();
    const { audioInput, onChange } = renderVoiceRecorder();
    const openPicker = jest.spyOn(audioInput, 'click');
    const file = new File(['sample audio'], 'sample.mp3', {
      type: 'audio/mpeg'
    });

    expect(audioInput).toHaveAttribute('accept', 'audio/*');
    await user.click(screen.getByRole('button', { name: 'Attach audio file' }));
    expect(openPicker).toHaveBeenCalledTimes(1);
    await user.upload(audioInput, file);

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith(
        'data:audio/mpeg;base64,c2FtcGxlIGF1ZGlv'
      );
    });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('rejects a non-audio file and keeps the existing sound', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { audioInput, onChange } = renderVoiceRecorder({
      src: 'data:audio/mpeg;base64,AA=='
    });
    const file = new File(['sample text'], 'sample.txt', {
      type: 'text/plain'
    });

    await user.upload(audioInput, file);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Could not read this file. Choose a non-empty audio file.'
    );
    expect(onChange).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: 'Play recording' })
    ).toBeEnabled();
  });

  describe('recording', () => {
    const originalMediaRecorder = window.MediaRecorder;
    let recorder;
    let track;

    beforeEach(() => {
      track = { stop: jest.fn() };
      const stream = { getTracks: () => [track] };
      // jsdom has no microphone or MediaRecorder; replace the stand-ins
      // src/setupTests.js puts on navigator and window.
      jest
        .spyOn(navigator.mediaDevices, 'getUserMedia')
        .mockResolvedValue(stream);
      window.MediaRecorder = jest.fn(function () {
        this.start = jest.fn();
        this.stop = jest.fn();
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
  });
});
