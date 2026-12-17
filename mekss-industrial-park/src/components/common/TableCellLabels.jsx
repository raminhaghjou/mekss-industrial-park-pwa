import { useEffect } from 'react';

/**
 * Copies each table column title onto its body cells as `data-label`, so on phones (see
 * index.css) every row can be shown as a card with labeled fields instead of a wide grid
 * where columns fall off the screen. Works for every HeroUI table in the app without each
 * page having to repeat its column titles.
 */
const labelTables = (root) => {
  for (const table of root.querySelectorAll('table.table__content')) {
    const titles = [...table.querySelectorAll(':scope > thead th')].map((th) => th.textContent.trim());
    if (!titles.length) continue;
    for (const row of table.querySelectorAll(':scope > tbody > tr')) {
      const cells = [...row.children];
      cells.forEach((cell, index) => {
        // A cell spanning the whole row (empty or loading message) gets no label.
        const label = cell.colSpan > 1 ? '' : titles[index] || '';
        if (cell.getAttribute('data-label') !== label) cell.setAttribute('data-label', label);
      });
    }
  }
};

export const TableCellLabels = () => {
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return undefined;
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        labelTables(document.body);
      });
    };
    labelTables(document.body);
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return null;
};

export default TableCellLabels;
