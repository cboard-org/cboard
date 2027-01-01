import JSZip from 'jszip';
import axios from 'axios';
import moment from 'moment';
import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from '../../../vfs_fonts';
import { saveAs } from 'file-saver';
import {
  EXPORT_CONFIG_BY_TYPE,
  CBOARD_OBF_CONSTANTS,
  CBOARD_COLUMNS,
  CBOARD_ROWS,
  CBOARD_EXT_PREFIX,
  CBOARD_EXT_PROPERTIES,
  CBOARD_ZIP_OPTIONS,
  NOT_FOUND_IMAGE,
  EMPTY_IMAGE,
  PDF_GRID_BORDER,
  FONTS,
  PICSEEPAL_GRID_WIDTH,
  PDF_GRID_WIDTH,
  PDF_BORDER_WIDTH,
  PDF_ROW_GAP,
  PDF_LINE_HEIGHT,
  PDF_DEFAULT_FONT_SIZE,
  PDF_IMAGE_NATURAL_SIZE,
  PDF_MAX_IMAGE_SCALE,
  PDF_MIN_FONT_SIZE,
  PDF_PAGE_MARGINS,
  PICSEEPAL_PAGE_MARGINS,
  PDF_CONTENT_HEIGHT,
  PICSEEPAL_CONTENT_HEIGHT,
  PICSEEPAL_IMAGES_WIDTH,
  PDF_IMAGES_WIDTH,
  SMALL_FONT_SIZE,
  LARGE_FONT_SIZE
} from './Export.constants';
import {
  LABEL_POSITION_ABOVE,
  LABEL_POSITION_BELOW
} from '../Display/Display.constants';
import {
  isAndroid,
  isCordova,
  isIOS,
  requestCvaWritePermissions,
  writeCvaFile
} from '../../../cordova-util';
import { getStore } from '../../../store';
import { resolveBoardName } from '../../../helpers';
import * as _ from 'lodash';
import mime from 'mime-types';
import * as utils from '../../../components/FixedGrid/utils';
import {
  DEFAULT_COLUMNS_NUMBER,
  DEFAULT_ROWS_NUMBER
} from '../../Board/Board.constants';

pdfMake.vfs = pdfFonts.pdfMake.vfs;

const imageElement = new Image();

function generateObzImageId() {
  const bytes = window.crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(
    ''
  );
}

function getObzImagePath(source, imageId, contentType) {
  // Reuse bundled symbols across tiles. Custom images need unique names
  // because board names and tile labels can repeat.
  if (source.startsWith('/symbols/')) return `images${source}`;

  const extension = mime.extension(contentType);
  return `images/custom/${imageId}${extension ? '.' + extension : ''}`;
}

function toSnakeCase(str) {
  const value = str.replace(/([A-Z])/g, ($1) => '_' + $1.toLowerCase());
  return value.startsWith('_') ? value.slice(1) : value;
}

function getOBFButtonProps(tile = {}, intl) {
  const button = {};

  const tileExtProps = CBOARD_EXT_PROPERTIES.filter((key) => !!tile[key]);
  tileExtProps.forEach((key) => {
    const keyWithPrefix = `${CBOARD_EXT_PREFIX}${toSnakeCase(key)}`;
    button[keyWithPrefix] = tile[key];
  });

  const { rowSpan, colSpan } = utils.getWantedSpans(tile);
  if (rowSpan > 1) button[`${CBOARD_EXT_PREFIX}row_span`] = rowSpan;
  if (colSpan > 1) button[`${CBOARD_EXT_PREFIX}col_span`] = colSpan;

  const label = tile.label || tile.labelKey || '';
  button.label = label.length ? intl.formatMessage({ id: label }) : label;

  if (tile.action) {
    button.action = tile.action;
  }

  if (tile.vocalization) {
    button.vocalization = tile.vocalization;
  }

  if (tile.borderColor) {
    button['border_color'] = tile.borderColor;
  }

  if (tile.backgroundColor) {
    button['background_color'] = tile.backgroundColor;
  }

  return button;
}

function getBase64Image(base64Str = '') {
  const [prefix, base64Data] = base64Str.split(',');
  const contentType = prefix.split(':')[1].split(';')[0];
  const byteString = atob(base64Data);

  // https://gist.github.com/fupslot/5015897
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (var i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i);
  }

  return {
    ab,
    data: base64Str,
    content_type: contentType
  };
}

export async function getDataUri(url) {
  try {
    const result = await axios({
      method: 'get',
      url,
      responseType: 'arraybuffer'
    });

    // Convert the array buffer to a Base64-encoded string.
    const encodedImage = btoa(
      new Uint8Array(result.data).reduce(
        (data, byte) => data + String.fromCharCode(byte),
        ''
      )
    );
    const contentType = result.headers['content-type'];

    return {
      ab: result.data,
      content_type: contentType,
      data: `data:${contentType};base64,${encodedImage}`
    };
  } catch (e) {
    console.error(`Failed to get image at ${url}.`, e);
  }
}

