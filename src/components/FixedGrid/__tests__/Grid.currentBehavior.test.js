import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DndProvider } from 'react-dnd';
import { TouchBackend } from 'react-dnd-touch-backend';
import { Scannable, Scanner } from 'react-scannable';

import Grid from '..';
import BoardGrid from '../../Board/BoardGrid/BoardGrid.component';

const tiles = (ids) => [...ids].map((id) => ({ id }));

const renderItem = ({ id }) => (
  <Scannable>
    <button className="Tile">
      <div className="Symbol">{id}</div>
    </button>
  </Scannable>
);

const renderGrid = ({ items = '', scanner, ...props }) =>
  render(
    <DndProvider backend={TouchBackend}>
      <Scanner strategy="manual" {...scanner}>
        <Grid
          rows={2}
          columns={2}
          renderItem={renderItem}
          items={tiles(items)}
          {...props}
        />
      </Scanner>
    </DndProvider>
  );

const gridElement = () =>
  document.getElementById('0-0').parentElement.parentElement.parentElement;

const mapCells = (read) =>
  [...gridElement().children].map((page) =>
    [...page.children].map((row) => [...row.children].map(read))
  );

// One string per row, with a dot for each empty cell.
const placement = () =>
  mapCells((cell) => cell.textContent || '.').map((page) =>
    page.map((row) => row.join(''))
  );

describe('Fixed board layout', () => {
  it.each([
    [
      'a full page',
      {
        order: [
          ['b', 'a'],
          ['d', 'c']
        ],
        items: 'abcd'
      },
      [['ba', 'dc']]
    ],
    [
      'gaps',
      {
        order: [
          [null, 'a'],
          ['b', null]
        ],
        items: 'ab'
      },
      [['.a', 'b.']]
    ],
    [
      'unplaced tiles, which take the first free cells',
      {
        rows: 3,
        order: [
          [null, 'a'],
          [null, 'b'],
          [null, null]
        ],
        items: 'xaybz'
      },
      [['xa', 'yb', 'z.']]
    ],
    [
      'two pages',
      {
        order: [
          ['d', 'c'],
          ['b', 'a']
        ],
        items: 'abcdef'
      },
      [
        ['dc', 'ba'],
        ['ef', '..']
      ]
    ],
    // The page comes from the index in `items`, the cell from `order`.
    [
      'a tile placed by order whose index puts it on page 2',
      {
        order: [
          ['a', 'b'],
          ['c', 'e']
        ],
        items: 'abcde'
      },
      [
        ['ab', 'cd'],
        ['..', '.e']
      ]
    ],
    [
      'an order larger than the board',
      {
        order: [
          ['a', 'b', 'c'],
          ['d', null, 'e'],
          ['f', 'g', 'h']
        ],
        items: 'abch'
      },
      [['ab', 'ch']]
    ],
    [
      'an order smaller than the board',
      { rows: 3, columns: 3, order: [['b'], [null, 'a']], items: 'abcd' },
      [['bcd', '.a.', '...']]
    ],
    [
      'ids in order that have no tile',
      { order: [['gone', 'a'], ['gone too']], items: 'ab' },
      [['ba', '..']]
    ],
    [
      'the same id twice in order',
      {
        order: [
          ['a', 'a'],
          [null, 'b']
        ],
        items: 'abc'
      },
      [['ac', '.b']]
    ],
    ['no order', { order: undefined, items: 'abc' }, [['ab', 'c.']]],
    [
      'no tiles',
      {
        order: [
          ['a', null],
          [null, null]
        ]
      },
      [['..', '..']]
    ]
  ])('draws %s', (_, props, pages) => {
    renderGrid(props);

    expect(placement()).toEqual(pages);
    expect(gridElement()).toMatchSnapshot();
  });

  it('numbers cells by column and row, counting rows across pages', () => {
    renderGrid({ items: 'abcde' });

    expect(mapCells((cell) => cell.id)).toEqual([
      [
        ['0-0', '1-0'],
        ['0-1', '1-1']
      ],
      [
        ['0-2', '1-2'],
        ['0-3', '1-3']
      ]
    ]);
  });

  it('fills empty cells with renderEmptyCell', () => {
    renderGrid({
      order: [[null, 'a']],
      items: 'a',
      rows: 1,
      renderEmptyCell: () => <span>-</span>
    });

    expect(placement()).toEqual([['-a']]);
    expect(gridElement()).toMatchSnapshot();
  });

  it('draws the default size when the board has no grid', () => {
    render(
      <DndProvider backend={TouchBackend}>
        <Scanner>
          <BoardGrid
            board={{
              id: 'old',
              isFixed: true,
              tiles: [
                { id: 'a', label: 'A', backgroundColor: 'red' },
                { id: 'b', label: 'B', loadBoard: 'other' }
              ]
            }}
            intl={{}}
            onTileClick={() => {}}
          />
        </Scanner>
      </DndProvider>
    );

    expect(placement()).toEqual([
      ['AB...', '.....', '.....', '.....', '.....']
    ]);
    expect(gridElement()).toMatchSnapshot();
  });
});

