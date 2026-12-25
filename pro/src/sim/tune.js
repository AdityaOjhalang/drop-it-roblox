// Every number of the model that is a matter of taste.
export const LOAD = {
  reach: 2.3, // a gap hands its load to supports at most this many bays away
  weaken: 0.6, // strength left after weakening
  stairHelp: 0.25, // extra strength of the core walls while the stair is in
  crush: 0.35, // seconds until a member at 200 % fails. At 120 % it takes five times as long
  quickest: 0.15, // but never faster than this
  hinge: 4, // the last row left in a storey bends like a hinge and holds this much longer
  fallApart: 1.6, // floors further apart than this (m) no longer hand load to each other
  most: 6, // a landing floor presses at most with this many times its weight
  landing: 0.95, // m/s: a column at 100 % breaks when the floor on it is stopped from this speed. At 50 % it takes twice that
  keep: 0.6, // share of its speed a falling part keeps when it crushes a column
  coreTough: 6, // a core wall that was not weakened stands this much more landing
  together: 0.6, // 'all at once': more than this share of a storey's supports within a quarter second
  shake: 0.12, // strength the columns next door lose by a 'push'
};
export const PHYS = {
  bend: 400, // kNm a floor corner takes before it bends
  bendColumn: 400,
  bendCore: 6000,
  tearAngle: 60, // degrees
  tearColumn: 45,
  tearGap: 0.45, // m
  tilt: 40, // degrees: a column that leans more than this carries nothing
  stiff: 50,
  iterations: 6,
  friction: 0.7,
  lump: 0.25, // share of a smashed column that stays as a lump
  burst: 5, // m/s: how fast the ends are thrown outwards if a whole storey goes at once
  push: 2.2, // m/s, on the floors above a 'push'
};
