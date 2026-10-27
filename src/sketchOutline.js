import * as THREE from 'three';
import { SKETCH_LAYER, INK } from './sketch.js';

/**
 * The ink of the sketch theme (`sketch.js`), drawn from the image rather than from the
 * meshes — like a marker run round a car painted white: every outline, every edge and
 * every gap between two panels gets the same bold black line.
 *
 * Each frame, after the room is drawn, the sketched objects are drawn once more into a
 * buffer of their view normals, part ids and depths. A fullscreen pass then inks three
 * kinds of line:
 *
 * - **Silhouette**: an object against the paper or against anything unsketched, and a
 *   step in depth to another part behind it. The bold line, `SILHOUETTE_PX` wide.
 * - **Fold**: an edge inside an object, where the faces on either side of a pixel turn
 *   by more than `FOLD_ANGLE`. The thinner line, `FOLD_PX` wide. It compares the two
 *   sides rather than the pixel itself, so a dent or a hole narrower than the line —
 *   the same face on both sides of it — draws nothing, where a real edge has a
 *   different face on each side.
 * - **Seam**: where one part meets another (`userData.sketchPart`, set by `sketch.js`) —
 *   the panel and its shell, the stand and its arm — and the surface turns there by
 *   more than `SEAM_ANGLE`, a gentler turn than a fold needs. Two parts lying flush draw
 *   nothing: the line follows a join you can see, as a marker would.
 *
 * Anything smaller than the line falls between the samples and is not drawn — screws,
 * ports, the little bevels — so the drawing keeps the big shapes only. The line's edge
 * is smoothed over the samples, so corners come out round and lines never break.
 *
 * The pen also follows how big an object is on screen, not only how far away: a chess
 * piece or a figurine a few dozen pixels across would be mostly ink at the full width.
 * Each object (the root `sketchObject()` marks `userData.inkRoot`, or a mesh of its own
 * marked `inkEach`) is measured by its bounding
 * sphere every frame; one at least `FULL_INK_PX` in radius (or its own `inkFull`, for a
 * detailed figure) gets the full line, a
 * smaller one a finer pen down to `LEAST_INK`, and below `FOLD_FADE` its folds and
 * seams fade out first, so a distant piece keeps its outline and drops its inside lines.
 * The scale is written per pixel into a second attachment of the buffer.
 *
 * A large object can still be made of thin parts — Hornet's horns and needle, a cable,
 * a pencil — and a line from each side would swallow one whole. So wherever a line is
 * drawn, the width of the shape it outlines is measured across, in four directions, up
 * to a depth step or the paper; the line then takes at most `THIN_SHARE` of that width
 * a side (never less than `THIN_FLOOR_PX`), so a thin part stays paint with an outline.
 *
 * The rest of the room is drawn into the buffer first as depth only, so an unsketched
 * prop in front of a monitor still hides the monitor's lines. Transparent meshes are
 * left out of that, except one marked `userData.hidesInk`: a section's screen plane
 * (`resume/screen.js`) is transparent only for its rounded corners, and left out it let
 * the lid's edges behind the glass be inked straight across the picture at an angle.
 */

/** The silhouette line's width, in CSS pixels. */
const SILHOUETTE_PX = 2.2;

/**
 * The fold and seam lines' width, in CSS pixels: the outline's own, so every line on an
 * object — its edge, its folds, the joins between its parts, the prints on it — is
 * drawn with the one bold marker, not a heavier outline round a finer inside.
 */
const FOLD_PX = SILHOUETTE_PX;

/** Faces on either side of a pixel turning by more than this many degrees draw a fold. */
const FOLD_ANGLE = 35;

/** Where two parts meet, a turn of more than this many degrees draws a seam. */
const SEAM_ANGLE = 15;

/** A depth step of more than this share of the depth draws a silhouette. */
const DEPTH_STEP = 0.04;

/**
 * A marker line is much the same weight wherever it is: full width at `INK.depth.near`
 * (cm), and only a little thinner beyond it or bolder close to. Shared with the prints.
 */
const { near: NEAR_DEPTH, min: MIN_SCALE, max: MAX_SCALE } = INK.depth;

/** An object at least this big on screen (bounding radius, CSS pixels) gets the full line. */
const FULL_INK_PX = 40;

/** The finest pen a small object is drawn with, as a share of the full line. */
const LEAST_INK = 0.4;

