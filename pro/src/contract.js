// The interface between the building simulation (src/sim) and the page (look, interface, sound).
// Import everything from src/sim/index.js. This file only holds constants and types: no code that runs.
// Metres, tonnes, seconds. y is up, ground y = 0, building centre x = z = 0. The car park is on the +z side.

export const TICK_HZ = 60; // poses per second of game time
export const POSE_STRIDE = 7; // x, y, z, qx, qy, qz, qw
export const DELAY_STEP = 0.1; // seconds
export const MAX_DELAY = 6; // seconds
export const SIM_VERSION = 5; // raise it whenever the same plan gives a new result

/**
 * A part of the building the player can name, look at, prepare or charge.
 * @typedef {object} Member
 * @property {string} id            'B2-0' column on axes B and 2, ground floor. 'K1-0', 'K2-0' core walls. 'WA-0' gable wall,
 *                                  'P1-0' partition, 'S-0' stair and lift
 * @property {'column'|'core'|'wall'|'partition'|'stair'|'ramp'} kind   ramp: a quarter of a turn of the spiral ('R1-0' to 'R4-9'), with axis and quarter
 * @property {string} name          'B2, ground floor'
 * @property {string} short         'B2', 'Wall B back', 'Core front wall': the same without the floor, for labels
 * @property {number} storey        0 = ground floor
 * @property {number} body          index in building.bodies (a stair belongs to the body of a core wall)
 * @property {number} strength      tonnes it can carry when untouched
 * @property {('remove'|'weaken')[]} prep   what the preparation can do with it
 * @property {number} charges       how many charges it needs when untouched (0: takes none). A core wall needs 2, or 1 once weakened
 * @property {[number,number,number]} pos   centre: for labels and for clicking
 * @property {number} [house]       in a street: index in building.houses. Bodies and rooms have it too
 *
 * Only where a wall is held (building.front): a tie or a prop. It is no member, but a plan names it in prep the same way.
 * @typedef {object} Fitting
 * @property {string} id            'T-B4' tie on strip B at the top of storey 4 of the wall, 'P-B' prop on strip B
 * @property {'tie'|'prop'} kind
 * @property {'untie'|'prop'} action   what the preparation does with it: cut the tie, put the prop in
 * @property {number} strip         index in building.front.strips and grid.x
 * @property {number} storey
 * @property {string} name
 * @property {[number,number,number]} pos
 */

/**
 * A rigid piece. Its index is its number everywhere (poses, events).
 * @typedef {object} Body
 * @property {string} id
 * @property {'column'|'slab'|'core'|'wall'|'partition'|'front'|'ramp'} kind   front: a piece of the wall that is held, with strip and storey. They stand at the end of the list
 * @property {string|null} member   member id. Slabs have none: they are always there
 * @property {number} storey        a slab belongs to the storey it is the CEILING of
 * @property {[number,number,number]} pos     centre at the start (all pieces start unrotated)
 * @property {[number,number,number]} size
 * @property {{pos:[number,number,number], size:[number,number,number]}[]} parts   the solid boxes inside, relative to pos.
 *                                  A slab is one plate that includes the height of its beams. A core wall is a U of three walls.
 *                                  In a round building a part can have hull: the corner points of a convex shape, relative to pos. Then size is only its outline
 * @property {number} mass
 * @property {number} [floors]      slabs: real floors in this piece, normally 1
 * @property {'concrete'|'brick'} material
 * @property {boolean} rebar        broken faces show steel bars
 * @property {string[]} rooms       room ids this piece belongs to (a slab: the room under it)
 * @property {{side:'x-'|'x+'|'z-'|'z+', material:'glass'|'brick'}[]} facade   outer skin that hangs under this slab's edge
 *                                  and falls with it. Only for the look: it has no body
 * @property {{side:'x-'|'x+'|'z-'|'z+'}[]} beams   beams (part of the slab piece) for the look
 */

/** @typedef {{id:string, name:string, storey:number, x0:number, x1:number, z0:number, z1:number, y0:number, y1:number}} Room */
/** @typedef {{id:string, name:string, x0:number, x1:number, z0:number, z1:number, height:number}} Neighbour */

