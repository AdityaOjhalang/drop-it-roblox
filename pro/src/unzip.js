// The physics lies zipped in the page (build.mjs): 4.1 MB as text, 1.5 MB zipped. The browser unpacks it beside the page.
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';

export async function unzip(bytes) {
  if (typeof DecompressionStream !== 'function') return gunzipSync(bytes).slice().buffer; // Safari before 16.4
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
