import {
  PITCH,
  TALL,
  WIDE,
  eyeDistance,
  project,
  type CardId,
  type Layout,
  type V3,
} from "./layout";

/* A small, dependency-free WebGL2 renderer for one scene: a navy safe dial,
   gold rails, and a coin that runs from the chat, through the vault, to the
   seller. Shadows are real (shadow map); reflections are of a virtual photo
   studio, which is what makes the metal read as metal. */

export const LOOP_SECONDS = 11;

const DIAL_R = 1.2;
const COIN_R = 0.27;
const TAU = Math.PI * 2;

/* ---------- small maths ---------- */

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

type M4 = Float32Array;
const mul = (a: M4, b: M4): M4 => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      o[c * 4 + r] =
        a[r] * b[c * 4] +
        a[4 + r] * b[c * 4 + 1] +
        a[8 + r] * b[c * 4 + 2] +
        a[12 + r] * b[c * 4 + 3];
  return o;
};
const place = (x: number, y: number, z: number, spin: number, s = 1): M4 => {
  const c = Math.cos(spin) * s;
  const n = Math.sin(spin) * s;
  return new Float32Array([c, n, 0, 0, -n, c, 0, 0, 0, 0, s, 0, x, y, z, 1]);
};
const view = (yaw: number, pitch: number, dist: number): M4 => {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  // prettier-ignore
  return new Float32Array([
    cy, -sy * sp, sy * cp, 0,
    0, cp, sp, 0,
    -sy, -cy * sp, cy * cp, 0,
    0, 0, -dist, 1,
  ]);
};
const perspective = (l: Layout): M4 => {
  const d = eyeDistance(l);
  const f = d / l.halfHeight;
  const near = d - 6;
  const far = d + 6;
  // prettier-ignore
  return new Float32Array([
    f / l.aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) / (near - far), -1,
    0, 0, (2 * far * near) / (near - far), 0,
  ]);
};

/* ---------- shapes ---------- */

class Mesh {
  v: number[] = [];
  i: number[] = [];
  vert(p: V3, n: V3, u = 0, w = 0) {
    this.v.push(...p, ...n, u, w);
    return this.v.length / 8 - 1;
  }
  quad(a: number, b: number, c: number, d: number) {
    this.i.push(a, b, c, a, c, d);
  }
}

/* Spins a profile of [radius, z] points round the z axis. Edges are rounded
   by the caller; normals are averaged along the profile. */
function lathe(m: Mesh, profile: [number, number][], seg: number, ridge?: (a: number) => number) {
  const rows = profile.map(([r, z], k) => {
    const p = profile[Math.max(0, k - 1)];
    const q = profile[Math.min(profile.length - 1, k + 1)];
    const dr = q[0] - p[0];
    const dz = q[1] - p[1];
    const len = Math.hypot(dr, dz) || 1;
    return Array.from({ length: seg + 1 }, (_, s) => {
      const a = (s / seg) * TAU;
      const wob = ridge ? ridge(a) : 0;
      const slope = ridge ? (ridge(a + 0.004) - ridge(a - 0.004)) / 0.008 : 0;
      const rr = r + wob;
      const n0 = -dz / len;
      const nr: V3 = [
        Math.cos(a) * n0 + (Math.sin(a) * slope * n0) / Math.max(r, 0.1),
        Math.sin(a) * n0 - (Math.cos(a) * slope * n0) / Math.max(r, 0.1),
        dr / len,
      ];
      return m.vert(
        [Math.cos(a) * rr, Math.sin(a) * rr, z],
        norm([-nr[0], -nr[1], -nr[2]]),
        Math.cos(a) * r,
        Math.sin(a) * r,
      );
    });
  });
  for (let k = 0; k < rows.length - 1; k++)
    for (let s = 0; s < seg; s++)
      m.quad(rows[k][s], rows[k][s + 1], rows[k + 1][s + 1], rows[k + 1][s]);
}

/* Profile for a disc or ring edge with a rounded corner. */
function corner(r: number, z: number, b: number, inner = false): [number, number][] {
  return Array.from({ length: 7 }, (_, k) => {
    const a = (k / 6) * (Math.PI / 2);
    return inner
      ? [r + b - b * Math.sin(a), z - b + b * Math.cos(a)]
      : [r - b + b * Math.cos(a), z - b + b * Math.sin(a)];
  });
}

