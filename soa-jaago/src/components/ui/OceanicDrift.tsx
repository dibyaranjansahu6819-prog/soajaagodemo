import { useEffect, useRef } from 'react';
import './OceanicDrift.css';

/**
 * OceanicDrift — slow, foggy, grainy ocean gradient (WebGL fragment shader).
 * Domain-warped fbm noise billows between a light surface and deeper blues,
 * like light seen from just under the water. Renders at reduced resolution
 * (it's a blur anyway) and caps at ~30fps, so it is far cheaper than a 3D
 * wave mesh. Falls back to a static CSS gradient if WebGL is unavailable.
 */

type Tone = 'light' | 'deep';

const PALETTES: Record<Tone, [string, string, string, string]> = {
  // Readable behind dark text: white surface → pale cyan → sky → soft blue
  light: ['#f8fbff', '#cff4fc', '#8fdcf5', '#9cc2f7'],
  // Matches the reference image: white → bright cyan → royal blue → navy
  deep: ['#eef7fb', '#38d3f5', '#0f5fb8', '#020b1a'],
};

export interface OceanicDriftProps {
  tone?: Tone;
  /** Animation speed multiplier (1 = default slow drift). */
  speed?: number;
  /** 0–1 overall opacity of the layer. */
  opacity?: number;
  /** 0–1 strength of the film-grain overlay. */
  grain?: number;
  /** Render scale (0.25–1). Lower = cheaper & softer. */
  resolution?: number;
  className?: string;
}

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

const FRAG = `precision mediump float;
uniform vec2 uRes;uniform float uTime;
uniform vec3 c0;uniform vec3 c1;uniform vec3 c2;uniform vec3 c3;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.02+vec2(1.7,9.2);a*=.5;}return v;}
void main(){
  vec2 uv=gl_FragCoord.xy/uRes;
  vec2 p=uv*vec2(uRes.x/uRes.y,1.)*1.7;
  float t=uTime*.035;
  vec2 q=vec2(fbm(p+vec2(0.,t)),fbm(p+vec2(5.2,1.3)-t));
  vec2 r=vec2(fbm(p+2.8*q+vec2(1.7,9.2)+.6*t),fbm(p+2.8*q+vec2(8.3,2.8)-.45*t));
  float n=fbm(p+2.4*r);
  float d=clamp((1.-uv.y)+(n-.5)*.6,0.,1.);
  vec3 col=mix(c0,c1,smoothstep(0.,.38,d));
  col=mix(col,c2,smoothstep(.34,.72,d));
  col=mix(col,c3,smoothstep(.68,1.,d));
  gl_FragColor=vec4(col,1.);
}`;

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export default function OceanicDrift({
  tone = 'light',
  speed = 1,
  opacity = 0.85,
  grain = 0.12,
  resolution = 0.5,
  className = '',
}: OceanicDriftProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const palette = PALETTES[tone];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false, alpha: false });
    if (!gl) {
      canvas.dataset.fallback = 'true';
      return;
    }

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      canvas.dataset.fallback = 'true';
      return;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'uRes');
    const uTime = gl.getUniformLocation(prog, 'uTime');
    (['c0', 'c1', 'c2', 'c3'] as const).forEach((name, i) => {
      gl.uniform3fv(gl.getUniformLocation(prog, name), hexToRgb(palette[i]));
    });

    const scale = Math.max(0.25, Math.min(1, resolution));
    const resize = () => {
      const w = Math.max(1, Math.round(canvas.clientWidth * scale));
      const h = Math.max(1, Math.round(canvas.clientHeight * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform2f(uRes, w, h);
    };
    resize();
    window.addEventListener('resize', resize);

    // Under prefers-reduced-motion the drift continues at 40% speed (it is a very slow ambient fog)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const rate = reduce ? speed * 0.4 : speed;
    const start = performance.now();
    let frame = 0;
    let lastDraw = 0;

    const draw = (now: number) => {
      gl.uniform1f(uTime, ((now - start) / 1000) * rate + 40);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const loop = (now: number) => {
      if (now - lastDraw > 33) {
        lastDraw = now;
        draw(now);
      }
      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      gl.deleteProgram(prog);
      gl.deleteBuffer(buf);
    };
  }, [palette, speed, resolution]);

  return (
    <div
      className={`oceanic-drift oceanic-drift--${tone} ${className}`.trim()}
      style={{ opacity, '--oceanic-grain': grain } as React.CSSProperties}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="oceanic-drift__canvas" />
      <div className="oceanic-drift__grain" />
    </div>
  );
}
