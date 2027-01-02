import React, { useState } from 'react';
import PropTypes from 'prop-types';
import { FormattedMessage } from 'react-intl';
import { Link } from 'react-router-dom';
import Paper from '@material-ui/core/Paper';
import Button from '@material-ui/core/Button';
import List from '@material-ui/core/List';
import ListItem from '@material-ui/core/ListItem';
import ListItemText from '@material-ui/core/ListItemText';
import ListItemSecondaryAction from '@material-ui/core/ListItemSecondaryAction';
import TextField from '@material-ui/core/TextField';

import FullScreenDialog from '../../UI/FullScreenDialog';
import messages from './People.messages';
import UserIcon from '../../UI/UserIcon';
import DeleteIcon from '@material-ui/icons/Delete';
import '../Settings.css';
import DeleteConfirmationDialog from './DeleteConfirmationDialog';

const propTypes = {
  /**
   * Callback fired when clicking the back button
   */
  onClose: PropTypes.func,
  /**
   * Callback fired when clicking the logout button
   */
  logout: PropTypes.func.isRequired,
  /**
   * flag for user
   */
  isLogged: PropTypes.bool.isRequired,
  /**
   * Name of user
   */
  name: PropTypes.string.isRequired,
  /**
   * User email
   */
  email: PropTypes.string.isRequired,
  /**
   * User birthdate
   */
  birthdate: PropTypes.string.isRequired,
  onDeleteAccount: PropTypes.func
};

const defaultProps = {
  name: '',
  email: '',
  birthdate: '',
  location: { country: null, countryCode: null }
};

const People = ({
  onClose,
  isLogged,
  logout,
  name,
  email,
  birthdate,
  location: { country, countryCode },
  onChangePeople,
  onSubmitPeople,
  onDeleteAccount
}) => {
  const [openDeleteConfirmation, setOpenDeleteConfirmation] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [errorDeletingAccount, setErrorDeletingAccount] = useState(false);

  const handleCloseDeleteDialog = () => {
    setOpenDeleteConfirmation(false);
  };

  const handleDeleteConfirmed = async () => {
    setIsDeletingAccount(true);
    setErrorDeletingAccount(false);
    try {
      await onDeleteAccount();
      setIsDeletingAccount(false);
    } catch (error) {
      console.error(error);
      setIsDeletingAccount(false);
      setErrorDeletingAccount(true);
    }
  };

  return (
    <div className="People">
      <FullScreenDialog
        open
        title={<FormattedMessage {...messages.people} />}
        onClose={onClose}
        onSubmit={onSubmitPeople}
        disableSubmit={!isLogged}
      >
        <Paper>
          <List className="People__list">
            <ListItem>
              <UserIcon decorative />
              <ListItemText primary={name} />
              <ListItemSecondaryAction>
                <Button
                  disabled={!isLogged}
                  variant="outlined"
                  color="primary"
                  onClick={logout}
                  component={Link}
                  to="/"
                >
                  <FormattedMessage {...messages.logout} />
                </Button>
              </ListItemSecondaryAction>
            </ListItem>
            <ListItem>
              <ListItemText
                primary={<FormattedMessage {...messages.name} />}
                primaryTypographyProps={{
                  component: 'label',
                  htmlFor: 'user-name'
                }}
                secondary={<FormattedMessage {...messages.nameSecondary} />}
              />
              <ListItemSecondaryAction>
                <TextField
                  fullWidth
                  disabled={!isLogged}
                  id="user-name"
                  value={name}
                  onChange={onChangePeople('name')}
                />
              </ListItemSecondaryAction>
            </ListItem>
            <ListItem>
              <ListItemText
                primary={<FormattedMessage {...messages.email} />}
                primaryTypographyProps={{
                  component: 'label',
                  htmlFor: 'user-email'
                }}
                secondary={<FormattedMessage {...messages.emailSecondary} />}
              />
              <ListItemSecondaryAction>
                <TextField
                  fullWidth
                  disabled={true} // Replace with `{!isLogged}` untill fix issue #140 on cboard-api
                  id="user-email"
                  value={email}
                  onChange={onChangePeople('email')}
                />
              </ListItemSecondaryAction>
            </ListItem>
            <ListItem>
              <ListItemText
                primary={<FormattedMessage {...messages.birthdate} />}
                primaryTypographyProps={{
                  component: 'label',
                  htmlFor: 'user-birthdate'
                }}
                secondary={
                  <FormattedMessage {...messages.birthdateSecondary} />
                }
              />
              <ListItemSecondaryAction>
                <TextField
                  fullWidth
                  disabled={!isLogged}
                  id="user-birthdate"
                  type="date"
                  value={birthdate}
                  onChange={onChangePeople('birthdate')}
                />
              </ListItemSecondaryAction>
            </ListItem>
            {country && (
              <ListItem>
                <ListItemText
                  primary={<FormattedMessage {...messages.location} />}
                  primaryTypographyProps={{
                    component: 'label',
                    htmlFor: 'user-location'
                  }}
                />
                <ListItemSecondaryAction>
                  <TextField
                    fullWidth
                    disabled={true}
                    id="user-location"
                    value={country}
                    country-code={countryCode}
                  />
                </ListItemSecondaryAction>
              </ListItem>
            )}
            {isLogged && (
              <ListItem>
                <ListItemText
                  primary={
                    <FormattedMessage {...messages.deleteAccountPrimary} />
                  }
                  secondary={
                    <FormattedMessage {...messages.deleteAccountSecondary} />
                  }
                />
                <ListItemSecondaryAction>
                  <Button
                    variant="outlined"
                    color="secondary"
                    startIcon={<DeleteIcon />}
                    className={'delete_button'}
                    onClick={() => {
                      setOpenDeleteConfirmation(true);
                    }}
                  >
                    <FormattedMessage {...messages.deleteAccountPrimary} />
                  </Button>
                </ListItemSecondaryAction>
              </ListItem>
            )}
          </List>
        </Paper>
        <DeleteConfirmationDialog
          open={openDeleteConfirmation}
          handleClose={handleCloseDeleteDialog}
          handleDeleteConfirmed={handleDeleteConfirmed}
          isDeletingAccount={isDeletingAccount}
          errorDeletingAccount={errorDeletingAccount}
        />
      </FullScreenDialog>
    </div>
  );
};

People.propTypes = propTypes;
People.defaultProps = defaultProps;

export default People;