async function loadOpenBoardImage(source, id, embed) {
  const url = isCordova() && source.startsWith('/') ? `.${source}` : source;
  const response = url.startsWith('data:')
    ? getBase64Image(url)
    : await getDataUri(url);
  if (!response || embed) return response;

  // Keep only the bytes and metadata needed by the archive.
  const { ab, content_type } = response;
  return { ab, content_type, path: getObzImagePath(source, id, content_type) };
}

function getGridSize({ isFixed, grid, tiles }) {
  if (isFixed && grid) return { rows: grid.rows, columns: grid.columns };
  // Big tiles have to go where the screen shows them.
  return isFixed && tiles && utils.hasTileSpans(tiles)
    ? { rows: DEFAULT_ROWS_NUMBER, columns: DEFAULT_COLUMNS_NUMBER }
    : { rows: CBOARD_ROWS, columns: CBOARD_COLUMNS };
}

/**
 * Generate the contents of an OBF file for a single board, and get the
 * associated images.
 *
 * @param boardsMap A map of boards by id.
 * @param board The board to export.
 * @param intl
 * @param imageCache Shared across all boards in one export.
 * @param embed Whether or not to embed images directly in the OBF file. Should
 *              be true when we're exporting a single board, as we won't generate
 *              an OBZ archive.
 */
// TODO: Embed sounds as well.
async function boardToOBF(
  boardsMap,
  board = {},
  intl,
  { embed = false, imageCache = new Map() }
) {
  if (!board.tiles) {
    return { obf: null, images: null };
  }
  const { rows, columns } = getGridSize(board);

  const images = {};
  const fetchedImages = {};
  let grid =
    board.isFixed && board.grid && board.grid.order
      ? board.grid.order
      : new Array(Math.ceil(board.tiles.length / columns));
  if (board.isFixed && utils.hasTileSpans(board.tiles)) {
    // The importer takes the rows from the order, and with fewer rows big tiles
    // would come back smaller.
    grid = _.times(rows, (row) =>
      _.times(columns, (column) =>
        _.get(board.grid, ['order', row, column], null)
      )
    );
  }
  let currentRow = 0;
  const buttons = await Promise.all(
    board.tiles.map(async (tile, i) => {
      if (tile) {
        if (!board.isFixed) {
          currentRow =
            i >= (currentRow + 1) * columns ? currentRow + 1 : currentRow;
          grid[currentRow] = grid[currentRow] || [];
          grid[currentRow].push(tile.id);
        }

        const button = {
          id: tile.id,
          ...getOBFButtonProps(tile, intl)
        };

        if (tile.image && tile.image.length) {
          const imageID = generateObzImageId();
          let imageResponse;
          try {
            // Different buttons keep their own IDs but share one file per source.
            if (!imageCache.has(tile.image)) {
              imageCache.set(
                tile.image,
                loadOpenBoardImage(tile.image, imageID, embed)
              );
            }
            imageResponse = await imageCache.get(tile.image);
          } catch (err) {
            console.warn(`Skipping image for tile ${tile.id}.`, err);
          }

          if (imageResponse) {
            const { ab, content_type: contentType, data, path } = imageResponse;
            if (path) fetchedImages[imageID] = { path, ab };
            button['image_id'] = imageID;
            images[imageID] = {
              id: imageID,
              path,
              data: embed ? data : undefined,
              content_type: contentType,
              width: 300,
              height: 300
            };
          }
        }

        if (tile.loadBoard && boardsMap[tile.loadBoard]) {
          const loadBoardData = boardsMap[tile.loadBoard];
          button['load_board'] = {
            name: resolveBoardName(loadBoardData, intl),
            path: `boards/${tile.loadBoard}.obf`
          };
        }

        return button;
      }
    })
  );

  // A board with no tiles gets one empty row, the fewest a board can have,
  // so it imports as a board that can take new tiles.
  if (grid.length === 0) {
    grid.push([]);
  }

  if (Array.isArray(grid[grid.length - 1])) {
    const lastGridRowDiff = columns - grid[grid.length - 1].length;
    if (lastGridRowDiff > 0) {
      const emptyButtons = new Array(lastGridRowDiff).map(() => null);
      grid[grid.length - 1] = grid[grid.length - 1].concat(emptyButtons);
    }

    const obf = {
      format: 'open-board-0.1',
      id: board.id,
      locale: intl.locale,
      // Without a name, leave it out: the importer has its own default.
      name: resolveBoardName(board, intl) || undefined,
      url: `${CBOARD_OBF_CONSTANTS.URL}${board.id}`,
      license: CBOARD_OBF_CONSTANTS.LICENSE,
      images: Object.values(images),
      buttons,
      sounds: [],
      grid: {
        rows: grid.length,
        columns: columns,
        order: grid
      },
      description_html: board.nameKey
        ? intl.formatMessage({ id: board.nameKey })
        : ''
    };

    const boardExtProps = CBOARD_EXT_PROPERTIES.filter(
      (key) => typeof board[key] !== 'undefined'
    );
    boardExtProps.forEach((key) => {
      const keyWithPrefix = `${CBOARD_EXT_PREFIX}${toSnakeCase(key)}`;
      obf[keyWithPrefix] = board[key];
    });

    return { obf, images: fetchedImages };
  } else {
    return { obf: null, images: null };
  }
}

