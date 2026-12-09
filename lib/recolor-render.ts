import { hexToRgb, type Recolor } from "./image-colors"

// Draws an image with its colour swaps (lib/image-colors) into a PNG data URL.
// The fragment shader is a port of img.ly's own recolor effect, taken from the
// engine create-omat ships (@cesdk/engine 1.80, shader "recolor" plus its
// rgb2hsp / hsp2rgb helpers): colours are compared in HSP (hue, saturation,
// perceived brightness), and a matching pixel takes the new hue and saturation
// while keeping its brightness offset from the colour it matched.
// Swaps run one after the other on each pixel, as stacked effects do there.

const MAX_SIDE = 1536
const MAX_RECOLORS = 4
const CACHE_LIMIT = 60

// create-omat sets colorMatch explicitly; the other two are the engine's
// defaults for the effect.
const COLOR_MATCH = 0.3
const BRIGHTNESS_MATCH = 1.0
const SMOOTHNESS = 0.08

const VERTEX = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`

const FRAGMENT = `
precision highp float;
uniform sampler2D u_img;
uniform vec3 u_from[${MAX_RECOLORS}];
uniform vec3 u_to[${MAX_RECOLORS}];
uniform int u_count;
uniform float u_colorMatch;
uniform float u_brightnessMatch;
uniform float u_smoothness;
varying vec2 v_uv;

const float TWO_PI = 6.28318530717958647692;
const vec3 W = vec3(0.299, 0.587, 0.114);

vec3 rgb2hsp(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  float r = c.r;
  float g = c.g;
  float b = c.b;
  float h = 0.0;
  float s = 0.0;
  float p = sqrt(dot(W, c * c));
  if (r == g && r == b) {
    return vec3(h, s, p);
  } else if (r >= g && r >= b) {
    if (b >= g) {
      h = 6.0 / 6.0 - 1.0 / 6.0 * (b - g) / (r - g);
      s = 1.0 - g / r;
    } else {
      h = 0.0 / 6.0 + 1.0 / 6.0 * (g - b) / (r - b);
      s = 1.0 - b / r;
    }
  } else if (g >= r && g >= b) {
    if (r >= b) {
      h = 2.0 / 6.0 - 1.0 / 6.0 * (r - b) / (g - b);
      s = 1.0 - b / g;
    } else {
      h = 2.0 / 6.0 + 1.0 / 6.0 * (b - r) / (g - r);
      s = 1.0 - r / g;
    }
  } else {
    if (g >= r) {
      h = 4.0 / 6.0 - 1.0 / 6.0 * (g - r) / (b - r);
      s = 1.0 - r / b;
    } else {
      h = 4.0 / 6.0 + 1.0 / 6.0 * (r - g) / (b - g);
      s = 1.0 - g / b;
    }
  }
  // Not in img.ly's shader: saturation is a ratio, so in near-black pixels
  // it swings wildly on compression noise (create-omat's designs are lossless
  // PNGs, ours are WebP). Very dark pixels count as grey, so a black area
  // recolours as one piece.
  s *= smoothstep(0.02, 0.12, max(max(r, g), b));
  return clamp(vec3(h, s, p), 0.0, 1.0);
}

