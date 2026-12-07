// The orb's SkSL shader (Nheil, 2026-12-07: "build it" after the Skia render). One pass on the
// GPU draws everything: three Fibonacci-sphere shells of particles turning at different speeds
// (the back hemisphere fades out for depth), a slow wave of light over the surface, thin energy
// threads inside, a rim, a soft halo and drifting dust. Units are the canvas's own points.
// The same source rendered the mock in /mnt/project-files/open-style/home-orb-skia-*.
// Uniforms: box size, orb radius, time (s), tint (rgb 0-1), amt (how much of the tint shows),
// ink (1 on a light background: draws dark particles instead of light).
export const ORB_SKSL = `
uniform float2 box;
uniform float rad;
uniform float t;
uniform float3 tint;
uniform float amt;
uniform float ink;

const float PI = 3.14159265;
const float PHI = 1.61803399;

// Sine-free hashes: cheaper and steadier on phone GPUs.
float hash1(float n) { n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
float hash2(float2 p) { float3 q = fract(float3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash3(float3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }

float vnoise(float3 x) {
  float3 i = floor(x); float3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  float a = hash3(i), b = hash3(i + float3(1,0,0)), c = hash3(i + float3(0,1,0)), d = hash3(i + float3(1,1,0));
  float e = hash3(i + float3(0,0,1)), g = hash3(i + float3(1,0,1)), h = hash3(i + float3(0,1,1)), k = hash3(i + float3(1,1,1));
  return mix(mix(mix(a,b,f.x), mix(c,d,f.x), f.y), mix(mix(e,g,f.x), mix(h,k,f.x), f.y), f.z);
}
float fbm(float3 p) {
  float s = 0.0; float a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = p * 2.03 + float3(1.7, 9.2, 3.1); a *= 0.5; }
  return s / 0.875;
}
float3 rotY(float3 p, float a) { float c = cos(a), s = sin(a); return float3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z); }
float3 rotX(float3 p, float a) { float c = cos(a), s = sin(a); return float3(p.x, c*p.y - s*p.z, s*p.y + c*p.z); }

// Nearest point of an n-point Fibonacci sphere (Keinert et al. 2015): (index, distance).
float2 inverseSF(float3 p, float n) {
  float phi = min(atan(p.y, p.x), PI);
  float cosT = p.z;
  float k = max(2.0, floor(log(n * PI * sqrt(5.0) * (1.0 - cosT * cosT)) / log(PHI * PHI)));
  float Fk = pow(PHI, k) / sqrt(5.0);
  float2 F = float2(floor(Fk + 0.5), floor(Fk * PHI + 0.5));
  float2 ka = 2.0 * F / n;
  float2 kb = 2.0 * PI * (fract((F + 1.0) * PHI) - (PHI - 1.0));
  float det = ka.y * kb.x - ka.x * kb.y;
  float2x2 iB = float2x2(ka.y, -ka.x, kb.y, -kb.x) * (1.0 / det);
  float2 c = floor(iB * float2(phi, cosT - (1.0 - 1.0 / n)));
  float d = 8.0; float j = 0.0;
  for (int s = 0; s < 4; s++) {
    float2 uv = float2(float(s - 2 * (s / 2)), float(s / 2));
    float i = dot(F, uv + c);
    float ph = 2.0 * PI * fract(i * (PHI - 1.0));
    float ct = 1.0 - (2.0 * i + 1.0) / n;
    float st = sqrt(max(0.0, 1.0 - ct * ct));
    float3 q = float3(cos(ph) * st, sin(ph) * st, ct);
    float sd = dot(q - p, q - p);
    if (sd < d) { d = sd; j = i; }
  }
  return float2(j, sqrt(d));
}

// One shell of particles, front (side 1) or back (side -1). wave = the light wave here.
float3 layer(float2 q, float r, float n, float ang, float tilt, float side, float sizePt, float seed, float wave) {
  float qq = dot(q, q);
  if (qq > r * r) return float3(0);
  float z = side * sqrt(r * r - qq);
  float3 o = rotX(rotY(float3(q, z) / r, ang), tilt);
  float2 sf = inverseSF(o, n);
  float id = sf.x + seed;
  float h1 = hash1(id), h2 = hash1(id * 1.31 + 7.0), h3 = hash1(id * 2.17 + 3.0);
  float dpt = sf.y * r * rad;
  float depth = side > 0.0 ? 0.55 + 0.45 * (z / r) : 0.22 - 0.12 * (-z / r);
  float sz = sizePt * (rad / 112.0) * (0.55 + 0.9 * h1 * h1) * (0.75 + 0.45 * depth);
  float tw = 0.55 + 0.45 * sin(t * (0.7 + 2.2 * h2) + h3 * 6.2831);
  float core = smoothstep(sz, sz * 0.2, dpt) * (1.0 + 1.6 * step(0.93, h3));
  float hot = smoothstep(sz * 0.45, 0.0, dpt) * 0.9;
  float halo = exp(-dpt * dpt / (sz * sz * 2.2)) * 0.35 + exp(-dpt / (sz * 2.5)) * 0.06;
  float I = (core + hot + halo) * tw * wave * depth;
  float3 col = mix(float3(0.93, 0.96, 1.0), tint, amt * (side > 0.0 ? 0.45 : 0.85));
  return col * I;
}

half4 main(float2 frag) {
  float R = rad * (1.0 + 0.014 * sin(t * 1.05));
  float2 q = (frag - box * 0.5) / R; q.y = -q.y;
  float rr = length(q);
  float3 tintW = mix(float3(0.85, 0.92, 1.0), tint, amt);
  float3 col = tintW * (exp(-rr * rr * 1.1) * 0.035 + exp(-max(rr - 0.85, 0.0) * 5.0) * 0.022);

  if (rr < 1.25) {
    float wob = 1.0 + 0.03 * (vnoise(float3(q * 2.4, t * 0.35)) - 0.5);
    float2 qw = q * wob;
    float a = t * 0.22;
    // One light wave, measured on the outer shell, lights every shell.
    float3 wo = rotX(rotY(float3(qw, sqrt(max(0.0, 1.0 - dot(qw, qw)))), a), 0.38);
    float wave = 0.3 + 1.5 * smoothstep(0.48, 0.78, fbm(wo * 1.8 + float3(0.0, t * 0.22, t * 0.11)));
    col += layer(qw, 1.0, 1200.0, a, 0.38, -1.0, 1.4, 0.0, wave);
    col += layer(qw, 0.74, 500.0, -a * 1.4 + 1.3, -0.2, -1.0, 1.15, 50.0, wave) * 0.8;
    col += layer(qw, 0.74, 500.0, -a * 1.4 + 1.3, -0.2, 1.0, 1.15, 50.0, wave) * 0.5;
    col += layer(qw, 0.46, 260.0, a * 2.1, 0.7, 1.0, 1.0, 90.0, wave) * 0.45;
    col += layer(qw, 1.0, 1200.0, a, 0.38, 1.0, 1.4, 0.0, wave);

    float inside = clamp(1.0 - rr * rr, 0.0, 1.0);
    col += tintW * exp(-rr * rr * 9.0) * 0.16;
    float3 wp = rotY(float3(q, sqrt(inside)), a * 0.7);
    float w = 1.0 - abs(fbm(wp * 2.2 + float3(t * 0.12, 0.0, -t * 0.09)) * 2.0 - 1.0);
    col += tintW * (pow(w, 16.0) * 0.22 + pow(w, 5.0) * 0.05) * inside;
    float rim = exp(-pow((rr - 1.0) * 28.0, 2.0));
    col += tintW * rim * (0.03 + 0.12 * vnoise(float3(q * 3.0, t * 0.3)));
  }

  // Drifting dust, faded out before the edge of the box.
  float cell = 17.0 * rad / 112.0;
  float2 g = frag / cell + float2(0.0, t * 0.18);
  float2 id = floor(g);
  float h = hash2(id);
  if (h > 0.78) {
    float2 p = id + 0.25 + 0.5 * float2(hash2(id + 3.1), hash2(id + 7.7));
    float d = length(g - p) * 17.0;
    float fade = smoothstep(1.45, 1.1, rr);
    col += tintW * smoothstep(2.2, 0.4, d) * fade * (0.5 + 0.5 * sin(t * (1.0 + 2.0 * h) + h * 40.0)) * 0.55;
  }

  col = 1.0 - exp(-col * 2.0);
  float alpha = clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0);
  // Premultiplied: over black this is exactly col; on a light background draw ink instead.
  if (ink > 0.5) return half4(half3(tint * alpha), half(alpha));
  return half4(half3(col), half(alpha));
}
`;
