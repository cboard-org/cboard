import React, { useEffect } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { intlShape } from 'react-intl';

import DialogContent from '@material-ui/core/DialogContent';
import { Grid } from '@material-ui/core';

import { fetchStarterPackCatalog } from '../../../Board/Board.actions';
import { buildGalleryEntries } from '../../../Board/starterPack';
import DefaultBoardOption from './DefaultBoardOption';

export { buildGalleryEntries };

const DefaultBoardsGallery = ({
  onOptionClick,
  intl,
  catalog,
  boards,
  starterPacks
}) => {
  const entries = buildGalleryEntries({ catalog, boards, starterPacks });

  return (
    <DialogContent>
      <Grid container spacing={2} alignItems="stretch">
        {entries.map((entry) => (
          <Grid item xs={12} sm={6} key={entry.key}>
            <DefaultBoardOption
              onClick={() => onOptionClick(entry.key)}
              rootBoard={entry.rootBoard}
              intl={intl}
            />
          </Grid>
        ))}
      </Grid>
    </DialogContent>
  );
};

DefaultBoardsGallery.propTypes = {
  onOptionClick: PropTypes.func.isRequired,
  intl: intlShape.isRequired,
  catalog: PropTypes.array,
  boards: PropTypes.array,
  starterPacks: PropTypes.object
};

DefaultBoardsGallery.defaultProps = {
  catalog: [],
  boards: [],
  starterPacks: {}
};

function StarterPackCatalogGate({
  open,
  children,
  fetchStarterPackCatalog: loadCatalog,
  catalog,
  boards,
  starterPacks
}) {
  useEffect(() => {
    if (open && loadCatalog) loadCatalog();
  }, [open, loadCatalog]);

  return children({ catalog, boards, starterPacks });
}

StarterPackCatalogGate.propTypes = {
  open: PropTypes.bool,
  children: PropTypes.func.isRequired,
  fetchStarterPackCatalog: PropTypes.func.isRequired,
  catalog: PropTypes.array,
  boards: PropTypes.array,
  starterPacks: PropTypes.object
};

export const StarterPackCatalogGateConnected = connect(
  (state) => ({
    catalog: state.board.starterPackCatalog || [],
    boards: state.board.boards || [],
    starterPacks: state.board.starterPacks || {}
  }),
  { fetchStarterPackCatalog }
)(StarterPackCatalogGate);

export default DefaultBoardsGallery;
