import JSZipUtils from 'jszip-utils';
import JSZip from 'jszip';
import localForage from 'localforage';
import shortid from 'shortid';
import { IMPORT_PATHS, CBOARD_EXT_PREFIX } from './Import.constants';
import API from '../../../api';

function toCamelCase(scString = '') {
  const find = /(_\w)/g;
  const convertFn = (matches) => matches[1].toUpperCase();

  return scString.replace(find, convertFn);
}

async function readZip(file) {
  const zipBlob = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = (event) => {
      if (event.target.readyState === 2) {
        try {
          resolve(new Blob([reader.result]));
        } catch (err) {
          resolve(null);
        }
      }
    };
    reader.readAsArrayBuffer(file);
  });

  if (zipBlob === null) {
    return Promise.reject();
  }

  const filePath = URL.createObjectURL(zipBlob);
  return new Promise((resolve) => {
    JSZipUtils.getBinaryContent(filePath, (err, data) => {
      if (err) {
        resolve(err);
      } else {
        resolve(JSZip.loadAsync(data));
      }
    });
  });
}

function obfButtonToCboardButton(button) {
  const cboardButton = {
    id: button.id || shortid.generate(),
    label: button.label || ''
  };

  if (button['background_color']) {
    cboardButton.backgroundColor = button['background_color'];
  }

  if (button['border_color']) {
    cboardButton.borderColor = button['border_color'];
  }

  if (button.vocalization) {
    cboardButton.vocalization = button.vocalization;
  }

  if (button.action) {
    cboardButton.action = button.action;
  }

  return cboardButton;
}

function getArchivedImage(images, path) {
  if (!images || !path || typeof path !== 'string') return;
  const relative = path.replace(/^\/+/, '');
  return (
    images[path] || images[relative] || images[IMPORT_PATHS.images + relative]
  );
}

async function uploadImage(data, id) {
  try {
    return (await API.uploadFromDataURL(data, id, true)) || data;
  } catch (err) {
    console.warn('Could not upload imported image.', err);
    return data;
  }
}

function getImageUrl(image, images) {
  const archived = getArchivedImage(images, image.path);
  if (!archived || !image.content_type) {
    return image.data ? uploadImage(image.data, image.id) : image.url;
  }

  // Cache the promise on the archive entry so concurrent tiles and later
  // boards sharing this file also share the upload or its local fallback.
  if (!archived.upload) {
    const type =
      image.content_type === 'image/svg' ? 'image/svg+xml' : image.content_type;
    const data = `data:${type};base64,${archived.base64}`;
    archived.upload = uploadImage(data, image.id);
  }
  return archived.upload;
}

const MAX_CONCURRENT_UPLOADS = 5;

async function getTilesData(obfBoard, boards, images) {
  const imagesById = new Map(
    (obfBoard.images || []).map((image) => [image.id, image])
  );
  const toTile = async (button) => {
    const tile = obfButtonToCboardButton(button);
    const path = button.load_board?.path;
    if (path && boards[path]) {
      tile.loadBoard = boards[path].id;
    }

    const image = button.image_id != null && imagesById.get(button.image_id);
    if (image) {
      const url = await getImageUrl(image, images);
      if (url) tile.image = url;
    }

    const extKeys = Object.keys(button).filter((k) =>
      k.startsWith(CBOARD_EXT_PREFIX)
    );
    extKeys.forEach((key) => {
      const tileKey = toCamelCase(key.slice(CBOARD_EXT_PREFIX.length));
      tile[tileKey] = button[key];
    });

    return tile;
  };

  const tiles = [];
  const { buttons } = obfBoard;
  for (let i = 0; i < buttons.length; i += MAX_CONCURRENT_UPLOADS) {
    const batch = buttons.slice(i, i + MAX_CONCURRENT_UPLOADS);
    // The export writes an empty tile as null.
    const batchTiles = await Promise.all(batch.filter(Boolean).map(toTile));
    tiles.push(...batchTiles);
  }
  return tiles;
}

async function obfToCboard(obfBoard, boards = {}, images = {}, allBoards = []) {
  const allBoardsIds = getBoardsIds(allBoards);
  if (allBoardsIds.includes(obfBoard.id)) {
    return undefined;
  }
  let tiles = [];
  if (obfBoard.buttons) {
    tiles = await getTilesData(obfBoard, boards, images);
  }
  let board = {
    id: obfBoard.id || shortid.generate(),
    tiles
  };

  if (obfBoard.grid) {
    board = { ...board, isFixed: true, grid: obfBoard.grid };
  }

  const extKeys = Object.keys(obfBoard).filter((k) =>
    k.startsWith(CBOARD_EXT_PREFIX)
  );
  extKeys.forEach((key) => {
    const tileKey = toCamelCase(key.slice(CBOARD_EXT_PREFIX.length));
    board[tileKey] = obfBoard[key];
  });
  if (typeof obfBoard.name !== 'undefined') {
    board.name = obfBoard.name;
  } else {
    board.name = 'unknown name';
  }

  if (obfBoard.locale) {
    board.locale = obfBoard.locale;
  }

  return board;
}

