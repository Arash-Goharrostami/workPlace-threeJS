import * as THREE from 'three';
import { RECIPES } from './materialRecipes.js';
import { paletteFor, THEME_TINT } from './palette.js';
import { fade, FADE_MS } from './fade.js';
import { currentTheme, onThemeChange } from './theme.js';

/**
 * The Paralives look's material: three's Lambert, lit by the room's own lights and
 * shadows, with the shading of a recipe (`materialRecipes.js`) worked into it:
 *
 * - **wrap**: the light wraps round the shadow side, `(N·L + wrap) / (1 + wrap)`, so a
 *   side turned away from the key light goes soft rather than dark.
 * - **shadeShift**: the fill light that lights the shadow side is moved toward the
 *   theme's shadow tint (`paletteFor().shadow`), a blue slate, so the shade reads
 *   cool, as paint does.
 * - **sheen**: one broad, soft highlight (Blinn-Phong), its width from `sheenWidth`.
 * - **rim**: a soft light round the silhouette in the sky's colour, which parts an
 *   object from what is behind it where the sketch look drew an outline.
 * - **grain**: low-frequency painted detail, worked out from the world position, so a
 *   model needs no UVs for it: wood streaks, floor boards, a weave, felt.
 * - **glow** and **opacity**: a self-lit surface, and glass.
 * - **print** (an option, not a recipe's): the sketch look's printed detail — a logo,
 *   a lattice, a board's squares — from the same distance field (`printMaterial()` in
 *   `sketch.js`) and the same line maths, but mixed into the surface's colour before it
 *   is lit, so it shades with the surface rather than lying on it as flat paint.
 *
 * The tints are shared by every material and follow the theme. The few programs there
 * are differ only by grain kind (a `#define`), so the room compiles a handful, not one
 * per object.
 */

/**
 * The tints every material shares, kept on the theme in force. `uThemeTint` multiplies
 * every surface's colour (`THEME_TINT` in `palette.js`): neutral by day, darker and
 * toward cyan at night, faded with the theme (`fade.js`). A uniform, so the switch rebuilds
 * no shader.
 */
const shared = {
  uShadowTint: { value: new THREE.Color() },
  uRimTint: { value: new THREE.Color() },
  uThemeTint: { value: new THREE.Vector3(...THEME_TINT.light) },
};

let stopTint = null;
let firstTheme = true;
function useTheme(theme) {
  const palette = paletteFor(theme);
  shared.uShadowTint.value.set(palette.shadow);
  shared.uRimTint.value.set(palette.skyLight);
  const to = new THREE.Vector3(...(theme === 'dark' ? THEME_TINT.dark : THEME_TINT.light));
  stopTint?.();
  if (firstTheme) {
    firstTheme = false;
    shared.uThemeTint.value.copy(to);
    return;
  }
  const from = shared.uThemeTint.value.clone();
  stopTint = fade(FADE_MS, (t) => shared.uThemeTint.value.lerpVectors(from, to, t));
}
useTheme(currentTheme());
onThemeChange(useTheme);

/** The `#define` for each grain kind. */
const GRAIN = { wood: 'PV_GRAIN_WOOD', boards: 'PV_GRAIN_BOARDS', weave: 'PV_GRAIN_WEAVE', felt: 'PV_GRAIN_FELT' };

const vertexDeclarations = /* glsl */ `
varying vec3 vPvWorld;
#ifdef PV_PRINT
  uniform mat3 pvToField;
  varying vec2 vPvField;
#endif
`;

// The world position, for the grain; the instance's own transform first, if any.
const vertexWorld = /* glsl */ `
#include <project_vertex>
vec4 pvWorld = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  pvWorld = instanceMatrix * pvWorld;
#endif
vPvWorld = ( modelMatrix * pvWorld ).xyz;
#ifdef PV_PRINT
  vPvField = ( pvToField * vec3( uv, 1.0 ) ).xy;
#endif
`;