function getPDFTileData(tile, intl) {
  const label = tile.label || tile.labelKey || '';
  return {
    label: label.length ? intl.formatMessage({ id: label }) : label,
    image: tile.image || '',
    backgroundColor: tile.backgroundColor || ''
  };
}

async function toDataURL(
  url,
  styles = {},
  outputFormat = 'image/jpeg',
  scale = 1
) {
  return new Promise((resolve, reject) => {
    imageElement.crossOrigin = 'Anonymous';
    imageElement.onload = function () {
      const canvas = document.createElement('CANVAS');
      const ctx = canvas.getContext('2d');
      const backgroundColor =
        styles.backgroundColor === '#d9d9d9'
          ? 'white'
          : styles.backgroundColor || 'white';
      const borderColor = styles.borderColor || null;
      canvas.height = PDF_IMAGE_NATURAL_SIZE * scale;
      canvas.width = PDF_IMAGE_NATURAL_SIZE * scale;
      if (scale > 1) ctx.scale(scale, scale);

      // A JPEG has no transparency: put white under translucent colours.
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (borderColor) {
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 2;
        ctx.strokeRect(0, 0, canvas.width, canvas.height);
      }

      let widthFix = 1;
      let heightFix = 1;
      const needToScale =
        this.naturalWidth > PDF_IMAGE_NATURAL_SIZE ||
        this.naturalHeight > PDF_IMAGE_NATURAL_SIZE;
      if (needToScale) {
        widthFix = PDF_IMAGE_NATURAL_SIZE / this.naturalWidth;
        heightFix = PDF_IMAGE_NATURAL_SIZE / this.naturalHeight;
      }

      ctx.drawImage(
        this,
        0,
        0,
        this.naturalWidth * widthFix,
        this.naturalHeight * heightFix
      );

      if (borderColor) {
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 3;
        ctx.strokeRect(0, 0, PDF_IMAGE_NATURAL_SIZE, PDF_IMAGE_NATURAL_SIZE);
      }
      const dataURL = canvas.toDataURL(outputFormat);
      resolve(dataURL);
    };
    imageElement.onerror = function () {
      reject(new Error('Getting remote image failed'));
    };
    // Cordova path cannot be absolute
    const imageUrl =
      isCordova() && url && url.search('/') === 0 ? `.${url}` : url;
    if (url) {
      imageElement.src = imageUrl;
    } else {
      imageElement.src = EMPTY_IMAGE;
    }
    if (imageElement.complete || imageElement.complete === undefined) {
      if (url) {
        imageElement.src = imageUrl;
      } else {
        imageElement.src = EMPTY_IMAGE;
      }
    }
  });
}

pdfMake.tableLayouts = {
  pdfGridLayout: {
    hLineWidth: function (i, node) {
      return PDF_BORDER_WIDTH;
    },
    vLineWidth: function (i) {
      return PDF_BORDER_WIDTH;
    },
    hLineColor: function (i) {
      return '#ffffff';
    },
    vLineColor: function (i) {
      return '#ffffff';
    },
    paddingLeft: function (i) {
      return 0;
    },
    paddingRight: function (i, node) {
      return 0;
    }
  }
};

function getCellWidths(columns, picsee = false) {
  const GRID_WIDTH = picsee ? PICSEEPAL_GRID_WIDTH : PDF_GRID_WIDTH;
  const cellWidht = (GRID_WIDTH - PDF_BORDER_WIDTH * columns) / columns;
  const cellWidths = new Array(columns).fill(cellWidht);
  return cellWidths;
}

async function generatePDFBoard(
  board,
  intl,
  breakPage = true,
  picsee = false,
  labelFontSize
) {
  const header = {
    absolutePosition: { x: 0, y: 5 },
    text: resolveBoardName(board, intl),
    alignment: 'center',
    fontSize: 8
  };

  const { rows, columns } = getGridSize(board);

  const cellWidths = getCellWidths(columns, picsee);

  const table = {
    table: {
      widths: cellWidths,
      body: [{}]
    },
    layout: 'pdfGridLayout'
  };

  if (breakPage) {
    picsee ? (table.pageBreak = 'before') : (header.pageBreak = 'before');
  }

  if (!board.tiles || !board.tiles.length) {
    return picsee ? [table] : [header, table];
  }

  if (board.isFixed && utils.hasTileSpans(board.tiles)) {
    const pageTables = await generateFixedBoardWithSpans(
      board,
      rows,
      columns,
      intl,
      picsee,
      labelFontSize
    );
    const tables = { stack: pageTables, pageBreak: table.pageBreak };
    return picsee ? [tables] : [header, tables];
  }

  const grid = board.isFixed
    ? await generateFixedBoard(
        board,
        rows,
        columns,
        intl,
        picsee,
        labelFontSize
      )
    : await generateNonFixedBoard(
        board,
        rows,
        columns,
        intl,
        picsee,
        labelFontSize
      );

  const lastGridRowDiff = columns - grid[grid.length - 2].length; // labels row
  if (lastGridRowDiff > 0) {
    const emptyCells = new Array(lastGridRowDiff).fill('');
    grid[grid.length - 2] = grid[grid.length - 2].concat(emptyCells); // labels
    grid[grid.length - 1] = grid[grid.length - 1].concat(emptyCells); // images
  }

  table.table.body = grid;

  return picsee ? [table] : [header, table];
}

