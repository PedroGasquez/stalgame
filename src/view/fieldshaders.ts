import * as THREE from 'three';
import { ARENA_RADIUS } from '../sim/data';
import { CARDS_SIZE, SMALL } from './fieldcards';
import { EDGE_REACH, LAND_SIZE } from './fieldmap';
import { SUN } from './light';
import { TILT } from './sprites';

// How the ground, the water and the painted cards are drawn. They share the tone of the lawn, so
// that a tuft has the colour of the grass it grows from, and the shade of the clouds.

const glsl = (n: number) => n.toFixed(4);
const tone = (color: number) => `vec3(${new THREE.Color(color).toArray().map(glsl).join(', ')})`;

export type FieldUniforms = {
  time: THREE.IUniform<number>;
  noise: THREE.IUniform<THREE.Texture>;
  land: THREE.IUniform<THREE.Texture>;
  /** Average colour of the strokes. Divided by it, they only change the tone. */
  mean: THREE.IUniform<THREE.Color>;
  /** Where the hero is, on the ground. */
  hero: THREE.IUniform<THREE.Vector2>;
};

const LAND = /* glsl */ `
  uniform float time;
  uniform sampler2D noise; // hue, clouds, places, small things
  uniform sampler2D land;  // path, stream, light left by the shadows, wildness
  uniform vec3 mean;
  uniform vec2 hero;

  vec4 landAt(vec2 p) { return texture2D(land, p / ${glsl(LAND_SIZE)} + 0.5); }
  /** Units inside a path or the stream. */
  float insideOf(float channel) { return (channel * 255.0 - 128.0) / 127.0 * ${glsl(EDGE_REACH)}; }

  /** stroke, around 0, lets the brush break the border between two tones. */
  vec3 lawnTone(vec2 p, float stroke) {
    vec4 wide = texture2D(noise, p / 83.0);
    vec4 near = texture2D(noise, p / 31.0 + 0.37);
    float a = wide.r * 0.6 + near.r * 0.4 + stroke;
    vec3 tone = mix(${tone(0x64a34d)}, ${tone(0x87b953)}, smoothstep(0.34, 0.48, a));
    tone = mix(tone, ${tone(0xa9cd60)}, smoothstep(0.52, 0.66, a));
    return mix(tone, ${tone(0xc9d468)}, 0.45 * smoothstep(0.6, 0.85, near.b + stroke));
  }

  /** What is left of the sun under the clouds, that go by slowly. */
  vec3 cloudsAt(vec2 p) {
    float cloud = smoothstep(0.52, 0.7, texture2D(noise, (p - time * vec2(1.15, -0.4)) / 126.0).g);
    return mix(vec3(1.0), vec3(0.62, 0.76, 0.84), cloud);
  }
  vec3 shadeOf(float light) { return mix(vec3(0.40, 0.60, 0.62), vec3(1.0), light); }
`;

/**
 * Everything on the ground is drawn a little farther than it is, as if seen from the same eye but
 * larger, which changes nothing on the screen. So no tuft ever covers a creature, an item or a mark.
 */
const FARTHER = { ground: 1.02, water: 1.016, cards: 1.011 };

const FINISH = /* glsl */ `
  #include <colorspace_fragment>
  #include <fog_fragment>
`;

const material = (uniforms: Record<string, THREE.IUniform>, vertexShader: string, fragmentShader: string, settings: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({
    // Fog is filled in by three; the others are the same objects in every material.
    uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uniforms),
    vertexShader, fragmentShader, fog: true, ...settings,
  });

