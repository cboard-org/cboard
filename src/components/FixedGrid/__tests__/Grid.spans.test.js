import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DndProvider } from 'react-dnd';
import { TouchBackend } from 'react-dnd-touch-backend';
import { Scannable, Scanner } from 'react-scannable';

import Grid from '..';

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