function chunks(array, size) {
  const newArray = [...array];
  const results = [];

  while (newArray.length) {
    results.push(newArray.splice(0, size));
  }

  return results;
}

const EMPTY_TILE = {
  label: '',
  labelKey: '',
  image: '',
  backgroundColor: '#d9d9d9'
};

async function generateFixedBoard(
  board,
  rows,
  columns,
  intl,
  picsee = false,
  labelFontSize
) {
  let currentRow = 0;
  let cont = 0;

  const itemsPerPage = rows * columns;
  const pages = chunks(board.tiles, itemsPerPage);
  const grid = new Array(board.grid.rows * 2 * pages.length);

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
    const items = pages[pageIndex];
    const order = utils.getNewOrder({
      columns,
      rows,
      order: board.grid.order,
      items
    });
    for (let rowIndex = 0; rowIndex < order.length; rowIndex++) {
      for (
        let columnIndex = 0;
        columnIndex < order[rowIndex].length;
        columnIndex++
      ) {
        const tileId = order[rowIndex][columnIndex];
        let tile = board.tiles.find((tile) => tile.id === tileId);
        if (tile === undefined) {
          tile = EMPTY_TILE;
        }
        currentRow =
          cont >= (currentRow + 1) * columns ? currentRow + 1 : currentRow;
        let pageBreak = false;

        if (
          (currentRow + 1) % rows === 1 &&
          pages.length > 0 &&
          currentRow + 1 < pages.length * rows &&
          currentRow !== 0
        ) {
          pageBreak = true;
        }

        await addTileToGrid(
          tile,
          intl,
          grid,
          rows,
          columns,
          currentRow,
          pageBreak,
          picsee,
          labelFontSize
        );
        cont++;
      }
    }
  }
  return grid;
}

function getImageWidth(rows, columns, picsee) {
  const IMG_WIDTH = picsee ? PICSEEPAL_IMAGES_WIDTH : PDF_IMAGES_WIDTH;
  return Math.min(IMG_WIDTH.column[columns], IMG_WIDTH.row[rows]);
}

function getAspectRatio(dataURL) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image.naturalWidth / image.naturalHeight || 1);
    image.onerror = () => resolve(1);
    image.src = dataURL;
  });
}

// Merges cells into one, with the image as big as fits in the middle.
function mergeImageCells(
  { image, alignment, fillColor, border },
  { ratio, rowSpan, colSpan, width, height }
) {
  const imageWidth = Math.min(width, height * ratio);

  return {
    rowSpan,
    colSpan,
    fillColor,
    border,
    stack: [
      // pdfmake fills a merged cell row by row, and some PDF viewers show a
      // faint line between the rows. This covers those lines.
      {
        canvas: [
          { type: 'rect', x: 0, y: 0, w: width, h: height, color: fillColor }
        ],
        relativePosition: { x: 0, y: 0 }
      },
      {
        image,
        alignment,
        width: imageWidth,
        margin: [0, (height - imageWidth / ratio) / 2, 0, 0]
      }
    ]
  };
}

// Draws the cells of each tile once. layOutPage then gives them their size.
async function drawPageTiles(
  { tiles, emptyCells },
  { rows, columns, intl, picsee, labelFontSize }
) {
  const emptyTiles = emptyCells.map((cell) => ({
    ...cell,
    item: EMPTY_TILE,
    rowSpan: 1,
    colSpan: 1
  }));
  const drawnTiles = [];

  for (const placedTile of [...tiles, ...emptyTiles]) {
    // Tall tiles print bigger, so draw them with more pixels.
    const imageScale = Math.min(placedTile.rowSpan, PDF_MAX_IMAGE_SCALE);
    const [[first], [second]] = await addTileToGrid(
      placedTile.item,
      intl,
      [],
      rows,
      columns,
      0,
      false,
      picsee,
      labelFontSize,
      imageScale
    );
    const isImageFirst = Boolean(first.image);
    const [imageCell, labelCell] = isImageFirst
      ? [first, second]
      : [second, first];
    drawnTiles.push({
      ...placedTile,
      isImageFirst,
      imageCell,
      labelCell: { ...labelCell, text: String(labelCell.text) },
      ratio: await getAspectRatio(imageCell.image)
    });
  }
  return drawnTiles;
}