/** Between these shares of the full line, folds and seams fade out; only the outline is left below. */
const FOLD_FADE = [0.45, 0.75];

/** The share of a thin shape's width a line may take on each side of it. */
const THIN_SHARE = 0.22;

/** The finest a line is drawn to fit a thin shape, in CSS pixels. */
const THIN_FLOOR_PX = 0.6;

/**
 * How far a shape's width is measured each way, in CSS pixels. Wider than twice this
 * and the full line fits it anyway (`SILHOUETTE_PX * MAX_SCALE / THIN_SHARE` is less),
 * so the measure never caps a broad shape.
 */
const THIN_STEPS = 10;

/** A depth change of more than this share between two neighbouring pixels ends a shape. */
const THIN_JUMP = 0.04;

/**
 * Part ids are written as `id / PARTS` into a half-float channel, which holds every
 * step of 1/1024 below 1 exactly; ids past that wrap, and two parts that far apart in
 * load order are not likely to touch.
 */
const PARTS = 1024;

const normalDepthMaterial = new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  uniforms: { part: { value: 0 }, inkScale: { value: 1 }, glow: { value: 0 } },
  vertexShader: /* glsl */ `
    uniform float part;
    // Which run of a geometry made of several this vertex is on (see \`sketchObject()\`);
    // 0, the default below, for every other mesh.
    in float sketchRun;
    out vec3 vNormal;
    out float vDepth;
    out float vPart;
    void main() {
      vec4 mv = modelViewMatrix * vec4( position, 1.0 );
      vNormal = normalize( normalMatrix * normal );
      vDepth = -mv.z;
      vPart = part + sign( part ) * sketchRun / ${PARTS.toFixed(1)};
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float inkScale;
    uniform float glow;
    in vec3 vNormal;
    in float vDepth;
    in float vPart;
    layout( location = 0 ) out vec4 normalDepth;
    layout( location = 1 ) out vec4 ink;
    // The normal folded into two channels (octahedral), so the third is free for the part.
    vec2 signNotZero( vec2 v ) { return vec2( v.x >= 0.0 ? 1.0 : -1.0, v.y >= 0.0 ? 1.0 : -1.0 ); }
    void main() {
      vec3 n = normalize( vNormal ) * ( gl_FrontFacing ? 1.0 : -1.0 );
      n /= abs( n.x ) + abs( n.y ) + abs( n.z );
      vec2 e = n.z >= 0.0 ? n.xy : ( 1.0 - abs( n.yx ) ) * signNotZero( n.xy );
      normalDepth = vec4( e * 0.5 + 0.5, vPart, vDepth );
      ink = vec4( inkScale, glow, vDepth, 1.0 );
    }
  `,
  side: THREE.DoubleSide,
  blending: THREE.NoBlending,
});
normalDepthMaterial.defaultAttributeValues = { sketchRun: [0] };

/** The drawing buffer's height in pixels, and its pixel ratio, for `inkScaleOf()`. */
const view = { height: 1, ratio: 1 };
const sphere = new THREE.Sphere();
const box = new THREE.Box3();
const toView = new THREE.Vector3();

/**
 * The bounding sphere `node` is measured by, in its own space, worked out once: a
 * mesh's own geometry, or for a whole object the box of everything under it.
 */
const spheres = new WeakMap();
function localSphereOf(node) {
  if (spheres.has(node)) return spheres.get(node);
  let local;
  if (node.isMesh) {
    if (!node.geometry.boundingSphere) node.geometry.computeBoundingSphere();
    local = node.geometry.boundingSphere.clone();
  } else {
    node.updateWorldMatrix(true, true);
    box.setFromObject(node).getBoundingSphere(sphere);
    const scale = node.matrixWorld.getMaxScaleOnAxis() || 1;
    local = new THREE.Sphere(node.worldToLocal(sphere.center.clone()), sphere.radius / scale);
  }
  spheres.set(node, local);
  return local;
}

/** How fine a pen `object` is drawn with: 1 for the full line, less for one small on screen. */
function inkScaleOf(object, camera) {
  let node = object;
  if (!object.userData.inkEach) while (node && !node.userData.inkRoot) node = node.parent;
  if (!node) return 1;
  sphere.copy(localSphereOf(node)).applyMatrix4(node.matrixWorld);
  let perUnit = camera.projectionMatrix.elements[5] * view.height / 2;
  if (camera.isPerspectiveCamera) {
    const depth = -toView.copy(sphere.center).applyMatrix4(camera.matrixWorldInverse).z;
    if (depth <= sphere.radius) return 1;
    perUnit /= depth;
  }
  const radius = sphere.radius * perUnit / view.ratio;
  return THREE.MathUtils.clamp(radius / (object.userData.inkFull ?? FULL_INK_PX), LEAST_INK, 1);
}

