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
  /** What is left of the daylight when something is coming. */
  daylight: THREE.IUniform<THREE.Color>;
};

const LAND = /* glsl */ `
  uniform float time;
  uniform sampler2D noise; // hue, clouds, places, small things
  uniform sampler2D land;  // path, stream, light left by the shadows, wildness
  uniform vec3 mean;
  uniform vec2 hero;
  uniform vec3 daylight;

  vec4 landAt(vec2 p) { return texture2D(land, p / ${glsl(LAND_SIZE)} + 0.5); }
  /** Units inside a path or the stream. */
  float insideOf(float channel) { return (channel * 255.0 - 128.0) / 127.0 * ${glsl(EDGE_REACH)}; }

  /** near is the noise there, nearAt(p). stroke, around 0, lets the brush break the border between two tones. */
  vec4 nearAt(vec2 p) { return texture2D(noise, p / 31.0 + 0.37); }
  vec3 lawnTone(vec2 p, vec4 near, float stroke) {
    vec4 wide = texture2D(noise, p / 83.0);
    float a = wide.r * 0.6 + near.r * 0.4 + stroke;
    vec3 tone = mix(${tone(0x689f4b)}, ${tone(0x8bb654)}, smoothstep(0.34, 0.48, a));
    tone = mix(tone, ${tone(0xaecb62)}, smoothstep(0.52, 0.66, a));
    return mix(tone, ${tone(0xcfd06e)}, 0.45 * smoothstep(0.6, 0.85, near.b + stroke));
  }

  /** What is left of the sun under the clouds, that go by slowly. */
  vec3 cloudsAt(vec2 p) {
    float cloud = smoothstep(0.52, 0.7, texture2D(noise, (p - time * vec2(1.15, -0.4)) / 126.0).g);
    return daylight * mix(vec3(1.0), vec3(0.66, 0.77, 0.80), cloud);
  }
  vec3 shadeOf(float light) { return mix(vec3(0.42, 0.60, 0.60), vec3(1.0), light); }
`;

/**
 * Everything on the ground is drawn a little farther than it is, as if seen from the same eye but
 * larger, which changes nothing on the screen. So no tuft ever covers a creature, an item or a mark.
 */
const FARTHER = { ground: 1.02, flat: 1.018, water: 1.016, cards: 1.011 };

/**
 * How far to draw a point of a plant of the arena, by where its foot is and how high the point is:
 * about as far as the lawn that it covers there. With the depth of its foot, a tall one would hide
 * the lower half of whoever is behind it. Short of the lawn, so that near plants hide the far ones.
 */