export function groundMaterial(shared: FieldUniforms, strokes: THREE.Texture, earth: THREE.Texture): THREE.ShaderMaterial {
  return material(
    { ...shared, strokes: { value: strokes }, earth: { value: earth } },
    /* glsl */ `
      varying vec2 vAt;
      varying vec3 vLit;
      #include <fog_pars_vertex>
      void main() {
        vAt = position.xz;
        // 1 on flat land: slopes towards the sun get more light, the others less and colder.
        float sun = dot(normal, vec3(${SUN.toArray().map(glsl).join(', ')})) / ${glsl(SUN.y)};
        vLit = mix(vec3(0.38, 0.52, 0.55), vec3(1.0), smoothstep(-0.2, 1.0, sun)) + vec3(0.42, 0.36, 0.12) * max(0.0, sun - 1.0);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * vec4(mvPosition.xyz * ${glsl(FARTHER.ground)}, 1.0);
        #include <fog_vertex>
      }
    `,
    /* glsl */ `
      varying vec2 vAt;
      varying vec3 vLit;
      uniform sampler2D strokes;
      uniform sampler2D earth;
      #include <fog_pars_fragment>
      ${LAND}

      /**
       * The strokes repeat every 16 units, but which part of them is used changes from place to
       * place. Two parts are mixed, and one only jumps to another place while it is not seen.
       */
      vec3 strokesAt(vec2 p) {
        float place = texture2D(noise, p / 47.0).b * 9.0;
        float even = 2.0 * floor((place + 1.0) * 0.5);
        float odd = 2.0 * floor(place * 0.5) + 1.0;
        vec3 a = texture2D(strokes, p / 16.0 + fract(sin(vec2(3.1, 7.3) * even) * 9.0)).rgb;
        vec3 b = texture2D(strokes, p / 16.0 + fract(sin(vec2(3.1, 7.3) * odd) * 9.0)).rgb;
        float t = 1.0 - abs(place - odd);
        return mix(a, b, smoothstep(0.25, 0.75, t + 0.8 * (b.g - a.g)));
      }

      void main() {
        vec2 p = vAt;
        vec4 here = landAt(p);
        vec3 stroke = strokesAt(p) / mean;
        float tall = stroke.g - 1.0;
        vec4 small = texture2D(noise, p / 13.0) - 0.5;
        vec3 color = lawnTone(p, tall * 0.12) * stroke;

        // Grass grows over the border of the path, and shades it on the side of the sun.
        vec3 dust = texture2D(earth, p / 8.0).rgb;
        float ragged = small.r * 1.0 + small.a * 0.25 - tall * 0.75;
        float path = insideOf(here.r) + ragged;
        float sunny = insideOf(landAt(p + vec2(-0.26, 0.18)).r) + ragged;
        vec3 worn = dust * mix(vec3(0.84, 0.80, 0.70), vec3(1.10, 1.08, 1.04), smoothstep(-0.1, 1.1, path));
        worn *= mix(vec3(0.60, 0.66, 0.64), vec3(1.0), smoothstep(-0.1, 0.22, sunny));
        color = mix(color, worn, smoothstep(-0.05, 0.05, path));

        // Wet earth on the banks, wide in some places and under the grass in others.
        float bank = insideOf(here.g) + 0.22 + small.r * 2.1 + small.a * 0.4 - tall * 0.6;
        color = mix(color, dust * mix(vec3(0.62, 0.60, 0.52), vec3(0.88, 0.84, 0.74), smoothstep(0.5, -0.1, bank)), smoothstep(-0.05, 0.06, bank));

        float gust = texture2D(noise, (p - time * vec2(4.2, -1.1)) / 52.0).b;
        color *= 1.0 + 0.5 * max(0.0, tall) * smoothstep(0.55, 0.8, gust);
        gl_FragColor = vec4(color * vLit * shadeOf(here.b) * cloudsAt(p), 1.0);
        ${FINISH}
      }
    `,
  );
}