// Lambert's lighting functions, with the wrap, the sheen and the tinted fill.
const fragmentLights = /* glsl */ `
varying vec3 vViewPosition;
varying vec3 vPvWorld;
uniform float uWrap;
uniform float uShadeShift;
uniform float uSheen;
uniform float uSheenPower;
uniform float uRim;
uniform float uGrainScale;
uniform float uGrainContrast;
uniform vec3 uShadowTint;
uniform vec3 uRimTint;
uniform vec3 uThemeTint;
#ifdef PV_PRINT
  uniform sampler2D pvField;
  uniform vec2 pvSize;
  uniform vec3 pvFill;
  uniform vec3 pvInk;
  uniform float pvHalfWidth;
  uniform float pvFinest;
  uniform float pvHold;
  varying vec2 vPvField;
#endif

float pvLuma( vec3 c ) {
  return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
}

struct LambertMaterial {
  vec3 diffuseColor;
  float specularStrength;
};

void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  float dotNL = dot( geometryNormal, directLight.direction );
  float wrapped = saturate( ( dotNL + uWrap ) / ( 1.0 + uWrap ) );
  reflectedLight.directDiffuse += wrapped * directLight.color * BRDF_Lambert( material.diffuseColor );
  // The sheen only where the light actually reaches, so it never shows on the wrap.
  vec3 halfDir = normalize( directLight.direction + geometryViewDir );
  float sheen = pow( saturate( dot( geometryNormal, halfDir ) ), uSheenPower ) * uSheen * step( 0.0, dotNL );
  reflectedLight.directDiffuse += sheen * directLight.color * 0.25;
}

void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  // The fill at its own brightness, but in the shadow tint's hue.
  float tintLuma = max( pvLuma( uShadowTint ), 1e-3 );
  vec3 tinted = pvLuma( irradiance ) * uShadowTint / tintLuma;
  vec3 fill = mix( irradiance, tinted, uShadeShift );
  reflectedLight.indirectDiffuse += fill * BRDF_Lambert( material.diffuseColor );
}

#define RE_Direct RE_Direct_Lambert
#define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert

float pvHash( vec3 p ) {
  p = fract( p * 0.3183099 + 0.1 );
  p *= 17.0;
  return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}

// Value noise, 0 to 1.
float pvNoise( vec3 p ) {
  vec3 i = floor( p );
  vec3 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( mix( pvHash( i ), pvHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( pvHash( i + vec3( 0, 1, 0 ) ), pvHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( pvHash( i + vec3( 0, 0, 1 ) ), pvHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( pvHash( i + vec3( 0, 1, 1 ) ), pvHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ),
    f.z );
}

// The grain at p (the room's centimetres), about -0.5 to 0.5.
float pvGrain( vec3 p ) {
  p /= uGrainScale;
  #if defined( PV_GRAIN_WOOD )
    // Long streaks along x, the way the desk's grain runs.
    return pvNoise( p * vec3( 0.04, 0.6, 0.6 ) ) - 0.5;
  #elif defined( PV_GRAIN_BOARDS )
    // 15 cm boards along z, each its own shade, streaked, with a soft joint between.
    float board = floor( p.x / 15.0 );
    float across = fract( p.x / 15.0 );
    float joint = 1.0 - smoothstep( 0.0, 0.03, min( across, 1.0 - across ) );
    float streak = pvNoise( vec3( p.x * 0.5, 0.0, p.z * 0.03 ) + board * 7.0 ) - 0.5;
    return ( pvHash( vec3( board ) ) - 0.5 ) * 0.6 + streak * 0.6 - joint * 0.8;
  #elif defined( PV_GRAIN_WEAVE )
    return ( sin( p.x * 2.0 ) + sin( p.y * 2.0 ) + sin( p.z * 2.0 ) ) / 6.0;
  #elif defined( PV_GRAIN_FELT )
    return pvNoise( p * 1.5 ) - 0.5;
  #else
    return 0.0;
  #endif
}
`;

// The grain, then the print over it: a line's width held on screen as the sketch
// look's own prints hold it (`printFragment` in sketch.js), and faded out where even
// the finest pen falls under a pixel, unless held.
const fragmentGrain = /* glsl */ `
#include <color_fragment>
diffuseColor.rgb *= 1.0 + pvGrain( vPvWorld ) * uGrainContrast * 2.0;
#ifdef PV_PRINT
{
  vec4 pvPrint = texture2D( pvField, vPvField );
  float pvDistance = pvPrint.r * PV_PRINT_REACH;
  vec2 pvAt = vPvField * pvSize;
  vec2 pvDx = dFdx( pvAt ), pvDy = dFdy( pvAt );
  float pvPixel = max( length( pvDx ), length( pvDy ) );
  float pvAcross = max( length( vec2( dFdx( pvDistance ), dFdy( pvDistance ) ) ), min( length( pvDx ), length( pvDy ) ) );
  pvAcross = min( pvAcross, pvPixel );
  float pvWeight = clamp( PV_DEPTH_NEAR / vViewPosition.z, PV_DEPTH_MIN, PV_DEPTH_MAX );
  float pvReach = min( pvHalfWidth * pvWeight * pvAcross, pvFinest );
  pvReach = mix( pvReach, max( pvReach, pvAcross * 0.5 ), pvHold );
  float pvLine = 1.0 - smoothstep( pvReach - pvAcross * 0.5, pvReach + pvAcross * 0.5, pvDistance );
  pvLine *= max( smoothstep( 0.12, 0.35, pvFinest / pvPixel ), pvHold );
  diffuseColor.rgb = mix( mix( diffuseColor.rgb, pvFill, pvPrint.g ), pvInk, pvLine );
}
#endif
diffuseColor.rgb *= uThemeTint;
`;

const fragmentRim = /* glsl */ `
#include <lights_fragment_end>
float pvRim = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 );
reflectedLight.indirectDiffuse += uRimTint * pvRim * uRim * 0.5;
`;

