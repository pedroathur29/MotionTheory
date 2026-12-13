// Ashima / Stefan Gustavson 3D simplex noise (MIT)
const noise = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
`

export const formVertex = /* glsl */ `
uniform float uTime;
uniform float uAmp;
uniform float uFreq;
uniform float uSpeed;
uniform float uTwist;
uniform vec3 uPoint;
uniform float uPress;
uniform float uHover;
uniform vec3 uStretchDir;
uniform float uStretch;
uniform vec3 uPullDir;
uniform float uPull;
uniform float uRipple;
uniform float uRippleT;
#ifdef USE_INSTANCING
attribute float aInk;
#endif

varying float vTint;
varying vec3 vNormal;
varying vec3 vView;
varying float vCavity;
varying float vDent;

${noise}

float dentAt(vec3 p) {
  float c = dot(p, uPoint);
  return exp((c - 1.0) * 7.0);
}

// Everything the form does to a point on the unit sphere.
vec3 deform(vec3 p, out float cavity, out float dent) {
  vec3 q = p;
  float a = uTwist * q.y;
  float ca = cos(a), sa = sin(a);
  q.xz = mat2(ca, -sa, sa, ca) * q.xz;
  float n = snoise(q * uFreq + vec3(0.0, uTime * uSpeed, uTime * uSpeed * 0.6));
  n += 0.12 * snoise(q * uFreq * 2.1 - vec3(uTime * uSpeed * 0.7));
  dent = dentAt(p);
  float d = n * uAmp - uPress * 0.42 * dent + uHover * 0.07 * exp((dot(p, uPoint) - 1.0) * 3.0);
  // the ring left behind by a release, running out from where it was held
  float c = dot(p, uPullDir);
  float angle = acos(clamp(c, -1.0, 1.0));
  d += uRipple * 0.03 * sin(angle * 8.0 - uRippleT * 6.0) * exp(-angle * 0.5);
  cavity = d;
  vec3 r = p * (1.0 + d);
  // a pull draws the surface out into a neck, thinning the rest
  float tip = exp((c - 1.0) * 3.6);
  r *= 1.0 - 0.09 * min(uPull, 1.6) * (1.0 - c * c);
  r += uPullDir * uPull * tip;
  // squash & stretch along the direction of travel, volume preserving
  float along = dot(r, uStretchDir);
  vec3 side = r - along * uStretchDir;
  r = along * (1.0 + uStretch) * uStretchDir + side / sqrt(1.0 + uStretch);
  return r;
}

void main() {
  vec3 p = normalize(position);
  float cavity, dent, c1, d1;
  vec3 P = deform(p, cavity, dent);

  vec3 up = abs(p.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 t = normalize(cross(up, p));
  vec3 b = cross(p, t);
  float e = 0.012;
  vec3 Pt = deform(normalize(p + t * e), c1, d1);
  vec3 Pb = deform(normalize(p + b * e), c1, d1);
  vec3 n = normalize(cross(Pt - P, Pb - P));
  if (dot(n, P) < 0.0) n = -n;

  vec4 mv = vec4(P, 1.0);
  vec3 nn = n;
  #ifdef USE_INSTANCING
    mv = instanceMatrix * mv;
    nn = mat3(instanceMatrix) * nn;
  #endif
  mv = modelViewMatrix * mv;
  vNormal = normalize(normalMatrix * nn);
  vView = -mv.xyz;
  vCavity = cavity;
  vDent = dent * uPress;
  vTint = exp((dot(p, uPullDir) - 1.0) * 4.0) * clamp(uPull * 0.8, 0.0, 1.0);
  #ifdef USE_INSTANCING
    vTint = aInk;
  #endif
  gl_Position = projectionMatrix * mv;
}
`

export const formFragment = /* glsl */ `
uniform vec3 uCeramic;
uniform vec3 uInkColor;
uniform float uInk;
uniform vec3 uLight;
uniform float uOpacity;

varying vec3 vNormal;
varying vec3 vView;
varying float vCavity;
varying float vDent;
varying float vTint;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vView);
  vec3 L = normalize(uLight);
  vec3 H = normalize(L + V);

  vec3 base = mix(uCeramic, uInkColor, max(uInk, vTint));
  float nl = dot(N, L);
  float wrap = max((nl + 0.4) / 1.4, 0.0);
  float hemi = N.y * 0.5 + 0.5;

  // sky above, a cobalt bounce from below
  vec3 sky = vec3(1.0, 0.992, 0.978);
  vec3 ground = mix(vec3(0.74, 0.74, 0.8), uInkColor, 0.22);
  vec3 ambient = mix(ground, sky, smoothstep(0.0, 1.0, hemi));

  vec3 col = base * (ambient * 0.56 + wrap * vec3(0.6, 0.58, 0.54));

  // cavities read slightly deeper and cooler
  float cav = smoothstep(-0.16, 0.1, vCavity);
  col *= mix(0.86, 1.0, cav);

  float spec = pow(max(dot(N, H), 0.0), 140.0);
  float sheen = pow(max(dot(N, H), 0.0), 14.0);
  col += vec3(1.0) * spec * mix(0.55, 1.0, uInk) + sheen * 0.1;

  // grazing angles take the colour of the room
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 rim = mix(vec3(0.88, 0.87, 0.88), uInkColor, 0.12 + uInk * 0.45);
  col = mix(col, rim, fres * 0.45);

  // pressing pushes ink into the surface
  col = mix(col, uInkColor, clamp(vDent * 0.75, 0.0, 0.75));

  gl_FragColor = vec4(col, uOpacity);
}
`

export const trailVertex = /* glsl */ `
attribute vec3 aDir;
attribute vec3 aTangent;
uniform float uWidth;
uniform float uHead;
uniform float uTail;
uniform float uTime;
uniform float uPluck;
uniform float uPresence;
uniform float uReach;
uniform vec3 uPointer;
varying float vU;
varying vec3 vNormal;
varying float vAge;