// One material for every sketched mesh, so the part is set per mesh just before its draw.
normalDepthMaterial.onBeforeRender = function (renderer, scene, camera, geometry, object) {
  const id = object.userData.sketchPart ?? 0;
  // A part that inks only its creases (see `sketchObject()`) is written negative.
  const sign = object.userData.sketchCreases ? -1 : 1;
  this.uniforms.part.value = id ? sign * ((id - 1) % (PARTS - 1) + 1) / PARTS : 0;
  this.uniforms.inkScale.value = inkScaleOf(object, camera);
  // A screen keeps its own light at night (see `NIGHT`).
  this.uniforms.glow.value = object.userData.hidesInk ? 1 : 0;
  this.uniformsNeedUpdate = true;
};

/**
 * The depth pre-pass, set back a touch so the sketched objects' own pass wins it. It
 * writes nothing to the ink's channels — an unsketched prop reads as paper there, as
 * before — but leaves every opaque pixel's depth, and whether it keeps its own light, in
 * the second attachment, so the night (`NIGHT`) darkens the props that are not
 * sketched too, and leaves their screens lit.
 */
const depthOnlyMaterial = new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  uniforms: { glow: { value: 0 } },
  vertexShader: /* glsl */ `
    #include <common>
    #include <batching_pars_vertex>
    #include <skinning_pars_vertex>
    out float vDepth;
    void main() {
      #include <batching_vertex>
      #include <begin_vertex>
      #include <skinbase_vertex>
      #include <skinning_vertex>
      #include <project_vertex>
      vDepth = -mvPosition.z;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float glow;
    in float vDepth;
    layout( location = 0 ) out vec4 normalDepth;
    layout( location = 1 ) out vec4 ink;
    void main() {
      normalDepth = vec4( 0.0 );
      ink = vec4( 0.0, glow, vDepth, 1.0 );
    }
  `,
  blending: THREE.NoBlending,
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 1,
});
// A screen keeps its own light at night: a lit panel glows from its emissive map.
depthOnlyMaterial.onBeforeRender = function (renderer, scene, camera, geometry, object, group) {
  const materials = [].concat(object.material);
  const glows = object.userData.hidesInk || materials.some((m) => m?.emissiveMap);
  this.uniforms.glow.value = glows ? 1 : 0;
  // Each mesh hides ink from the side it is drawn from: a sheet drawn only from behind
  // (the magazine's turning page, `BackSide`) wrote no depth from the front-only default,
  // and the book's ink showed through it once it had swung over.
  this.side = materials[group?.materialIndex ?? 0]?.side ?? materials[0]?.side ?? THREE.FrontSide;
  this.uniformsNeedUpdate = true;
};

/**
 * The night, in the dark theme: the paint takes no light (`sketch.js`), so the room is
 * darkened here instead, from the same buffer the ink reads. Each painted pixel's place
 * in the room is rebuilt from its depth, and lit by how close it is to the lamp's line
 * (`lampLight.js` sets it: the ScreenBar's reflector, and the way its beam points) —
 * full colour, a touch warm, under the lamp; a deep blue `NIGHT_DIM` away from it.
 * Screens (`glow` in the buffer) and the paper are left as they are, and the ink is
 * drawn after, so the outlines stay black.
 *
 * `on` is false by day and in the lab, and then the pass costs nothing. `a`, `b` and
 * `aim` are in `holder`'s space, so the light follows the bar when the display moves.
 */
export const NIGHT = {
  on: false,
  holder: null,
  a: new THREE.Vector3(),
  b: new THREE.Vector3(),
  aim: new THREE.Vector3(),
  // A point on the bar's front edge: nothing behind it is lit (see `FRONT_SOFT`).
  front: new THREE.Vector3(),
  /**
   * The picture light over the wall frames (`wallLamp.js`): a second, smaller light that
   * washes down the wall and over the frames, and nothing else. All world-space — the
   * lamp does not move. `centre` is the middle of its strip's underside; the light is a
   * trapezoid on the wall below it, starting `drop` cm down, `halfTop` cm either side
   * of it at that top, widening
   * by `spread` cm per cm it falls, and fading out round `bottom` (a height). Only
   * what lies between `zMin` and `zMax` — the wall's face and the frames on it — takes
   * it. Off until the lamp is hung.
   */
  picture: {
    on: false,
    centre: new THREE.Vector3(),
    halfTop: 0,
    spread: 0,
    drop: 0,
    bottom: 0,
    zMin: 0,
    zMax: 0,
  },
};

