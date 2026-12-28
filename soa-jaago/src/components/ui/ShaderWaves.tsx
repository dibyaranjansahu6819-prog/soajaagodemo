import { isScrollCalm, onScrollCalmChange } from "../../lib/scrollCalm"
import { useEffect, useRef } from 'react';
import { JAAGO_WAVE_COLORS } from './waveColors';

/**
 * ShaderWaves — 21st.dev Shader Builder "Waves" preset (zero-dependency WebGL),
 * adapted for SOA JAAGO:
 *  • palette: near-black bottom replaced by a dark blue (white → sky → blue → dark blue)
 *  • speed 30 % of the export (timeScale −0.67 → −0.20), drift 0.40
 *  • colours / speed / drift / grain / vignette exposed as props
 * Fills its parent: <div style={{position:'fixed', inset:0}}><ShaderWaves /></div>
 */

const VERT = `attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}`

const FRAG = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec3 u_colors[8];
// Seven packed vectors + eight colour vectors = 15 fragment uniform vectors,
// one below WebGL1's guaranteed minimum. Macros preserve the public u_* API.
uniform vec4 u_scene;      // resolution.xy, time, colour count
uniform vec4 u_shape;      // scale, intensity, paramA, warp
uniform vec4 u_surface;    // detail, contrast, brightness, saturation
uniform vec4 u_finish;     // hue, vignette, blur, grain
uniform vec4 u_transform;  // seed, rotation, drift, OKLab toggle
uniform vec4 u_space;      // offset.xy, pointer.xy
uniform vec4 u_cursor;

#define u_resolution u_scene.xy
#define u_time u_scene.z
#define u_colorCount u_scene.w
#define u_scale u_shape.x
#define u_intensity u_shape.y
#define u_paramA u_shape.z
#define u_warp u_shape.w
#define u_detail u_surface.x
#define u_contrast u_surface.y
#define u_brightness u_surface.z
#define u_saturation u_surface.w
#define u_hue u_finish.x
#define u_vignette u_finish.y
#define u_blur u_finish.z
#define u_grain u_finish.w
#ifdef GL_FRAGMENT_PRECISION_HIGH
#define u_seed u_transform.x
#else
// Keep hash inputs inside mediump's guaranteed ±2^14 range.
#define u_seed mod(u_transform.x, 31.0)
#endif
#define u_rotate u_transform.y
#define u_drift u_transform.z
#define u_oklab u_transform.w
#define u_offset u_space.xy
#define u_mouse u_space.zw
#define u_cursorPresence u_cursor.x
#define u_cursorEffect u_cursor.y
#define u_cursorStrength u_cursor.z
#define u_cursorRadius u_cursor.w

float hash21(vec2 p) {
#ifndef GL_FRAGMENT_PRECISION_HIGH
  p = mod(p, 31.0);
#endif
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

// Even, un-structured white noise for film grain (Dave Hoskins hash12). The
// multiply hash above is fine for value noise but shows a faint axis-aligned
// mesh at integer fragment coords, which reads as a net over flat areas.
float grainHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
#ifndef GL_FRAGMENT_PRECISION_HIGH
  p = mod(p, 31.0);
#endif
  float n = sin(dot(p, vec2(41.0, 289.0)));
  return fract(vec2(15731.743, 7892.321) * n);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.0, 9.2);
    a *= 0.5;
  }
  return v;
}

// --- OKLab colour mixing (perceptual), gated by u_oklab -----------------------
vec3 srgbToLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)),
    step(0.04045, c));
}
vec3 linearToSrgb(vec3 c) {
  // max() guards the sRGB branch: out-of-gamut OKLab interpolations can send a
  // channel negative, and pow(negative, …) is NaN which mix()/step() would
  // then propagate. The linear branch clips such channels to 0 downstream.
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
    step(0.0031308, c));
}
vec3 linToOklab(vec3 c) {
  float l = 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b;
  float m = 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b;
  float s = 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b;
  l = pow(max(l, 0.0), 1.0 / 3.0);
  m = pow(max(m, 0.0), 1.0 / 3.0);
  s = pow(max(s, 0.0), 1.0 / 3.0);
  return vec3(
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s);
}
vec3 oklabToLin(vec3 c) {
  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  l = l * l * l; m = m * m * m; s = s * s * s;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);
}
vec3 mixColour(vec3 a, vec3 b, float t) {
  if (u_oklab > 0.5) {
    vec3 la = linToOklab(srgbToLinear(a));
    vec3 lb = linToOklab(srgbToLinear(b));
    return clamp(linearToSrgb(oklabToLin(mix(la, lb, t))), 0.0, 1.0);
  }
  return mix(a, b, t);
}

