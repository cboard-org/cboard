import React from 'react';
import { connect } from 'react-redux';
import VoiceRecorder from './VoiceRecorder.component';
import { getUser, isLogged } from '../App/App.selectors';

const VoiceRecorderContainer = (props) => <VoiceRecorder {...props} />;

const mapStateToProps = (state, ownProps) => ({
  ...ownProps,
  user: isLogged(state) ? getUser(state) : null
});

export default connect(mapStateToProps)(VoiceRecorderContainer);