const LOW = /* glsl */ `
  float lowDepth(float foot, float high) { return (foot - high * ${glsl(0.9 / Math.tan(TILT))}) * ${glsl(FARTHER.cards)}; }
`;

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
      attribute vec3 step;
      varying vec2 vAt;
      varying vec3 vLit;
      varying vec3 vStep;
      varying float vHigh;
      #include <fog_pars_vertex>
      void main() {
        vAt = position.xz;
        vStep = step;
        vHigh = position.y;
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
      varying vec3 vStep;
      varying float vHigh;
      uniform sampler2D strokes;
      uniform sampler2D earth;
      #include <fog_pars_fragment>
      ${LAND}

      /**
       * The strokes repeat every 16 units, but which part of them is used changes from place to
       * place. Two parts are mixed, and one only jumps to another place while it is not seen.
       */
      vec3 strokesAt(vec2 p, float place) {
        float even = 2.0 * floor((place + 1.0) * 0.5);
        float odd = 2.0 * floor(place * 0.5) + 1.0;
        vec3 a = texture2D(strokes, p / 16.0 + fract(sin(vec2(3.1, 7.3) * even) * 9.0)).rgb;
        vec3 b = texture2D(strokes, p / 16.0 + fract(sin(vec2(3.1, 7.3) * odd) * 9.0)).rgb;
        float t = 1.0 - abs(place - odd);
        return mix(a, b, smoothstep(0.25, 0.75, t + 0.8 * (b.g - a.g)));
      }

      /** A wall of stones, one for each square, lit from the left and above. */
      vec3 stonesAt(vec2 p) {
        vec2 square = floor(p);
        vec2 to = vec2(9.0);
        float next = 9.0;
        float own = 0.0;
        for (int i = 0; i < 9; i++) {
          vec2 other = square + vec2(i % 3, i / 3) - 1.0;
          vec2 luck = fract(sin(vec2(dot(other, vec2(12.7, 31.1)), dot(other, vec2(26.9, 18.3)))) * 437.5);
          vec2 away = other + 0.5 + (luck - 0.5) * 0.75 - p;
          if (length(away) < length(to)) {
            next = length(to);
            to = away;
            own = luck.x;
          } else next = min(next, length(away));
        }
        float lit = smoothstep(-0.55, 0.6, 0.5 * to.x - 0.95 * to.y) * 0.85 + 0.15 * own;
        vec3 stone = mix(${tone(0x8b7865)}, ${tone(0xe2d1ae)}, lit) * mix(vec3(0.90, 0.95, 0.94), vec3(1.05, 1.0, 0.94), own);
        return mix(${tone(0x75624a)}, stone, smoothstep(0.02, 0.15, next - length(to)));
      }

      void main() {
        vec2 p = vAt;
        vec4 here = landAt(p);
        vec4 near = nearAt(p);
        vec3 stroke = strokesAt(p, near.b * 6.0) / mean;
        float tall = stroke.g - 1.0;
        vec4 small = texture2D(noise, p / 13.0) - 0.5;
        vec3 color = lawnTone(p, near, tall * 0.12) * stroke;

        float path = insideOf(here.r) + small.r * 1.0 + small.a * 0.25 - tall * 0.75;
        float stream = insideOf(here.g);
        // Up to 0.5 more where it faces the camera.
        float bank = stream + small.r * 0.8 + small.a * 0.4 - tall * 0.5;
        // Most of the screen is lawn: only what shows earth pays for it. The slope of the picture
        // is taken out here, because it does not exist inside a condition.
        vec2 dx = dFdx(p) / 8.0;
        vec2 dy = dFdy(p) / 8.0;
        if (path > -0.05 || bank > -0.54) {
          vec3 dust = textureGrad(earth, p / 8.0, dx, dy).rgb;
          // The land a little closer to the sun and to the camera.
          vec4 front = landAt(p + vec2(-0.22, 0.32));

          // Grass grows over the border of the path, and shades it on the side of the sun.
          float sunny = path + insideOf(front.r) - insideOf(here.r);
          vec3 worn = dust * mix(vec3(0.84, 0.80, 0.70), vec3(1.10, 1.08, 1.04), smoothstep(-0.1, 1.1, path));
          worn *= mix(vec3(0.60, 0.66, 0.64), vec3(1.0), smoothstep(-0.1, 0.22, sunny));
          color = mix(color, worn, smoothstep(-0.05, 0.05, path));

          // The water runs lower than the land, so the bank that faces the camera shows its earth.
          float faces = smoothstep(0.03, 0.28, insideOf(front.g) - stream);
          bank += mix(0.12, 0.5, faces);
          vec3 wall = dust * mix(vec3(0.52, 0.50, 0.44), vec3(0.92, 0.86, 0.74), smoothstep(0.0, 0.16, bank) * smoothstep(0.75, 0.2, bank));
          color = mix(color, wall, smoothstep(-0.04, 0.04, bank));
        }

        // Where the land steps up, grass hangs over a face of earth and stones.
        float face = vStep.x;
        if (vStep.y > 0.1 && face > -0.3 && face < 1.2) {
          float hangs = 1.0 - 0.42 * texture2D(noise, vec2(vStep.z * 0.8, 0.2)).a - 0.22 * texture2D(noise, vec2(vStep.z * 2.7, 0.6)).a - 0.2 * max(0.0, tall) - face;
          float cliff = smoothstep(-0.03, 0.03, min(hangs, face - 0.02 - 0.12 * max(0.0, tall))) * smoothstep(0.35, 0.6, vStep.y + small.r);
          vec3 rock = stonesAt(vec2(vStep.z * 7.6 + 0.35 * small.r, vHigh / 0.72 + 0.5 * small.a)) * mix(0.86, 1.12, textureLod(earth, vec2(vStep.z, vHigh / 5.5), 0.0).g);
          rock *= mix(vec3(0.42, 0.50, 0.46), vec3(1.0), smoothstep(0.0, 0.24, hangs)) * mix(0.62, 1.0, smoothstep(0.0, 0.35, face));
          color = mix(color, rock, cliff);
        }

        // The wind shows only on the tips of the strokes.
        if (tall > 0.0) color *= 1.0 + 0.5 * tall * smoothstep(0.55, 0.8, textureLod(noise, (p - time * vec2(4.2, -1.1)) / 52.0, 0.0).b);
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
        float deep = vFlow.y - abs(vFlow.x) + small.r * 0.9 + small.a * 0.4 + 0.035 * sin(time * 1.3 + vFlow.z * 1.7);
        if (deep < 0.0) discard;

        // Clear and shallow: the bed shows, less where it is deep, under the net of the sun.
        vec2 bent = small.ra * 0.5;
        vec3 bed = texture2D(earth, p / 6.0 + bent * 0.1).rgb * vec3(0.90, 0.92, 0.80);
        float net = min(texture2D(earth, (p + bent) / 5.3 + time * vec2(0.024, 0.010)).a, texture2D(earth, (p.yx - bent) / 6.6 - time * vec2(0.012, 0.021)).a);
        vec3 water = mix(${tone(0xa9e2d2)}, ${tone(0x62bdc6)}, smoothstep(0.2, 1.5, deep));
        water = mix(water, ${tone(0x4398b2)}, smoothstep(1.7, 4.0, deep));
        vec3 color = mix(bed, water, 0.22 + 0.60 * smoothstep(0.0, 1.4, deep));
        color += vec3(0.30, 0.34, 0.28) * net * smoothstep(0.1, 0.6, deep) * smoothstep(4.5, 0.8, deep);
        // The bank shades the water on the side of the sun.
        color *= 1.0 - 0.34 * smoothstep(0.55, 0.1, deep) * smoothstep(-0.1, 0.1, vFlow.x);

        // Strokes that go down with the water, and sparks.
        float open = smoothstep(0.3, 0.9, deep);
        float stroke = texture2D(noise, vec2(vFlow.x / 3.4, (vFlow.z - time * 0.8) / 30.0)).a;
        color = mix(color, vec3(0.84, 0.97, 0.95), 0.42 * open * smoothstep(0.66, 0.73, stroke));
        float spark = texture2D(noise, vec2(vFlow.x / 1.7, (vFlow.z - time * 0.5) / 4.6)).a * (0.75 + 0.25 * sin(time * 2.0 + vFlow.z * 3.0));
        color = mix(color, vec3(1.0), 0.85 * open * smoothstep(0.74, 0.79, spark));
        // Foam on the shore, here and there.
        float b = texture2D(noise, vec2(vFlow.x / 6.0 + 0.4, (vFlow.z - time * 0.35) / 19.0)).a;
        float foam = smoothstep(0.08, 0.02, abs(deep - 0.07 - 0.12 * b)) * smoothstep(0.36, 0.56, b);
        color = mix(color, vec3(0.92, 0.98, 0.94), 0.8 * foam);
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

/** Solid things, with their light already in their colours. flat is for what lies in the arena. */
export function propMaterial(shared: FieldUniforms, flat: boolean): THREE.ShaderMaterial {
  return material(
    shared,
    /* glsl */ `
      attribute vec3 color;
      varying vec3 vColor;
      varying vec3 vAt;
      #include <fog_pars_vertex>
      void main() {
        vColor = color;
        vAt = position;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * vec4(mvPosition.xyz * ${glsl(flat ? FARTHER.flat : 1)}, 1.0);
        #include <fog_vertex>
      }
    `,
    /* glsl */ `
      varying vec3 vColor;
      varying vec3 vAt;
      #include <fog_pars_fragment>
      ${LAND}
      void main() {
        // Uneven, as if by hand.
        float brush = texture2D(noise, vAt.xz / 5.0 + vAt.y * vec2(0.31, 0.17)).a - 0.5;
        gl_FragColor = vec4(vColor * (1.0 + 0.22 * brush) * cloudsAt(vAt.xz), 1.0);
        ${FINISH}
      }
    `,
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

/**
 * Cards that stay where they were put: trees, bushes, stones. position goes from 0 to 1 in the card.
 * Outside a circle of this size, the arena, they have the depth of something standing.
 */
export function cardMaterial(shared: FieldUniforms, cards: THREE.Texture, low = ARENA_RADIUS + 0.5): THREE.ShaderMaterial {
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
      ${LOW}
      void main() {
        vUv = cell.xy + position.xy * cell.zw;
        vec2 corner = size.xy + position.xy * size.zw;
        float high = max(0.0, corner.y);
        corner.x += place.w * high * (sin(time * 1.1 + place.x * 0.35 + place.z * 0.2) + 0.5 * sin(time * 2.3 + place.x));
        vec4 mvPosition = viewMatrix * vec4(place.xyz, 1.0);
        mvPosition.xy += corner;
        gl_Position = projectionMatrix * mvPosition;
        // Flat to the camera. Outside the arena it has the depth of something standing, and hides
        // what is behind it; inside, it never hides anything.
        vec2 p = place.xz;
        float outside = step(${glsl(low)}, length(p));
        // What is painted below its foot lies on the ground, nearer than the foot.
        float near = max(0.0, -corner.y) * ${glsl(1 / Math.tan(TILT))};
        vec4 depth = projectionMatrix * vec4(mvPosition.xy, near + mix(lowDepth(mvPosition.z, high), mvPosition.z + high * ${glsl(Math.tan(TILT))}, outside), 1.0);
        gl_Position.z = depth.z / depth.w * gl_Position.w;
        vTint = look.rgb * mix(vec3(1.0), lawnTone(p, nearAt(p), 0.0) / mean * shadeOf(landAt(p).b), look.a) * cloudsAt(p);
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
      ${LOW}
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
        gl_Position = projectionMatrix * mvPosition;
        vec4 depth = projectionMatrix * vec4(mvPosition.xy, lowDepth(mvPosition.z, max(0.0, corner.y * size)), 1.0);
        gl_Position.z = depth.z / depth.w * gl_Position.w;
        vec3 lawn = lawnTone(p, nearAt(p), 0.0) / mean;
        vTint = (flower ? mix(vec3(1.0), lawn, 0.35) : lawn * mix(0.98, 1.1, luck.x)) * shadeOf(here.b) * cloudsAt(p);
        #include <fog_vertex>
      }
    `,
    CARD_FRAGMENT,
    CUT,
  );
}

/** A few butterflies, that wander where the camera looks. They are drawn by the shader itself. */
export function butterflyMaterial(shared: FieldUniforms, view: { middle: THREE.IUniform; tile: THREE.IUniform }): THREE.ShaderMaterial {
  return material(
    { ...shared, ...view },
    /* glsl */ `
      attribute vec4 spot;
      uniform vec2 middle;
      uniform vec2 tile;
      varying vec2 vWing;
      varying vec3 vTint;
      #include <fog_pars_vertex>
      ${LAND}
      void main() {
        float t = time * 0.45 + spot.z * 40.0;
        vec2 p = spot.yx * tile + vec2(sin(t) * 2.4 + sin(t * 2.7) * 0.9, cos(t * 0.8) * 1.8 + sin(t * 3.1) * 0.5);
        p += floor((middle - p) / tile + 0.5) * tile;
        float beat = 0.24 + 0.76 * abs(sin(time * 9.0 + spot.w * 30.0));
        vWing = position.xy * 2.0 - 1.0;
        vec2 corner = vWing * vec2(0.19 * beat, 0.17);
        // It leans to where it goes.
        float lean = 0.5 * cos(t);
        corner = mat2(cos(lean), -sin(lean), sin(lean), cos(lean)) * corner;
        vec4 mvPosition = viewMatrix * vec4(p.x, 0.9 + 0.35 * sin(t * 1.7) + 0.12 * beat, p.y, 1.0);
        mvPosition.xy += corner;
        gl_Position = projectionMatrix * mvPosition;
        vTint = (spot.w < 0.4 ? ${tone(0xfff6dc)} : spot.w < 0.75 ? ${tone(0xf7c948)} : ${tone(0x9cc7ef)}) * cloudsAt(p);
        #include <fog_vertex>
      }
    `,
    /* glsl */ `
      varying vec2 vWing;
      varying vec3 vTint;
      #include <fog_pars_fragment>
      void main() {
        vec2 q = vec2(abs(vWing.x), vWing.y);
        float upper = length((q - vec2(0.52, 0.30)) / vec2(0.48, 0.62));
        float lower = length((q - vec2(0.38, -0.48)) / vec2(0.34, 0.46));
        float body = length(q / vec2(0.10, 0.62));
        float wing = min(upper, lower);
        if (min(wing, body) > 1.0) discard;
        vec3 color = vTint * mix(1.0, 0.62, smoothstep(0.62, 0.95, wing));
        gl_FragColor = vec4(body < 1.0 ? vec3(0.09, 0.05, 0.04) : color, 1.0);
        ${FINISH}
      }
    `,
  );
}
