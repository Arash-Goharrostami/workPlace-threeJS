import * as THREE from 'three';
import { BAKE_SIZE } from './quality.js';
import { projectPlanarUVs } from './wallMaterials.js';

/**
 * The room's big flat surfaces — floor, walls, desk top — read their shadows from a
 * texture instead of the shadow maps. They fill most of the screen, and every pixel of
 * them sampled four soft shadow maps (the sun, the overhead, the ScreenBar's spot and
 * the desk lamp's) every frame, though what falls on them only changes when something
 * moves. That is most of what a weak GPU spends a frame on.
 *
 * Once the maps are drawn, each surface is drawn again into its own texture, laid out
 * by a planar projection across its face (`bakeUv`), with three's own `getShadow()` on
 * the same maps, bias and radius — so the bake is the live shadow, sampled once. Each
 * channel holds how much one light reaches the surface: R and G the two shadowed spots,
 * B and A the two shadowed directionals, in three's own light order. It stores reach,
 * not lit colour, so the theme's fade between day and night, which changes the lights'
 * colours and strengths but not where they stand, needs no new bake.
 *
 * `refreshShadows()` (`environment.js`) invalidates it; `update()`, called before each
 * frame, bakes again if so — but only once the frame's own render has drawn any pending
 * shadow maps, so a bake trails them by a frame. Anything not added here keeps its live
 * shadows.
 */

/** The layer the bake draws on: its proxies and every light, and nothing else. */
const LAYER = 7;

/** Shadowed spots and directionals one texture has room for (two channels each). */
const SLOTS = 2;

/** The facing of a floor or a table top. */
export const UP = new THREE.Vector3(0, 1, 0);

/** Draws in bake space, and writes each shadowed light's reach into its channel. */
const bakeVertex = /* glsl */ `
#include <project_vertex>
vPvBakeNormal = mat3( modelMatrix ) * objectNormal;
gl_Position = vec4( bakeUv * 2.0 - 1.0, 0.0, 1.0 );
`;

// A face not turned the surface's way (a wall's back, a slab's edge) is left out, so
// it cannot overwrite the face the texture is for.
const bakeFragment = /* glsl */ `
#include <dithering_fragment>
if ( dot( normalize( vPvBakeNormal ), pvFacing ) < 0.5 ) discard;
vec4 pvReach = vec4( 1.0 );
#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
  SpotLightShadow pvSpot;
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
    pvSpot = spotLightShadows[ i ];
    pvReach[ UNROLLED_LOOP_INDEX ] = getShadow( spotShadowMap[ i ], pvSpot.shadowMapSize, pvSpot.shadowIntensity, pvSpot.shadowBias, pvSpot.shadowRadius, vSpotLightCoord[ i ] );
  }
  #pragma unroll_loop_end
#endif
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  DirectionalLightShadow pvDir;
  #pragma unroll_loop_start
  for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
    pvDir = directionalLightShadows[ i ];
    pvReach[ 2 + UNROLLED_LOOP_INDEX ] = getShadow( directionalShadowMap[ i ], pvDir.shadowMapSize, pvDir.shadowIntensity, pvDir.shadowBias, pvDir.shadowRadius, vDirectionalShadowCoord[ i ] );
  }
  #pragma unroll_loop_end
#endif
gl_FragColor = pvReach;
`;

function bakeMaterial(facing) {
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const pvFacing = { value: facing.clone() };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.pvFacing = pvFacing;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 bakeUv;\nvarying vec3 vPvBakeNormal;')
      .replace('#include <project_vertex>', bakeVertex);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 pvFacing;\nvarying vec3 vPvBakeNormal;')
      .replace('#include <dithering_fragment>', bakeFragment);
  };
  material.customProgramCacheKey = () => 'shadow-bake';
  return material;
}

/** What a proxy draws for the groups that are not baked: nothing. */
const HIDDEN = new THREE.MeshBasicMaterial({ visible: false });

// Three's two shadow lookups the surfaces trade for the bake.
const SPOT_LOOKUP = /getShadow\( spotShadowMap\[ i \],[^;]*?vSpotLightCoord\[ i \] \)/;
const DIR_LOOKUP = /getShadow\( directionalShadowMap\[ i \],[^;]*?vDirectionalShadowCoord\[ i \] \)/;

let bakedChunk = null;

/** Three's `lights_fragment_begin`, reading the bake where it sampled the maps. */
function bakedLights() {
  if (bakedChunk) return bakedChunk;
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (!SPOT_LOOKUP.test(chunk) || !DIR_LOOKUP.test(chunk)) {
    throw new Error('three\'s shadow lookups in lights_fragment_begin have changed');
  }
  bakedChunk = /* glsl */ `
vec4 pvBaked = texture2D( pvBake, vPvBakeUv );
float pvBakedSpot[ 2 ] = float[ 2 ]( pvBaked.r, pvBaked.g );
float pvBakedDir[ 2 ] = float[ 2 ]( pvBaked.b, pvBaked.a );
${chunk.replace(SPOT_LOOKUP, 'pvBakedSpot[ i ]').replace(DIR_LOOKUP, 'pvBakedDir[ i ]')}`;
  return bakedChunk;
}

/**
 * `material` (a Paralives one) for one baked surface: the same shading, its shadows
 * from `texture`. Its numbers stay shared with the original (`userData`), so the lab's
 * tuning and the darkening mark still reach it.
 */
