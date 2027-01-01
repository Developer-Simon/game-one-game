// Small drawings for the options that are chosen by text: hair styles, tops and fabrics.
// Keyed by feature id and option id, in a 24 x 24 box, drawn in the text color.

const head = '<circle cx="12" cy="13.500" r="6"/>';
const solid = (d) => `<path class="solid" d="${d}"/>`;
const cap = solid('M6 13a6 6 0 0 1 12 0c-2-1-3-2.500-3.500-3.500-1.500 2-5 3.500-8.500 3.500z');
const dot = (x, y, r) => `<circle class="solid" cx="${x}" cy="${y}" r="${r}"/>`;

export const ICONS = {
  style: {
    short: head + cap,
    curly: head + [[6.5, 11], [7.8, 8.2], [10.4, 6.8], [13.6, 6.8], [16.2, 8.2], [17.5, 11]].map(([x, y]) => dot(x, y, 2.1)).join(''),
    bun: head + cap + dot(12, 4.500, 2.700),
    long: head + cap + solid('M6 12c-1.500 2-1 6-2 9h4c0-3-1.500-6-2-9zM18 12c1.500 2 1 6 2 9h-4c0-3 1.500-6 2-9z'),
    spiky: head + solid('M5.500 12 5 6.500l3.500 2L9.500 3l2.500 4 2.500-4 1 5.500 3.500-2-.500 5.500c-3-3.500-10-3.500-13 0z'),
    ponytail: head + cap + solid('M17 9c3.500-.500 5 2.500 4 6-.500 2-2 3.500-2.500 4 .500-2.500 0-5-1.500-7z'),
    braids: head + cap + [14, 16.8, 19.6].map((y) => dot(5, y, 1.6) + dot(19, y, 1.6)).join(''),
    undercut: head + solid('M6.500 10.500C5.500 5 11 1.500 21 4c-2 1-3 2.500-3 5.500-3.500-2.500-8-2-11.500 1z'),
    mohawk: head + solid('M9.500 11 6 2.500l4 2.500L12 0l2 5 4-2.500L14.500 11c-1.500-1-3.500-1-5 0z'),
    bald: head + '<path d="M9.500 10.500a3.500 3.500 0 0 1 2.500-1.300"/>',
  },
  top: {
    plain: '<path d="M8.500 4 3 7.500l2 4 2-1V20h10v-9.500l2 1 2-4L15.500 4c-.500 1.500-2 2.500-3.500 2.500S9 5.500 8.500 4z"/>',
    jacket: '<path d="M8.500 4 3 7.500 4.500 20H19.500L21 7.500 15.500 4 12 12zM8.500 4 12 5.500 15.500 4M12 12v8"/>',
  },
  cloth: {
    weave: '<path d="M4 8h16M4 12h16M4 16h16M8 4v16M12 4v16M16 4v16"/>',
    knit: '<path d="m4 6 4 4 4-4 4 4 4-4M4 11l4 4 4-4 4 4 4-4M4 16l4 4 4-4 4 4 4-4"/>',
    denim: '<path d="M4 10 10 4M4 16 16 4M5 20 20 5M10 20 20 10M16 20l4-4"/>',
    velvet: '<path d="M4 7c3-3 5 3 8 0s5 3 8 0M4 12c3-3 5 3 8 0s5 3 8 0M4 17c3-3 5 3 8 0s5 3 8 0"/>',
  },
};