/**
 * @typedef {object} Building
 * @property {string} id
 * @property {string} name
 * @property {{x:number[], z:number[], letters:string[], numbers:string[], storeys:number, height:number,
 *   levels:number[], names:string[], floors:number}} grid   axes. storeys: storeys of the model. levels[s]: floor height of storey s, names[s]: 'ground floor'.
 *   In a high building one model storey can hold several real floors (then a slab piece has floors > 1: draw the plates in between,
 *   height metres apart, until the piece is hit). floors: real floors. height: of one real floor
 * @property {Member[]} members
 * @property {Body[]} bodies
 * @property {Room[]} rooms
 * @property {Neighbour[]} neighbours
 * @property {Object<string,{two:number, three:number, block:number, pile:number, shock:number}>} goals   zone % for 2 and 3 stars, height
 *                                  left (share) allowed for 2 and 3 stars, highest shock for 3 stars
 * @property {object} prices        per action and kind
 * @property {Building[]} [houses]  a street: each house alone, with number (its place in the row), members0 and bodies0 (where its own begin in the
 *                                  lists of the street). The ids are the same in both. Houses only meet when one falls on the next
 * @property {object} [front]       the wall that must stay, as in the building table (strips, ties, props, z, height). Then there are also
 *                                  inner (the building without that wall) and fittings (Map id -> Fitting)
 * @property {object} [ring]        a round building: axes, radii (inner and outer ring of columns), inside (radius of the hole), radius, nodes. Its grid.x and
 *                                  grid.z are only the outline
 * @property {object} [spiral]      the ramp that carries as well: r0, r1, thick, share. One turn per storey, four quarters per turn. A turn carries while its quarters are whole
 * @property {object} [vault]       {name, x0, x1, z0, z1, goals}: under this ground lies something that must not be buried
 * @property {{footprint:Zone, carpark:Zone}} zones   where the rubble should end, per goal
 * @typedef {{x0:number,x1:number,z0:number,z1:number,round?:number}} Zone   round: a circle with this radius around the middle instead
 */

/**
 * @typedef {object} Plan
 * @property {string} [building]                      default 'harbour-house'
 * @property {'footprint'|'carpark'} [goal]           default 'footprint'
 * @property {{id:string, action:'remove'|'weaken'|'untie'|'prop'}[]} prep
 * @property {{id:string, type:'cut'|'push', delay:number}[]} charges   delay 0 to 6 s in steps of 0.1.
 *                                  A core wall that needs 2 charges gets two entries with its id
 */

/**
 * @typedef {object} Check                            result of checkPlan(plan)
 * @property {boolean} ok                             false: the plan has errors and createRun would throw
 * @property {string[]} errors                        readable
 * @property {number} price
 * @property {'safe'|'careful'|'danger'|'falls'} warning   the state after the preparation, before anything is fired
 * @property {string} warningText
 * @property {Object<string,number>} use              member id -> 0..1 and more, after the preparation
 * @property {string[]} tight                         the most loaded members, highest first, all above 70 %
 */

/**
 * Sorted by tick.
 * @typedef {object} SimEvent
 * @property {number} tick
 * @property {'blast'|'creak'|'crack'|'fail'|'tear'|'burst'|'release'|'impact'|'knock'|'settled'} type
 *   blast: a charge fired. creak: a member went over 70 %. crack: over 100 %, it will fail soon. fail: a member gave way under load.
 *   tear: a floor tore off its column. burst: a storey lost its supports all at once, its ends are thrown out. release: the part above `storey` started to move (slow motion belongs here).
 *   impact: a piece hit something hard. knock: the first touch of one house on another, body: the piece that was hit. settled: once, at the end
 * @property {number} x
 * @property {number} y
 * @property {number} z
 * @property {number} strength                        0..1
 * @property {number} body                            -1 if none
 * @property {string|null} member
 * @property {number} storey
 */

/**
 * What changes on a piece during the run, for the look. Sorted by tick.
 * @typedef {object} Change
 * @property {number} tick
 * @property {number} body
 * @property {{pos:[number,number,number], size:[number,number,number]}[]|null} parts   new solid boxes: the member is smashed and only
 *                                  this lump is left. null: the shape stays
 * @property {string[]} brokenFaces  'x-','x+','y-','y+','z-','z+': faces that are now rough (with bars if body.rebar)
 */