function forkBaked(material, texture) {
  const baked = material.clone();
  baked.defines = { ...material.defines };
  baked.userData = material.userData;
  baked.onBeforeCompile = (shader, renderer) => {
    material.onBeforeCompile(shader, renderer);
    shader.uniforms.pvBake = { value: texture };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 bakeUv;\nvarying vec2 vPvBakeUv;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPvBakeUv = bakeUv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D pvBake;\nvarying vec2 vPvBakeUv;')
      .replace('#include <lights_fragment_begin>', bakedLights());
  };
  baked.customProgramCacheKey = () => `${material.customProgramCacheKey()}-baked`;
  return baked;
}

const AXES = ['x', 'y', 'z'];

/** The world axis `vector` mostly lies along. */
const axisOf = (vector) => AXES.reduce((a, b) => (Math.abs(vector[b]) > Math.abs(vector[a]) ? b : a));

/** A thin surface's normal: its box's thinnest axis, signed toward `toward`. */
function facingOf(mesh, toward) {
  const box = new THREE.Box3().setFromObject(mesh);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const axis = AXES.reduce((a, b) => (size[b] < size[a] ? b : a));
  const facing = new THREE.Vector3();
  facing[axis] = toward && toward[axis] < center[axis] ? -1 : 1;
  return facing;
}

/** Returns `{ add, invalidate, update }`; see the module comment. */
export function createShadowBake(renderer, scene) {
  const camera = new THREE.OrthographicCamera();
  camera.layers.set(LAYER);
  const entries = [];
  let dirty = false;
  let warned = false;

  /**
   * Bakes the meshes under `root`: those of its groups whose material is a Paralives one
   * and, given `material`, carries that name. `facing` is the surface's normal; without
   * it, the mesh's thinnest axis toward `toward`.
   */
  function add(root, { facing = null, toward = null, material: only = null } = {}) {
    if (!BAKE_SIZE || !root) return;
    // Checked here, not at compile time, where a throw would stop every frame.
    try {
      bakedLights();
    } catch (error) {
      console.warn(`[shadow bake] ${error.message}; live shadows instead`);
      return;
    }
    root.updateMatrixWorld(true);
    root.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const original = mesh.material;
      const list = Array.isArray(original) ? original : [original];
      const takes = list.map((m) => Boolean(m?.userData?.recipe) && (!only || m.name === only));
      if (!takes.some(Boolean)) return;

      const normal = facing ?? facingOf(mesh, toward);
      const across = AXES.filter((axis) => axis !== axisOf(normal));
      projectPlanarUVs(mesh, { uAxis: across[0], vAxis: across[1], fit: true, channels: ['bakeUv'] });

      const target = new THREE.WebGLRenderTarget(BAKE_SIZE, BAKE_SIZE, {
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      });
      const bake = bakeMaterial(normal);
      const proxy = new THREE.Mesh(mesh.geometry, Array.isArray(original) ? takes.map((t) => (t ? bake : HIDDEN)) : bake);
      proxy.layers.set(LAYER);
      proxy.frustumCulled = false;
      proxy.matrixAutoUpdate = false;
      const baked = Array.isArray(original)
        ? original.map((m, i) => (takes[i] ? forkBaked(m, target.texture) : m))
        : forkBaked(original, target.texture);
      // The surface keeps its live shadows until its first bake is in.
      entries.push({ mesh, original, baked, target, proxy });
    });
    dirty = true;
  }

  function invalidate() {
    dirty = true;
  }

  /** Bakes again if invalidated. Before the frame's render. */
  function update() {
    if (!dirty || !entries.length) return;
    // Pending maps wait for the frame's own render: drawn in the bake's render they would
    // be drawn for its camera, which sees only `LAYER`, so three would skip every caster.
    if (renderer.shadowMap.needsUpdate) return;
    dirty = false;

    // The bake must see the same lights in the same order as the frame, or the channels
    // name the wrong lights: all of them, on its layer too.
    let spots = 0;
    let directionals = 0;
    scene.traverse((node) => { if (node.isLight) node.layers.enable(LAYER); });
    scene.traverseVisible((node) => {
      if (!node.isLight || !node.castShadow) return;
      if (node.isSpotLight) spots += 1;
      else if (node.isDirectionalLight) directionals += 1;
    });
    if (spots > SLOTS || directionals > SLOTS) {
      if (!warned) console.warn(`[shadow bake] ${spots} spot and ${directionals} directional shadows — room for ${SLOTS} of each; live shadows instead`);
      warned = true;
      for (const entry of entries) entry.mesh.material = entry.original;
      return;
    }

    const previous = {
      target: renderer.getRenderTarget(),
      color: renderer.getClearColor(new THREE.Color()),
      alpha: renderer.getClearAlpha(),
      autoClear: renderer.autoClear,
      background: scene.background,
    };
    // Unbaked texels read fully lit; the background would paint over them.
    scene.background = null;
    renderer.autoClear = true;
    renderer.setClearColor(0xffffff, 1);
    for (const entry of entries) {
      entry.mesh.updateWorldMatrix(true, false);
      entry.proxy.matrix.copy(entry.mesh.matrixWorld);
      entry.proxy.matrixWorldNeedsUpdate = true;
      scene.add(entry.proxy);
      renderer.setRenderTarget(entry.target);
      renderer.render(scene, camera);
      scene.remove(entry.proxy);
      entry.mesh.material = entry.baked;
    }
    renderer.setRenderTarget(previous.target);
    renderer.setClearColor(previous.color, previous.alpha);
    renderer.autoClear = previous.autoClear;
    scene.background = previous.background;
  }

  return { add, invalidate, update };
}
