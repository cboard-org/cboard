import React from 'react';
import PropTypes from 'prop-types';
import { FormattedMessage } from 'react-intl';
import boardFormatLinks from '../boardFormatLinks';
import Button from '@material-ui/core/Button';
import Paper from '@material-ui/core/Paper';
import List from '@material-ui/core/List';
import CircularProgress from '@material-ui/core/CircularProgress';
import ListItem from '@material-ui/core/ListItem';
import ListItemText from '@material-ui/core/ListItemText';
import FullScreenDialog from '../../UI/FullScreenDialog';
import messages from './Import.messages';

import './Import.css';
import { requestCvaPermissions, isCordova } from '../../../cordova-util';

const propTypes = {
  /**
   * Callback fired when clicking the import Cboard button
   */
  onImportClick: PropTypes.func.isRequired,
  /**
   * Callback fired when clicking the back button
   */
  onClose: PropTypes.func
};

class Import extends React.Component {
  fileInput = React.createRef();

  constructor(props) {
    super(props);

    this.state = {
      loading: false
    };
  }

  onImportClick(event) {
    const doneCallback = () => {
      // Browsers fire no change event when the same file is chosen again.
      event.target.value = '';
      this.setState({ loading: false });
    };

    // https://reactjs.org/docs/events.html#event-pooling
    event.persist();

    this.setState({ loading: true }, () => {
      this.props.onImportClick(event, doneCallback);
    });
  }

  render() {
    const { onClose } = this.props;
    if (isCordova()) {
      requestCvaPermissions();
    }

    return (
      <div className="Import">
        <FullScreenDialog
          open
          title={<FormattedMessage {...messages.import} />}
          onClose={onClose}
        >
          <Paper>
            <List>
              <ListItem className="Import__ListItem">
                <ListItemText
                  primary={
                    <FormattedMessage
                      {...messages.importSecondary}
                      values={boardFormatLinks}
                    />
                  }
                />
                <div className="Import__ButtonContainer">
                  {this.state.loading && (
                    <CircularProgress size={25} thickness={7} />
                  )}
                  <Button
                    id="import-button"
                    variant="contained"
                    color="primary"
                    onClick={() => this.fileInput.current.click()}
                    disabled={this.state.loading}
                  >
                    <FormattedMessage {...messages.chooseFile} />
                  </Button>
                  <input
                    ref={this.fileInput}
                    aria-labelledby="import-button"
                    type="file"
                    disabled={this.state.loading}
                    style={{ display: 'none' }}
                    onChange={(e) => this.onImportClick(e)}
                  />
                </div>
              </ListItem>
            </List>
          </Paper>
        </FullScreenDialog>
      </div>
    );
  }
}

Import.propTypes = propTypes;

export default Import;
