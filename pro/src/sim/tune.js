// Every number of the model that is a matter of taste.
export const LOAD = {
  reach: 2.3, // a gap hands its load to supports at most this many bays away
  weaken: 0.5, // strength left after weakening
  stairHelp: 0.25, // extra strength of the core walls while the stair is in
  crush: 0.35, // seconds until a member at 200 % fails. At 120 % it takes five times as long
  quickest: 0.15, // but never faster than this
  hinge: 4, // the last row left in a storey bends like a hinge and holds this much longer
  fallApart: 1.6, // floors further apart than this (m) no longer hand load to each other
  most: 6, // a landing floor presses at most with this many times its weight
  landing: 0.8, // m/s: a column at 100 % breaks when the floor on it is stopped from this speed. At 50 % it takes twice that
  keep: 0.6, // share of its speed a falling part keeps when it crushes a column
  least: 0.2, // a landing counts as if every column carried at least this share: also the light ones under the roof break
  rolling: 0.2, // share of a landing that a building feels which rolls over because one side went first
  oneSided: 3, // how one-sided the order must be for that, in building widths added up over all supports
  coreWhole: 0.17, // an untouched core wall that carries less than this (high up) does not break when it lands
  together: 0.6, // 'all at once': more than this share of a storey's supports within a quarter second
  burstFloors: 4, // and that tears the ends off this many floors over the storey that is being crushed
  shakeHigh: 25, // m: a block at least this high that lands flat cracks the houses next door
  shakeFar: 30, // m: how far away
  brittle: 0.08, // m: a partition breaks when the floor over it sinks this much more at one end (or twice this at both)
  brickLean: 0.5, // a carrying brick wall falls apart when it leans more than 60 degrees (cosine)
  brickSkew: 0.85, // or when the floor on it or under it stands 32 degrees out of square (cosine)
  shake: 0.12, // strength the columns next door lose by a 'push'
};
export const PHYS = {
  bend: 400, // kNm a floor corner takes before it bends
  bendColumn: 400,
  bendCore: 6000,
  bars: 0.25, // share of that which is left once it has bent 10 degrees
  barTime: 3, // seconds that bent bars hold a floor
  tearAngle: 60, // degrees
  tearColumn: 45,
  tearHit: 1.5, // m/s: a floor stopped harder than this tears from the floor next to it, if no column holds them together any more
  tearGap: 0.45, // m
  stiff: 50,
  iterations: 6,
  friction: 0.7,
  lump: 0.25, // share of a smashed column that stays as a lump
  burst: 5, // m/s: how fast the ends are thrown outwards if a whole storey goes at once
  pull: 1.8, // m/s at the roof for one support that goes a whole building width away from the ones before it
  push: 2.2, // m/s, on the floors above a 'push'
};
/** The wall that must stay (front.js). What it can take stands in the building table. */
export const FRONT = {
  calm: 20, // it is at rest below this (tonnes x (m/s)^2)
  off: 0.6, // m: a strip whose top stands further out of line than this counts as fallen
  near: 0.15, // a neighbour hit harder than this was hit
  lean: 1.2, slow: 1, hang: 20, // a loose strip whose top is this far (m) out over its foot and slower than this ((m/s)^2) for so many ticks: nothing holds it any more
};
/** Rule "knock": a standing house of a street is hit by pieces of the next one. */
export const KNOCK = {
  least: 20, // kN: weaker touches are not counted
  mean: 0.12, // the force on the house is a running mean over about 8 ticks: a house does not feel a single hard tick
  sway: 0.5, // share of a sideways force that every support feels as extra load
  keep: 0.3, // seconds until a standing house has handed a knock to the ground
  usual: 24, // supports of a storey for which pull and rolling were tuned. A house with fewer: each one counts for more
  gain: 1, // only for measuring how close a result is: 0.8 and 1.25 must give the same
};
