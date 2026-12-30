import React, { Component } from 'react';
import PropTypes from 'prop-types';
import { injectIntl, intlShape } from 'react-intl';
import MicIcon from '@material-ui/icons/Mic';
import PlayArrowIcon from '@material-ui/icons/PlayArrow';
import ClearIcon from '@material-ui/icons/Clear';
import LinearProgress from '@material-ui/core/LinearProgress';

import IconButton from '../UI/IconButton';
import messages from './VoiceRecorder.messages';
import './VoiceRecorder.css';

class VoiceRecorder extends Component {
  static propTypes = {
    /**
     * Audio source
     */
    src: PropTypes.string,
    /**
     * Callback, fired when audio recording changes
     */
    onChange: PropTypes.func.isRequired,
    /**
     * User info
     */
    user: PropTypes.object,
    intl: intlShape.isRequired
  };

  state = {
    isRecording: false,
    isPlaying: false
  };

  _unmounted = false;
  latestRequest = null;
  mediaStream = null;
  mediaRecorder = null;
  audio = null;
  chunks = null;

  stopAudio = () => {
    if (!this.audio) return;
    const audio = this.audio;
    this.audio = null;
    audio.onended = null;
    audio.onerror = null;
    try {
      audio.pause();
    } catch (error) {
      // Ignore pause errors (e.g. unimplemented in jsdom)
    }
  };

  stopStreamTracks = (stream) => {
    try {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    } catch (error) {
      console.error('Error during stop recording', error);
    }
  };

  componentWillUnmount() {
    this._unmounted = true;

    this.stopAudio();

    if (this.mediaRecorder) {
      this.mediaRecorder.ondataavailable = null;
      this.mediaRecorder.onstop = null;
      if (this.state.isRecording) {
        try {
          this.mediaRecorder.stop();
        } catch (error) {
          console.error('Error during stop recording', error);
        }
      }
      this.mediaRecorder = null;
    }

    if (this.mediaStream) {
      this.stopStreamTracks(this.mediaStream);
      this.mediaStream = null;
    }
  }

  startRecording = async () => {
    this.stopAudio();
    if (this.state.isPlaying) {
      this.setState({ isPlaying: false });
    }

    // Record can be pressed again before the microphone is ready. Only the
    // newest request may record; any other releases the microphone.
    const request = navigator.mediaDevices.getUserMedia({ audio: true });
    this.latestRequest = request;
    let stream;

    try {
      stream = await request;
      if (this._unmounted || this.latestRequest !== request) {
        this.stopStreamTracks(stream);
        return;
      }
      this.mediaRecorder = new window.MediaRecorder(stream);
      this.mediaRecorder.start();
      this.mediaStream = stream;
      this.setState({ isRecording: true });
    } catch (err) {
      console.log(err.message);
      this.stopStreamTracks(stream);
    }
  };

  stopRecording = () => {
    if (!this.mediaRecorder) return;

    const recorder = this.mediaRecorder;
    this.chunks = null;

    recorder.ondataavailable = (event) => {
      this.chunks = event.data;
      if (!this._unmounted) {
        this.setState({ isRecording: false });
      }
    };

    recorder.onstop = () => {
      const { onChange } = this.props;
      const data = this.chunks;
      this.chunks = null;
      if (this.mediaRecorder === recorder) {
        this.mediaRecorder = null;
      }
      if (!this._unmounted) {
        this.setState({ isRecording: false });
      }
      if (!data?.size) return;

      const reader = new window.FileReader();
      reader.onloadend = () => {
        if (!this._unmounted && onChange) {
          onChange(reader.result);
        }
      };
      reader.readAsDataURL(data);
    };

    recorder.stop();
    this.stopStreamTracks(this.mediaStream);
    this.mediaStream = null;
  };

  playAudio = (src) => {
    this.stopAudio();
    const audio = new Audio();
    audio.src = src;
    this.audio = audio;

    const finishPlayback = () => {
      if (this.audio === audio) {
        this.audio = null;
        if (!this._unmounted) {
          this.setState({ isPlaying: false });
        }
      }
    };

    audio.onended = finishPlayback;
    audio.onerror = finishPlayback;

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        finishPlayback();
      });
    }
  };

  handleRecordClick = () => {
    if (this.state.isRecording) {
      this.stopRecording();
    } else {
      this.startRecording();
    }
  };

  handlePlayClick = () => {
    const { src } = this.props;
    this.setState({ isPlaying: true });
    this.playAudio(src);
  };

  handleClear = () => {
    this.stopAudio();
    if (this.state.isPlaying) {
      this.setState({ isPlaying: false });
    }
    const { onChange } = this.props;
    onChange('');
  };

  render() {
    const { src, intl } = this.props;
    const recordStyle = {
      color: this.state.isRecording ? 'red' : 'grey'
    };
    const playStyle = {
      color: this.state.isPlaying ? 'green' : 'grey'
    };

    return (
      <div className="VoiceRecorder">
        <IconButton
          onClick={this.handleRecordClick}
          label={intl.formatMessage(messages.record)}
        >
          <MicIcon fontSize="large" style={recordStyle} />
        </IconButton>
        {this.state.isRecording && (
          <div className="VoiceRecorder__progress">
            <LinearProgress color="secondary" />
          </div>
        )}
        {src && !this.state.isRecording && (
          <>
            <IconButton
              onClick={this.handlePlayClick}
              label={intl.formatMessage(messages.play)}
            >
              <PlayArrowIcon fontSize="large" style={playStyle} />
            </IconButton>
            <IconButton
              onClick={this.handleClear}
              label={intl.formatMessage(messages.clear)}
            >
              <ClearIcon fontSize="large" style={{ color: 'grey' }} />
            </IconButton>
          </>
        )}
      </div>
    );
  }
}

export default injectIntl(VoiceRecorder);
