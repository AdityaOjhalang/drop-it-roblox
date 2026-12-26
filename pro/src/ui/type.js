// The lettering on canvases. The table itself is in index.html (:root): one change there changes the sheets and these.
/** a canvas font in a style of the table: lettering('label') as it stands, lettering('button', 30) in another size */
export function lettering(style, px) {
  const set = getComputedStyle(document.documentElement).getPropertyValue(`--t-${style}`).trim().match(/^(\d+) ([\d.]+)px\/[\d.]+ (.+)$/);
  return set ? `${set[1]} ${px ?? set[2]}px ${set[3]}` : `700 ${px ?? 16}px sans-serif`; // a page without the table (look.html)
}
/** A canvas painted before the letters are there keeps the wrong face for ever: the game waits for this before it starts. */
export const letteringReady = () => Promise.allSettled([...document.fonts].map((face) => face.load()));