/** How dark the room is away from the lamp: a deep night blue, as a multiplier. */
const NIGHT_DIM = new THREE.Color(0.2, 0.22, 0.32);

/** The lamp's light at full strength: a touch warm, as a multiplier. */
const LAMP_TINT = new THREE.Color(1.0, 0.96, 0.88);

/**
 * The distance from the lamp, in cm, at which its light has fallen to half: far enough
 * to reach the keyboard tray, which sits lower and further out than the desk top.
 */
const LAMP_REACH = 90;

/** The beam: full inside `CONE_IN` degrees of its direction, gone past `CONE_OUT`. */
const CONE_IN = 30;
const CONE_OUT = 55;

/** The share of the light that spills round the lamp outside its beam, in front of it. */
const SPILL = 0.08;

/**
 * The lamp lights only what is in front of the monitor: nothing behind the bar's front
 * edge, beam or spill. The cut is softened over this many cm either side of it.
 */
const FRONT_SOFT = 3;

/**
 * The picture light (`NIGHT.picture`). Its light halves `PICTURE_REACH` cm below the
 * strip, so the top row is brighter than the bottom. Its edges blur as it falls, as a
 * real lamp's penumbra does: `PICTURE_EDGE` cm at the top, plus `PICTURE_EDGE_GROWTH`
 * cm for every cm further down. It comes on over `PICTURE_TOP` cm round where it
 * starts (`drop` under the strip) rather than at a line, and fades over `PICTURE_FADE` cm round its `bottom`. The
 * middle is lit fully and the sides a touch less (`PICTURE_SIDES`).
 */
const PICTURE_REACH = 90;
const PICTURE_EDGE = 3;
const PICTURE_EDGE_GROWTH = 0.2;
const PICTURE_TOP = 14;
const PICTURE_FADE = 18;
const PICTURE_SIDES = 0.7;
const PICTURE_STRENGTH = 1.2;

