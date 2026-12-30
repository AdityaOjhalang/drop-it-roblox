// The one picture of the result: when the fall was decided, what to look at, and one sentence. It only reads what the simulation and the report say.
const AT = { 'x-': 'on the left', 'x+': 'on the right', 'z+': 'at the front', 'z-': 'at the back' };
const TO = { 'x-': 'to the left', 'x+': 'to the right', 'z+': 'to the front', 'z-': 'to the back' };
const bears = (m) => ['column', 'core', 'wall'].includes(m.kind);

/**
 * @param r      the result as the page keeps it (goal, down, pileOk, summary, causes, neighbourHits)
 * @param fired  the charges as they went off ({ id, delay }); empty: ids of yellow rings without a charge
 * @returns {{ tick: number, text: string, ids: string[], first?: boolean, zone: boolean, hit?: { id: string, body: number } }}
 *          ids: supports to mark (first: they are the ones that fired first); zone: the landing zone belongs in the picture; hit: the piece and the neighbour it struck
 */
export function moment(building, run, r, { fired = [], empty = [], goal }) {
  const res = run.result ?? {}, member = new Map(building.members.map((m) => [m.id, m])), start = run.fireTick ?? 0;
  const delays = fired.map((c) => c.delay), opening = delays.length ? Math.min(...delays) : 0, last = start + (delays.length ? Math.max(...delays) : 0) * 60;
  const release = run.log?.find((e) => e.type === 'release'), causes = r.causes ?? [];
  /** from here on one sees where it goes: the floors have moved by a tenth of the height */
  const moving = () => {
    const slabs = building.bodies.flatMap((b, i) => (b.kind === 'slab' ? [[i * 7, b.pos]] : [])), far = building.grid.levels[building.grid.storeys] * 0.1;
    for (let t = release?.tick ?? start; t < run.ticks; t += 6) { const pose = run.pose(t); if (slabs.reduce((a, [p, q]) => a + Math.min(far * 3, Math.hypot(pose[p] - q[0], pose[p + 1] - q[1], pose[p + 2] - q[2])), 0) / slabs.length > far) return t; }
    return run.ticks;
  };
  const make = (tick, text, ids = [], more) => ({ zone: !!r.down && !more?.hit, tick: Math.max(0, Math.min(run.ticks, Math.round(tick))), text, ids, ...more });

  if (r.early) { const c = causes.find((o) => o.members.length) ?? causes[0]; return make((c?.tick ?? start) + 40, r.summary, c?.members); }
  const hit = r.neighbourHits?.find((n) => n.hit > 0.1);
  const told = !!res.summary && !!hit && r.summary.toLowerCase().includes(hit.name.toLowerCase());
  if (hit && (r.down || told)) return make(hit.tick + 4, told ? r.summary : `${hit.what}.`, [], { hit: { id: hit.id, body: hit.body } });
  const standing = new Set(res.standing ?? []);
  if (!r.down && empty.length) {
    const left = empty.filter((id) => standing.has(id));
    if (left.length) return make(last + 60, left.length > 1 ? `These ${left.length} supports had no charge. They kept holding the house up.` : 'This support had no charge. It kept holding the house up.', left);
  }
  if (res.summary) { // a street, the theatre and the drum tell their own story
    const c = r.goal ? null : causes.find((o) => o.members.length && (o.text.includes(r.summary) || r.summary.includes(o.text))) ?? causes.findLast((o) => o.members.length);
    return make(c ? Math.max(c.tick, start + 40) : moving(), r.summary, c?.members);
  }
  if (!r.down) {
    if (!fired.length) return make(run.ticks, r.summary);
    if (!release) { // the load found another way
      const held = [...new Set(run.log.filter((e) => e.type === 'held').map((e) => building.members[e.member].id))].filter((id) => standing.has(id));
      if (held.length) return make(last + 60, `One charge was not enough for ${held.length > 1 ? `these ${held.length} supports` : 'this support'}.`, held);
      const ids = (causes.findLast((o) => o.members.length)?.members ?? []).filter((id) => !fired.some((c) => c.id === id));
      return make(last + 60, ids.length ? `${ids.length > 1 ? 'These supports' : 'This support'} took over the weight, so nothing fell.` : r.summary, ids);
    }
    const floor = [...standing].map((id) => member.get(id)).filter((m) => m && bears(m)), on = floor.filter((m) => m.storey === release.storey), low = Math.min(...floor.map((m) => m.storey));
    const ids = (on.length ? on : floor.filter((m) => m.storey === low)).map((m) => m.id);
    return make(Math.max(last, release.tick) + 60, ids.length ? `${ids.length > 1 ? `These ${ids.length} supports` : 'This support'} held on, so the rest could not come down.` : r.summary, ids);
  }
  const ids = [...new Set(fired.filter((c) => c.delay <= opening + 0.05).map((c) => c.id))], tick = moving(), first = { first: true };
  if (r.goal) return make(tick, r.summary.includes('nothing pulled it together') ? 'It came down in one go, and it landed where it should.' : r.summary, ids, first);
  if (r.pileOk === false) return make(run.ticks, 'It came down, but the pile is still too high.');
  const zone = building.zones[goal], mid = [(zone.x0 + zone.x1) / 2, (zone.z0 + zone.z1) / 2], k = Math.abs(mid[0]) > Math.abs(mid[1]) ? 0 : 1, want = Math.abs(mid[k]) > 5 ? `${'xz'[k]}${mid[k] > 0 ? '+' : '-'}` : null;
  if (res.how === 'laid' && res.side && res.side === res.first && res.side !== want) return make(tick, `Number 1 was ${AT[res.side]}, so it fell ${TO[res.side]}.${want ? ` The yellow zone is ${AT[want]}.` : ''}`, ids, first);
  if (want && !(res.how === 'laid' && res.side === want)) return make(tick, `The yellow zone is ${AT[want]}, but nothing made the house lean that way.`, ids, first);
  return r.inZonePct === undefined ? make(tick, r.summary, ids, first) : make(run.ticks, `${want ? 'It went the right way, but' : 'It came down, but'} too much of it landed outside the yellow zone.`);
}