void main() {
  float u = uv.x;
  vec3 c = position;
  vec2 t2 = normalize(aTangent.xy + vec2(1e-5));
  vec2 perp = vec2(-t2.y, t2.x);
  float span = max(uHead - uTail, 1e-3);
  float along = clamp((u - uTail) / span, 0.0, 1.0);

  // the cursor parts the line like a finger through thread
  vec2 d = c.xy - uPointer.xy;
  float dist = length(d);
  float infl = exp(-(dist * dist) / (uReach * uReach)) * uPresence;
  c.xy += (dist > 1e-4 ? d / dist : perp) * infl * uReach * 0.5;

  // plucked: a wave runs along the string, pinned at both ends
  float pin = sin(3.14159 * along);
  c.xy += perp * sin(u * 70.0 - uTime * 16.0) * uPluck * uWidth * 7.0 * pin;

  // a broad nib: the stroke swells on one diagonal and thins on the other
  float nib = 0.4 + 0.95 * abs(dot(t2, vec2(0.6, 0.8)));
  // tapered at the very start, where the tail is retracting, and into the pen tip
  float taper = smoothstep(0.0, 0.05, u) * smoothstep(uTail, uTail + 0.05, u) * (1.0 - 0.55 * smoothstep(uHead - 0.02, uHead, u));
  float w = uWidth * nib * mix(0.12, 1.0, taper);

  vU = u;
  vAge = clamp((uHead - u) / 0.9, 0.0, 1.0);
  vNormal = normalize(normalMatrix * aDir);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(c + aDir * w, 1.0);
}
`

export const trailFragment = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uDeep;
uniform float uHead;
uniform float uTail;
varying float vU;
varying vec3 vNormal;
varying float vAge;
void main() {
  if (vU > uHead || vU < uTail) discard;
  vec3 n = normalize(vNormal);
  // older ink settles deeper; the wet end is bright
  vec3 base = mix(uColor, uDeep, smoothstep(0.0, 1.0, vAge) * 0.75);
  float shade = 0.74 + 0.26 * n.y;
  float spec = pow(max(dot(n, normalize(vec3(-0.35, 0.75, 0.6))), 0.0), 28.0);
  float fresh = smoothstep(uHead - 0.1, uHead, vU);
  gl_FragColor = vec4(base * shade + spec * 0.32 + fresh * 0.06, 1.0);
}
`

export const shadowVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const shadowFragment = /* glsl */ `
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = exp(-d * d * 4.5) * uOpacity;
  gl_FragColor = vec4(0.09, 0.09, 0.13, a);
}
`

export const floorVertex = /* glsl */ `
uniform float uContact;
uniform float uDip;
uniform float uSpread;
varying float vX;
void main() {
  vec3 p = position;
  vX = p.x;
  float g = (p.x - uContact) / max(uSpread, 1e-3);
  p.y -= uDip * exp(-g * g);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`

export const floorFragment = /* glsl */ `
uniform float uReveal;
uniform vec3 uColor;
varying float vX;
void main() {
  float half_ = uReveal * 0.5;
  float a = 1.0 - smoothstep(half_ - 0.04, half_, abs(vX));
  if (a <= 0.0) discard;
  gl_FragColor = vec4(uColor, a);
}
`