// A big tile merges the columns of one label row, and all its other cells for
// the image, so the tiles around it stay where they would be without it.
function layOutPage(tiles, { rows, columns, picsee }, size) {
  const { imageHeight, fontSize, hasExplicitSize } = size;
  const labelHeight = fontSize * PDF_LINE_HEIGHT;
  const widths = getCellWidths(columns, picsee);
  const body = [...Array(rows * 2)].map(() => Array(columns).fill(''));

  tiles.forEach((tile) => {
    const { row, column, rowSpan, colSpan, isImageFirst, ratio } = tile;
    let imageCell = { ...tile.imageCell };
    const labelCell = { ...tile.labelCell };

    if (hasExplicitSize) {
      imageCell.width = imageHeight * Math.min(1, ratio);
      labelCell.fontSize = fontSize;
    }

    if (rowSpan > 1 || colSpan > 1) {
      labelCell.colSpan = colSpan;
      imageCell = mergeImageCells(imageCell, {
        ratio,
        rowSpan: rowSpan * 2 - 1,
        colSpan,
        width: widths[0] * colSpan + PDF_BORDER_WIDTH * (colSpan - 1),
        height:
          imageHeight * rowSpan +
          (labelHeight + PDF_ROW_GAP * 2) * (rowSpan - 1)
      });
    }

    const firstRow = row * 2;
    const lastRow = firstRow + rowSpan * 2 - 1;
    body[isImageFirst ? firstRow : firstRow + 1][column] = imageCell;
    body[isImageFirst ? lastRow : firstRow][column] = labelCell;
  });

  // Rows get their height from the cells that end in them. Big tiles can leave
  // a row without any, so give it the height it would have with 1x1 tiles.
  const rowHeights = tiles[0].isImageFirst
    ? [imageHeight, labelHeight]
    : [labelHeight, imageHeight];
  const heights = body.map((cells, index) =>
    cells.every((cell) => cell === '' || cell.rowSpan > 1)
      ? rowHeights[index % 2]
      : 'auto'
  );
  return { table: { widths, heights, body }, layout: 'pdfGridLayout' };
}

// Only pdfmake knows where labels wrap, so let it lay out the pages, without
// page breaks, and note where each one ends.
async function measureTallestPage(pageTables, intl) {
  const ends = [];
  const docDefinition = {
    pageSize: { width: PDF_GRID_WIDTH, height: 'auto' },
    pageMargins: 0,
    defaultStyle: { font: definePDFfont(intl) },
    // pdfmake changes the content it gets.
    content: _.flatMap(_.cloneDeep(pageTables), (pageTable) => [
      pageTable,
      { headlineLevel: 'end', text: '-', relativePosition: { x: 0, y: 0 } }
    ]),
    pageBreakBefore: ({ headlineLevel, startPosition }) => {
      if (headlineLevel === 'end') ends.push(startPosition.top);
      return false;
    }
  };
  await generatePDF((resolve) =>
    pdfMake.createPdf(docDefinition).getStream({}, resolve)
  );
  return Math.max(...ends.map((end, index) => end - (ends[index - 1] || 0)));
}

// The next size to try when the tallest page is `excess` too tall: first keep
// tall photos within their row, then try smaller images, then smaller labels,
// then even smaller images. Null when there is nothing left to shrink: labels
// always print whole, because a cut phrase can't be said.
function getSmallerSize(size, fullSize, { excess, rows, minImageHeight }) {
  if (!size.hasExplicitSize) return { ...size, hasExplicitSize: true };

  const { fontSize } = size;
  // The extra 0.1 keeps rounding from leaving the page a hair too tall.
  const imageHeight = size.imageHeight - excess / rows - 0.1;
  const canShrinkFont = fontSize > PDF_MIN_FONT_SIZE;
  // Shrink the labels rather than the images below 60% of their full size.
  const minHeight = canShrinkFont ? fullSize.imageHeight * 0.6 : minImageHeight;

  if (imageHeight >= minHeight) return { ...size, imageHeight };

  return canShrinkFont
    ? { ...size, imageHeight: fullSize.imageHeight, fontSize: fontSize - 1 }
    : null;
}

// Returns a table for each page of the board.
async function generateFixedBoardWithSpans(
  board,
  rows,
  columns,
  intl,
  picsee,
  labelFontSize
) {
  const gridPages = utils.getGridPages({
    rows,
    columns,
    order: board.grid?.order,
    items: board.tiles
  });
  const drawnPages = [];
  for (const gridPage of gridPages) {
    drawnPages.push(
      await drawPageTiles(gridPage, {
        rows,
        columns,
        intl,
        picsee,
        labelFontSize
      })
    );
  }

  const fullSize = {
    imageHeight: getImageWidth(rows, columns, picsee) || PDF_IMAGE_NATURAL_SIZE,
    fontSize: drawnPages[0][0].labelCell.fontSize || PDF_DEFAULT_FONT_SIZE
  };
  const availableHeight = picsee
    ? PICSEEPAL_CONTENT_HEIGHT
    : PDF_CONTENT_HEIGHT;

  const layOutPages = (pages, size) =>
    pages.map((tiles) => layOutPage(tiles, { rows, columns, picsee }, size));
  const addPageBreaks = ([firstTable, ...laterTables]) => [
    firstTable,
    ...laterTables.map((table) => ({ ...table, pageBreak: 'before' }))
  ];

  // pdfmake can't split a merged cell between two pages: it loses the image or
  // leaves the background behind. So shrink the tiles until every page fits.
  let size = fullSize;
  while (size) {
    const pageTables = layOutPages(drawnPages, size);
    const excess =
      (await measureTallestPage(pageTables, intl)) - availableHeight;
    if (excess <= 0) return addPageBreaks(pageTables);

    size = getSmallerSize(size, fullSize, {
      excess,
      rows,
      // Print 1x1 tiles rather than let images take less than a fifth of a row.
      minImageHeight: availableHeight / rows / 5
    });
  }

  // Too many rows or too much text for any size. pdfmake can split pages that
  // only have 1x1 tiles. They need a width, because big tiles were drawn with
  // more pixels.
  const smallTiles = drawnPages.map((tiles) =>
    tiles.map((tile) => ({ ...tile, rowSpan: 1, colSpan: 1 }))
  );
  return addPageBreaks(
    layOutPages(smallTiles, { ...fullSize, hasExplicitSize: true })
  );
}

