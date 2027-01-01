import React from 'react';
import PropTypes from 'prop-types';
import { FormattedMessage, intlShape } from 'react-intl';
import boardFormatLinks from '../boardFormatLinks';
import MenuItem from '@material-ui/core/MenuItem';
import Paper from '@material-ui/core/Paper';
import List from '@material-ui/core/List';
import CircularProgress from '@material-ui/core/CircularProgress';
import ListItem from '@material-ui/core/ListItem';
import ListItemText from '@material-ui/core/ListItemText';
import Select from '@material-ui/core/Select';
import InputLabel from '@material-ui/core/InputLabel';
import FormControl from '@material-ui/core/FormControl';
import Button from '@material-ui/core/Button';
import GetAppIcon from '@material-ui/icons/GetApp';

import FullScreenDialog from '../../UI/FullScreenDialog';
import messages from './Export.messages';

import './Export.css';
import {
  LARGE_FONT_SIZE,
  MEDIUM_FONT_SIZE,
  SMALL_FONT_SIZE
} from './Export.constants';

const propTypes = {
  /**
   * Callback fired when clicking the export Cboard button
   */
  onExportClick: PropTypes.func.isRequired,
  /**
   * Callback fired when clicking the back button
   */
  onClose: PropTypes.func,
  boards: PropTypes.array.isRequired,
  intl: intlShape.isRequired
};

class Export extends React.Component {
  constructor(props) {
    super(props);

    this.state = {
      exportSingleBoard: '',
      exportAllBoard: '',
      labelFontSize: MEDIUM_FONT_SIZE,
      singleBoard: '',
      loadingSingle: false,
      loadingAll: false,
      boardError: false
    };
  }

  handleBoardChange = (event) => {
    this.setState({
      boardError: false,
      singleBoard: event.target.value
    });
  };

  handleSizeChange = (event) => {
    this.setState({
      boardError: false,
      labelFontSize: event.target.value
    });
  };

  handleSingleBoardChange = (event) => {
    this.setState({ exportSingleBoard: event.target.value });
  };

  handleAllBoardChange = (event) => {
    this.setState({ exportAllBoard: event.target.value });
  };

  handleAllExport = () => {
    if (!this.state.exportAllBoard) return;
    const doneCallback = () => this.setState({ loadingAll: false });
    this.setState({ loadingAll: true }, () => {
      this.props.onExportClick(
        this.state.exportAllBoard,
        '',
        this.state.labelFontSize,
        doneCallback
      );
    });
  };

  handleSingleExport = () => {
    if (!this.state.singleBoard || !this.state.exportSingleBoard) {
      this.setState({ boardError: true });
      return;
    }
    const doneCallback = () => this.setState({ loadingSingle: false });
    this.setState({ loadingSingle: true }, () => {
      this.props.onExportClick(
        this.state.exportSingleBoard,
        this.state.singleBoard,
        this.state.labelFontSize,
        doneCallback
      );
    });
  };

