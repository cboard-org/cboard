import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DndProvider } from 'react-dnd';
import { TouchBackend } from 'react-dnd-touch-backend';
import { Scannable, Scanner } from 'react-scannable';

import Grid from '..';
import { canDropTile } from '../editing';

const renderItem = ({ id }) => (
  <Scannable>
    <button className="Tile">
      <div className="Symbol">{id}</div>
    </button>
  </Scannable>
);

// 'a' is a 1x1 tile and 'X2x4' a tile with 2 rows and 4 columns.
const toItem = (text) => {
  const [, id, rowSpan, colSpan] = text.match(/^(\w)(?:(\d+)x(\d+))?$/);
  return rowSpan
    ? { id, rowSpan: Number(rowSpan), colSpan: Number(colSpan) }
    : { id };
};

// `order` has one string per row, with a dot for null.
const makeGrid = ({
  items,
  order,
  rows = order.length,
  columns = order[0].length,
  scanner,
  ...props
}) => (
  <DndProvider backend={TouchBackend}>
    <Scanner strategy="manual" {...scanner}>
      <Grid
        rows={rows}
        columns={columns}
        renderItem={renderItem}
        items={Array.isArray(items) ? items : items.split(' ').map(toItem)}
        order={order?.map((row) =>
          [...row].map((id) => (id === '.' ? null : id))
        )}
        {...props}
      />
    </Scanner>
  </DndProvider>
);

const tile = (id) => screen.getByRole('button', { name: id });
const cellOf = (id) => tile(id).parentElement.parentElement;

// The cells of each page, by row, as `id:tile`.
const cells = () => {
  const root = cellOf('a').parentElement.parentElement.parentElement;
  return [...root.children].map((page) =>
    [...page.children].map((row) =>
      [...row.children]
        .map((cell) => `${cell.id}:${cell.textContent}`)
        .join(' ')
    )
  );
};

describe('Fixed board with big tiles', () => {
  it('draws a 2x4 tile once, in row 2, and no element for the cells it covers', () => {
    render(
      makeGrid({
        items: 'a X2x4 b',
        order: ['a.....', '.X....', '......', '.....b']
      })
    );

    expect(cells()).toEqual([
      [
        '0-0:a 1-0: 2-0: 3-0: 4-0: 5-0:',
        '0-1: 1-1:X 5-1:',
        '0-2: 5-2:',
        '0-3: 1-3: 2-3: 3-3: 4-3: 5-3:b'
      ]
    ]);
    const { left, width, height } = cellOf('X').style;
    const percentages = [left, width, height].map((value) =>
      Number(value.match(/[\d.]+(?=%)/))
    );
    expect(percentages).toEqual([
      expect.closeTo(100 / 6),
      expect.closeTo(400 / 6),
      200
    ]);
  });

  // Without these classes, the rows below a tall tile would take its clicks.
  it.each([false, true])(
    'positions every row and cell with row scanning %s',
    (rowScanning) => {
      render(makeGrid({ items: 'a X2x2', order: ['aX.', '...'], rowScanning }));

      const page = cellOf('a').parentElement.parentElement;
      [...page.children].forEach((row) => {
        expect(row.className).toMatch(/SpanLayout-module__row/);
        [...row.children].forEach((cell) =>
          expect(cell.className).toMatch(/SpanLayout-module__cell/)
        );
      });
    }
  );

  it('moves tiles that do not fit to the next page, drawn as 1x1', () => {
    render(makeGrid({ items: 'a X2x2 b c Y2x2', order: ['aX.', '...'] }));

    expect(cells()).toEqual([
      ['0-0:a 1-0:X', '0-1:b'],
      ['0-2:c 1-2:Y 2-2:', '0-3: 1-3: 2-3:']
    ]);
    expect(cellOf('Y').style.height).toBe(cellOf('c').style.height);
  });

  it('draws a board with invalid spans like one without them', () => {
    const board = { items: 'a b c d e', order: ['.b', 'a.'] };
    const { container, unmount } = render(makeGrid(board));
    const { innerHTML } = container;
    unmount();

    const spans = [0, -2, 1.5, '2', null];
    const items = [...'abcde'].map((id, i) => ({
      id,
      rowSpan: spans[i],
      colSpan: spans[i]
    }));
    render(makeGrid({ ...board, items }), { container });

    expect(container.innerHTML).toBe(innerHTML);
  });

  it('keeps the elements of the tiles that stay when one of them grows', () => {
    const order = ['aX.', '...', 'b.c'];
    const { rerender } = render(makeGrid({ items: 'a X b c', order }));
    const before = ['a', 'X', 'b', 'c'].map(tile);

    rerender(makeGrid({ items: 'a X2x2 b c', order }));

    expect(cells()[0][0]).toBe('0-0:a 1-0:X');
    expect(['a', 'X', 'b', 'c'].map(tile)).toEqual(before);
    before.forEach((element) => expect(element).toBeInTheDocument());
  });

  it.each([
    ['one page', { items: 'a X2x2 b', order: ['aX.', '...'] }, [false, 2]],
    ['two pages', { items: 'a X2x2 b c', order: ['aX.', '...'] }, [true, 4]],
    [
      'a board without a saved order',
      { items: 'a X1x2', rows: 2, columns: 2 },
      [false, 2]
    ]
  ])('reports %s to the big scroll buttons', (_, board, args) => {
    const setIsScroll = rs.fn();
    render(makeGrid({ ...board, setIsScroll, isBigScrollBtns: true }));

    expect(setIsScroll.mock.calls).toEqual([args]);
  });

  // BoardGrid passes a new empty order on each render when there is no grid,
  // and setIsScroll renders it again.
  it('does not report again when only the order changes', () => {
    const setIsScroll = rs.fn();
    const board = {
      items: [toItem('X1x2')],
      rows: 1,
      columns: 2,
      setIsScroll,
      isBigScrollBtns: true
    };
    const { rerender } = render(makeGrid({ ...board, order: [] }));
    rerender(makeGrid({ ...board, order: [] }));

    expect(setIsScroll).toHaveBeenCalledTimes(1);
  });
});

