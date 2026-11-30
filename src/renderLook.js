import * as THREE from 'three';
import { TIER } from './quality.js';
import { currentLook } from './look.js';

/**
 * The renderer's own settings for each look (`look.js`): tone mapping, exposure and the
 * shadow filter. The light rig that goes with them is `environment.js`'s.
 *
 * The sketch look keeps what the room has always had: ACES at 0.8, and on a phone the
 * plain PCF filter rather than PCFSoft, which samples the map many times a pixel — the
 * difference between a steady frame and a stutter, and the softness lost on that screen.
 *
 * The Paralives look tone maps with three's Neutral, which keeps a pastel's hue where
 * ACES turns sage olive and cream grey, and grades in the same step (`GRADE`, now
 * neutral). Being part of the tone mapping, the
 * grade costs no pass of its own. Its shadows are PCF, whose `shadow.radius` widens the
 * edge (the rig sets it), at the cost of today's mid tier.
 */
const RENDER = {
  sketch: {
    toneMapping: THREE.ACESFilmicToneMapping,
    exposure: 0.8,
    shadowType: TIER === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap,
  },
  paralives: {
    toneMapping: THREE.CustomToneMapping,
    exposure: 1,
    shadowType: THREE.PCFShadowMap,
  },
};

/**
 * The Paralives grade: saturation, and how much warmth the darks are lifted by (linear).
 * Both neutral: more colour and warm darks pulled the room toward orange.
 */
const GRADE = {
  saturation: 1,
  warmth: [0, 0, 0],
};

/** The placeholder three ships in its tone-mapping chunk, which the grade replaces. */
export const CUSTOM_PLACEHOLDER = 'vec3 CustomToneMapping( vec3 color ) { return color; }';

const gradeGlsl = /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
  color = NeutralToneMapping( color );
  float luma = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  color = mix( vec3( luma ), color, ${GRADE.saturation.toFixed(3)} );
  // Warmth in the darks, gone by mid-grey.
  color += vec3( ${GRADE.warmth.map((v) => v.toFixed(3)).join(', ')} ) * ( 1.0 - smoothstep( 0.0, 0.5, luma ) );
  return clamp( color, 0.0, 1.0 );
}
`;

let graded = false;

/** Writes the grade into three's tone-mapping chunk, once; only `CustomToneMapping` reads it. */
function installGrade() {
  if (graded) return;
  const chunk = THREE.ShaderChunk.tonemapping_pars_fragment;
  if (!chunk.includes(CUSTOM_PLACEHOLDER)) throw new Error('three\'s CustomToneMapping placeholder has changed');
  THREE.ShaderChunk.tonemapping_pars_fragment = chunk.replace(CUSTOM_PLACEHOLDER, gradeGlsl);
  graded = true;
}

/** Sets `renderer` up for `look`. Before the first frame: the shadow type is read when programs compile. */
export function useRenderLook(renderer, look = currentLook()) {
  const settings = RENDER[look] ?? RENDER.sketch;
  if (settings.toneMapping === THREE.CustomToneMapping) installGrade();
  renderer.toneMapping = settings.toneMapping;
  renderer.toneMappingExposure = settings.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = settings.shadowType;
}