vec3 hsp2rgb(vec3 c) {
  float h = c.x;
  float s = c.y;
  float p = c.z;
  float r = 0.0;
  float g = 0.0;
  float b = 0.0;
  float minOverMax = 1.0 - s;
  float part;
  float PR = W.r;
  float PG = W.g;
  float PB = W.b;

  if (minOverMax > 0.0) {
    if (h < 1.0 / 6.0) {
      h = 6.0 * (h - 0.0 / 6.0);
      part = 1.0 + h * (1.0 / minOverMax - 1.0);
      b = p / sqrt(PR / minOverMax / minOverMax + PG * part * part + PB);
      r = b / minOverMax;
      g = b + h * (r - b);
    } else if (h < 2.0 / 6.0) {
      h = 6.0 * (-h + 2.0 / 6.0);
      part = 1.0 + h * (1.0 / minOverMax - 1.0);
      b = p / sqrt(PG / minOverMax / minOverMax + PR * part * part + PB);
      g = b / minOverMax;
      r = b + h * (g - b);
    } else if (h < 3.0 / 6.0) {
      h = 6.0 * (h - 2.0 / 6.0);
      part = 1.0 + h * (1.0 / minOverMax - 1.0);
      r = p / sqrt(PG / minOverMax / minOverMax + PB * part * part + PR);
      g = r / minOverMax;
      b = r + h * (g - r);
    } else if (h < 4.0 / 6.0) {
      h = 6.0 * (-h + 4.0 / 6.0);
      part = 1.0 + h * (1.0 / minOverMax - 1.0);
      r = p / sqrt(PB / minOverMax / minOverMax + PG * part * part + PR);
      b = r / minOverMax;
      g = r + h * (b - r);
    } else if (h < 5.0 / 6.0) {
      h = 6.0 * (h - 4.0 / 6.0);
      part = 1.0 + h * (1.0 / minOverMax - 1.0);
      g = p / sqrt(PB / minOverMax / minOverMax + PR * part * part + PG);
      b = g / minOverMax;
      r = g + h * (b - g);
    } else {
      h = 6.0 * (-h + 6.0 / 6.0);
      part = 1.0 + h * (1.0 / minOverMax - 1.0);
      g = p / sqrt(PR / minOverMax / minOverMax + PB * part * part + PG);
      r = g / minOverMax;
      b = g + h * (r - g);
    }
  } else {
    if (h < 1.0 / 6.0) {
      h = 6.0 * (h - 0.0 / 6.0);
      r = sqrt(p * p / (PR + PG * h * h));
      g = r * h;
      b = 0.0;
    } else if (h < 2.0 / 6.0) {
      h = 6.0 * (-h + 2.0 / 6.0);
      g = sqrt(p * p / (PG + PR * h * h));
      r = g * h;
      b = 0.0;
    } else if (h < 3.0 / 6.0) {
      h = 6.0 * (h - 2.0 / 6.0);
      g = sqrt(p * p / (PG + PB * h * h));
      b = g * h;
      r = 0.0;
    } else if (h < 4.0 / 6.0) {
      h = 6.0 * (-h + 4.0 / 6.0);
      b = sqrt(p * p / (PB + PG * h * h));
      g = b * h;
      r = 0.0;
    } else if (h < 5.0 / 6.0) {
      h = 6.0 * (h - 4.0 / 6.0);
      b = sqrt(p * p / (PB + PR * h * h));
      r = b * h;
      g = 0.0;
    } else {
      h = 6.0 * (-h + 6.0 / 6.0);
      r = sqrt(p * p / (PR + PB * h * h));
      b = r * h;
      g = 0.0;
    }
  }

  vec3 outColor = vec3(r, g, b);
  if (r > 1.0 || g > 1.0 || b > 1.0) {
    outColor /= max(max(r, g), b);
  }
  return outColor;
}

// zWeight weighs the vertical distance: perceived brightness.
float cylindricalDistance(vec3 p1, vec3 p2, float zWeight) {
  p1.x *= TWO_PI;
  p2.x *= TWO_PI;
  float a = sin(p1.x) * p1.y - sin(p2.x) * p2.y;
  float b = cos(p1.x) * p1.y - cos(p2.x) * p2.y;
  float c = p1.z - p2.z;
  return sqrt(a * a + b * b + (c * c) * zWeight);
}

// How much of the original a pixel keeps at a given distance from a swap's
// colour: 0 = fully swapped.
float keepAt(float distance) {
  float mask = distance - u_colorMatch;
  return pow(clamp(mask / u_smoothness, 0.0, 1.0), 1.5);
}

vec3 recolored(vec3 hsp, vec3 fromRgb, vec3 toRgb) {
  vec3 fromHsp = rgb2hsp(fromRgb);
  vec3 toHsp = rgb2hsp(toRgb);
  float brightness = clamp(toHsp.z + (hsp.z - fromHsp.z), 0.0, 1.0);
  return hsp2rgb(vec3(toHsp.x, toHsp.y, brightness));
}

