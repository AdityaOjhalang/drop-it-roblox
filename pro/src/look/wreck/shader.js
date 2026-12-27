// How the pieces of the falling Glass Tower move, on the card. Every piece has 8 texels in one table, written once before the plunger; from
// them and the tick follows where it is: on the cloth of the front, on a strip that peels off, or in free flight with the drag of the air,
// down to where it lies. No state: the same tick gives the same picture, however one came to it.
//   0 middle at rest, tick it comes off      1 place there, tick it lands       2 speed there, drag (s)         3 turn there
//   4 axis, whole angle of the flight        5 tick of the crack, of the fall of the glass, strip (-1: none), kind
//   6 outward (x, z), slide on the ground    7 loose piece: size x, y, z; strip: tick it peels, length, curl, swing
export const WIDE = 1024, TEXELS = 8;

export const MOVE = /* glsl */`
attribute float aBody; uniform sampler2D wTab, wLat; uniform float wTick, wLevels[20];
varying vec4 wState; // ticks since the crack, ticks since the glass fell, how much the cloth is strained, own number
vec4 wT(int id, int k) { int i = id * 8 + k; return texelFetch(wTab, ivec2(i % ${WIDE}, i / ${WIDE}), 0); }
vec3 wTurn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec4 wMul(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
vec2 wBay; // the middle of the piece: it keeps to one bay, so that nothing is stretched over a gap between two
void wCloth(vec3 p, out vec3 P, out mat3 J, out float v) {
  int s = 0; for (int k = 1; k < 19; k++) if (p.y > wLevels[k] + 0.001) s = k;
  float tall = wLevels[s + 1] - wLevels[s], w = (p.y - wLevels[s]) / tall;
  vec2 g = (p.xz + 12.0) / 8.0, c = clamp(floor((wBay + 12.0) / 8.0), 0.0, 2.0), f = g - c;
  P = vec3(0.0); J = mat3(0.0); v = w * floor(tall / 3.4 + 0.5);
  for (int a = 0; a < 2; a++) for (int b = 0; b < 2; b++) for (int d = 0; d < 2; d++) {
    vec3 q = texelFetch(wLat, ivec2((int(c.x) * 2 + a) * 6 + int(c.y) * 2 + d, s + b), 0).xyz;
    float A = a == 1 ? f.x : 1.0 - f.x, B = b == 1 ? w : 1.0 - w, D = d == 1 ? f.y : 1.0 - f.y;
    P += q * A * B * D;
    J[0] += q * (a == 1 ? 0.125 : -0.125) * B * D; J[1] += q * (b == 1 ? 1.0 : -1.0) / tall * A * D; J[2] += q * (d == 1 ? 0.125 : -0.125) * A * B;
  }
}
void wFly(int id, vec4 t0, out vec3 P, out vec4 q) {
  vec4 t1 = wT(id, 1), t2 = wT(id, 2), t4 = wT(id, 4), t6 = wT(id, 6);
  float T = max(0.02, (t1.w - t0.w) / 60.0), s = clamp((wTick - t0.w) / 60.0, 0.0, T), e = 1.0 - exp(-s / t2.w), g = 9.81 * t2.w;
  P = t1.xyz + vec3(t2.x * t2.w * e, (t2.y + g) * t2.w * e - g * s, t2.z * t2.w * e);
  P.xz += t2.xz * t6.z * (1.0 - exp(-max(0.0, (wTick - t1.w) / 60.0) * 5.0));
  float an = t4.w * s / T * 0.5;
  q = wMul(vec4(t4.xyz * sin(an), cos(an)), wT(id, 3));
}
void wMove(inout vec3 pos, inout vec3 nor) {
  int id = int(aBody + 0.5); vec4 t0 = wT(id, 0), t5 = wT(id, 5), q; vec3 P; wBay = t0.xz;
  wState = vec4(wTick - t5.x, wTick - t5.y, 0.0, fract(float(id) * 0.61803));
  #ifdef W_LOOSE
  if (wTick < t0.w) { pos = vec3(0.0, -90.0, 0.0); return; }
  wFly(id, t0, P, q);
  vec3 size = wT(id, 7).xyz;
  pos = wTurn(q, pos * size); nor = normalize(wTurn(q, nor / size));
  // what is small and fast is drawn a little long, as an eye sees it
  vec4 t1 = wT(id, 1), t2 = wT(id, 2); if (wTick < t1.w && max(size.x, size.y) < 0.8) { float left = exp(-(wTick - t0.w) / 60.0 / t2.w); vec3 go = vec3(t2.x * left, (t2.y + 9.81 * t2.w) * left - 9.81 * t2.w, t2.z * left); pos += go * sign(dot(pos, go)) * 0.008; }
  pos += P;
  #else
  vec4 t6 = wT(id, 6); vec3 n = vec3(t6.x, 0.0, t6.y), up = vec3(0.0, 1.0, 0.0), r = cross(up, n); float v;
  if (t5.z >= 0.0) {
    int sid = int(t5.z + 0.5); vec4 s0 = wT(sid, 0), s7 = wT(sid, 7);
    if (wTick > s7.x) {
      vec3 d = pos - s0.xyz; float age = (min(wTick, s0.w) - s7.x) / 60.0, L = -d.y, w = dot(d, n);
      // it opens, hangs over, and swings
      float open = 1.0 - exp(-age * 1.9), a0 = open * (0.32 + 0.2 * sin(age * 3.1 + s7.w)), k = max(0.004, open * s7.z * (0.7 + 0.5 * sin(age * 2.3 + s7.w * 1.7))), a = a0 + k * L, am = a0 + k * s7.y * 0.5;
      float twist = open * 0.22 * sin(s7.w + age * 1.7) * L / s7.y;
      vec3 l = r * dot(d, r) + n * ((cos(a0) - cos(a)) / k + w * cos(a) + twist * dot(d, r)) + up * ((sin(a0) - sin(a)) / k + w * sin(a));
      nor = r * dot(nor, r) + n * (dot(nor, n) * cos(a) - nor.y * sin(a)) + up * (nor.y * cos(a) + dot(nor, n) * sin(a));
      wState.z = open;
      if (wTick < s0.w) {
        mat3 J; wBay = s0.xz; wCloth(s0.xyz, P, J, v);
        vec3 R = normalize(J * r), U = normalize(mix(normalize(J[1]), up, 0.55)), O = normalize(cross(R, U)); U = cross(O, R);
        pos = P + R * dot(l, r) + O * dot(l, n) + U * l.y; nor = R * dot(nor, r) + O * dot(nor, n) + U * nor.y;
      } else {
        vec3 m = n * (cos(a0) - cos(am)) / k + up * (sin(a0) - sin(am)) / k;
        wFly(sid, s0, P, q); pos = P + wTurn(q, l - m); nor = wTurn(q, nor);
      }
      return;
    }
  }
  if (t5.w > 0.5 && t0.w > 1e6 && wTick > wT(id, 1).w) { pos = vec3(0.0, -90.0, 0.0); return; } // its frame is gone, the last teeth with it
  if (wTick < t0.w) {
    mat3 J; wCloth(pos, P, J, v);
    float c = length(J[1]), fold = min(1.5, 1.15 * sqrt(max(0.0, 1.0 - c * c))) * smoothstep(0.0, 0.3, 1.0 - c), across = dot(pos, r);
    vec3 R = normalize(J * r), U = J[1] / max(c, 0.001), O = normalize(cross(R, U));
    float bow = sin(fract(v) * 3.14159) * (0.8 + 0.35 * sin(floor(v) * 2.4 + across * 0.45));
    pos = P + O * fold * bow;
    nor = normalize(R * dot(nor, r) + U * nor.y + O * dot(nor, n) - U * fold * 0.5 * cos(fract(v) * 3.14159) * dot(nor, n));
    wState.z = clamp(abs(1.0 - c) * 2.2 + length(J * r - r) * 1.4, 0.0, 1.0);
  } else {
    wFly(id, t0, P, q);
    vec3 d = pos - t0.xyz; float gone = clamp((wTick - t0.w) / 20.0, 0.0, 1.0);
    d += (n * (wState.w - 0.35) + r * 0.3 * sin(wState.w * 50.0) * abs(d.y)) * dot(d, d) * (t5.w > 0.5 ? 0.22 : 0.42) * gone; // it is bent, not flat
    pos = P + wTurn(q, d); nor = wTurn(q, nor); wState.z = 1.0;
  }
  #endif
}`;