  render() {
    const { onClose, boards, intl } = this.props;
    return (
      <div className="Export">
        <FullScreenDialog
          open
          title={<FormattedMessage {...messages.export} />}
          onClose={onClose}
        >
          <Paper className="Export__section">
            <List>
              <ListItem className="Export__ListItem">
                <ListItemText
                  className="Export__ListItemText"
                  primaryTypographyProps={{ component: 'h2' }}
                  primary={<FormattedMessage {...messages.exportSingle} />}
                  secondaryTypographyProps={{ id: 'export-single-description' }}
                  secondary={
                    <FormattedMessage
                      {...messages.exportSingleSecondary}
                      values={boardFormatLinks}
                    />
                  }
                />
                <div className="Export__Actions">
                  {this.state.loadingSingle ? (
                    <CircularProgress size={25} thickness={7} />
                  ) : (
                    <>
                      <FormControl
                        fullWidth
                        variant="standard"
                        error={this.state.boardError}
                      >
                        <InputLabel id="boards-select-label">
                          {intl.formatMessage(messages.boards)}
                        </InputLabel>
                        <Select
                          labelId="boards-select-label"
                          id="boards-select"
                          autoWidth={false}
                          value={this.state.singleBoard}
                          onChange={this.handleBoardChange}
                        >
                          {boards.map(
                            (board) =>
                              !board.hidden && (
                                <MenuItem key={board.id} value={board}>
                                  {board.name ||
                                    (board.nameKey &&
                                      intl.formatMessage({
                                        id: board.nameKey
                                      }))}
                                </MenuItem>
                              )
                          )}
                        </Select>
                      </FormControl>
                      <FormControl fullWidth variant="standard">
                        <InputLabel id="export-single-select-label">
                          {intl.formatMessage(messages.format)}
                        </InputLabel>
                        <Select
                          labelId="export-single-select-label"
                          id="export-single-select"
                          autoWidth={false}
                          value={this.state.exportSingleBoard}
                          onChange={this.handleSingleBoardChange}
                        >
                          <MenuItem value="cboard">Cboard</MenuItem>
                          <MenuItem value="openboard">OpenBoard</MenuItem>
                          <MenuItem value="pdf">PDF</MenuItem>
                          <MenuItem value="picsee_pdf">PicseePal PDF</MenuItem>
                        </Select>
                      </FormControl>
                      <Button
                        variant="contained"
                        color="primary"
                        aria-describedby="export-single-description"
                        onClick={this.handleSingleExport}
                        disabled={
                          !this.state.singleBoard ||
                          !this.state.exportSingleBoard
                        }
                        startIcon={<GetAppIcon />}
                      >
                        <FormattedMessage {...messages.export} />
                      </Button>
                    </>
                  )}
                </div>
              </ListItem>
            </List>
          </Paper>
          <Paper className="Export__section">
            <List>
              <ListItem className="Export__ListItem">
                <ListItemText
                  className="Export__ListItemText"
                  primaryTypographyProps={{ component: 'h2' }}
                  primary={<FormattedMessage {...messages.exportAll} />}
                  secondaryTypographyProps={{ id: 'export-all-description' }}
                  secondary={
                    <FormattedMessage
                      {...messages.exportAllSecondary}
                      values={boardFormatLinks}
                    />
                  }
                />
                <div className="Export__Actions">
                  {this.state.loadingAll ? (
                    <CircularProgress size={25} thickness={7} />
                  ) : (
                    <>
                      <FormControl fullWidth variant="standard">
                        <InputLabel id="export-all-select-label">
                          {intl.formatMessage(messages.format)}
                        </InputLabel>
                        <Select
                          labelId="export-all-select-label"
                          id="export-all-select"
                          autoWidth={false}
                          value={this.state.exportAllBoard}
                          onChange={this.handleAllBoardChange}
                        >
                          <MenuItem value="cboard">Cboard</MenuItem>
                          <MenuItem value="openboard">OpenBoard</MenuItem>
                          <MenuItem value="pdf">PDF</MenuItem>
                          <MenuItem value="picsee_pdf">PicseePal PDF</MenuItem>
                        </Select>
                      </FormControl>
                      <Button
                        variant="contained"
                        color="primary"
                        aria-describedby="export-all-description"
                        onClick={this.handleAllExport}
                        disabled={!this.state.exportAllBoard}
                        startIcon={<GetAppIcon />}
                      >
                        <FormattedMessage {...messages.export} />
                      </Button>
                    </>
                  )}
                </div>
              </ListItem>
            </List>
          </Paper>
          <Paper className="Export__section">
            <List>
              <ListItem className="Export__ListItem">
                <ListItemText
                  className="Export__ListItemText"
                  primaryTypographyProps={{ component: 'h2' }}
                  primary={<FormattedMessage {...messages.pdfSettings} />}
                  secondary={
                    <FormattedMessage {...messages.fontSizeSecondary} />
                  }
                />
                <div className="Export__Actions">
                  <FormControl fullWidth variant="standard">
                    <InputLabel id="export-all-select-label-size">
                      {intl.formatMessage(messages.fontSize)}
                    </InputLabel>
                    <Select
                      labelId="export-all-select-label-size"
                      id="export-all-select-size"
                      autoWidth={false}
                      value={this.state.labelFontSize}
                      onChange={this.handleSizeChange}
                    >
                      <MenuItem value={SMALL_FONT_SIZE}>
                        <FormattedMessage {...messages.small} />
                      </MenuItem>
                      <MenuItem value={MEDIUM_FONT_SIZE}>
                        <FormattedMessage {...messages.medium} />
                      </MenuItem>
                      <MenuItem value={LARGE_FONT_SIZE}>
                        <FormattedMessage {...messages.large} />
                      </MenuItem>
                    </Select>
                  </FormControl>
                </div>
              </ListItem>
            </List>
          </Paper>
        </FullScreenDialog>
      </div>
    );
  }
}

Export.propTypes = propTypes;

export default Export;