// Mix through the recipe colours; x is clamped to 0..1. WebGL1 forbids
// dynamic uniform indexing in fragment shaders, hence the constant loop.
vec3 palette(float x) {
  float n = max(u_colorCount - 1.0, 1.0);
  float f = clamp(x, 0.0, 1.0) * n;
  vec3 col = u_colors[0];
  for (int i = 0; i < 7; i++) {
    if (float(i) < n)
      col = mixColour(col, u_colors[i + 1],
        smoothstep(0.0, 1.0, clamp(f - float(i), 0.0, 1.0)));
  }
  return col;
}

vec3 hueRotate(vec3 col, float a) {
  const mat3 toYIQ = mat3(0.299, 0.596, 0.211,
                          0.587, -0.274, -0.523,
                          0.114, -0.322, 0.312);
  const mat3 toRGB = mat3(1.0, 1.0, 1.0,
                          0.956, -0.272, -1.106,
                          0.621, -0.647, 1.703);
  vec3 yiq = toYIQ * col;
  float ca = cos(a), sa = sin(a);
  yiq = vec3(yiq.x, yiq.y * ca - yiq.z * sa, yiq.y * sa + yiq.z * ca);
  return toRGB * yiq;
}

vec3 shade(vec2 uv, vec2 p, float t) {
  float y = uv.y
    + sin(uv.x * (3.0 + u_intensity * 9.0) + t * 0.8) * 0.08
    + (fbm(p * 2.0 + t * 0.1) - 0.5) * u_intensity * 0.6;
  return palette(y);
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  vec2 screenUv = uv;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_resolution.xy)
    / min(u_resolution.x, u_resolution.y);
  float cursorMask = 0.0;

  // Cursor modes 1–3 are local distortions. Push shifts the same screen-space
  // coordinates before field transforms, so Zoom/Rotate don't change its feel.
  if (u_cursorPresence > 0.001) {
    // u_mouse is normalized to -1..1 in canvas space. Convert it to the same
    // aspect-corrected screen space as p so effects stay under the cursor.
    vec2 cursor = (0.5 * u_mouse * u_resolution.xy)
      / min(u_resolution.x, u_resolution.y);
    vec2 cursorDelta = p - cursor;
    if (u_cursorEffect < 0.5) {
      p += cursor * u_cursorPresence * u_cursorStrength * 0.55;
    } else {
      float cursorDistance = length(cursorDelta);
      vec2 cursorDirection = cursorDelta / max(cursorDistance, 0.0001);
      cursorMask = u_cursorPresence
        * (1.0 - smoothstep(0.0, u_cursorRadius, cursorDistance));
      if (u_cursorEffect < 1.5) {
        p -= cursorDirection * cursorMask * u_cursorStrength * 0.24;
      } else if (u_cursorEffect < 2.5) {
        float cursorAngle = cursorMask * u_cursorStrength * 2.2;
        float cc = cos(cursorAngle), cs = sin(cursorAngle);
        p = cursor + mat2(cc, -cs, cs, cc) * cursorDelta;
      } else if (u_cursorEffect < 3.5) {
        float ripple = sin(
          cursorDistance / max(u_cursorRadius, 0.001) * 18.0 - u_time * 5.0);
        p -= cursorDirection * ripple * cursorMask * u_cursorStrength * 0.07;
      }
    }
  }

  // Keep presets that read uv (rather than p) in the same warped space.
  uv = p * min(u_resolution.x, u_resolution.y) / u_resolution.xy + 0.5;
  p *= u_scale;
  // Field transform: rotate, pan, pointer push, slow drift.
  if (abs(u_rotate) > 0.0001) {
    float cr = cos(u_rotate), sr = sin(u_rotate);
    p = mat2(cr, -sr, sr, cr) * p;
  }
  p += u_offset;
  if (u_drift > 0.0001)
    p += u_drift * vec2(sin(u_time * 0.31), cos(u_time * 0.23));
  // Organic domain warp.
  if (u_warp > 0.0) {
    p += u_warp * (vec2(
      fbm(p * u_detail + u_seed),
      fbm(p * u_detail + vec2(5.2, 1.3))) - 0.5);
  }
  // Shade, with an optional soft 5-tap blur.
  vec3 col;
  if (u_blur > 0.0) {
    float e = u_blur;
    float pe = e * u_scale;
    vec2 uvE = vec2(e) * min(u_resolution.x, u_resolution.y) / u_resolution.xy;
    col  = shade(uv, p, u_time) * 0.36;
    col += shade(uv + vec2(uvE.x, 0.0), p + vec2(pe, 0.0), u_time) * 0.16;
    col += shade(uv - vec2(uvE.x, 0.0), p - vec2(pe, 0.0), u_time) * 0.16;
    col += shade(uv + vec2(0.0, uvE.y), p + vec2(0.0, pe), u_time) * 0.16;
    col += shade(uv - vec2(0.0, uvE.y), p - vec2(0.0, pe), u_time) * 0.16;
  } else {
    col = shade(uv, p, u_time);
  }
  // Post: contrast, saturation, hue, brightness, vignette, grain.
  if (abs(u_contrast - 1.0) > 0.0001)
    col = (col - 0.5) * u_contrast + 0.5;
  if (abs(u_saturation - 1.0) > 0.0001) {
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(luma), col, u_saturation);
  }
  if (abs(u_hue) > 0.0001)
    col = hueRotate(col, u_hue);
  if (abs(u_brightness) > 0.0001)
    col += u_brightness;
  if (u_vignette > 0.0001) {
    float vd = length(screenUv - 0.5) * 1.41421356;
    col *= 1.0 - u_vignette * smoothstep(0.35, 1.0, vd);
  }
  if (u_cursorPresence > 0.001 && u_cursorEffect > 3.5)
    col += (vec3(0.18) + col * 0.12) * cursorMask * u_cursorStrength;
  if (u_grain > 0.0001)
    col += (grainHash(
      gl_FragCoord.xy + vec2(u_seed * 17.0, u_seed * 31.0)) - 0.5) * u_grain;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