/** The stream is a ribbon. across goes from the middle to the shore and along is how far it ran. */
export function waterMaterial(shared: FieldUniforms, earth: THREE.Texture): THREE.ShaderMaterial {
  return material(
    { ...shared, earth: { value: earth } },
    /* glsl */ `
      attribute vec3 flow; // across, half of the width, along
      varying vec2 vAt;
      varying vec3 vFlow;
      #include <fog_pars_vertex>
      void main() {
        vAt = position.xz;
        vFlow = flow;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * vec4(mvPosition.xyz * ${glsl(FARTHER.water)}, 1.0);
        #include <fog_vertex>
      }
    `,
    /* glsl */ `
      varying vec2 vAt;
      varying vec3 vFlow;
      uniform sampler2D earth;
      #include <fog_pars_fragment>
      ${LAND}
      void main() {
        vec2 p = vAt;
        vec4 small = texture2D(noise, p / 13.0) - 0.5;
        float run = time * 0.5;
        // Ripples, long in the way the water goes. Two of them, at different speeds.
        float a = texture2D(noise, vec2(vFlow.x / 8.0, (vFlow.z - run * 1.7) / 30.0)).a;
        float b = texture2D(noise, vec2(vFlow.x / 6.0 + 0.4, (vFlow.z - run) / 19.0)).a;
        float deep = vFlow.y - abs(vFlow.x) + small.r * 0.9 + small.a * 0.4 + 0.04 * sin(time * 1.3 + vFlow.z * 1.7);
        if (deep < 0.0) discard;

        // Clear and shallow: the bed shows, less in the middle.
        vec2 bent = (vec2(a, b) - 0.5) * 0.06;
        vec3 bed = min(texture2D(earth, p / 6.0 + bent).rgb, texture2D(earth, p.yx / 4.3 - bent).rgb * 1.12) * vec3(0.86, 0.92, 0.80);
        vec3 water = mix(${tone(0x9ddccb)}, ${tone(0x54b1bd)}, smoothstep(0.2, 2.6, deep));
        vec3 color = mix(bed, water, 0.30 + 0.46 * smoothstep(0.0, 1.9, deep));
        color *= 0.92 + 0.22 * b;
        // The bank shades the water on the side of the sun.
        color *= 1.0 - 0.30 * smoothstep(0.6, 0.0, deep) * smoothstep(-0.1, 0.1, vFlow.x);
        // Thin lines of light, where the two ripples meet, and small sparks.
        float open = smoothstep(0.25, 0.9, deep);
        color = mix(color, vec3(0.80, 0.96, 0.93), 0.5 * open * smoothstep(0.030, 0.0, abs(a - b)));
        float glint = texture2D(noise, vec2(vFlow.x / 1.9, (vFlow.z - run * 1.4) / 5.5)).a * a;
        color = mix(color, vec3(1.0), 0.8 * open * smoothstep(0.50, 0.56, glint));
        // Foam on the shore, here and there.
        float foam = smoothstep(0.075, 0.02, abs(deep - 0.07 - 0.13 * b)) * smoothstep(0.38, 0.6, b);
        color = mix(color, vec3(0.90, 0.97, 0.92), 0.75 * foam);
        // Whoever walks in leaves rings.
        float away = distance(p, hero);
        float ring = smoothstep(0.10, 0.0, abs(fract(away * 1.5 - time * 1.1) - 0.5) - 0.06) * smoothstep(1.7, 0.4, away);
        color = mix(color, vec3(0.93, 1.0, 0.98), ring * 0.7);
        gl_FragColor = vec4(color * shadeOf(landAt(p).b) * cloudsAt(p), smoothstep(0.0, 0.1, deep));
        ${FINISH}
      }
    `,
    { transparent: true, depthWrite: false },
  );
}

// ---------------------------------------------------------------- painted cards

const CARD_FRAGMENT = /* glsl */ `
  uniform sampler2D cards;
  varying vec2 vUv;
  varying vec3 vTint;
  #include <fog_pars_fragment>
  void main() {
    vec4 texel = texture2D(cards, vUv, -0.4);
    // The share of the pixel that is covered, for the antialiasing of the screen.
    float cover = (texel.a - 0.45) / max(fwidth(texel.a), 0.0001) + 0.5;
    if (cover <= 0.0) discard;
    gl_FragColor = vec4(texel.rgb * vTint, min(cover, 1.0));
    ${FINISH}
  }
`;

/** Cut out by alpha, with soft edges on antialiased screens, like the creatures in sprites.ts. */
const CUT: THREE.ShaderMaterialParameters = {
  alphaToCoverage: true,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.ZeroFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
};

/** Cards that stay where they were put: trees, bushes, stones. position goes from 0 to 1 in the card. */
export function cardMaterial(shared: FieldUniforms, cards: THREE.Texture): THREE.ShaderMaterial {
  return material(
    { ...shared, cards: { value: cards } },
    /* glsl */ `
      attribute vec4 place; // where it stands, and its sway
      attribute vec4 size;  // left, bottom, width and height around that point, in units
      attribute vec4 cell;  // the same on the sheet
      attribute vec4 look;  // tint, and how much of it comes from the lawn
      varying vec2 vUv;
      varying vec3 vTint;
      #include <fog_pars_vertex>
      ${LAND}
      void main() {
        vUv = cell.xy + position.xy * cell.zw;
        vec2 corner = size.xy + position.xy * size.zw;
        float high = max(0.0, corner.y);
        corner.x += place.w * high * (sin(time * 1.1 + place.x * 0.35 + place.z * 0.2) + 0.5 * sin(time * 2.3 + place.x));
        vec4 mvPosition = viewMatrix * vec4(place.xyz, 1.0);
        mvPosition.xy += corner;
        gl_Position = projectionMatrix * mvPosition;
        // Flat to the camera, but with the depth of something standing.
        vec4 standing = projectionMatrix * vec4(mvPosition.xy, mvPosition.z * ${glsl(FARTHER.cards)} + high * ${glsl(Math.tan(TILT))}, 1.0);
        gl_Position.z = standing.z / standing.w * gl_Position.w;
        vec2 p = place.xz;
        vTint = look.rgb * mix(vec3(1.0), lawnTone(p, 0.0) / mean, look.a) * cloudsAt(p);
        #include <fog_vertex>
      }
    `,
    CARD_FRAGMENT,
    CUT,
  );
}

