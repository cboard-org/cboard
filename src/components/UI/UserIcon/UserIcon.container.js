import React from 'react';
import { connect } from 'react-redux';
import UserIcon from './UserIcon.component';
import { getUser, isLogged } from '../../App/App.selectors';

const UserIconContainer = (props) => <UserIcon {...props} />;

const mapStateToProps = (state, ownProps) => ({
  ...ownProps,
  user: isLogged(state) ? getUser(state) : null
});

export default connect(mapStateToProps)(UserIconContainer);