async function generateNonFixedBoard(
  board,
  rows,
  columns,
  intl,
  picsee = false,
  labelFontSize
) {
  // Do a grid with 2n rows
  const grid = new Array(Math.ceil(board.tiles.length / columns) * 2);
  let currentRow = 0;

  await board.tiles.reduce(async (prev, tile, i) => {
    // Wait for previous tile
    await prev;
    currentRow = i >= (currentRow + 1) * columns ? currentRow + 1 : currentRow;

    // Add a page break when we reach the maximum number of rows on the
    // current page.
    let pageBreak = false;
    if (
      (currentRow + 1) % rows === 1 &&
      currentRow + 1 > rows &&
      currentRow !== 0
    ) {
      pageBreak = true;
    }

    return await addTileToGrid(
      tile,
      intl,
      grid,
      rows,
      columns,
      currentRow,
      pageBreak,
      picsee,
      labelFontSize
    );
  }, Promise.resolve());
  return grid;
}

/**
 * Convert an rgb() or rgba() colour to hex. The PDF cells have no
 * transparency, so a translucent colour is blended with the white page.
 * Colours in any other format become white, to keep the label readable.
 */
const rgbToHex = (color) => {
  const [, values = ''] = color.match(/^\s*rgba?\(([^)]*)\)/i) || [];
  const [red, green, blue, alpha = 1] = values.split(',').map(Number);
  const opacity = _.clamp(alpha, 0, 1);
  const channels = [red, green, blue].map((channel) =>
    Math.round(_.clamp(channel, 0, 255) * opacity + 255 * (1 - opacity))
  );
  if (channels.some(Number.isNaN)) return '#FFFFFF';
  return (
    '#' +
    channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')
  );
};

const addTileToGrid = async (
  tile,
  intl,
  grid,
  rows,
  columns,
  currentRow,
  pageBreak = false,
  picsee = false,
  labelFontSize,
  imageScale = 1
) => {
  const { label, image } = getPDFTileData(tile, intl);
  const fixedRow = currentRow * 2;
  let imageData = '';
  let dataURL = image;
  if (
    !image.startsWith('data:') ||
    image.startsWith('data:image/svg+xml') ||
    image.startsWith('data:image/png')
  ) {
    let url = image;
    const styles = {};
    if (tile.backgroundColor) {
      styles.backgroundColor = tile.backgroundColor;
    }
    if (tile.borderColor) {
      styles.borderColor = tile.borderColor;
    }
    try {
      dataURL = await toDataURL(url, styles, 'image/jpeg', imageScale);
    } catch (err) {
      console.log(err.message);
      dataURL = NOT_FOUND_IMAGE;
    }
  }

  // Tiles imported from other tools can lack a colour: print them on white.
  const backgroundColor = tile.backgroundColor || '#FFFFFF';
  const hexBackgroundColor = backgroundColor.startsWith('#')
    ? backgroundColor === '#d9d9d9'
      ? '#FFFFFF'
      : backgroundColor
    : rgbToHex(backgroundColor);

  const labelPosition =
    getDisplaySettings().labelPosition || LABEL_POSITION_BELOW;

  imageData = {
    image: dataURL,
    alignment: 'center',
    width: '100',
    fillColor: hexBackgroundColor,
    border: PDF_GRID_BORDER[labelPosition].imageData
  };

  const labelData = {
    text: label,
    alignment: 'center',
    fontSize: labelFontSize,
    fillColor: hexBackgroundColor,
    border: PDF_GRID_BORDER[labelPosition].labelData
  };

  imageData.width = getImageWidth(rows, columns, picsee);

  if (imageData.width <= 45) {
    if (imageData.width <= 37) {
      labelData.fontSize = 7;
    } else if (imageData.width <= 40) {
      labelData.fontSize = 8;
    } else if (imageData.width <= 45) {
      labelData.fontSize = 9;
    }

    if (labelFontSize === SMALL_FONT_SIZE)
      labelData.fontSize = labelData.fontSize - 2;
    if (labelFontSize === LARGE_FONT_SIZE)
      labelData.fontSize = labelData.fontSize + 2;
  }

  let value1,
    value2 = {};
  if (labelPosition === LABEL_POSITION_BELOW) {
    value1 = imageData;
    value2 = labelData;
  } else if (labelPosition === LABEL_POSITION_ABOVE) {
    value2 = imageData;
    value1 = labelData;
  } else {
    // Add an empty label to have more vertical space between tiles.
    value1 = { text: ' ' };
    value2 = imageData;
  }

  // Add a page break when we reach the maximum number of rows on the
  // current page.
  if (pageBreak) {
    value1.pageBreak = 'before';
  }

  if (grid[fixedRow]) {
    grid[fixedRow].push(value1);
    grid[fixedRow + 1].push(value2);
  } else {
    grid[fixedRow] = [value1];
    grid[fixedRow + 1] = [value2];
  }
  return grid;
};

