import { DEFAULT_BOARDS, deepCopy } from '../../helpers';

/**
 * Phase-1 starter packs. This state is not a field of the board document.
 *
 * `changeDefaultBoard` still receives `{ board, rootBoardId }`, where `board`
 * is the array (the same contract as `DEFAULT_BOARDS`). `includeNewBoards`
 * takes that array and does not read it. Precedence of the home id
 * (`updatedHomeBoard || rootBoardId`, and `bundled[0].id` for Classic)
 * stays in `changeDefaultBoard`.
 */

export const CLASSIC_PACK_KEY = 'advanced';
export const UNIVERSAL_CORE_KEY = 'picSeePal';
export const UNIVERSAL_CORE_ROOT_ID = 'jjmlUcQs19';
export const UNIVERSAL_CORE_BOARD_IDS: readonly string[] = [
  'jjmlUcQs19',
  'bMmp7j1Iof',
  'twTE1_zkPv',
  'zxah1D5mr4',
  '1R4sFwAYCC',
  '22NGG3QTHX'
];

export interface StarterPackSummary {
  key: string;
  version: number;
  label: string;
  rootBoardId: string;
}

export interface SavedStarterPack {
  key: string;
  version: number | undefined;
  boardIds: string[];
  rootBoardId: string | undefined;
}

export interface GalleryRootBoard {
  id: string;
  name?: string;
  caption?: string;
  description?: string;
}

export interface GalleryEntry {
  key: string;
  label: string | undefined;
  rootBoard: GalleryRootBoard;
}

export interface ResolvedStarterPack<TBoard extends { id: string }> {
  boards: readonly TBoard[];
  rootBoardId: string;
}

export interface ChangeDefaultBoardPack<TBoard extends { id: string }> {
  board: readonly TBoard[];
  rootBoardId: string;
}

interface SavedPackIdSource {
  boardIds?: readonly (string | null | undefined)[] | null;
}

interface PersistedBoardState {
  boards?: readonly ({ id?: string } | null | undefined)[];
  starterPacks?: Record<string, Partial<SavedStarterPack> | undefined>;
  starterPackCatalog?: StarterPackSummary[];
}

interface BoardLookupState<TBoard extends { id: string }> {
  board?: {
    starterPacks?: Record<string, Partial<SavedStarterPack> | undefined>;
    boards?: readonly (TBoard | null | undefined)[];
  } | null;
}

export function summarizeStarterPackCatalog(
  catalog: unknown
): StarterPackSummary[] | null {
  if (!Array.isArray(catalog)) return null;
  return (catalog as StarterPackSummary[]).map(
    ({ key, version, label, rootBoardId }) => ({
      key,
      version,
      label,
      rootBoardId
    })
  );
}

export function collectSavedPackBoardIds(
  starterPacks:
    | Readonly<Record<string, SavedPackIdSource | null | undefined>>
    | null
    | undefined
): Set<string> {
  const ids = new Set<string>();
  Object.values(starterPacks || {}).forEach((pack) => {
    (pack?.boardIds || []).forEach((id) => {
      if (id) ids.add(id);
    });
  });
  return ids;
}

export function readSavedStarterPack<TBoard extends { id: string }>(
  state: BoardLookupState<TBoard> | null | undefined,
  key: string
): ResolvedStarterPack<TBoard> | null {
  const boardState = state?.board;
  const pack = boardState?.starterPacks?.[key];
  if (!pack?.boardIds?.length) return null;

  const byId = new Map<string, TBoard>();
  (boardState?.boards || []).forEach((item) => {
    if (item && item.id) byId.set(item.id, item);
  });

  const boards: TBoard[] = [];
  for (const id of pack.boardIds) {
    const found = byId.get(id);
    if (!found) return null;
    boards.push(found);
  }

  const first = boards[0];
  if (!first) return null;
  return {
    boards,
    rootBoardId: pack.rootBoardId || first.id
  };
}

export function resolveBundledStarterPack<TBoard extends { id: string }>(
  bundled: readonly TBoard[] | null | undefined
): ResolvedStarterPack<TBoard> | null {
  if (!bundled?.length) return null;
  return {
    boards: bundled,
    rootBoardId: bundled[0].id
  };
}

export function resolveFetchedStarterPack<TBoard extends { id: string }>(
  pack:
    | {
        boards?: readonly TBoard[] | null;
        rootBoardId?: string | null;
      }
    | null
    | undefined
): ResolvedStarterPack<TBoard> | null {
  if (!pack?.boards?.length) return null;
  return {
    boards: pack.boards,
    rootBoardId: pack.rootBoardId || pack.boards[0].id
  };
}

export function asChangeDefaultBoardPack<TBoard extends { id: string }>(
  resolved: ResolvedStarterPack<TBoard>
): ChangeDefaultBoardPack<TBoard> {
  return {
    board: resolved.boards,
    rootBoardId: resolved.rootBoardId
  };
}

/**
 * Appends boards that are not already stored and records `boardIds` and
 * `rootBoardId`. An existing board is left untouched. Sync status is not
 * part of this result.
 */
