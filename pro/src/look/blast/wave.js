// When the charges are seen and heard: at the very tick at which each fires in the run. The player placed them and gave them their delays, and the
// picture has to show that plan: no charge earlier or later, and no fire where none was placed. Pure data, no three.js: the film asks it too.

/** event of a charge -> tick at which it is seen */
export const shownAt = (events) => new Map(events.filter((e) => e.type === 'blast').map((e) => [e, e.tick]));