// Every swap is matched against the pixel's ORIGINAL colour, and only the one
// whose colour is nearest applies. In img.ly the effects are stacked, each
// reading the last one's output — so a colour swapped to pink could be caught
// again by a later swap (a pale grey's, white's) and turned grey. And where two
// swaps both reach a pixel (white sits within reach of a pale grey's), the
// nearer artwork colour is the one it belongs to.
void main() {
  vec4 c = texture2D(u_img, v_uv);
  vec3 hsp = rgb2hsp(c.rgb);
  vec3 result = c.rgb;
  float bestDistance = 1.0e6;
  for (int i = 0; i < ${MAX_RECOLORS}; i++) {
    if (i >= u_count) break;
    float distance = cylindricalDistance(hsp, rgb2hsp(u_from[i]), u_brightnessMatch);
    if (distance < bestDistance) {
      bestDistance = distance;
      result = mix(recolored(hsp, u_from[i], u_to[i]), c.rgb, keepAt(distance));
    }
  }
  gl_FragColor = vec4(result, c.a);
}`

type Gl = { canvas: HTMLCanvasElement; gl: WebGLRenderingContext; program: WebGLProgram }

let shared: Gl | null | undefined

const compile = (gl: WebGLRenderingContext, type: number, source: string) => {
    const shader = gl.createShader(type)
    if (!shader) throw new Error("Could not create shader")
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) ?? "Shader did not compile")
    }
    return shader
}

const getGl = (): Gl | null => {
    if (shared !== undefined) return shared
    shared = null
    const canvas = document.createElement("canvas")
    const gl = canvas.getContext("webgl", {
        premultipliedAlpha: false,
        preserveDrawingBuffer: true,
    })
    if (!gl) return null
    const program = gl.createProgram()
    const buffer = gl.createBuffer()
    if (!program || !buffer) return null
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX))
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) ?? "Program did not link")
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    shared = { canvas, gl, program }
    return shared
}

const images = new Map<string, Promise<HTMLImageElement>>()
const loadImage = (src: string) => {
    let pending = images.get(src)
    if (!pending) {
        pending = new Promise((resolve, reject) => {
            const img = new Image()
            img.crossOrigin = "anonymous"
            img.onload = () => resolve(img)
            img.onerror = () => reject(new Error(`Could not load ${src.slice(0, 80)}`))
            img.src = src
        })
        images.set(src, pending)
    }
    return pending
}

const draw = (ctx: Gl, img: HTMLImageElement, recolors: Recolor[]): string => {
    const { gl, canvas, program } = ctx
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.useProgram(program)

    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)

    const used = recolors.slice(0, MAX_RECOLORS)
    const flat = (pick: (recolor: Recolor) => string) => {
        const values = new Float32Array(MAX_RECOLORS * 3)
        used.forEach((recolor, i) => values.set(hexToRgb(pick(recolor)), i * 3))
        return values
    }
    gl.uniform1i(gl.getUniformLocation(program, "u_img"), 0)
    gl.uniform3fv(gl.getUniformLocation(program, "u_from"), flat(r => r.from))
    gl.uniform3fv(gl.getUniformLocation(program, "u_to"), flat(r => r.to))
    gl.uniform1i(gl.getUniformLocation(program, "u_count"), used.length)
    gl.uniform1f(gl.getUniformLocation(program, "u_colorMatch"), COLOR_MATCH)
    gl.uniform1f(gl.getUniformLocation(program, "u_brightnessMatch"), BRIGHTNESS_MATCH)
    gl.uniform1f(gl.getUniformLocation(program, "u_smoothness"), SMOOTHNESS)

    const pos = gl.getAttribLocation(program, "a_pos")
    gl.enableVertexAttribArray(pos)
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.deleteTexture(texture)
    return canvas.toDataURL("image/png")
}

const results = new Map<string, Promise<string>>()

export const recolorKey = (recolors: Recolor[] = []) =>
    recolors.map(recolor => `${recolor.from}>${recolor.to}`).join(",")

// The image with its swaps, as a data URL — the plain src when it has none,
// or if WebGL is unavailable or the render fails, so the image never vanishes.
export const renderRecolor = (src: string, recolors: Recolor[] = []): Promise<string> => {
    if (recolors.length === 0) return Promise.resolve(src)
    const key = `${recolorKey(recolors)}|${src}`
    const cached = results.get(key)
    if (cached) return cached
    const pending = loadImage(src)
        .then(img => {
            const ctx = getGl()
            return ctx ? draw(ctx, img, recolors) : src
        })
        .catch(error => {
            console.error("Recolour render failed", error)
            return src
        })
    results.set(key, pending)
    if (results.size > CACHE_LIMIT) {
        const oldest = results.keys().next().value
        if (oldest !== undefined) results.delete(oldest)
    }
    return pending
}