function getBoardsIds(boards) {
  const allBoardsIds = [];
  boards.forEach((board) => {
    if (typeof board.id !== 'undefined') {
      allBoardsIds.push(board.id);
    }
    if (typeof board.prevId !== 'undefined') {
      allBoardsIds.push(board.prevId);
    }
  });
  return allBoardsIds;
}

export async function cboardImportAdapter(file, intl, allBoards) {
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onerror = () => reject(reader.error);
    reader.onload = async (event) => {
      if (event.target.readyState === 2) {
        try {
          const boards = JSON.parse(reader.result);
          const allBoardsIds = getBoardsIds(allBoards);
          // Skip null boards, boards without tiles and null tiles, so one of
          // them doesn't stop the rest from being restored.
          const fboards = boards
            .filter(
              (board) =>
                Array.isArray(board?.tiles) &&
                (typeof board.ext_cboard_hidden === 'undefined' ||
                  !board.ext_cboard_hidden) &&
                board.id !== 'root' &&
                !allBoardsIds.includes(board.id)
            )
            .map((board) => ({ ...board, tiles: board.tiles.filter(Boolean) }));
          resolve(fboards);
        } catch (err) {
          reject(err);
        }
      }
    };
    reader.readAsText(file);
  });
}

export async function obzImportAdapter(file, intl, allBoards) {
  const zipFile = await readZip(file);
  if (typeof zipFile !== 'object') {
    throw new Error(zipFile);
  }

  const keys = Object.keys(zipFile.files);
  const boardKeys = keys.filter(
    (k) => !zipFile.files[k].dir && k.endsWith(IMPORT_PATHS.boards)
  );
  const imageKeys = keys.filter(
    (k) => !zipFile.files[k].dir && k.startsWith(IMPORT_PATHS.images)
  );
  const boards = {};
  // Not imported again, but folders in the archive can still link to them.
  const existingBoards = {};
  const images = Object.create(null);
  const allBoardsIds = getBoardsIds(allBoards);
  await Promise.all(
    keys.map(async (k) => {
      const isBoard = boardKeys.indexOf(k) >= 0;

      if (!isBoard && imageKeys.indexOf(k) < 0) {
        return Promise.resolve();
      }

      const type = isBoard ? 'text' : 'base64';
      let result = null;
      try {
        result = await zipFile.files[k].async(type);

        if (isBoard) {
          const tempBoard = JSON.parse(result);
          if (allBoardsIds.includes(tempBoard.id)) {
            existingBoards[k] = tempBoard;
          } else if (
            (typeof tempBoard.ext_cboard_hidden === 'undefined' ||
              !tempBoard.ext_cboard_hidden) &&
            tempBoard.id !== 'root'
          ) {
            boards[k] = tempBoard;
          }
        } else if (result) {
          const entry = { base64: result };
          images[k] = entry;
          // Legacy Cboard stored "/custom/..." in the board and "images//custom/..."
          // in the zip. Keep JSZip's normalized key and alias the original reference.
          const originalName = zipFile.files[k].unsafeOriginalName || k;
          if (originalName.startsWith('images//')) {
            images[originalName.slice(IMPORT_PATHS.images.length)] = entry;
          }
        }
      } catch (e) {}

      return result;
    })
  );

  const cboardBoards = [];
  const linkableBoards = { ...boards, ...existingBoards };
  for (let key in boards) {
    const board = await obfToCboard(boards[key], linkableBoards, images);
    cboardBoards.push(board);
  }

  return cboardBoards;
}

export async function obfImportAdapter(file, intl, allBoards) {
  const reader = new FileReader();
  const jsonFile = await new Promise((resolve, reject) => {
    reader.onerror = () => reject(reader.error);
    reader.onload = (event) => {
      if (event.target.readyState === 2) {
        try {
          const jsonFile = JSON.parse(reader.result);
          resolve(jsonFile);
        } catch (err) {
          reject(err);
        }
      }
    };
    reader.readAsText(file);
  });

  if (
    jsonFile === null ||
    typeof jsonFile !== 'object' ||
    Array.isArray(jsonFile)
  ) {
    throw new Error('The OBF file does not contain a board object');
  }

  const board = await obfToCboard(jsonFile, {}, Object.create(null), allBoards);
  if (board) {
    return [board];
  }
  return [];
}

export async function requestQuota(json) {
  const size = JSON.stringify(json).length;
  if (size > 1024 * 1024 * 4) {
    const requestQuotaAvailable =
      navigator &&
      navigator.webkitPersistentStorage &&
      navigator.webkitPersistentStorage.requestQuota;
    if (requestQuotaAvailable) {
      try {
        await new Promise((resolve, reject) => {
          navigator.webkitPersistentStorage.requestQuota(
            size * 2,
            (grantedSize) => {
              if (grantedSize >= size) {
                resolve();
              } else {
                reject(`Granted size is below the limit: ${grantedSize}`);
              }
            },
            (err) => reject(`Request quota error: ${err}`)
          );
        });
      } catch (e) {
        throw new Error(e);
      }
    } else {
      // IndexedDB manages its own quota. Keep the size limit if localForage
      // fell back to a smaller store such as localStorage.
      await localForage.ready();
      if (localForage.driver() !== localForage.INDEXEDDB) {
        throw new Error("Can't request quota");
      }
    }
  }

  return size;
}