/**
 * Tufts and flowers that are only where the camera looks. Each has a place in a tile of land that
 * repeats, and shows the copy of it that is closest to the middle of the view. What grows there is
 * read from the map, so the same place always has the same grass.
 */
export function carpetMaterial(shared: FieldUniforms, cards: THREE.Texture, view: { middle: THREE.IUniform; tile: THREE.IUniform }): THREE.ShaderMaterial {
  const { width, height, scale, foot, tufts, flowers } = SMALL;
  return material(
    { ...shared, cards: { value: cards }, ...view },
    /* glsl */ `
      attribute vec4 spot; // x and z in the tile, from 0 to 1, and two numbers of its own
      uniform vec2 middle;
      uniform vec2 tile;
      varying vec2 vUv;
      varying vec3 vTint;
      #include <fog_pars_vertex>
      ${LAND}
      void main() {
        vec2 copy = floor(middle / tile - spot.xy + 0.5);
        vec2 p = (spot.xy + copy) * tile;
        vec2 luck = fract(spot.zw + copy.yx * vec2(0.618, 0.414) + copy * 0.27);
        vec4 here = landAt(p);
        float wild = here.a;
        float path = insideOf(here.r);
        float stream = insideOf(here.g);
        // More of it along the edges, none where people or water pass.
        float chance = mix(0.16, 1.0, wild) + 0.5 * smoothstep(-1.1, -0.35, path) + 0.7 * smoothstep(-1.6, -0.7, stream);
        bool grows = luck.x < chance && path < -0.12 && stream < -0.45 && length(p) < ${glsl(ARENA_RADIUS + 2)};
        // Flowers come in drifts of one kind: daisies, buttercups, lavender and a few poppies.
        float drift = texture2D(noise, p / 24.0).b;
        bool flower = fract(luck.y * 7.0) < 0.85 * smoothstep(0.58, 0.72, drift) * smoothstep(0.3, 0.7, wild) + 0.05 * wild;
        float kind = floor(luck.y * 8.0);
        float land = texture2D(noise, p / 71.0 + 0.6).b;
        if (flower) kind = mod(kind, 2.0) + (land < 0.4 ? 4.0 : land < 0.6 ? 0.0 : land < 0.74 ? 2.0 : 6.0);

        float size = grows ? mix(0.75, 1.25, fract(luck.x * 13.0)) * mix(0.8, 1.15, wild) : 0.0;
        float side = fract(luck.y * 31.0) < 0.5 ? 1.0 : -1.0;
        vec2 corner = vec2(position.x - 0.5, position.y) * vec2(${glsl(width / scale)}, ${glsl(height / scale)});
        corner.y -= ${glsl(foot / scale)};
        float high = max(0.0, corner.y);
        // The wind, and the feet of the hero.
        float gust = texture2D(noise, (p - time * vec2(4.2, -1.1)) / 52.0).b;
        corner.x += high * (0.07 * sin(time * 2.1 + p.x * 0.8 + p.y * 0.5) + 0.32 * smoothstep(0.5, 0.8, gust) - 0.06);
        vec2 from = p - hero;
        float pressed = smoothstep(1.05, 0.35, length(from));
        corner.x += high * pressed * sign(from.x) * 1.2;
        corner.y -= high * pressed * 0.6;

        vUv = (vec2((kind + 0.5 + side * (position.x - 0.5)) * ${glsl(width)}, (flower ? ${glsl(flowers)} : ${glsl(tufts)}) + (1.0 - position.y) * ${glsl(height)})) / ${glsl(CARDS_SIZE)};
        vec4 mvPosition = viewMatrix * vec4(p.x, 0.0, p.y, 1.0);
        mvPosition.xy += corner * size;
        gl_Position = projectionMatrix * vec4(mvPosition.xyz * ${glsl(FARTHER.cards)}, 1.0);
        vec3 lawn = lawnTone(p, 0.0) / mean;
        vTint = (flower ? mix(vec3(1.0), lawn, 0.35) : lawn * mix(0.98, 1.1, luck.x)) * shadeOf(here.b) * cloudsAt(p);
        #include <fog_vertex>
      }
    `,
    CARD_FRAGMENT,
    CUT,
  );
}