const getDisplaySettings = () => {
  const store = getStore();
  const {
    app: { displaySettings }
  } = store.getState();

  return displaySettings;
};

/**
 * Get a filename prefix with the current date and time.
 */
const getDatetimePrefix = () => moment().format('YYYY-MM-DD_HH-mm-ss-');

/**
 * Export one or several boards in the Open Board Format. If we specifically
 * want to export a single board, we generate a single OBF file, otherwise
 * we generate an OBZ archive.
 *
 * @param boardOrBoards A board, or an array of boards.
 * @param intl
 * @returns {Promise<void>} Nothing.
 */
export async function openboardExportAdapter(boardOrBoards, intl) {
  return _.isArray(boardOrBoards)
    ? openboardExportManyAdapter(boardOrBoards, intl)
    : openboardExportOneAdapter(boardOrBoards, intl);
}

export async function openboardExportOneAdapter(board, intl) {
  const { obf } = await boardToOBF({ [board.id]: board }, board, intl, {
    embed: true
  });
  const content = new Blob([JSON.stringify(obf, null, 2)], {
    type: 'application/json'
  });

  if (content) {
    const prefix = getDatetimePrefix() + resolveBoardName(board, intl) + ' ';
    if (isAndroid() || isIOS()) {
      requestCvaWritePermissions();
      await writeCvaFile(prefix + 'board.obf', content);
    } else {
      saveAs(content, prefix + 'board.obf');
    }
  }
}