type RGB = [number, number, number];

const hex = (h: string): RGB => {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/**
 * Bottom → top. Exported preset was #031c26 (near black), #1b6ca8, #5ad2f4, #eaf9ff.
 * JAAGO version: dark blue only in a thin bottom band, then blue → sky → white,
 * so dark section headings stay readable over most of the screen.
 */

const BASE = {
  scale: 2.0,
  intensity: 0.54,
  paramA: 0.47,
  warp: 0.042,
  detail: 1.536,
  contrast: 1.158,
  brightness: 0.0,
  saturation: 1.0,
  hue: 0.0,
  blur: 0.002,
  seed: 4012.0,
  rotate: 5.6549,
  offsetX: 0.11,
  offsetY: -0.19,
  cursorEnabled: false,
  cursorEffect: 2.0,
  cursorStrength: 0.65,
  cursorRadius: 0.46,
  oklab: 0.0,
};

/** Exported animation speed; `speed` prop multiplies this (0.3 = 30 %). */
const EXPORT_TIME_SCALE = -0.67;

export interface ShaderWavesProps {
  className?: string;
  /** Multiplier of the exported animation speed (default 0.3 = 30 %). */
  speed?: number;
  /** Slow positional drift of the whole field (default 0.4). */
  drift?: number;
  /** 2–8 hex colours, bottom → top. */
  colors?: string[];
  vignette?: number;
  grain?: number;
}

const pendingContextReleases = new WeakMap<HTMLCanvasElement, number>()

export default function ShaderWaves({
  className,
  speed = 0.3,
  drift = 0.4,
  colors = JAAGO_WAVE_COLORS,
  vignette = 0.21,
  grain = 0.101,
}: ShaderWavesProps) {
  const colorKey = colors.join(',');
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvasEl = canvasRef.current
    if (!canvasEl) return
    const canvas: HTMLCanvasElement = canvasEl
    const pendingRelease = pendingContextReleases.get(canvas)
    if (pendingRelease !== undefined) window.clearTimeout(pendingRelease)
    pendingContextReleases.delete(canvas)
    const glCtx = canvas.getContext("webgl", { antialias: false })
    if (!glCtx) return
    const gl: WebGLRenderingContext = glCtx

    const palette = colorKey.split(',').slice(0, 8).map(hex)
    const padded: RGB[] = Array.from({ length: 8 }, (_, i) => palette[Math.min(i, palette.length - 1)])
    const UNIFORMS = {
      ...BASE,
      colors: padded,
      colorCount: palette.length,
      vignette,
      grain,
      drift,
      timeScale: EXPORT_TIME_SCALE * speed,
    }

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      return s
    }
    const program = gl.createProgram()!
    const vertexShader = compile(gl.VERTEX_SHADER, VERT)
    const fragmentShader = compile(gl.FRAGMENT_SHADER, FRAG)
    gl.attachShader(program, vertexShader)
    gl.attachShader(program, fragmentShader)
    gl.linkProgram(program)
    gl.deleteShader(vertexShader)
    gl.deleteShader(fragmentShader)
    // Shader compile/link can take a long, blocking moment on slow devices (and on software WebGL).
    // Where the browser supports KHR_parallel_shader_compile, it compiles in the background and we
    // poll once per frame until the program is ready, so the page stays responsive meanwhile.
    // Without the extension, setup continues immediately exactly as before.
    const parallel = gl.getExtension("KHR_parallel_shader_compile") as { COMPLETION_STATUS_KHR: number } | null
    let cancelled = false
    let pollRaf = 0
    let teardown: (() => void) | undefined
    const begin = () => {
      if (!cancelled) teardown = run()
    }
    if (parallel) {
      const poll = () => {
        if (cancelled) return
        if (gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) begin()
        else pollRaf = requestAnimationFrame(poll)
      }
      poll()
    } else {
      begin()
    }
    return () => {
      cancelled = true
      cancelAnimationFrame(pollRaf)
      if (teardown) teardown()
      else gl.deleteProgram(program)
    }

    function run() {
      gl.useProgram(program)

      const buf = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW,
      )
      const loc = gl.getAttribLocation(program, "a_position")
      gl.enableVertexAttribArray(loc)
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

      const uni = {
        colors: gl.getUniformLocation(program, "u_colors"),
        scene: gl.getUniformLocation(program, "u_scene"),
        shape: gl.getUniformLocation(program, "u_shape"),
        surface: gl.getUniformLocation(program, "u_surface"),
        finish: gl.getUniformLocation(program, "u_finish"),
        transform: gl.getUniformLocation(program, "u_transform"),
        space: gl.getUniformLocation(program, "u_space"),
        cursor: gl.getUniformLocation(program, "u_cursor"),
      }
      gl.uniform3fv(uni.colors, new Float32Array(UNIFORMS.colors.flat()))
      gl.uniform4f(
        uni.shape,
        UNIFORMS.scale,
        UNIFORMS.intensity,
        UNIFORMS.paramA,
        UNIFORMS.warp,
      )
      gl.uniform4f(
        uni.surface,
        UNIFORMS.detail,
        UNIFORMS.contrast,
        UNIFORMS.brightness,
        UNIFORMS.saturation,
      )
      gl.uniform4f(
        uni.finish,
        UNIFORMS.hue,
        UNIFORMS.vignette,
        UNIFORMS.blur,
        UNIFORMS.grain,
      )
      gl.uniform4f(
        uni.transform,
        UNIFORMS.seed,
        UNIFORMS.rotate,
        UNIFORMS.drift,
        UNIFORMS.oklab,
      )
      gl.uniform4f(
        uni.cursor,
        0,
        UNIFORMS.cursorEffect,
        UNIFORMS.cursorStrength,
        UNIFORMS.cursorRadius,
      )

      let targetX = 0
      let targetY = 0
      let targetPresence = 0
      let mouseX = 0
      let mouseY = 0
      let cursorPresence = 0
      let pointerKnown = false
      let pointerClientX = 0
      let pointerClientY = 0
      let bounds = canvas.getBoundingClientRect()
      let raf = 0
      let lastNow: number | null = null
      let visible = document.visibilityState === "visible"
      let inView = true
      let disposed = false
      const start = performance.now()
      const timeAnimated = Math.abs(UNIFORMS.timeScale) > 0.0001
      // Phones and touch screens: the waves are a soft, blurred gradient, so a smaller drawing buffer
      // (upscaled by the browser) looks the same and costs a fraction of the GPU/CPU per frame.
      // They also animate at 30 fps there instead of 60.
      const compact = window.matchMedia("(max-width: 900px), (pointer: coarse)").matches
      // Desktop: the waves are soft gradients, so ~1.1 MP upscaled is indistinguishable from full resolution, and
      // 45 fps is plenty for a slow drift. Both leave the GPU and main thread free, so scrolling stays smooth.
      const pixelBudget = compact ? 600_000 : 1_100_000
      const minFrameMs = compact ? 1000 / 30 - 2 : 1000 / 45 - 2
      let lastDraw = -Infinity
      let pausedMs = 0
      let calmSince = 0
      const stopCalmWatch = onScrollCalmChange((calm) => {
        if (!calm) requestRender()
      })

      const resizeCanvas = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const rawWidth = Math.max(1, Math.round(bounds.width * dpr))
        const rawHeight = Math.max(1, Math.round(bounds.height * dpr))
        const pixelScale = Math.min(
          1,
          Math.sqrt(pixelBudget / Math.max(1, rawWidth * rawHeight)),
        )
        const width = Math.max(1, Math.round(rawWidth * pixelScale))
        const height = Math.max(1, Math.round(rawHeight * pixelScale))
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width
          canvas.height = height
          gl.viewport(0, 0, width, height)
        }
      }

      function requestRender() {
        if (!disposed && visible && inView && raf === 0) {
          raf = requestAnimationFrame(render)
        }
      }

      const updatePointerTarget = () => {
        if (!pointerKnown) return
        if (bounds.width === 0 || bounds.height === 0) return
        const inside =
          pointerClientX >= bounds.left &&
          pointerClientX <= bounds.right &&
          pointerClientY >= bounds.top &&
          pointerClientY <= bounds.bottom
        if (!inside) {
          targetPresence = 0
          requestRender()
          return
        }
        const nextX = ((pointerClientX - bounds.left) / bounds.width) * 2 - 1
        const nextY = -(((pointerClientY - bounds.top) / bounds.height) * 2 - 1)
        if (targetPresence === 0 && cursorPresence < 0.01) {
          mouseX = nextX
          mouseY = nextY
        }
        targetX = nextX
        targetY = nextY
        targetPresence = 1
        requestRender()
      }
      const onPointerMove = (event: PointerEvent) => {
        pointerKnown = true
        pointerClientX = event.clientX
        pointerClientY = event.clientY
        bounds = canvas.getBoundingClientRect()
        updatePointerTarget()
      }
      const onPointerLeave = () => {
        pointerKnown = false
        targetPresence = 0
        requestRender()
      }
      const updateLayout = () => {
        bounds = canvas.getBoundingClientRect()
        resizeCanvas()
        updatePointerTarget()
        requestRender()
      }
      window.addEventListener("resize", updateLayout)
      if (UNIFORMS.cursorEnabled) {
        window.addEventListener("pointermove", onPointerMove, { passive: true })
        window.addEventListener("pointercancel", onPointerLeave)
        window.addEventListener("scroll", updateLayout, true)
        window.addEventListener("blur", onPointerLeave)
        document.documentElement.addEventListener("pointerleave", onPointerLeave)
      }

      const resizeObserver = new ResizeObserver(updateLayout)
      resizeObserver.observe(canvas)
      const intersectionObserver = new IntersectionObserver(([entry]) => {
        inView = entry?.isIntersecting ?? true
        if (inView) requestRender()
        else if (raf !== 0) {
          cancelAnimationFrame(raf)
          raf = 0
          lastNow = null
        }
      })
      intersectionObserver.observe(canvas)
      const onVisibilityChange = () => {
        visible = document.visibilityState === "visible"
        if (visible) requestRender()
        else if (raf !== 0) {
          cancelAnimationFrame(raf)
          raf = 0
          lastNow = null
        }
      }
      document.addEventListener("visibilitychange", onVisibilityChange)

      function render(now: number) {
        raf = 0
        if (disposed || !visible || !inView) return
        // paused while the hero shrinks (lib/scrollCalm.ts); the clock stops too, so the waves resume where they were
        if (isScrollCalm()) {
          if (!calmSince) calmSince = now
          return
        }
        if (calmSince) {
          pausedMs += now - calmSince
          calmSince = 0
          lastNow = null
        }
        if (now - lastDraw < minFrameMs) {
          requestRender()
          return
        }
        lastDraw = now
        const dt = lastNow === null ? 0 : Math.min((now - lastNow) / 1000, 0.1)
        lastNow = now
        const follow = 1 - Math.exp(-12 * dt)
        mouseX += (targetX - mouseX) * follow
        mouseY += (targetY - mouseY) * follow
        cursorPresence += (targetPresence - cursorPresence) * follow
        resizeCanvas()
        const width = canvas.width
        const height = canvas.height
        gl.uniform4f(
          uni.scene,
          width,
          height,
          ((now - start - pausedMs) / 1000) * UNIFORMS.timeScale,
          UNIFORMS.colorCount,
        )
        gl.uniform4f(
          uni.space,
          UNIFORMS.offsetX,
          UNIFORMS.offsetY,
          mouseX,
          mouseY,
        )
        gl.uniform4f(
          uni.cursor,
          UNIFORMS.cursorEnabled ? cursorPresence : 0,
          UNIFORMS.cursorEffect,
          UNIFORMS.cursorStrength,
          UNIFORMS.cursorRadius,
        )
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        const pointerSettling =
          Math.abs(targetX - mouseX) > 0.001 ||
          Math.abs(targetY - mouseY) > 0.001 ||
          Math.abs(targetPresence - cursorPresence) > 0.001
        if (timeAnimated || pointerSettling) requestRender()
        else lastNow = null
      }
      requestRender()
      return () => {
        disposed = true
        cancelAnimationFrame(raf)
        resizeObserver.disconnect()
        intersectionObserver.disconnect()
        stopCalmWatch()
        document.removeEventListener("visibilitychange", onVisibilityChange)
        window.removeEventListener("resize", updateLayout)
        if (UNIFORMS.cursorEnabled) {
          window.removeEventListener("pointermove", onPointerMove)
          window.removeEventListener("pointercancel", onPointerLeave)
          window.removeEventListener("scroll", updateLayout, true)
          window.removeEventListener("blur", onPointerLeave)
          document.documentElement.removeEventListener(
            "pointerleave",
            onPointerLeave,
          )
        }
        gl.deleteBuffer(buf)
        gl.deleteProgram(program)
        const releaseTimer = window.setTimeout(() => {
          if (pendingContextReleases.get(canvas) !== releaseTimer) return
          pendingContextReleases.delete(canvas)
          gl.getExtension("WEBGL_lose_context")?.loseContext()
          canvas.width = 1
          canvas.height = 1
        }, 0)
        pendingContextReleases.set(canvas, releaseTimer)
      }
    }
  }, [colorKey, speed, drift, vignette, grain])

  return (
    <canvas ref={canvasRef} className={className} style={{ display: "block", width: "100%", height: "100%" }} />
  )
}