/**
 * @typedef {object} Cause
 * @property {number} tick
 * @property {string} text          one or two short sentences in game words
 * @property {string[]} members     ids to light up
 *
 * @typedef {object} Result
 * @property {'stands'|'partly'|'folded'|'dropped'|'laid'|'turned'|'tall'} how
 *   stands: nothing big came down. partly: a good part still stands. folded: fell inwards. dropped: straight down in one go.
 *   laid: a good part of the weight lies outside the old outline on one side. turned: it twisted or leaned around something that still stood
 *   tall: no support is left where it began, but the block above stayed in one piece
 * @property {'x-'|'x+'|'z-'|'z+'|'middle'|'all'|null} first   where the first supports gave way: name this as the reason, never `side`
 * @property {string} title         'It folded inwards.'
 * @property {'x-'|'x+'|'z-'|'z+'|null} side   the side it leaned to, if any
 * @property {number} inZonePct     share of the weight that ended in the zone of the goal (pieces that still stand up do not count)
 * @property {number} fallenPct     share of the weight that came down
 * @property {number} heightLeftPct height of what is left, pile or ruin, in percent of the old height
 * @property {{id:string, name:string, hit:number, first:{body:number, member:string|null, tick:number, text:string}|null}[]} neighbours
 *                                  hit 0..1. first: the piece that came first, when, and the sentence that is also in causes. null: not hit
 * @property {number} shock         0..100: hardest knock on the ground
 * @property {string[]} standing    members that still stand at the end
 * @property {boolean} early        it fell before the first charge, because of the preparation
 * @property {number} price
 * @property {number} stars         0..3
 * @property {string} advice       what is missing for the next star, or ''
 * @property {Cause[]} causes       in order of time: the chain that explains the fall
 * @property {string} [summary]     streets and the theatre: one sentence that says what decided it
 * @property {{id:string, name:string, down:boolean, left:number, move:number, start:number|null, land:number|null, storey:number|null,
 *   cause:'charges'|'preparation'|number|null, hit:number|null, by:number|null, used:number, charges:number, why:string|null}[]} [houses]
 *                                  streets only, house by house, seconds from the plunger. cause, by: a number is the house that pushed. used: share of
 *                                  its strength the ground floor carried after the preparation. move: metres to the right (left: below 0)
 * @property {{kept:boolean, stands:boolean, why:'weak'|'early'|'tie'|'suck'|'rubble'|'lean'|'swing'|'struck'|'hangs'|'stands'|'neighbour'|null,
 *   strip:string|null, tie:string|null, struck:number, most:number[], rowsLeft:number[], part:string|null}} [front]
 *                                  only where a wall is held. kept: it stands and is whole. why: what decided it, null when won. strip: the first that fell.
 *                                  struck: what rubble did to it, 1 = it cracks. most: how hard each strip worked, over 1 for long = it tips. rowsLeft: 1 = the back row
 * @property {{why:'early'|'nothing'|'hangs'|'few'|'chain'|'high'|'late'|'outer'|'once'|'neighbour'|'wrong'|'vault'|'wide'|null, whole:number[], chains:number[][],
 *   byHand:number[], byCharge:number[], onVault:number, columns:number, rest:number, end:number}} [spiral]
 *                                  only with a spiral. why: what decided it, null when won. whole: turns that are whole at the end. chains: [from, to] of those
 *                                  in a row. onVault: share of the floors that lies on the vault. rest: seconds until all is quiet
 * @property {{house:number, why:'few'|'high'|'straight'|'firm'|'weak'|'away'|'alone', by:number|null}|null} [stop]   the house that ended the row
 */

/**
 * @typedef {object} Run
 * @property {(maxMs:number)=>void} advance   compute ahead for about maxMs, or until done
 * @property {boolean} done
 * @property {number} progress                0..1, for the countdown
 * @property {number} ticks                   last tick with poses
 * @property {number} fireTick                the tick where delay 0 is. Before it the prepared building stands
 * @property {(tick:number)=>Float32Array} pose   all bodies, POSE_STRIDE each. A view: do not write to it
 * @property {(tick:number)=>Float32Array} use    load of every member (same order as building.members), 0..1 and more. -1: it is gone
 * @property {SimEvent[]} events
 * @property {Change[]} changes
 * @property {Result|null} result             null until done
 * @property {string} hash                    same plan, same hash
 * @property {()=>void} dispose               frees the physics memory. Everything else stays valid
 */

/**
 * src/sim/index.js exports:
 *   loadSim(): Promise<void>                 loads the physics once. Only createRun needs it
 *   getBuilding(id?): Building               default 'harbour-house'. addBuilding(table) adds one from plain data, see src/sim/buildings/
 *   liveUse(plan?): {use, moved, loose}      load of every member after the preparation. moved: id -> change against the untouched
 *                                            building. loose: storeys where something would come down
 *   previewPrep(plan, {id, action}): {use, moved, warning, warningText}   what would happen if this were done as well
 *   checkPlan(plan): Check
 *   frontView(building, plan): {stand, pull, alone}   the wall that is held, before firing, per strip, 1 = it tips. stand: now. pull: when the house goes (the ties that are left pull, then the wall is alone). alone: the second half of that
 *   spiralView(building, plan): {storey, use, by, chain}[]   before firing, per turn from the ground up. use: load of its busiest column (hand cuts are done).
 *                                            by: 'hand'|'charge'|null, how this plan cuts it. chain: [from, to] if it stays whole together with a turn next to it, else null
 *   prices: those of Harbour House. Better: getBuilding(id).prices
 *   createRun(plan): Run
 *   examples: {allAtOnce, middleFirst, foldWell, carpark}   ready plans. The first two have the same charges, only other delays
 */