describe('Arrow keys around big tiles', () => {
  const pressArrow = (direction) => {
    fireEvent.keyDown(document.activeElement, { code: `Arrow${direction}` });
    return document.activeElement.textContent;
  };

  // Starts with the focus on the tile, as after a click on it.
  const walk = (start, directions) => {
    tile(start).focus();
    return directions.split(' ').map(pressArrow).join('');
  };

  // Page 2 is `mn..`.
  const twoPages = {
    items: 'a b c d e X2x2 f g h i j k l m n',
    order: ['abcd', 'eX.f', 'g..h', 'ijkl']
  };

  it.each([
    ['e', 'Right Right Right', 'Xfe'],
    ['f', 'Left Left Left', 'Xef'],
    ['b', 'Down Down Down Down', 'Xjnb'],
    ['b', 'Up Up Up Up', 'njXb'],
    // The lower row and the right column of the big tile.
    ['g', 'Right Right Right', 'Xhg'],
    ['h', 'Left Left Left', 'Xgh'],
    ['c', 'Down Down Down', 'Xkc'],
    ['c', 'Up Up Up', 'kXc'],
    // Turning inside the big tile.
    ['g', 'Right Up', 'Xb'],
    ['g', 'Right Down', 'Xj'],
    ['c', 'Down Left', 'Xe'],
    ['k', 'Up Right', 'Xh'],
    // Focus that arrives without an arrow starts at the top-left cell.
    ['X', 'Right', 'f'],
    ['X', 'Left', 'e'],
    ['X', 'Up', 'b'],
    ['X', 'Down', 'j']
  ])('from %s, %s visits %s', (start, directions, visited) => {
    render(makeGrid(twoPages));

    expect(walk(start, directions)).toBe(visited);
  });

  it.each([
    ['at the edge', ['aX.', 'b..'], 'a X2x2 b', 'b', 'Right Right', 'Xb'],
    ['at the edge', ['aX.', 'b..'], 'a X2x2 b', 'b', 'Left Left', 'Xb'],
    ['next to a gap', ['a.X.', '....'], 'a X2x2', 'a', 'Right Right', 'Xa'],
    ['that fills a row', ['X..', 'a..'], 'a X1x3', 'X', 'Left Right', 'XX'],
    [
      'that fills the board',
      ['X..', '...'],
      'X2x3',
      'X',
      'Left Right Up Down',
      'XXXX'
    ]
  ])(
    'wraps around with a tile %s: %j',
    (_, order, items, start, directions, visited) => {
      render(makeGrid({ order, items }));

      expect(walk(start, directions)).toBe(visited);
    }
  );

  it('goes back to the top-left cell after Tab', async () => {
    const user = userEvent.setup();
    render(makeGrid(twoPages));
    expect(walk('g', 'Right')).toBe('X');

    await user.tab();
    await user.tab({ shift: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.activeElement).toHaveTextContent('X');

    expect(pressArrow('Right')).toBe('f');
  });

  it('recovers from the position of a larger board', () => {
    const { unmount } = render(makeGrid(twoPages));
    expect(walk('i', 'Down')).toBe('m');
    unmount();
    render(makeGrid({ items: 'a X2x1', order: ['aX', '..'] }));

    // The first arrow only moves focus from the page to the first tile.
    expect(pressArrow('Right')).toBe('a');
    expect(pressArrow('Right')).toBe('X');
  });

  it('visits tiles in reading order with Tab', () => {
    render(makeGrid(twoPages));

    const ids = screen.getAllByRole('button').map((b) => b.textContent);
    expect(ids.join('')).toBe('abcdeXfghijklmn');
  });
});

describe('Row scanning with big tiles', () => {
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

  it('stops at the top row of a big tile, then once at the tile', async () => {
    const user = userEvent.setup();
    render(
      makeGrid({
        items: 'a b c X2x2 d e f Y2x3 g',
        order: ['abc', 'X.d', '..e', 'Y..', '...'],
        rowScanning: true,
        scanner: { active: true }
      })
    );
    const highlighted = () =>
      [...document.getElementsByClassName('scanner__focused')]
        .map((element) => element.textContent)
        .join();
    const visit = async (count) => {
      const visited = [highlighted()];
      while (visited.length < count) {
        await user.click(document.body);
        visited.push(highlighted());
      }
      return visited;
    };

    // Row 5 only has the lower part of Y. Page 2 is `fg`.
    expect(await visit(7)).toEqual(['abc', 'Xd', 'e', 'Y', 'fg', 'abc', 'Xd']);

    await user.pointer({ keys: '[MouseRight]', target: document.body });
    expect(await visit(3)).toEqual(['X', 'd', 'X']);
  });
});

describe('Dragging on a board with big tiles', () => {
  const onePage = { items: 'a b X2x2', order: ['a.b', 'XX.', 'XX.'] };
  // Page 2 is `fg.`.
  const twoPages = {
    items: 'a b c d e X2x2 f g',
    order: ['adb', 'XXe', 'XXc']
  };

  // jsdom has no layout. Here cells are 100 x 100 and pages have 6 of padding.
  const PAGE_SIZE = 312;
  const { elementFromPoint, elementsFromPoint } = document;
  const { getBoundingClientRect } = Element.prototype;
  let scrollTop;
  const pages = () => [
    ...cellOf('a').parentElement.parentElement.parentElement.children
  ];
  const cellCorner = (row, column, page = 0) => ({
    x: 6 + column * 100,
    y: page * PAGE_SIZE + 6 + row * 100 - scrollTop
  });

  beforeEach(() => {
    scrollTop = 0;
    // Measures pages and the elements that are dragged.
    Element.prototype.getBoundingClientRect = function () {
      const page = pages().indexOf(this);
      if (page !== -1) {
        const top = page * PAGE_SIZE - scrollTop;
        return { left: 0, top, width: PAGE_SIZE, height: PAGE_SIZE };
      }
      const [column, row] = this.parentElement.id.split('-').map(Number);
      const { x, y } = cellCorner(row % 3, column, Math.floor(row / 3));
      return { left: x + 6, top: y + 6 };
    };
    document.elementsFromPoint = (x, y) => {
      const page = Math.floor((y + scrollTop) / PAGE_SIZE);
      const top = page * PAGE_SIZE - scrollTop;
      const row = page * 3 + Math.floor((y - top - 6) / 100);
      const cell = document.getElementById(
        `${Math.floor((x - 6) / 100)}-${row}`
      );
      return [cell, pages()[page], document.body].filter(Boolean);
    };
    document.elementFromPoint = (x, y) => document.elementsFromPoint(x, y)[0];
  });
  afterEach(async () => {
    Element.prototype.getBoundingClientRect = getBoundingClientRect;
    Object.assign(document, { elementFromPoint, elementsFromPoint });
    // Clicks are ignored until the next task after a drop.
    await new Promise((resolve) => setTimeout(resolve));
  });

  function makeBoard({ items, order }, onItemDrop) {
    const board = {
      tiles: items.split(' ').map(toItem),
      grid: {
        rows: 3,
        columns: 3,
        order: order.map((row) =>
          [...row].map((id) => (id === '.' ? null : id))
        )
      }
    };
    return makeGrid({
      items,
      order,
      dragAndDropEnabled: true,
      onItemDrop,
      canDropItem: ({ id }, target) => canDropTile(board, id, target)
    });
  }

  function renderBoard(board) {
    const onItemDrop = rs.fn();
    render(makeBoard(board, onItemDrop));
    return onItemDrop;
  }

  // Cells are [row, column, page].
  const moveFinger = (type, id, cell, moved = 0) => {
    const { x, y } = cellCorner(...cell);
    const source = tile(id);
    const touches = [
      { clientX: x + 50 + moved, clientY: y + 50, target: source }
    ];
    fireEvent[type](source, { touches, targetTouches: touches });
  };
  const startDrag = (id, cell) => {
    moveFinger('touchStart', id, cell);
    moveFinger('touchMove', id, cell, 1);
  };

  const highlight = () => {
    const element = screen.queryByTestId('drop-highlight');
    if (!element) return null;
    const { top, left, height, width } = element.style;
    const [row, column, rowSpan, colSpan] = [top, left, height, width].map(
      (value) => Math.round((3 * value.match(/[\d.]+(?=%)/)) / 100)
    );
    const page = pages().findIndex((item) => item.contains(element));
    return { page, row, column, size: `${rowSpan}x${colSpan}` };
  };

  it.each([
    [
      'a big tile by its top-left cell',
      onePage,
      'X',
      [1, 0],
      [1, 1],
      [1, 1, 0]
    ],
    ['a big tile over itself', onePage, 'X', [2, 1], [2, 2], [1, 1, 0]],
    ['a tile onto another one', onePage, 'a', [0, 0], [0, 2], [0, 2, 0]],
    ['a tile to an empty cell', onePage, 'a', [0, 0], [2, 2], [2, 2, 0]],
    ['a tile to page 2', twoPages, 'a', [0, 0], [0, 1, 1], [0, 1, 1]],
    ['a tile from page 2', twoPages, 'g', [0, 1, 1], [0, 0], [0, 0, 0]],
    [
      'a tile to an empty cell of page 2',
      twoPages,
      'a',
      [0, 0],
      [1, 1, 1],
      [1, 1, 1]
    ],
    ['a tile within page 2', twoPages, 'f', [0, 0, 1], [0, 1, 1], [0, 1, 1]]
  ])('moves %s', (_, board, id, from, to, [row, column, page]) => {
    const onItemDrop = renderBoard(board);

    startDrag(id, from);
    moveFinger('touchMove', id, to);
    const size = id === 'X' ? '2x2' : '1x1';
    expect(highlight()).toEqual({ page, row, column, size });
    fireEvent.touchEnd(tile(id));

    expect(highlight()).toBeNull();
    expect(onItemDrop.mock.calls).toEqual([
      [expect.objectContaining({ id }), { page, row, column }]
    ]);
  });

  it.each([
    ['a big tile onto another tile', onePage, 'X', [2, 1], [1, 2]],
    ['a big tile off the board', onePage, 'X', [1, 0], [1, 2]],
    ['a big tile to its own place', onePage, 'X', [2, 1], [2, 1]],
    ['a big tile to page 2', twoPages, 'X', [1, 0], [1, 0, 1]],
    ['a tile onto a big one', onePage, 'a', [0, 0], [2, 1]],
    ['a tile outside the pages', onePage, 'a', [0, 0], [0, 0, 1]]
  ])('refuses %s', (_, board, id, from, to) => {
    const onItemDrop = renderBoard(board);

    startDrag(id, from);
    moveFinger('touchMove', id, to);
    expect(highlight()).toBeNull();
    fireEvent.touchEnd(tile(id));

    expect(onItemDrop).not.toHaveBeenCalled();
  });

  const noBigTiles = { items: 'a b X', order: ['a.b', 'X..', '...'] };
  it.each([
    [
      'its last big tile goes away',
      onePage,
      noBigTiles,
      { page: 0, row: 2, column: 2 }
    ],
    [
      'it gets its first big tile',
      noBigTiles,
      onePage,
      { page: 0, row: 2, column: 2 }
    ]
  ])('still moves tiles after %s', (_, before, after, target) => {
    const onItemDrop = rs.fn();
    const { rerender } = render(makeBoard(before, onItemDrop));
    rerender(makeBoard(after, onItemDrop));

    startDrag('a', [0, 0]);
    moveFinger('touchMove', 'a', [2, 2]);
    fireEvent.touchEnd(tile('a'));

    expect(onItemDrop.mock.calls).toEqual([
      [expect.objectContaining({ id: 'a' }), target]
    ]);
  });

  it('keeps the grabbed cell under the finger when the board scrolls', () => {
    renderBoard(onePage);

    startDrag('X', [2, 1]);
    scrollTop = 150;
    moveFinger('touchMove', 'X', [2, 2]);

    expect(highlight()).toMatchObject({ row: 1, column: 1 });
  });

  it('selects a tile with a click, but not at the end of a drag', () => {
    const onClick = rs.fn();
    renderBoard(onePage);
    tile('X').addEventListener('click', onClick);

    fireEvent.click(tile('X'));
    expect(onClick).toHaveBeenCalledTimes(1);

    startDrag('X', [1, 0]);
    moveFinger('touchMove', 'X', [1, 1]);
    fireEvent.touchEnd(tile('X'));
    fireEvent.click(tile('X'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