describe('Fixed board scroll state', () => {
  it.each([
    ['no tiles', '', [false, 0]],
    ['one page', 'abcd', [false, 2]],
    ['two pages', 'abcde', [true, 4]]
  ])('reports %s to the big scroll buttons', (_, items, args) => {
    const setIsScroll = rs.fn();
    renderGrid({ items, setIsScroll, isBigScrollBtns: true });

    expect(setIsScroll.mock.calls).toEqual([args]);
  });

  it('reports nothing without big scroll buttons', () => {
    const setIsScroll = rs.fn();
    renderGrid({ items: 'abcde', setIsScroll });

    expect(setIsScroll).not.toHaveBeenCalled();
  });
});

describe('Fixed board arrow keys', () => {
  const twoPages = {
    columns: 3,
    order: [
      ['a', 'b', 'h'],
      ['g', 'c', 'd']
    ],
    items: 'abcdefgh'
  };

  const pressArrow = (direction) => {
    fireEvent.keyDown(document.activeElement, { code: `Arrow${direction}` });
    return document.activeElement.textContent;
  };

  // The first arrow only moves focus from the page to the first tile.
  const focusFirstTile = () => pressArrow('Down');

  it.each([
    ['Right', 'a', 'bea'],
    ['Left', 'a', 'eba'],
    ['Down', 'a', 'fga'],
    ['Up', 'a', 'gfa'],
    ['Down', 'b', 'cb'],
    ['Up', 'b', 'cb'],
    ['Down', 'e', 'dhe'],
    ['Up', 'e', 'hde'],
    ['Right', 'g', 'g'],
    ['Left', 'g', 'g']
  ])(
    '%s from %s visits %s, skipping gaps and wrapping around',
    (direction, start, visited) => {
      renderGrid(twoPages);
      expect(placement()).toEqual([
        ['abe', 'fcd'],
        ['..h', 'g..']
      ]);
      focusFirstTile();
      const path = { a: [], b: ['Right'], e: ['Left'], g: ['Up'] }[start];
      path.forEach(pressArrow);
      expect(document.activeElement).toHaveTextContent(start);

      expect([...visited].map(() => pressArrow(direction)).join('')).toBe(
        visited
      );
    }
  );

  it('continues from the tile reached with Tab', async () => {
    const user = userEvent.setup();
    renderGrid(twoPages);
    focusFirstTile();

    // The grid reads the focused tile in a timeout after each Tab.
    for (const id of 'bef') {
      await user.tab();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(document.activeElement).toHaveTextContent(id);
    }

    expect(pressArrow('Right')).toBe('c');
  });
});