// Three's light loop with its spot block skipped under `PV_NO_SPOTS` (`roomLamps: false`).
const SPOT_GUARD = '#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )';
const fragmentLightsBegin = THREE.ShaderChunk.lights_fragment_begin
  .replace(SPOT_GUARD, `${SPOT_GUARD} && !defined( PV_NO_SPOTS )`);
if (!fragmentLightsBegin.includes('PV_NO_SPOTS')) console.warn('paralivesMaterial: three\'s spot-light guard changed; roomLamps: false has no effect');

function patch(shader, uniforms) {
  Object.assign(shader.uniforms, uniforms, shared);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${vertexDeclarations}`)
    .replace('#include <project_vertex>', vertexWorld);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <lights_lambert_pars_fragment>', fragmentLights)
    .replace('#include <lights_fragment_begin>', fragmentLightsBegin)
    .replace('#include <color_fragment>', fragmentGrain)
    .replace('#include <lights_fragment_end>', fragmentRim);
}

/**
 * A material drawing `params` (a recipe, `recipe()` with any overrides, or a recipe's
 * name). `color` overrides the recipe's own, for a recipe without one or a part of
 * another colour; `map`, `vertexColors`, `side` and `name` are as on any material.
 * The recipe's numbers stay live on `userData.paralives`, for tuning in the lab, and
 * the recipe itself on `userData.recipe`, for `litPrint()` to rebuild it with a print.
 *
 * `print` lays a printed detail on it: `{ field, size, toField, finest, hold, fill, ink,
 * reach, depth, halfWidth }` — the field and its geometry as `printMaterial()` builds
 * them, the fill and line colours, and the sketch print's constants (`FIELD_REACH`,
 * `INK.depth`, `INK.halfWidth`), handed in rather than imported from `sketch.js`, which
 * imports this module.
 *
 * `roomLamps: false` keeps every spot light off it. All of them are the room's lamps, and
 * none has a shadow that stops at a wall, so a surface outside the room (the film set)
 * would otherwise be lit through it.
 */
export function createParalivesMaterial(params, { color, map = null, vertexColors = false, side = THREE.FrontSide, name = '', print = null, roomLamps = true } = {}) {
  const recipe = typeof params === 'string' ? RECIPES[params] : params;
  if (!recipe) throw new Error(`No material recipe "${params}"`);
  const base = new THREE.Color(color ?? recipe.color ?? 0xffffff);
  const material = new THREE.MeshLambertMaterial({
    name,
    color: base,
    map,
    vertexColors,
    side,
    emissive: base.clone().multiplyScalar(recipe.glow),
    emissiveMap: recipe.glow > 0 ? map : null,
    transparent: recipe.opacity < 1,
    opacity: recipe.opacity,
  });
  const uniforms = {
    uWrap: { value: recipe.wrap },
    uShadeShift: { value: recipe.shadeShift },
    uSheen: { value: recipe.sheen },
    // A wide sheen is a low power: 1 → 8, 0 → 128.
    uSheenPower: { value: THREE.MathUtils.lerp(128, 8, recipe.sheenWidth) },
    uRim: { value: recipe.rim },
    uGrainScale: { value: recipe.grain?.scale ?? 1 },
    uGrainContrast: { value: recipe.grain?.contrast ?? 0 },
  };
  const defines = {};
  const grain = recipe.grain && GRAIN[recipe.grain.kind];
  if (grain) defines[grain] = '';
  if (!roomLamps) defines.PV_NO_SPOTS = '';
  if (print) {
    defines.PV_PRINT = '';
    defines.PV_PRINT_REACH = print.reach.toFixed(3);
    defines.PV_DEPTH_NEAR = print.depth.near.toFixed(1);
    defines.PV_DEPTH_MIN = print.depth.min.toFixed(2);
    defines.PV_DEPTH_MAX = print.depth.max.toFixed(2);
    Object.assign(uniforms, {
      pvField: { value: print.field },
      pvSize: { value: print.size.clone() },
      pvToField: { value: print.toField.clone() },
      pvFill: { value: new THREE.Color(print.fill) },
      pvInk: { value: new THREE.Color(print.ink) },
      // Shared with the sketch look's prints, so the one pen weight reaches both.
      pvHalfWidth: print.halfWidth,
      pvFinest: { value: print.finest },
      pvHold: { value: print.hold },
    });
  }
  material.defines = defines;
  material.onBeforeCompile = (shader) => patch(shader, uniforms);
  material.customProgramCacheKey = () => 'paralives';
  material.userData.paralives = uniforms;
  material.userData.recipe = recipe;
  return material;
}

/** The text replaced in three's Lambert shader, for a check that each is still there. */
export const PATCHED = {
  vertex: ['#include <common>', '#include <project_vertex>'],
  fragment: ['#include <lights_lambert_pars_fragment>', '#include <color_fragment>', '#include <lights_fragment_begin>', '#include <lights_fragment_end>'],
};
