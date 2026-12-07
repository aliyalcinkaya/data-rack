/**
 * Splits a busy layout column into a small grid so a left-to-right graph is
 * not one tall stack of cards.
 *
 * A layered layout is as tall as its busiest column. A column with more than
 * `maxPerColumn` cards becomes up to `maxSubColumns` side-by-side sub-columns,
 * filled row by row in the column's existing top-to-bottom order (that order
 * already minimises crossings). The grid is centred on the column's old
 * centre, and every later column moves right by the width it gained.
 */

export interface LayoutBox {
  id: string;
  /** Top-left corner. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WrapOptions {
  maxPerColumn: number;
  maxSubColumns: number;
  columnGap: number;
  rowGap: number;
  /** A column holding any box this rejects keeps a single stack. */
  canWrap?: (id: string) => boolean;
}

export function wrapBusyColumns(
  boxes: LayoutBox[],
  options: WrapOptions,
): Map<string, { x: number; y: number }> {
  const columns = new Map<number, LayoutBox[]>();
  for (const box of boxes) {
    const key = Math.round(box.x);
    const column = columns.get(key);
    if (column) column.push(box);
    else columns.set(key, [box]);
  }

  const positions = new Map<string, { x: number; y: number }>();
  let shift = 0;
  for (const [columnX, column] of [...columns].sort((a, b) => a[0] - b[0])) {
    column.sort((a, b) => a.y - b.y);
    const subColumns =
      column.length > options.maxPerColumn &&
      column.every((box) => options.canWrap?.(box.id) ?? true)
        ? Math.min(
            options.maxSubColumns,
            Math.ceil(column.length / options.maxPerColumn),
          )
        : 1;
    if (subColumns === 1) {
      for (const box of column) {
        positions.set(box.id, { x: box.x + shift, y: box.y });
      }
      continue;
    }

    const width = Math.max(...column.map((box) => box.width));
    const rows: LayoutBox[][] = [];
    for (let index = 0; index < column.length; index += subColumns) {
      rows.push(column.slice(index, index + subColumns));
    }
    const rowHeights = rows.map((row) =>
      Math.max(...row.map((box) => box.height)),
    );
    const gridHeight =
      rowHeights.reduce((sum, height) => sum + height, 0) +
      options.rowGap * (rows.length - 1);
    const first = column[0]!;
    const last = column[column.length - 1]!;
    const centre = (first.y + last.y + last.height) / 2;

    let y = centre - gridHeight / 2;
    rows.forEach((row, rowIndex) => {
      row.forEach((box, columnIndex) => {
        positions.set(box.id, {
          x: columnX + shift + columnIndex * (width + options.columnGap),
          y,
        });
      });
      y += rowHeights[rowIndex]! + options.rowGap;
    });
    shift += (subColumns - 1) * (width + options.columnGap);
  }
  return positions;
}