describe('Fixed board row scanning', () => {
  const HIGHLIGHT = 'scanner__focused';
  const board = {
    rows: 3,
    order: [
      ['a', null],
      [null, null],
      [null, 'b']
    ],
    items: 'ab',
    rowScanning: true
  };

  // The scanner scrolls to the highlighted element; jsdom implements neither.
  const { scrollTo } = window;
  beforeAll(() => {
    window.scrollTo = () => {};
    Element.prototype.scrollIntoView = () => {};
  });
  afterAll(() => {
    window.scrollTo = scrollTo;
    delete Element.prototype.scrollIntoView;
  });

  it('marks only the rows that have tiles', () => {
    renderGrid({
      ...board,
      order: [
        [null, null],
        [null, null],
        ['a', 'b']
      ]
    });

    const isScanned = (row) => row.classList.contains('BoardScanRow');
    expect(placement()).toEqual([['..', '..', 'ab']]);
    expect([...gridElement().firstChild.children].map(isScanned)).toEqual([
      false,
      false,
      true
    ]);
    expect(gridElement()).toMatchSnapshot();
  });

  it('highlights rows across pages, then the tiles of the selected row', async () => {
    const user = userEvent.setup();
    renderGrid({
      items: 'abcdefg',
      rowScanning: true,
      scanner: { active: true }
    });
    const advance = () => user.click(document.body);
    const highlighted = () =>
      [...document.getElementsByClassName(HIGHLIGHT)].map(
        (element) => element.textContent
      );

    const visited = [highlighted()];
    for (let i = 0; i < 4; i++) {
      await advance();
      visited.push(highlighted());
    }
    expect(visited).toEqual([['ab'], ['cd'], ['ef'], ['g'], ['ab']]);

    await user.pointer({ keys: '[MouseRight]', target: document.body });
    expect(highlighted()).toEqual(['a']);
    await advance();
    expect(highlighted()).toEqual(['b']);
  });
});

describe('Fixed board drag and drop', () => {
  const originals = ['elementFromPoint', 'elementsFromPoint'].map((name) => [
    name,
    document[name]
  ]);
  let elementUnderFinger;

  beforeEach(() => {
    document.elementFromPoint = () => elementUnderFinger;
    document.elementsFromPoint = () => [elementUnderFinger];
  });
  afterEach(() => {
    originals.forEach(([name, value]) => {
      document[name] = value;
    });
  });

  // Leaves the finger on the target, so that a test can check the highlight.
  function dragOver(id, cellId) {
    const source = screen.getByRole('button', { name: id });
    elementUnderFinger = document.getElementById(cellId);
    const touch = (x) => {
      const touches = [{ clientX: x, clientY: 0, target: source }];
      return { touches, targetTouches: touches };
    };
    fireEvent.touchStart(source, touch(0));
    // The first move starts the drag and the second one enters the cell.
    fireEvent.touchMove(source, touch(10));
    fireEvent.touchMove(source, touch(20));
    return () => fireEvent.touchEnd(source);
  }

  const activeCells = () =>
    mapCells((cell) => /isActive/.test(cell.className) && cell.id)
      .flat(2)
      .filter(Boolean);

  it.each([
    ['another tile', 'a', '1-1', { page: 0, row: 1, column: 1 }],
    ['an empty cell of page 2', 'a', '0-3', { page: 1, row: 1, column: 0 }],
    [
      'a tile of page 1, from page 2',
      'e',
      '1-0',
      { page: 0, row: 0, column: 1 }
    ]
  ])(
    'reports a drop on %s, with the row counted within its page',
    (_, id, cellId, position) => {
      const onItemDrop = rs.fn();
      renderGrid({ items: 'abcde', dragAndDropEnabled: true, onItemDrop });

      const drop = dragOver(id, cellId);
      expect(activeCells()).toEqual([cellId]);
      const dragged = screen.getByRole('button', { name: id }).parentElement;
      expect(dragged).toHaveStyle({ opacity: 0.4 });
      drop();

      expect(activeCells()).toEqual([]);
      expect(onItemDrop.mock.calls).toEqual([
        [expect.objectContaining({ id }), position]
      ]);
    }
  );

  it('ignores drags while drag and drop is off', () => {
    const onItemDrop = rs.fn();
    renderGrid({ items: 'abcde', onItemDrop });

    const drop = dragOver('a', '1-1');
    expect(activeCells()).toEqual([]);
    drop();

    expect(onItemDrop).not.toHaveBeenCalled();
  });
});