export function applyStarterPackImport<TBoard extends { id: string }>(
  boards: readonly (TBoard | null | undefined)[],
  starterPacks: Record<string, SavedStarterPack> | null | undefined,
  pack:
    | {
        key?: string;
        version?: number;
        rootBoardId?: string;
        boards?: readonly (TBoard | null | undefined)[] | null;
      }
    | null
    | undefined
): {
  boards: (TBoard | null | undefined)[];
  starterPacks: Record<string, SavedStarterPack>;
} | null {
  const source = pack || {};
  if (!source.key) return null;

  const incoming = Array.isArray(source.boards) ? source.boards : [];
  const existingIds = new Set(boards.map((board) => board && board.id));
  const boardIds: string[] = [];
  const newBoards: TBoard[] = [];
  incoming.forEach((board) => {
    if (!board || !board.id) return;
    boardIds.push(board.id);
    if (!existingIds.has(board.id)) {
      newBoards.push(deepCopy(board));
      existingIds.add(board.id);
    }
  });

  return {
    boards: boards.concat(newBoards),
    starterPacks: {
      ...(starterPacks || {}),
      [source.key]: {
        key: source.key,
        version: source.version,
        boardIds,
        rootBoardId: source.rootBoardId
      }
    }
  };
}

/**
 * Pack boards kept when login discards local changes: not in the server
 * payload, and not already kept as Classic.
 */
export function selectPackBoardsKeptOnDiscard<TBoard extends { id: string }>(
  localBoards: readonly (TBoard | null | undefined)[],
  starterPacks:
    | Readonly<Record<string, SavedPackIdSource | null | undefined>>
    | null
    | undefined,
  remoteIds: ReadonlySet<string>,
  classicIds: ReadonlySet<string>
): TBoard[] {
  const keptPackIds = collectSavedPackBoardIds(starterPacks);
  return localBoards.filter((board): board is TBoard =>
    Boolean(
      board &&
      keptPackIds.has(board.id) &&
      !remoteIds.has(board.id) &&
      !classicIds.has(board.id)
    )
  );
}

/**
 * Migration 2. Annotates Universal Core ids that are already stored.
 * Does not create boards. Keeps `version` when one was already recorded.
 */
export function annotateSavedUniversalCore<
  T extends { board?: PersistedBoardState | null }
>(state: T): T {
  const boardState: PersistedBoardState = state.board || {};
  const boards = Array.isArray(boardState.boards) ? boardState.boards : [];
  const savedIds = new Set(
    boards
      .map((board) => board && board.id)
      .filter((id): id is string => Boolean(id))
  );
  const presentIds = UNIVERSAL_CORE_BOARD_IDS.filter((id) => savedIds.has(id));
  const starterPacks: Record<string, Partial<SavedStarterPack> | undefined> = {
    ...(boardState.starterPacks || {})
  };

  if (presentIds.length > 0) {
    const previous = starterPacks[UNIVERSAL_CORE_KEY] || {};
    const firstPresentId = presentIds[0] || UNIVERSAL_CORE_ROOT_ID;
    starterPacks[UNIVERSAL_CORE_KEY] = {
      key: UNIVERSAL_CORE_KEY,
      version: previous.version || 1,
      boardIds: presentIds,
      rootBoardId: savedIds.has(UNIVERSAL_CORE_ROOT_ID)
        ? UNIVERSAL_CORE_ROOT_ID
        : previous.rootBoardId || firstPresentId
    };
  }

  return {
    ...state,
    board: {
      ...boardState,
      boards,
      starterPacks,
      starterPackCatalog: boardState.starterPackCatalog || []
    }
  } as T;
}

export function buildGalleryEntries({
  catalog = [],
  boards = [],
  starterPacks = {}
}: {
  catalog?: readonly (StarterPackSummary | null | undefined)[] | null;
  boards?: readonly (GalleryRootBoard | null | undefined)[] | null;
  starterPacks?: Readonly<
    Record<string, Partial<SavedStarterPack> | null | undefined>
  > | null;
} = {}): GalleryEntry[] {
  const boardsById = new Map<string, GalleryRootBoard>();
  (boards || []).forEach((board) => {
    if (board && board.id) boardsById.set(board.id, board);
  });

  const classicRoot = (DEFAULT_BOARDS as { advanced: GalleryRootBoard[] })
    .advanced[0];
  const entries: GalleryEntry[] = [
    {
      key: CLASSIC_PACK_KEY,
      label: classicRoot.name,
      rootBoard: classicRoot
    }
  ];
  const seen = new Set<string>([CLASSIC_PACK_KEY]);

  (catalog || []).forEach((item) => {
    if (!item || !item.key || seen.has(item.key)) return;
    seen.add(item.key);
    const packs = starterPacks || {};
    const rootId = packs[item.key]?.rootBoardId || item.rootBoardId;
    const savedRoot = rootId ? boardsById.get(rootId) : undefined;
    entries.push({
      key: item.key,
      label: item.label,
      rootBoard: savedRoot || {
        id: item.rootBoardId,
        name: item.label,
        caption: '',
        description: ''
      }
    });
  });

  Object.values(starterPacks || {}).forEach((pack) => {
    if (!pack || !pack.key || seen.has(pack.key)) return;
    const savedRoot = pack.rootBoardId
      ? boardsById.get(pack.rootBoardId)
      : undefined;
    if (!savedRoot) return;
    seen.add(pack.key);
    entries.push({
      key: pack.key,
      label: savedRoot.name,
      rootBoard: savedRoot
    });
  });

  return entries;
}