const nightMaterial = new THREE.ShaderMaterial({
  uniforms: {
    buffer: { value: null },
    inkBuffer: { value: null },
    cameraWorld: { value: new THREE.Matrix4() },
    projection: { value: new THREE.Vector4() },
    lampA: { value: new THREE.Vector3() },
    lampB: { value: new THREE.Vector3() },
    beam: { value: new THREE.Vector3(0, -1, 0) },
    lampFront: { value: new THREE.Vector3() },
    forward: { value: new THREE.Vector3(0, 0, 1) },
    dim: { value: NIGHT_DIM },
    tint: { value: LAMP_TINT },
    pictureOn: { value: 0 },
    pictureCentre: { value: new THREE.Vector3() },
    pictureShape: { value: new THREE.Vector4() },
    pictureDepth: { value: new THREE.Vector2() },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4( position.xy, 0.0, 1.0 );
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D buffer;
    uniform sampler2D inkBuffer;
    uniform mat4 cameraWorld;
    // The projection's x and y scales and offsets: elements 0, 5, 8 and 9.
    uniform vec4 projection;
    uniform vec3 lampA;
    uniform vec3 lampB;
    uniform vec3 beam;
    // The bar's front edge, and the level way the lamp faces.
    uniform vec3 lampFront;
    uniform vec3 forward;
    uniform vec3 dim;
    uniform vec3 tint;
    // The picture light over the frames (\`NIGHT.picture\`): 0 or 1, its strip's
    // middle, its shape (half-width at the top, spread, bottom, drop) and the depths it
    // takes.
    uniform float pictureOn;
    uniform vec3 pictureCentre;
    uniform vec4 pictureShape;
    uniform vec2 pictureDepth;
    varying vec2 vUv;
    void main() {
      // Every opaque pixel's depth, sketched or not (see \`depthOnlyMaterial\`).
      vec4 c = texture2D( inkBuffer, vUv );
      // The paper, and anything that keeps its own light, stay as they are.
      if ( c.b < 0.001 || c.g > 0.5 ) {
        gl_FragColor = vec4( 1.0 );
        return;
      }
      vec2 ndc = vUv * 2.0 - 1.0;
      float depth = c.b;
      vec3 view = vec3( ( ndc.x + projection.z ) * depth / projection.x, ( ndc.y + projection.w ) * depth / projection.y, -depth );
      vec3 p = ( cameraWorld * vec4( view, 1.0 ) ).xyz;

      vec3 ab = lampB - lampA;
      float t = clamp( dot( p - lampA, ab ) / max( dot( ab, ab ), 1e-4 ), 0.0, 1.0 );
      vec3 v = p - ( lampA + ab * t );
      float d = length( v );
      float cone = smoothstep( ${Math.cos(THREE.MathUtils.degToRad(CONE_OUT)).toFixed(4)}, ${Math.cos(THREE.MathUtils.degToRad(CONE_IN)).toFixed(4)}, dot( v / max( d, 1e-3 ), beam ) );
      float fall = 1.0 / ( 1.0 + ( d / ${LAMP_REACH.toFixed(1)} ) * ( d / ${LAMP_REACH.toFixed(1)} ) );
      float ahead = smoothstep( ${(-FRONT_SOFT).toFixed(1)}, ${FRONT_SOFT.toFixed(1)}, dot( p - lampFront, forward ) );
      float light = clamp( fall * mix( ${SPILL.toFixed(2)}, 1.0, cone ) * ahead * 1.2, 0.0, 1.0 );

      // The picture light: a wash down the wall from the strip, widening as it falls,
      // its edges blurring the further it goes. Only the wall's face and the frames take
      // it — the lamp's body stands off the wall, and the room is below its bottom.
      if ( pictureOn > 0.5 ) {
        // Measured from where it starts, \`drop\` under the strip, not from the strip.
        float h = pictureCentre.y - pictureShape.w - p.y;
        float halfWidth = pictureShape.x + max( h, 0.0 ) * pictureShape.y;
        float edge = ${PICTURE_EDGE.toFixed(2)} + max( h, 0.0 ) * ${PICTURE_EDGE_GROWTH.toFixed(2)};
        float dx = abs( p.x - pictureCentre.x );
        float across = 1.0 - smoothstep( halfWidth - edge, halfWidth + edge, dx );
        float middle = mix( ${PICTURE_SIDES.toFixed(2)}, 1.0, 1.0 - smoothstep( 0.0, halfWidth + edge, dx ) );
        float top = smoothstep( ${(-PICTURE_TOP / 2).toFixed(1)}, ${(PICTURE_TOP / 2).toFixed(1)}, h );
        float bottom = smoothstep( pictureShape.z - ${PICTURE_FADE.toFixed(1)} * 0.6, pictureShape.z + ${PICTURE_FADE.toFixed(1)} * 0.4, p.y );
        float fall = 1.0 / ( 1.0 + ( max( h, 0.0 ) / ${PICTURE_REACH.toFixed(1)} ) * ( max( h, 0.0 ) / ${PICTURE_REACH.toFixed(1)} ) );
        float depth = smoothstep( pictureDepth.x - 2.0, pictureDepth.x + 1.0, p.z ) * ( 1.0 - smoothstep( pictureDepth.y - 1.0, pictureDepth.y + 2.0, p.z ) );
        float picture = across * middle * top * bottom * fall * depth * ${PICTURE_STRENGTH.toFixed(2)};
        light = max( light, clamp( picture, 0.0, 1.0 ) );
      }
      gl_FragColor = vec4( mix( dim, tint, light ), 1.0 );
    }
  `,
  // Multiplied into the frame: the colour already drawn, times this.
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.DstColorFactor,
  blendDst: THREE.ZeroFactor,
  depthTest: false,
  depthWrite: false,
});

const nightA = new THREE.Vector3();
const nightB = new THREE.Vector3();
const nightAim = new THREE.Vector3();

const edgeMaterial = new THREE.ShaderMaterial({
  uniforms: {
    buffer: { value: null },
    inkBuffer: { value: null },
    ratio: { value: 1 },
    texel: { value: new THREE.Vector2() },
    silhouette: { value: 1 },
    fold: { value: 1 },
    ink: { value: INK.color },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4( position.xy, 0.0, 1.0 );
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D buffer;
    // The pen's share of the full line for the object at each pixel (0 on the paper).
    uniform sampler2D inkBuffer;
    // CSS pixels to drawing-buffer pixels.
    uniform float ratio;
    uniform vec2 texel;
    uniform float silhouette;
    uniform float fold;
    uniform vec3 ink;
    varying vec2 vUv;

    const float FOLD_COS = ${Math.cos(THREE.MathUtils.degToRad(FOLD_ANGLE)).toFixed(4)};
    const float SEAM_COS = ${Math.cos(THREE.MathUtils.degToRad(SEAM_ANGLE)).toFixed(4)};

    vec3 normalOf( vec4 texel ) {
      vec2 e = texel.rg * 2.0 - 1.0;
      vec3 n = vec3( e, 1.0 - abs( e.x ) - abs( e.y ) );
      if ( n.z < 0.0 ) n.xy = ( 1.0 - abs( n.yx ) ) * vec2( n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0 );
      return normalize( n );
    }

    // Silhouette between the middle pixel and the pair either side of it along one axis:
    // one side is sketched and the other is not, or the depth bends — the second
    // difference, so a flat face seen at a grazing angle does not count as a step.
    // With both sides sketched, an empty middle is a hairline gap between two parts of
    // one model (the display's plate and shell) and is bridged rather than inked.
    float silhouetteAt( vec4 c, vec2 offset ) {
      vec4 a = texture2D( buffer, vUv + offset );
      vec4 b = texture2D( buffer, vUv - offset );
      float ca = step( 0.001, c.a ), aa = step( 0.001, a.a ), ba = step( 0.001, b.a );
      if ( aa + ba > 0.5 && aa + ba < 1.5 ) return 1.0;
      if ( aa + ba < 0.5 ) return ca;
      float mid = ca > 0.5 ? c.a : 0.5 * ( a.a + b.a );
      float bend = abs( a.a + b.a - 2.0 * mid ) / mid;
      return smoothstep( ${(DEPTH_STEP * 0.6).toFixed(3)}, ${DEPTH_STEP.toFixed(3)}, bend );
    }

    // The two sides of the pixel, compared with each other (see the header): a fold if
    // their faces turn, a seam if they belong to different parts.
    float foldAt( vec4 c, vec2 offset ) {
      vec4 a = texture2D( buffer, vUv + offset );
      vec4 b = texture2D( buffer, vUv - offset );
      if ( a.a < 0.001 || b.a < 0.001 ) return 0.0;
      vec3 na = normalOf( a ), nb = normalOf( b );
      float d = dot( na, nb );
      bool seam = abs( a.b - b.b ) > ${(0.5 / PARTS).toFixed(6)};
      // Between two parts that ink only creases (written negative) — the runs of a chess
      // piece, each split off at a ring — the boundary is the ring itself, inked whether
      // or not the sides turn: a thin step seen edge-on has upright faces either side.
      if ( seam && a.b < 0.0 && b.b < 0.0 ) return 1.0;
      // Across a part boundary a smaller turn is enough — a seam. A boundary with no
      // turn at all is two parts lying flush, which a marker would not trace either.
      float limit = seam ? SEAM_COS : FOLD_COS;
      float turn = 1.0 - smoothstep( limit - 0.02, limit + 0.02, d );
      // A part that inks only creases (written negative) wants the turn to be abrupt: at
      // a crease nearly all of it happens on one side of the middle pixel, while a
      // smooth curve — a small round piece near its rim — turns on both sides.
      if ( !seam && c.b < 0.0 ) {
        float total = acos( clamp( d, -1.0, 1.0 ) );
        vec3 nc = normalOf( c );
        float least = min( acos( clamp( dot( na, nc ), -1.0, 1.0 ) ), acos( clamp( dot( nc, nb ), -1.0, 1.0 ) ) );
        turn *= 1.0 - smoothstep( 0.12, 0.22, least / max( total, 1e-4 ) );
      }
      return turn;
    }

    // Eight directions at two radii: averaging the hits is what rounds the corners
    // and softens the line's edge into the paper.
    float lineAt( vec4 c, float scale, float pen ) {
      float s = 0.0, f = 0.0;
      for ( int i = 0; i < 4; i++ ) {
        float angle = float( i ) * 0.785398;
        vec2 dir = vec2( cos( angle ), sin( angle ) ) * texel;
        s += silhouetteAt( c, dir * silhouette * scale );
        s += silhouetteAt( c, dir * silhouette * scale * 0.5 );
        if ( c.a > 0.001 ) f += foldAt( c, dir * fold * scale );
      }
      // On a small object only the outline is kept: its folds and seams fade out first.
      f *= smoothstep( ${FOLD_FADE[0].toFixed(2)}, ${FOLD_FADE[1].toFixed(2)}, pen );
      // A single stray hit is a speck, not a line, so it fades out rather than inking.
      // A fold has to show in two of the four directions — an edge crosses at least two
      // of them, a lone speck mostly one.
      return max( smoothstep( 1.0, 4.0, s ), smoothstep( 1.0, 2.0, f ) );
    }

    // How wide the shape at \`at\` is, in CSS pixels: the shortest run across it in four
    // directions, each ended by the paper or a step in depth.
    float widthAt( vec2 at ) {
      float least = ${(2 * THIN_STEPS + 1).toFixed(1)};
      for ( int axis = 0; axis < 4; axis++ ) {
        vec2 dir = axis == 0 ? vec2( 1.0, 0.0 ) : axis == 1 ? vec2( 1.0, 1.0 ) : axis == 2 ? vec2( 0.0, 1.0 ) : vec2( -1.0, 1.0 );
        vec2 stride = dir * texel * ratio;
        float run = 1.0;
        for ( int side = 0; side < 2; side++ ) {
          vec2 way = side == 0 ? stride : -stride;
          float prev = texture2D( buffer, at ).a;
          for ( int i = 1; i <= ${THIN_STEPS}; i++ ) {
            float d = texture2D( buffer, at + way * float( i ) ).a;
            if ( d < 0.001 || abs( d - prev ) > prev * ${THIN_JUMP.toFixed(3)} ) break;
            prev = d;
            run += 1.0;
          }
        }
        least = min( least, run * length( dir ) );
      }
      return least;
    }

    void main() {
      vec4 c = texture2D( buffer, vUv );
      // Lines thin with distance, and with how small their object is on screen. The
      // background takes the nearest sketched depth and pen around it, so a silhouette
      // is as wide on its outer side as on its inner.
      float depth = c.a;
      float pen = texture2D( inkBuffer, vUv ).r;
      // The pixel of the shape this line belongs to, for measuring its width.
      vec2 owner = vUv;
      if ( depth < 0.001 ) {
        for ( int i = 0; i < 4; i++ ) {
          vec2 o = vec2( i == 0 ? 1.0 : i == 1 ? -1.0 : 0.0, i == 2 ? 1.0 : i == 3 ? -1.0 : 0.0 );
          vec2 at = vUv + o * texel * silhouette;
          float d = texture2D( buffer, at ).a;
          if ( d > 0.001 && ( depth < 0.001 || d < depth ) ) {
            depth = d;
            pen = texture2D( inkBuffer, at ).r;
            owner = at;
          }
        }
      }
      if ( depth < 0.001 ) discard;
      pen = pen > 0.001 ? pen : 1.0;
      float scale = clamp( ${NEAR_DEPTH.toFixed(1)} / depth, ${MIN_SCALE.toFixed(2)}, ${MAX_SCALE.toFixed(2)} ) * pen;

      float line = lineAt( c, scale, pen );
      if ( line < 0.01 ) discard;
      // Only where there is a line is the shape measured: a thin one gets a finer pen,
      // so the line never takes more than its share of the shape.
      float fits = max( widthAt( owner ) * ${THIN_SHARE.toFixed(2)}, ${THIN_FLOOR_PX.toFixed(2)} ) * ratio;
      if ( fits < silhouette * scale ) {
        line = lineAt( c, fits / silhouette, pen );
        if ( line < 0.01 ) discard;
      }
      gl_FragColor = vec4( ink, line );
      #include <colorspace_fragment>
    }
  `,
  transparent: true,
  depthTest: false,
  depthWrite: false,
});

/**
 * Sets up the ink pass for `renderer`. Call `render(scene, camera)` straight after the
 * frame's own `renderer.render(scene, camera)`; the camera must have `SKETCH_LAYER`
 * enabled (it does nothing to the main pass, since the sketched meshes are on layer 0 too).
 * `night: false` leaves the night pass out, for a scene the lamp is not in (the loading cube).
 */
export function createSketchOutline(renderer, { night: withNight = true } = {}) {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: true,
    // The normals, parts and depths; and each pixel's pen (see `inkScaleOf()`).
    count: 2,
  });
  // Copies of the passes for this renderer alone: the loading cube draws with one of
  // its own while the room loads behind it, and a pass shared between the two would
  // read whichever buffer was handed to it last. The ink's colour and the night's
  // dimming stay shared, so a change to either reaches every copy.
  const edge = edgeMaterial.clone();
  edge.uniforms.ink = edgeMaterial.uniforms.ink;
  const night = nightMaterial.clone();
  night.uniforms.dim = nightMaterial.uniforms.dim;
  night.uniforms.tint = nightMaterial.uniforms.tint;
  edge.uniforms.buffer.value = target.textures[0];
  edge.uniforms.inkBuffer.value = target.textures[1];
  night.uniforms.buffer.value = target.textures[0];
  night.uniforms.inkBuffer.value = target.textures[1];

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), edge);
  quad.frustumCulled = false;
  const nightQuad = new THREE.Mesh(quad.geometry, night);
  nightQuad.frustumCulled = false;
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const size = new THREE.Vector2();
  const clearColor = new THREE.Color();
  const hidden = [];

  function render(scene, camera) {
    renderer.getDrawingBufferSize(size);
    if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
    const ratio = renderer.getPixelRatio();
    view.height = size.y;
    view.ratio = ratio;
    edge.uniforms.texel.value.set(1 / size.x, 1 / size.y);
    edge.uniforms.silhouette.value = SILHOUETTE_PX * ratio;
    edge.uniforms.fold.value = FOLD_PX * ratio;
    edge.uniforms.ratio.value = ratio;
    // The prints draw their lines at the fold's weight (see `printMaterial()`).
    INK.halfWidth.value = FOLD_PX * ratio;

    const autoClear = renderer.autoClear;
    const clearAlpha = renderer.getClearAlpha();
    renderer.getClearColor(clearColor);
    const background = scene.background;
    const override = scene.overrideMaterial;
    const mask = camera.layers.mask;

    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    scene.background = null;

    // The room, depth only. Transparent things (glass, the steam, the wall's story)
    // are left out: they do not hide what is behind them, so neither may they hide ink.
    scene.traverseVisible((node) => {
      if ((node.isMesh || node.isSprite || node.isPoints) &&
          !node.userData.hidesInk &&
          [].concat(node.material).some((m) => m?.transparent)) hidden.push(node);
    });
    for (const node of hidden) node.visible = false;
    camera.layers.set(0);
    scene.overrideMaterial = depthOnlyMaterial;
    renderer.render(scene, camera);
    for (const node of hidden) node.visible = true;
    hidden.length = 0;

    // The sketched objects, normals and depths.
    camera.layers.set(SKETCH_LAYER);
    scene.overrideMaterial = normalDepthMaterial;
    renderer.render(scene, camera);

    scene.overrideMaterial = override;
    scene.background = background;
    camera.layers.mask = mask;
    renderer.setRenderTarget(null);
    renderer.setClearColor(clearColor, clearAlpha);

    // The night under the ink, so the outlines stay black.
    if (withNight && NIGHT.on && NIGHT.holder) {
      const u = night.uniforms;
      camera.updateMatrixWorld();
      u.cameraWorld.value.copy(camera.matrixWorld);
      const e = camera.projectionMatrix.elements;
      u.projection.value.set(e[0], e[5], e[8], e[9]);
      NIGHT.holder.updateWorldMatrix(true, false);
      u.lampA.value.copy(nightA.copy(NIGHT.a).applyMatrix4(NIGHT.holder.matrixWorld));
      u.lampB.value.copy(nightB.copy(NIGHT.b).applyMatrix4(NIGHT.holder.matrixWorld));
      nightAim.copy(NIGHT.aim).applyMatrix4(NIGHT.holder.matrixWorld);
      u.beam.value.copy(nightAim).sub(nightA.add(nightB).multiplyScalar(0.5)).normalize();
      u.lampFront.value.copy(NIGHT.front).applyMatrix4(NIGHT.holder.matrixWorld);
      u.forward.value.set(u.beam.value.x, 0, u.beam.value.z).normalize();
      const picture = NIGHT.picture;
      u.pictureOn.value = picture.on ? 1 : 0;
      if (picture.on) {
        u.pictureCentre.value.copy(picture.centre);
        u.pictureShape.value.set(picture.halfTop, picture.spread, picture.bottom, picture.drop);
        u.pictureDepth.value.set(picture.zMin, picture.zMax);
      }
      renderer.render(nightQuad, quadCamera);
    }

    renderer.render(quad, quadCamera);
    renderer.autoClear = autoClear;
  }

  return { render, target, material: edge };
}