function roundedBox(m: Mesh, c: V3, half: V3, r: number, spin: number, n = 6) {
  const cs = Math.cos(spin);
  const sn = Math.sin(spin);
  const core: V3 = [half[0] - r, half[1] - r, half[2] - r];
  for (let axis = 0; axis < 3; axis++)
    for (const side of [-1, 1]) {
      const u = (axis + 1) % 3;
      const w = (axis + 2) % 3;
      const grid: number[][] = [];
      for (let y = 0; y <= n; y++) {
        grid[y] = [];
        for (let x = 0; x <= n; x++) {
          // Bunch the points towards the edges, where the curve is.
          const ease = (t: number) => Math.sin(((t / n) * 2 - 1) * (Math.PI / 2));
          const p: V3 = [0, 0, 0];
          p[axis] = side * half[axis];
          p[u] = ease(x) * half[u];
          p[w] = ease(y) * half[w];
          const inner = p.map((q, k) => clamp(q, -core[k], core[k])) as V3;
          const nn = norm(sub(p, inner));
          const q = inner.map((k, j) => k + nn[j] * r) as V3;
          grid[y][x] = m.vert(
            [c[0] + q[0] * cs - q[1] * sn, c[1] + q[0] * sn + q[1] * cs, c[2] + q[2]],
            [nn[0] * cs - nn[1] * sn, nn[0] * sn + nn[1] * cs, nn[2]],
          );
        }
      }
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const q = [grid[y][x], grid[y][x + 1], grid[y + 1][x + 1], grid[y + 1][x]] as const;
          if (side > 0) m.quad(...q);
          else m.quad(q[3], q[2], q[1], q[0]);
        }
    }
}

