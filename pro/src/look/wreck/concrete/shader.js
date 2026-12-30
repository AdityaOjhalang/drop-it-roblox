// How the pieces of a concrete house move, on the card. Eight texels a piece, written once before the plunger; from them and the tick follows where it
// is: it rides on its body while it cracks, bends and hangs, then it flies free and comes to lie. No state: the same tick gives the same picture.
//   0 middle at rest, tick it comes loose    1 place there, tick it lands    2 speed there, drag (s)    3 turn there    4 axis, whole angle of the flight
//   5 tick it shows, the body it rides on (-1: the ground), tick it is gone, how dusty it is already (-1: never; under that: it shows before its body breaks, and
//     that is at tick -2 - this)
//   6 the point it bends round, by how much  7 axis of the bend (x, z), slide on the ground, swings (1) or just bends (0), plus 2: it cracks where it lands. Loose stones: size x, y, z
export const WIDE = 1024, TEXELS = 8;
export const MOVE = /* glsl */`
attribute float aBody; uniform sampler2D cTab, bodyTex; uniform float cTick; varying vec2 cState; // how dusty, own number
vec4 cT(int id, int k) { int i = id * 8 + k; return texelFetch(cTab, ivec2(i % ${WIDE}, i / ${WIDE}), 0); }
vec3 cTurn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec4 cMul(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
void cMove(inout vec3 pos, inout vec3 nor) {
  int id = int(aBody + 0.5); vec4 t0 = cT(id, 0), t5 = cT(id, 5), t7 = cT(id, 7);
  float open = t5.w < -1.5 ? -2.0 - t5.w : t5.x;
  cState = vec2(t5.w == -1.0 ? 0.0 : max(t5.w, clamp((cTick - open + 24.0) / 60.0, 0.0, 0.6)), fract(float(id) * 0.61803));
  if (cTick < t5.x || cTick >= t5.z) { pos = vec3(0.0, -90.0, 0.0); return; }
  if (cTick < t0.w) {
    vec4 t6 = cT(id, 6); float s = max(0.0, cTick - open) / 60.0, u = clamp((cTick - open) / max(1.0, min(t0.w, open + 60.0) - open), 0.0, 1.0), a = t6.w * (mod(t7.w, 2.0) > 0.5 ? 1.0 - exp(-1.6 * s) * cos(3.4 * s) : u * u) * 0.5;
    vec4 q = vec4(vec3(t7.x, 0.0, t7.y) * sin(a), cos(a));
    pos = t6.xyz + cTurn(q, pos - t6.xyz); nor = cTurn(q, nor);
    if (t5.y >= 0.0) { int row = int(t5.y + 0.5); vec4 b = texelFetch(bodyTex, ivec2(1, row), 0); pos = texelFetch(bodyTex, ivec2(0, row), 0).xyz + cTurn(b, pos - texelFetch(bodyTex, ivec2(2, row), 0).xyz); nor = cTurn(b, nor); }
    return;
  }
  vec4 t1 = cT(id, 1), t2 = cT(id, 2), t4 = cT(id, 4); float T = max(0.02, (t1.w - t0.w) / 60.0), s = clamp((cTick - t0.w) / 60.0, 0.0, T), e = 1.0 - exp(-s / t2.w), g = 9.81 * t2.w;
  vec3 P = t1.xyz + vec3(t2.x * t2.w * e, (t2.y + g) * t2.w * e - g * s, t2.z * t2.w * e);
  float slide = 0.0;
  #ifndef C_LOOSE
  slide = t7.z;
  #endif
  P.xz += t2.xz * exp(-T / t2.w) * slide * (1.0 - exp(-max(0.0, (cTick - t1.w) / 60.0) / max(0.02, slide)));
  float an = t4.w * s / T * 0.5; vec4 q = cMul(vec4(t4.xyz * sin(an), cos(an)), cT(id, 3));
  #ifdef C_LOOSE
  pos = P + cTurn(q, pos * t7.xyz); nor = normalize(cTurn(q, nor / t7.xyz));
  #else
  pos = cTurn(q, pos - t0.xyz); nor = cTurn(q, nor);
  if (t7.w > 1.5 && cTick > t1.w) { // what flew as one breaks apart: every piece turns and slips a little its own way
    vec3 h = fract(float(id) * vec3(0.7549, 0.5698, 0.4302)) - 0.5; float k = 1.0 - exp((t1.w - cTick) * 0.14), b = k * (0.16 + 0.3 * abs(h.x));
    q = vec4(normalize(vec3(h.x, h.y * 2.4, h.z) + vec3(0.0, 0.01, 0.0)) * sin(b), cos(b));
    pos = cTurn(q, pos); nor = cTurn(q, nor); P += vec3(h.z * 1.3, 0.06, h.y * 1.3) * k;
  }
  pos += P;
  #endif
}`;