/** glass that cracks to a white net and falls out in shards; a few teeth stay in the frame */
export const GLASS = {
  pars: /* glsl */`
varying vec4 wState; varying vec4 vPaneAt;
float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 wCells(vec2 p) { // nearest shard: its number, and how near its edge is
  vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, who = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = vec2(wh(i + g), wh(i + g + 17.3)), d = g + o * 0.9 - f; float l = dot(d, d); if (l < a) { b = a; a = l; who = wh(i + g + 5.1); } else if (l < b) b = l; }
  return vec2(who, sqrt(b) - sqrt(a));
}`,
  cut: /* glsl */`
  vec2 wCell = vec2(0.0); float wNet = 0.0;
  if (wState.x > 0.0) {
    vec2 size = vPaneAt.zw, px = fwidth(vPaneAt.xy * vPaneAt.zw); float fine = smoothstep(0.02, 0.09, max(px.x, px.y)); // far away the net is only a white breath on the pane
    vec2 m = (vPaneAt.xy - vec2(0.3 + 0.4 * wState.w, 0.35 + 0.3 * fract(wState.w * 7.0))) * size; // the crack starts at one point
    float away = length(m), ang = atan(m.y, m.x);
    wCell = wCells(vec2(ang * 1.9 + wState.w * 9.0, log(away + 0.12) * 2.6));
    float reach = wState.x * 0.35; // it runs over the pane in a few pictures
    wNet = (1.0 - smoothstep(0.02, 0.10, wCell.y)) * (1.0 - smoothstep(reach - 0.4, reach, away));
    wNet = mix(wNet, 0.2 * min(1.0, wState.x * 0.1), fine);
    if (wState.y > 0.0) {
      vec2 e = min(vPaneAt.xy, 1.0 - vPaneAt.xy) * size; float rim = min(e.x, e.y);
      bool tooth = rim < 0.42 * (1.0 - fine) * wh(vec2(wCell.x, wState.w)) - 0.06;
      if (!tooth && wState.y > wCell.x * 9.0) discard;
    }
  }`,
};
