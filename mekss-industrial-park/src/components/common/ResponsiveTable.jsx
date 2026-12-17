/**
 * Keeps a table inside its card on small screens. The table itself scrolls sideways through
 * HeroUI's TableScrollContainer (tablets) or turns into labeled cards (phones, see index.css),
 * so this wrapper must not add a second scroll container: nested scrollers make touch
 * scrolling stick on iOS.
 * @param {{ children: import('react').ReactNode, minWidth?: string }} props
 */
// eslint-disable-next-line no-unused-vars
export const ResponsiveTable = ({ children, minWidth }) => (
  <div className="w-full min-w-0">{children}</div>
);

export default ResponsiveTable;
