/**
 * The console's layout conditions: every `@media` and `@container` rule in
 * the app controls, the operator renderer and Studio is one of these.
 *
 * StyleX needs the condition text written out where it is used — constants
 * cannot head a block-form at-rule, and constant at-rules lose StyleX's
 * ordering by width — so styles spell the condition literally and a test
 * holds every spelling to this list. Viewport rules hold the device
 * contract; `Host`, pane, cell, matrix, aside and month rules answer to the
 * width a block is given.
 */
export const consoleBreakpoints = {
  // Below this width an action beside a title leaves too little room for text.
  narrowPhone: "@media (max-width: 380px)",
  smallPhone: "@media (max-width: 420px)",
  phone: "@media (max-width: 640px)",
  compact: "@media (max-width: 720px)",
  tablet: "@media (max-width: 900px)",
  abovePhone: "@media (min-width: 641px)",
  // Compact the composer even on a narrow phone turned sideways.
  short: "@media (max-height: 520px)",
  // The two-column layout fits, but tall headers crowd out the editor.
  shortLandscape: "@media (min-width: 641px) and (max-height: 520px)",
  tabletOnly: "@media (min-width: 641px) and (max-width: 900px)",
  desktop: "@media (min-width: 901px)",
  wide: "@media (min-width: 1200px)",
  coarsePointer: "@media (pointer: coarse)",
  reducedMotion: "@media (prefers-reduced-motion: reduce)",
  phoneHost: "@container operator (max-width: 640px)",
  compactHost: "@container operator (max-width: 720px)",
  tabletHost: "@container operator (max-width: 900px)",
  narrowPane: "@container (max-width: 720px)",
  // Available height in a size container, measured in 44px touch targets.
  singleTouchRow: "@container (height < 88px)",
  twoTouchRows: "@container (88px <= height < 132px)",
  narrowCell: "@container operator-cell (max-width: 420px)",
  matrixPair:
    "@container operator-matrix (min-width: 481px) and (max-width: 900px)",
  matrixSingle: "@container operator-matrix (max-width: 480px)",
  inAside: "@container operator-aside (min-width: 0px)",
  narrowMonth: "@container month (max-width: 640px)",
} as const;
