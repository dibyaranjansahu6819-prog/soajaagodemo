import { useEffect, useRef } from 'react';

/**
 * SkyShader — slow drifting clouds (WebGL1, no dependencies).
 *  day   → light-blue sky with soft white clouds (like the reference recording)
 *  night → deep navy sky, twinkling stars, a moon glow top-right and dim moonlit clouds
 * `night` cross-fades smoothly. Fills its parent (use a fixed, full-screen wrapper).
 */

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

const FRAG = `precision mediump float;
uniform vec2 u_res;
uniform float u_time;
uniform float u_night;

float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<6;i++){v+=a*noise(p);p=p*2.02+vec2(11.7,5.3);a*=.5;}return v;}

void main(){
  vec2 uv=gl_FragCoord.xy/u_res;
  float asp=u_res.x/u_res.y;
  vec2 p=vec2(uv.x*asp,uv.y)*2.2;
  float t=u_time;
  vec2 q=p+vec2(t*.018,t*.004);
  float w=fbm(q*.7+vec2(0.,t*.01));
  float n=fbm(q+w*.9);
  float cloud=smoothstep(.34,.70,n);

  // day
  vec3 skyD=mix(vec3(.50,.79,.91),vec3(.60,.85,.95),uv.y);
  vec3 day=mix(skyD,vec3(.975),cloud);

  // night
  vec3 skyN=mix(vec3(.025,.04,.11),vec3(.06,.09,.21),uv.y);
  vec2 g=gl_FragCoord.xy/7.;
  vec2 id=floor(g);
  float h=hash(id);
  vec2 c=fract(g)-.5-(vec2(hash(id+3.1),hash(id+7.7))-.5)*.6;
  float star=step(.985,h)*smoothstep(.16,.0,length(c))*(.55+.45*sin(t*1.7+h*60.));
  float m=length((uv-vec2(.86,.84))*vec2(asp,1.));
  vec3 night=skyN+vec3(.45,.52,.75)*.32*exp(-m*5.)+vec3(star)*(1.-cloud*.9);
  night=mix(night,vec3(.20,.25,.39)+vec3(.12,.12,.10)*exp(-m*3.),cloud*.6);

  gl_FragColor=vec4(mix(day,night,u_night),1.);
}`;

export default function SkyShader({ night = false, className }: { night?: boolean; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetRef = useRef(night ? 1 : 0);
  const kickRef = useRef<() => void>(() => {});

  useEffect(() => {
    targetRef.current = night ? 1 : 0;
    kickRef.current();
  }, [night]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext('webgl', { antialias: false, premultipliedAlpha: false });
    if (!canvas || !gl) return;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uNight = gl.getUniformLocation(prog, 'u_night');

    // Reduced motion: keep a very slow drift (a static sky reads as broken) at 40 % speed.
    const pace = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0.4 : 1;
    const SCALE = 0.5; // clouds are soft — half resolution keeps it cheap
    let mix = targetRef.current;
    let raf = 0;
    let last = performance.now();
    let clock = 20;

    const resize = () => {
      const w = Math.max(1, Math.round(canvas.clientWidth * SCALE));
      const h = Math.max(1, Math.round(canvas.clientHeight * SCALE));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock += dt * pace;
      mix += (targetRef.current - mix) * (1 - Math.exp(-dt * 4));
      resize();
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, clock);
      gl.uniform1f(uNight, mix);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!document.hidden) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    kickRef.current = kick;
    const onVis = () => !document.hidden && kick();
    document.addEventListener('visibilitychange', onVis);
    const ro = new ResizeObserver(kick);
    ro.observe(canvas);
    kick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      kickRef.current = () => {};
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} style={{ display: 'block', width: '100%', height: '100%' }} aria-hidden="true" />;
}