function tube(m: Mesh, pts: V3[], r: number, seg = 12) {
  const rings = pts.map((p, k) => {
    const t = norm(sub(pts[Math.min(pts.length - 1, k + 1)], pts[Math.max(0, k - 1)]));
    const up: V3 = Math.abs(t[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    const a = norm(cross(t, up));
    const b = cross(a, t);
    return Array.from({ length: seg + 1 }, (_, s) => {
      const g = (s / seg) * TAU;
      const n: V3 = [
        a[0] * Math.cos(g) + b[0] * Math.sin(g),
        a[1] * Math.cos(g) + b[1] * Math.sin(g),
        a[2] * Math.cos(g) + b[2] * Math.sin(g),
      ];
      return m.vert([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n);
    });
  });
  for (let k = 0; k < rings.length - 1; k++)
    for (let s = 0; s < seg; s++)
      m.quad(rings[k][s], rings[k][s + 1], rings[k + 1][s + 1], rings[k + 1][s]);
}

function ball(m: Mesh, c: V3, r: number) {
  const n = 12;
  const rows = Array.from({ length: n + 1 }, (_, y) =>
    Array.from({ length: n * 2 + 1 }, (_, x) => {
      const a = (x / (n * 2)) * TAU;
      const b = (y / n) * Math.PI;
      const d: V3 = [Math.cos(a) * Math.sin(b), Math.sin(a) * Math.sin(b), Math.cos(b)];
      return m.vert([c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r], d);
    }),
  );
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n * 2; x++)
      m.quad(rows[y][x], rows[y + 1][x], rows[y + 1][x + 1], rows[y][x + 1]);
}

/* ---------- the coin's track ---------- */

type Track = { at: (s: number) => V3; length: number; points: V3[]; rail: V3[] };

function makeTrack(b: [V3, V3, V3, V3], drop: number): Track {
  const N = 90;
  const points = Array.from({ length: N + 1 }, (_, k) => {
    const t = k / N;
    const u = 1 - t;
    return [0, 1, 2].map(
      (j) =>
        u * u * u * b[0][j] +
        3 * u * u * t * b[1][j] +
        3 * u * t * t * b[2][j] +
        t * t * t * b[3][j],
    ) as V3;
  });
  const sum = [0];
  for (let k = 1; k <= N; k++) {
    const d = sub(points[k], points[k - 1]);
    sum.push(sum[k - 1] + Math.hypot(...d));
  }
  const length = sum[N];
  // The rail sits one coin radius below the centre line, square to it.
  const rail = points.map((p, k) => {
    const t = norm(sub(points[Math.min(N, k + 1)], points[Math.max(0, k - 1)]));
    return [p[0] + t[1] * drop, p[1] - t[0] * drop, p[2]] as V3;
  });
  const at = (s: number): V3 => {
    const x = clamp(s) * length;
    let k = 1;
    while (k < N && sum[k] < x) k++;
    const f = (x - sum[k - 1]) / (sum[k] - sum[k - 1] || 1);
    return [0, 1, 2].map((j) => points[k - 1][j] + (points[k][j] - points[k - 1][j]) * f) as V3;
  };
  return { at, length, points, rail };
}

/* ---------- the story, as a function of time (0..1) ---------- */

export function story(t: number) {
  const run = clamp((t - 0.05) / 0.22);
  const inn = run * run * (1.6 - 0.6 * run); // gathers speed downhill
  const leave = clamp((t - 0.62) / 0.24);
  const out = 1 - Math.pow(1 - leave, 2.2);
  const lock = smooth(0.27, 0.36, t) * -0.72 + smooth(0.37, 0.47, t) * 1.22;
  const open = smooth(0.55, 0.63, t) * 0.5;
  return {
    phase: (t < 0.5 ? "in" : "out") as "in" | "out",
    inn,
    out,
    show: smooth(0.02, 0.06, t) * (1 - smooth(0.95, 0.985, t)),
    turn: (lock + open) * TAU,
    confirm: 0.5 + 0.5 * smooth(0.47, 0.52, t) * (1 - smooth(0.95, 1, t)),
    paid: 0.5 + 0.5 * smooth(0.8, 0.86, t) * (1 - smooth(0.95, 1, t)),
  };
}

/* ---------- shaders ---------- */

const LIGHT = norm([-0.55, 0.8, 1.15]);

const VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU;
uniform mat4 uM,uVP,uL; out vec3 vP,vN; out vec2 vU; out vec4 vS;
void main(){ vec4 w=uM*vec4(aP,1.); vP=w.xyz; vN=mat3(uM)*aN; vU=aU; vS=uL*w; gl_Position=uVP*w; }`;

const VS_DEPTH = `#version 300 es
layout(location=0) in vec3 aP; uniform mat4 uM,uL; void main(){ gl_Position=uL*uM*vec4(aP,1.); }`;
const FS_DEPTH = `#version 300 es
precision mediump float; void main(){}`;

/* Turns the shadow map into one soft shadow for the wall: across, then down. */
const VS_BLUR = `#version 300 es
out vec2 vQ; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vQ=p; gl_Position=vec4(p*2.-1.,0,1); }`;
const FS_BLUR = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec2 vQ; out vec4 O; uniform sampler2DShadow uShadow; uniform sampler2D uSoft; uniform vec2 uStep; uniform int uFirst;
void main(){ float a=0.,w=0.; for(int i=-7;i<=7;i++){ float g=exp(-float(i*i)/22.); vec2 q=vQ+uStep*float(i); a+=g*(uFirst==1?1.-texture(uShadow,vec3(q,.9999)):texture(uSoft,q).r); w+=g; } O=vec4(a/w); }`;

const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vP,vN; in vec2 vU; in vec4 vS; out vec4 O;
uniform vec3 uEye,uLight; uniform int uMat; uniform sampler2D uZ,uSoft; uniform sampler2DShadow uShadow; uniform mat4 uM; uniform float uFade;
float shade(float spread){
  vec3 s=vS.xyz/vS.w*.5+.5; float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853;
  float k=0.; for(int i=0;i<12;i++){ float r=sqrt((float(i)+.5)/12.)*spread; float a=float(i)*2.39996323+ign; k+=texture(uShadow,vec3(s.xy+vec2(cos(a),sin(a))*r,s.z-.0025)); }
  return k/12.; }
float box(vec3 d,vec3 c,vec2 s,float f){ c=normalize(c); float k=dot(d,c); if(k<=.01)return 0.; vec3 v=normalize(cross(vec3(0,1,.001),c)),u=cross(c,v);
  vec2 q=abs(vec2(dot(d,v),dot(d,u))/k)-s; return smoothstep(f,-f,q.x)*smoothstep(f,-f,q.y); }
vec3 studio(vec3 d,float r){ float f=.05+r*.95, g=1./(1.+r*1.6);
  vec3 c=mix(vec3(.13,.078,.04),vec3(.60,.52,.43),smoothstep(-.55-r*.5,.65+r*.5,d.y)); float front=smoothstep(.35-r*.4,.97,d.z); float q=d.y*.8-d.x*.75, e=.03+r*.35;
  c=mix(c,vec3(1.,.92,.82)*(mix(.20,.62,smoothstep(-.5,.45,q))+.62*smoothstep(-.02-e,-.02+e,q)*smoothstep(.20+e,.20-e,q)+.35*smoothstep(-.33-e,-.33+e,q)*smoothstep(-.25+e,-.25-e,q)),front);
  c+=vec3(1.,.95,.87)*6.5*g*box(d,vec3(-.95,.85,.75),vec2(.50,.36),f);
  c+=vec3(.92,.95,1.)*3.2*g*box(d,vec3(1.5,.15,.55),vec2(.13,1.1),f);
  c+=vec3(1.,.96,.9)*3.6*g*box(d,vec3(.1,1.6,.25),vec2(1.1,.13),f);
  c+=vec3(1.,.8,.5)*.8*g*box(d,vec3(.3,-1.3,.7),vec2(.9,.2),f);
  return c; }
vec3 film(vec3 x){ x*=.80; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); vec2 h=fract(sin(vec2(i,i+1.)*127.1)*43758.5453); return mix(h.x,h.y,f); }
void main(){
  if(uMat==0){ // the wall: nothing but the shadow that falls on it
    float s=texture(uSoft,vS.xy/vS.w*.5+.5).r; float r=length(vP.xy); float ao=.26*exp(-max(r-1.36,0.)*7.);
    float a=clamp(s*.40+ao*(1.-s*.5),0.,.62); a*=uFade; O=vec4(vec3(.20,.125,.06)*a,a); return; }
  vec3 N=normalize(vN),V=normalize(uEye-vP); vec3 gold=vec3(1.,.60,.135),navy=vec3(.0045,.0085,.030);
  vec3 base=gold; float metal=1.,rough=.16; float rad=length(vU);
  if(uMat==1){ base=navy; metal=0.; rough=.10; }
  if(uMat==2){ // brushed gold: fine circular scratches
    float fw=fwidth(rad); float j=(n1(rad*210.)-.5)*.13*(1.-smoothstep(.2,.8,fw*210.))+(n1(rad*620.)-.5)*.12*(1.-smoothstep(.2,.8,fw*620.)); vec3 radial=normalize(vec3(vP.xy,0.)+1e-5); N=normalize(N+radial*j*smoothstep(.2,.9,N.z)); rough=.26; }
  if(uMat==4||uMat==5){ // faces that carry the Z: 4 navy cap, 5 coin
    float size=uMat==4?.47:.27; vec2 q=vU/(size*1.5)+.5; q.y=1.-q.y; float e=1.6/512.;
    float face=smoothstep(.9,.98,N.z); vec4 z=texture(uZ,q);
    float hx=texture(uZ,q+vec2(e,0)).g-texture(uZ,q-vec2(e,0)).g, hy=texture(uZ,q+vec2(0,e)).g-texture(uZ,q-vec2(0,e)).g;
    vec3 b=normalize(mat3(uM)*vec3(-hx,hy,0.)*7.+vec3(0,0,1)); if(rad<size*.8) N=normalize(mix(N,b,face));
    if(uMat==4){ float on=z.r*face; base=mix(navy,gold,on); metal=on; rough=mix(.10,.20,on); }
    else { rough=.20; float ring=smoothstep(.012,.0,abs(rad-size*.80)); base*=1.-.35*ring*face; } }
  if(uMat==3||uMat==6) rough=.10; // polished
  vec3 nx=dFdx(N),ny=dFdy(N); // curves tighter than a pixel blur what they reflect, or they sparkle
  rough=sqrt(min(1.,rough*rough+min((dot(nx,nx)+dot(ny,ny))*.55,.42)));
  float s=uMat==6?1.:shade(.0045); // the rails are thinner than the shadow map can resolve
  float nl=max(dot(N,uLight),0.); float nv=max(dot(N,V),.02);
  vec3 R=reflect(-V,N); vec3 F0=mix(vec3(.034,.038,.052),base,metal); vec3 F=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.);
  float occ=mix(.45,1.,s); // things in shade also lose the big light in their reflection
  vec3 c=studio(R,rough)*F*mix(1.,occ,.75);
  vec3 H=normalize(V+uLight); float a2=max(rough*rough,.012); a2*=a2; float nh=max(dot(N,H),0.); float den=nh*nh*(a2-1.)+1.; c+=F*min(a2/(3.14*den*den),14.)*nl*s*.16;
  c+=(1.-metal)*base*(vec3(.95,.86,.76)*(.55+.45*N.y)+vec3(1.,.95,.88)*2.6*nl*s);
  O=vec4(pow(film(c),vec3(1./2.2)),1.)*uFade; }`;

const Z_PATH =
  "M253 201 L253 140 Q253 66 335 66 L635 66 Q716 66 716 145 Q716 228 630 278 C560 320 490 347 430 377 C355 415 312 468 303 524 L310 527 C330 480 372 425 445 425 L694 425 Q704 425 704 435 L704 480 Q704 560 620 560 L330 560 Q253 560 253 472 Q253 405 330 355 L558 210 L262 210 Q253 210 253 201 Z";

/* Red: crisp Z. Green: the same Z with soft edges, used as height. */
function zTexture() {
  const S = 512;
  const draw = (blur: number) => {
    const c = document.createElement("canvas");
    c.width = c.height = S;
    const x = c.getContext("2d", { willReadFrequently: true })!;
    x.fillStyle = "#000";
    x.fillRect(0, 0, S, S);
    x.translate(S / 2, S / 2);
    x.scale(0.54, 0.54);
    x.translate(-484, -313);
    x.fillStyle = x.strokeStyle = "#fff";
    if (!blur) x.fill(new Path2D(Z_PATH));
    // Soft edge without canvas filters, which Safari lacks.
    for (let k = blur; k > 0; k--) {
      x.globalAlpha = 1;
      x.lineWidth = k * 3.4;
      const v = Math.round(255 * (0.5 - (k / blur) * 0.5));
      x.fillStyle = x.strokeStyle = `rgb(${v},${v},${v})`;
      x.stroke(new Path2D(Z_PATH));
      if (k === 1) {
        x.fillStyle = "#fff";
        x.save();
        x.clip(new Path2D(Z_PATH));
        x.fillRect(0, 0, 1000, 700);
        for (let i = blur; i > 0; i--) {
          const w = Math.round(255 * (0.5 + (i / blur) * 0.5));
          x.lineWidth = i * 3.4;
          x.strokeStyle = `rgb(${w},${w},${w})`;
          x.stroke(new Path2D(Z_PATH));
        }
        x.restore();
      }
    }
    return x.getImageData(0, 0, S, S).data;
  };
  const crisp = draw(0);
  const soft = draw(9);
  const out = new Uint8Array(S * S * 4);
  for (let k = 0; k < out.length; k += 4) {
    out[k] = crisp[k];
    out[k + 1] = soft[k];
    out[k + 3] = 255;
  }
  return { out, S };
}

/* ---------- the scene ---------- */

export type Frame = { yaw: number; pitch: number; cards: Record<CardId, { x: number; y: number }> };

export class VaultScene {
  private gl: WebGL2RenderingContext;
  private main: WebGLProgram;
  private depth: WebGLProgram;
  private loc = new Map<string, WebGLUniformLocation | null>();
  private shadowTex: WebGLTexture;
  private shadowFb: WebGLFramebuffer;
  private blur: WebGLProgram;
  private soft: { tex: WebGLTexture; fb: WebGLFramebuffer }[] = [];
  private bare: WebGLVertexArrayObject;
  private vaos: WebGLVertexArrayObject[] = [];
  private fixed: { vao: WebGLVertexArrayObject; count: number; mat: number }[] = [];
  private dial: { vao: WebGLVertexArrayObject; count: number; mat: number }[] = [];
  private rails: { vao: WebGLVertexArrayObject; count: number; mat: number }[] = [];
  private coin: { vao: WebGLVertexArrayObject; count: number; mat: number }[] = [];
  private wall: { vao: WebGLVertexArrayObject; count: number; mat: number };
  private inn!: Track;
  private out!: Track;
  private layout!: Layout;
  private readonly S = 1024;
  private readonly B = 512;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
      preserveDrawingBuffer: false,
      failIfMajorPerformanceCaveat: true,
    });
    if (!gl) throw new Error("WebGL2 unavailable");
    this.gl = gl;
    this.main = this.program(VS, FS);
    this.depth = this.program(VS_DEPTH, FS_DEPTH);
    this.blur = this.program(VS_BLUR, FS_BLUR);
    this.bare = gl.createVertexArray()!;
    for (let k = 0; k < 2; k++) {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, this.B, this.B);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fb = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      this.soft.push({ tex, fb });
    }

    this.shadowTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.S, this.S);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    this.shadowFb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const { out, S } = zTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, out);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);

    const wall = new Mesh();
    const W = 14;
    wall.quad(
      wall.vert([-W, -W, 0], [0, 0, 1]),
      wall.vert([W, -W, 0], [0, 0, 1]),
      wall.vert([W, W, 0], [0, 0, 1]),
      wall.vert([-W, W, 0], [0, 0, 1]),
    );
    this.wall = this.upload(wall, 0);
    this.buildDial();
    this.buildCoin();
  }

  private program(vs: string, fs: string) {
    const gl = this.gl;
    const p = gl.createProgram()!;
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const why = (gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderInfoLog(s)).join("\n");
      throw new Error(`Vault shader: ${why || gl.getProgramInfoLog(p)}`);
    }
    return p;
  }

  private u(p: WebGLProgram, name: string) {
    const key = (p === this.main ? "m:" : p === this.blur ? "b:" : "d:") + name;
    if (!this.loc.has(key)) this.loc.set(key, this.gl.getUniformLocation(p, name));
    return this.loc.get(key)!;
  }

  private upload(m: Mesh, mat: number) {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.i), gl.STATIC_DRAW);
    for (const [k, size, off] of [
      [0, 3, 0],
      [1, 3, 12],
      [2, 2, 24],
    ]) {
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, size, gl.FLOAT, false, 32, off);
    }
    gl.bindVertexArray(null);
    this.vaos.push(vao);
    return { vao, count: m.i.length, mat };
  }

  private buildDial() {
    const R = DIAL_R;
    // Back plate, then the drum the dial sits on.
    const navy = new Mesh();
    lathe(navy, [[R + 0.17, 0], ...corner(R + 0.17, 0.12, 0.04), [R * 0.9, 0.12]], 128);
    lathe(
      navy,
      [
        [R - 0.02, 0.1],
        [R - 0.02, 0.4],
      ],
      128,
    );
    // Gold bezel: rounded outside and in.
    const rim = new Mesh();
    lathe(
      rim,
      [
        [R, 0.12],
        [R, 0.36],
        ...corner(R, 0.5, 0.05),
        ...corner(R - 0.13, 0.5, 0.035, true).slice(),
        [R - 0.13, 0.4],
      ],
      160,
    );
    const bolts = new Mesh();
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * TAU;
      const m = new Mesh();
      lathe(m, [[0.036, 0], ...corner(0.036, 0.034, 0.018), [0, 0.034]], 20);
      const at = bolts.v.length / 8;
      for (let v = 0; v < m.v.length; v += 8) {
        m.v[v] += Math.cos(a) * (R + 0.085);
        m.v[v + 1] += Math.sin(a) * (R + 0.085);
        m.v[v + 2] += 0.115;
      }
      bolts.v.push(...m.v);
      bolts.i.push(...m.i.map((i) => i + at));
    }
    // Fixed marker at twelve o'clock, so the turning is readable.
    const mark = new Mesh();
    roundedBox(mark, [0, R - 0.065, 0.515], [0.018, 0.05, 0.016], 0.012, 0, 4);
    this.fixed = [
      this.upload(navy, 1),
      this.upload(rim, 2),
      this.upload(bolts, 3),
      this.upload(mark, 1),
    ];

    // Turning part: face, engraved ticks, knurled grip, cap with the Z.
    const face = new Mesh();
    lathe(
      face,
      [
        [R - 0.13, 0.33],
        [R - 0.16, 0.35],
        ...Array.from({ length: 13 }, (_, k): [number, number] => {
          const x = (R - 0.18) * (1 - k / 12);
          return [x, 0.45 - 0.1 * (x / (R - 0.18)) ** 2];
        }),
      ],
      128,
    );
    const ticks = new Mesh();
    for (let k = 0; k < 60; k++) {
      const a = (k / 60) * TAU;
      const big = k % 5 === 0;
      const len = big ? 0.085 : 0.042;
      const r = R - 0.225 - len;
      const tilt = 0.45 - 0.1 * (r / (R - 0.18)) ** 2 + 0.006;
      roundedBox(
        ticks,
        [Math.cos(a) * r, Math.sin(a) * r, tilt - 0.006],
        [len, big ? 0.014 : 0.0075, 0.009],
        0.007,
        a,
        2,
      );
    }
    const grip = new Mesh();
    lathe(grip, [[0.6, 0.4], [0.6, 0.42], ...corner(0.6, 0.45, 0.02), [0.55, 0.45]], 96);
    lathe(
      grip,
      [[0.55, 0.42], [0.55, 0.62], ...corner(0.55, 0.68, 0.04), [0.47, 0.68]],
      480,
      (a) => 0.011 * Math.cos(a * 60),
    );
    const ring = new Mesh();
    lathe(
      ring,
      [[0.5, 0.66], ...corner(0.5, 0.7, 0.02), ...corner(0.445, 0.7, 0.012, true), [0.445, 0.67]],
      96,
    );
    const cap = new Mesh();
    lathe(
      cap,
      [
        [0.45, 0.68],
        [0.34, 0.69],
        [0.2, 0.698],
        [0.1, 0.701],
        [0, 0.702],
      ],
      96,
    );
    this.dial = [
      this.upload(face, 1),
      this.upload(ticks, 3),
      this.upload(grip, 3),
      this.upload(ring, 2),
      this.upload(cap, 4),
    ];
  }

  private buildCoin() {
    const m = new Mesh();
    const h = 0.038;
    const reed = (a: number) => 0.0022 * Math.cos(a * 70);
    lathe(
      m,
      [
        [COIN_R, -h + 0.012],
        [COIN_R, h - 0.012],
      ],
      280,
      reed,
    );
    for (const s of [1, -1]) {
      const f = new Mesh();
      lathe(
        f,
        [
          ...corner(COIN_R, h, 0.012),
          [COIN_R * 0.88, h],
          [COIN_R * 0.84, h - 0.009],
          [0, h - 0.009],
        ],
        96,
      );
      const at = m.v.length / 8;
      if (s < 0)
        for (let v = 0; v < f.v.length; v += 8) {
          f.v[v + 1] *= -1;
          f.v[v + 2] *= -1;
          f.v[v + 4] *= -1;
          f.v[v + 5] *= -1;
        }
      m.v.push(...f.v);
      m.i.push(...f.i.map((i) => i + at));
    }
    this.coin = [this.upload(m, 5)];
  }

  private setLayout(l: Layout) {
    if (this.layout === l) return;
    this.layout = l;
    const gl = this.gl;
    for (const r of this.rails) gl.deleteVertexArray(r.vao);
    this.inn = makeTrack(l.inn, COIN_R + 0.018);
    this.out = makeTrack(l.out, COIN_R + 0.018);
    const link = makeTrack(l.link, 0);
    const gold = new Mesh();
    for (const t of [this.inn, this.out])
      for (const dz of [-0.06, 0.06]) {
        const pts = t.rail
          .filter((p) => Math.hypot(p[0], p[1]) > DIAL_R + 0.04)
          .map((p) => [p[0], p[1], p[2] + dz] as V3);
        tube(gold, pts, 0.027);
        ball(gold, pts[0], 0.036);
        ball(gold, pts[pts.length - 1], 0.03);
      }
    tube(
      gold,
      link.points.filter((p) => Math.hypot(p[0], p[1]) > DIAL_R - 0.03),
      0.027,
    );
    ball(gold, link.points[0], 0.045);
    // Pins that hold the rails off the wall.
    const pin = (p: V3, z: number) => {
      tube(
        gold,
        [
          [p[0], p[1], 0],
          [p[0], p[1], z / 2],
          [p[0], p[1], z],
        ],
        0.017,
        10,
      );
      const foot = new Mesh();
      lathe(foot, [[0.05, 0], ...corner(0.05, 0.02, 0.012), [0, 0.02]], 24);
      const at = gold.v.length / 8;
      for (let v = 0; v < foot.v.length; v += 8) {
        foot.v[v] += p[0];
        foot.v[v + 1] += p[1];
      }
      gold.v.push(...foot.v);
      gold.i.push(...foot.i.map((i) => i + at));
    };
    for (const [t, ks] of [
      [this.inn, [12, 42]],
      [this.out, [50, 80]],
    ] as const)
      for (const k of ks) pin(t.rail[k], t.rail[k][2]);
    pin(link.points[30], link.points[30][2]);

    // Brushed gold housings where the rails meet the dial.
    const gates = new Mesh();
    for (const t of [this.inn, this.out]) {
      const k = t.points.findIndex((p, i) => {
        const q = t.points[i + 1] ?? p;
        const a = Math.hypot(p[0], p[1]) - (DIAL_R + 0.1);
        const b = Math.hypot(q[0], q[1]) - (DIAL_R + 0.1);
        return a === 0 || a * b < 0;
      });
      const p = t.points[Math.max(0, k)];
      const q = t.points[Math.max(0, k) + 1];
      roundedBox(
        gates,
        [p[0], p[1] - 0.01, 0.25],
        [0.1, 0.33, 0.17],
        0.05,
        Math.atan2(q[1] - p[1], q[0] - p[0]),
        10,
      );
    }
    this.rails = [this.upload(gold, 6), this.upload(gates, 2)];
  }

  /** Draws one moment. `t` runs 0..1 through the loop. */
  render(t: number, yaw: number, pitch = PITCH): Frame {
    const gl = this.gl;
    const { width: w, height: h } = this.canvas;
    this.setLayout(w / h > 1 ? WIDE : TALL);
    const l = this.layout;
    const s = story(t);
    const track = s.phase === "in" ? this.inn : this.out;
    const along = s.phase === "in" ? s.inn : s.out;
    const p = track.at(along);
    // Rolls without slipping; the run out finishes with the Z upright.
    const rest = s.phase === "in" ? this.inn.length : this.out.length;
    const spin = (rest - along * track.length) / COIN_R;
    const items = [
      ...this.fixed.map((d) => ({ ...d, m: place(0, 0, 0, 0) })),
      ...this.rails.map((d) => ({ ...d, m: place(0, 0, 0, 0) })),
      ...this.dial.map((d) => ({ ...d, m: place(0, 0, 0, -s.turn) })),
      ...this.coin.map((d) => ({
        ...d,
        m: place(p[0], p[1], p[2], spin, Math.max(0.001, s.show)),
      })),
    ];

    const ext = Math.max(l.halfHeight, l.halfHeight * l.aspect) + 0.6;
    const side = norm(cross([0, 1, 0], LIGHT));
    const up = cross(LIGHT, side);
    // prettier-ignore
    const light = new Float32Array([
      side[0] / ext, up[0] / ext, -LIGHT[0] / 8, 0,
      side[1] / ext, up[1] / ext, -LIGHT[1] / 8, 0,
      side[2] / ext, up[2] / ext, -LIGHT[2] / 8, 0,
      0, 0, 0, 1,
    ]);

    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
    gl.viewport(0, 0, this.S, this.S);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.depth);
    gl.uniformMatrix4fv(this.u(this.depth, "uL"), false, light);
    for (const it of items) {
      gl.uniformMatrix4fv(this.u(this.depth, "uM"), false, it.m);
      gl.bindVertexArray(it.vao);
      gl.drawElements(gl.TRIANGLES, it.count, gl.UNSIGNED_INT, 0);
    }

    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.blur);
    gl.bindVertexArray(this.bare);
    gl.viewport(0, 0, this.B, this.B);
    gl.uniform1i(this.u(this.blur, "uShadow"), 0);
    gl.uniform1i(this.u(this.blur, "uSoft"), 2);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    for (const k of [0, 1]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.soft[k].fb);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, k ? this.soft[0].tex : null);
      // Same softness in scene units whatever the layout's extent.
      const step = 0.026 / (ext * 2);
      gl.uniform2f(this.u(this.blur, "uStep"), k ? 0 : step, k ? step : 0);
      gl.uniform1i(this.u(this.blur, "uFirst"), k ? 0 : 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.soft[1].tex);
    gl.enable(gl.DEPTH_TEST);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.main);
    const dist = eyeDistance(l);
    const V = view(yaw, pitch, dist);
    const m = this.main;
    gl.uniformMatrix4fv(this.u(m, "uVP"), false, mul(perspective(l), V));
    gl.uniformMatrix4fv(this.u(m, "uL"), false, light);
    gl.uniform3f(this.u(m, "uEye"), V[2] * dist, V[6] * dist, V[10] * dist);
    gl.uniform3f(this.u(m, "uLight"), ...LIGHT);
    gl.uniform1i(this.u(m, "uShadow"), 0);
    gl.uniform1i(this.u(m, "uZ"), 1);
    gl.uniform1i(this.u(m, "uSoft"), 2);
    gl.uniform1f(this.u(m, "uFade"), 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    for (const it of [{ ...this.wall, m: place(0, 0, 0, 0) }, ...items]) {
      gl.uniformMatrix4fv(this.u(m, "uM"), false, it.m);
      gl.uniform1i(this.u(m, "uMat"), it.mat);
      gl.bindVertexArray(it.vao);
      gl.drawElements(gl.TRIANGLES, it.count, gl.UNSIGNED_INT, 0);
    }
    gl.bindVertexArray(null);

    const cards = Object.fromEntries(
      Object.entries(l.cards).map(([id, at]) => [id, project(l, at, yaw, pitch)]),
    ) as Frame["cards"];
    return { yaw, pitch, cards };
  }

  dispose() {
    for (const v of this.vaos) this.gl.deleteVertexArray(v);
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
