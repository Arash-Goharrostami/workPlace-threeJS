import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RECIPES } from '../materialRecipes.js';
import { BASE } from '../palette.js';
import { createParalivesMaterial } from '../paralivesMaterial.js';

/**
 * The material recipes (`materialRecipes.js`) laid out on the floor for the lab: one
 * rounded box and one sphere per recipe, named, in a grid of `COLUMNS`, each drawn with
 * the Paralives material (`paralivesMaterial.js`). For tuning the recipes side by side.
 */

/** Recipes across. */
const COLUMNS = 5;
/** One cell of the grid, in the room's centimetres. */
const CELL = 24;

/** The colour a recipe without one of its own (`color: null`) is shown in. */
const STAND_IN = {
  plastic: BASE.terracotta,
  ceramic: BASE.rose,
  screen: BASE.dustyBlue,
};

/** A line or two of text on a sprite `width` cm wide, for naming things on the board. */
function label(lines, width) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64 * lines.length + 24;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(255, 250, 241, 0.92)';
  ctx.beginPath();
  ctx.roundRect(0, 0, canvas.width, canvas.height, 24);
  ctx.fill();
  ctx.fillStyle = '#3d322c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    ctx.font = i === 0 ? '600 40px -apple-system, sans-serif' : '30px -apple-system, sans-serif';
    ctx.fillText(line, canvas.width / 2, 12 + 64 * i + 32);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
  sprite.scale.set(width, (width * canvas.height) / canvas.width, 1);
  return sprite;
}

/** Builds the board under `parent` and returns it. */
export function buildRecipeBoard(parent) {
  const board = new THREE.Group();
  board.name = 'recipeBoard';
  const box = new RoundedBoxGeometry(9, 9, 9, 3, 2);
  const sphere = new THREE.SphereGeometry(4.5, 48, 24);

  Object.entries(RECIPES).forEach(([name, params], i) => {
    const x = (i % COLUMNS) * CELL;
    const z = Math.floor(i / COLUMNS) * CELL;
    const material = createParalivesMaterial(params, { name: `recipe_${name}`, color: params.color ?? STAND_IN[name] ?? BASE.cream });

    const cube = new THREE.Mesh(box, material);
    cube.position.set(x - 5, 4.5, z);
    const ball = new THREE.Mesh(sphere, material);
    ball.position.set(x + 5, 4.5, z);
    for (const mesh of [cube, ball]) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }

    const own = params.color === null ? 'colour per object' : null;
    const tag = label(own ? [name, own] : [name], 20);
    tag.position.set(x, 14, z);
    board.add(cube, ball, tag);
  });

  parent.add(board);
  return board;
}