export async function openboardExportManyAdapter(boards = [], intl) {
  const boardsLength = boards.length;
  const boardsForManifest = {};
  const imagesMap = {};
  const imageCache = new Map();
  const zip = new JSZip();

  const boardsMap = boards.reduce((prev, current) => {
    prev[current.id] = current;
    return prev;
  }, {});

  for (let i = 0; i < boardsLength; i++) {
    const board = boards[i];
    const boardMapFilename = `boards/${board.id}.obf`;
    let result;
    try {
      result = await boardToOBF(boardsMap, board, intl, { imageCache });
    } catch (err) {
      console.warn(`Skipping board ${board.id} during OpenBoard export.`, err);
      continue;
    }

    const { obf, images } = result;
    if (!obf) continue;

    zip.file(boardMapFilename, JSON.stringify(obf, null, 2));

    const imagesKeys = Object.keys(images);
    imagesKeys.forEach((key) => {
      const image = images[key];
      if (!zip.file(image.path)) zip.file(image.path, image.ab);
      imagesMap[key] = image.path;
    });

    boardsForManifest[board.id] = boardMapFilename;
  }

  const root = boardsForManifest.root
    ? boardsForManifest.root
    : boardsForManifest[Object.keys(boardsMap)[0]];

  const manifest = {
    format: 'open-board-0.1',
    root,
    paths: {
      boards: boardsForManifest,
      images: imagesMap
    }
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  const content = await zip.generateAsync(CBOARD_ZIP_OPTIONS);
  const name =
    boards.length === 1 ? resolveBoardName(boards[0], intl) : 'boardsset';
  const filename =
    getDatetimePrefix() + name + ' ' + EXPORT_CONFIG_BY_TYPE.openboard.filename;
  if (isAndroid() || isIOS()) {
    requestCvaWritePermissions();
    await writeCvaFile(filename, content);
  } else {
    saveAs(content, filename);
  }
}

/**
 * For a given board, get the board and its subfolders. For example,
 * for the following structure and the root board A:
 *
 *     A
 *    / \
 *   B  C
 *     / \
 *    D   E
 *
 * The output should contain boards A, B, C, D, and E.
 *
 * @param allBoards An array of boards.
 * @param rootBoardId The id of the "main" board that we want to export.
 * @returns {Array<Object>} The board and its subfolders.
 */
function getNestedBoards(allBoards, rootBoardId) {
  const boardsMap = _.fromPairs(_.map(allBoards, (b) => [b.id, b]));

  const unseen = [rootBoardId];
  const nestedBoardIds = [rootBoardId];

  while (!_.isEmpty(unseen)) {
    const curr = unseen.pop();
    const tiles = _.get(boardsMap[curr], 'tiles');
    _.forEach(tiles, (tile) => {
      const id = tile.loadBoard;
      // The second check is necessary to handle cycles (for example,
      // A -> B -> A).
      if (id && boardsMap[id] && !_.includes(nestedBoardIds, id)) {
        nestedBoardIds.push(id);
        unseen.push(id);
      }
    });
  }

  return _.map(nestedBoardIds, (id) => boardsMap[id]);
}

export async function cboardExportAdapter(allBoards = [], board, intl) {
  const boards = board ? getNestedBoards(allBoards, board.id) : allBoards;

  const jsonData = new Blob([JSON.stringify(boards)], {
    type: 'text/json;charset=utf-8;'
  });

  if (jsonData) {
    let prefix = getDatetimePrefix();
    if (boards.length === 1) {
      prefix = prefix + resolveBoardName(boards[0], intl) + ' ';
    } else {
      prefix = prefix + 'boardsset ';
    }
    if (isAndroid() || isIOS()) {
      requestCvaWritePermissions();
      const name = prefix + EXPORT_CONFIG_BY_TYPE.cboard.filename;
      await writeCvaFile(name, jsonData);
      return;
    }
    // TODO: Can we use `saveAs` here, like in the other adapters?
    // IE11 & Edge
    if (navigator.msSaveBlob) {
      navigator.msSaveBlob(
        jsonData,
        prefix + EXPORT_CONFIG_BY_TYPE.cboard.filename
      );
    } else {
      // In FF link must be added to DOM to be clicked
      const link = document.createElement('a');
      link.href = window.URL.createObjectURL(jsonData);
      link.setAttribute(
        'download',
        prefix + EXPORT_CONFIG_BY_TYPE.cboard.filename
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  }
}

export async function pdfExportAdapter(
  boards = [],
  labelFontSize,
  intl,
  picsee = false
) {
  const font = definePDFfont(intl);
  const docDefinition = {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: PDF_PAGE_MARGINS,
    content: [],
    defaultStyle: {
      font: font
    }
  };
  if (picsee) {
    docDefinition.background = function () {
      return {
        stack: [
          {
            absolutePosition: { x: 0, y: 3 },
            text: [
              {
                text: '\nPicseePal compatible PDF',
                fontSize: 18,
                alignment: 'center'
              }
            ]
          },
          {
            absolutePosition: { x: 0, y: 48 },
            canvas: [
              {
                // rectangle showing PicseePal viewable area
                type: 'rect',
                x: 137.5,
                y: 48,
                w: 567,
                h: 374.22,
                r: 5,
                lineColor: 'black'
              },
              {
                // dashed line rectangle to cut
                type: 'rect',
                x: 101.65,
                y: 11.5,
                w: 638.7,
                h: 447,
                r: 55,
                dash: { length: 5 },
                lineColor: 'black'
              }
            ]
          },
          {
            absolutePosition: {
              x: 0,
              y: 500
            },
            text: [
              {
                text: `\nPlease print on A4 / US Letter paper at 100% scale.
                          Cut along dashed line before inserting into PicseePal device.`,
                fontSize: 15,
                alignment: 'center'
              }
            ]
          }
        ]
      };
    };

    docDefinition.pageMargins = PICSEEPAL_PAGE_MARGINS;
  }

  const content = await boards.reduce(async (prev, board, i) => {
    const prevContent = await prev;
    const breakPage = i !== 0;
    const boardPDFData = await generatePDFBoard(
      board,
      intl,
      breakPage,
      picsee,
      labelFontSize
    );
    return prevContent.concat(boardPDFData);
  }, Promise.resolve([]));

  docDefinition.content = content;
  const pdfObj = pdfMake.createPdf(docDefinition);

  if (pdfObj) {
    let prefix = getDatetimePrefix();
    if (content.length === 2) {
      prefix = prefix + content[0].text + ' ';
    } else {
      prefix = prefix + 'boardsset ';
    }
    if (isAndroid() || isIOS()) {
      requestCvaWritePermissions();
      const buffer = await generatePDF((resolve) => pdfObj.getBuffer(resolve));
      const blob = new Blob([buffer], { type: 'application/pdf' });
      const name = prefix + EXPORT_CONFIG_BY_TYPE.pdf.filename;
      await writeCvaFile(name, blob);
    } else {
      // On a browser simply use download!
      const dowloadPDF = (callback) =>
        pdfObj.download(prefix + EXPORT_CONFIG_BY_TYPE.pdf.filename, callback);
      await generatePDF(dowloadPDF);
    }
  }
}

//To handle PDF generation errors
function generatePDF(callback) {
  return new Promise((resolve, reject) => {
    function unhandled(e) {
      reject(e);
    }
    setTimeout(() => {
      window.removeEventListener('unhandledrejection', unhandled);
      reject(new Error('timeout'));
    }, 20000);
    window.addEventListener('unhandledrejection', unhandled);
    callback(resolve);
  });
}

function definePDFfont(intl) {
  const pdfFonts = { Roboto: FONTS['Roboto'] };
  // change font according to locale
  let font = 'Roboto';
  switch (intl?.locale) {
    case 'km':
      font = 'Khmer';
      break;
    case 'ar':
      font = 'Tajawal';
      break;
    case 'th':
      font = 'Sarabun';
      break;
    case 'hi':
      font = 'Hind';
      break;
    case 'he':
      font = 'NotoSansHebrew';
      break;
    case 'ja':
      font = 'NotoSansJP';
      break;
    case 'ko':
      font = 'NotoSansKR';
      break;
    case 'ne':
      font = 'AnekDevanagari';
      break;
    case 'zh':
      font = 'NotoSansSC';
      break;
    case 'bn':
      font = 'NotoSerifBengali';
      break;
    default:
      font = 'Roboto';
  }
  pdfFonts[font] = FONTS[font];
  pdfMake.fonts = pdfFonts;
  return font;
}

const exportHelpers = {
  openboardExportAdapter,
  cboardExportAdapter,
  pdfExportAdapter
};

export default exportHelpers;
