import { Camera } from '@babylonjs/core/Cameras/camera.js';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { Engine } from '@babylonjs/core/Engines/engine.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { CreatePolyhedron } from '@babylonjs/core/Meshes/Builders/polyhedronBuilder.js';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.js';
import { Scene } from '@babylonjs/core/scene.js';
import { GUARDIAN_HEALTH, HEIGHT, WIDTH, pulseRadius, type Point } from './combat.ts';
import type { Renderer } from './draw.ts';

export function babylonRenderer(canvas: HTMLCanvasElement): Renderer {
  const engine = new Engine(canvas, true, { alpha: true, premultipliedAlpha: true, stencil: false });
  if (engine.webGLVersion !== 2) {
    engine.dispose();
    throw new Error('WebGL2 unavailable');
  }
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0, 0, 0, 0);
  const camera = new FreeCamera('overhead', new Vector3(WIDTH / 2, 690, HEIGHT / 2), scene);
  camera.upVector = new Vector3(0, 0, -1);
  camera.setTarget(new Vector3(WIDTH / 2, 0, HEIGHT / 2));
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  camera.orthoLeft = -WIDTH / 2;
  camera.orthoRight = WIDTH / 2;
  camera.orthoTop = HEIGHT / 2;
  camera.orthoBottom = -HEIGHT / 2;
  camera.minZ = 1;
  camera.maxZ = 900;

  function luminous(name: string, color: string, alpha = 1) {
    const material = new StandardMaterial(name, scene);
    material.disableLighting = true;
    material.emissiveColor = Color3.FromHexString(color);
    material.alpha = alpha;
    return material;
  }

  const scout = CreatePolyhedron('traveler', { type: 1, size: 10 }, scene);
  const scoutMaterial = luminous('traveler', '#a4fae4');
  scout.material = scoutMaterial;
  const guardian = CreatePolyhedron('guardian', { type: 1, size: 19 }, scene);
  const guardianMaterial = luminous('guardian', '#deb875');
  guardian.material = guardianMaterial;
  const sentinels = [0, 1, 2].map(i => {
    const shard = CreatePolyhedron('relay shard ' + i, { type: 1, size: 6 }, scene);
    shard.material = guardianMaterial;
    return shard;
  });

  function ring(name: string, color: string, alpha: number) {
    const mesh = CreateTorus(name, { diameter: 2, thickness: .036, tessellation: 60 }, scene);
    mesh.material = luminous(name, color, alpha);
    return (position: Point | null, radius = 0, height = 4) => {
      mesh.setEnabled(Boolean(position));
      if (!position) return;
      mesh.position.set(position.x, height, position.y);
      mesh.scaling.set(Math.max(.01, radius), 1, Math.max(.01, radius));
    };
  }
  const scoutHalo = ring('scout halo', '#7de6d5', .62);
  const guardianHalo = ring('guardian halo', '#e5bd7d', .55);
  const warning = ring('warning boundary', '#ffc17c', .94);
  const timer = ring('warning timer', '#ffc17c', .65);
  const blast = ring('guardian blast', '#ff986a', .82);
  const pulse = ring('traveler pulse', '#96fff0', .84);
  const wake = ring('dash wake', '#7de6d5', .35);

  canvas.addEventListener('webglcontextlost', event => event.preventDefault());
  return (state, showGuardian = true) => {
    guardianMaterial.emissiveColor = Color3.FromHexString(state.struck ? '#fffbd8' : state.guardianHealth <= GUARDIAN_HEALTH / 2 ? '#ff8d73' : '#deb875');
    scoutMaterial.emissiveColor = Color3.FromHexString(state.hurt ? '#ff8d73' : '#a4fae4');
    scout.position.set(state.player.x, 7, state.player.y);
    scout.rotation.y = Math.PI / 4 + state.tick / 100;
    guardian.position.set(state.guardian.x, 14, state.guardian.y);
    guardian.rotation.y = Math.PI / 4 + state.tick / 82;
    guardian.setEnabled(showGuardian && state.guardianHealth > 0);
    sentinels.forEach((shard, index) => {
      shard.setEnabled(showGuardian);
      const theta = state.tick / 38 + Math.PI * 2 * index / 3;
      shard.position.set(state.guardian.x + Math.cos(theta) * 29, 9, state.guardian.y + Math.sin(theta) * 29);
      shard.rotation.y = theta;
    });
    scoutHalo(state.player, 13, 3);
    guardianHalo(showGuardian ? state.guardian : null, 35, 3);
    warning(state.warning, state.warning?.radius);
    timer(state.warning, state.warning ? state.warning.radius * Math.max(.05, state.warning.ticks / state.warning.duration) : 0);
    blast(state.blast, state.blast ? state.blast.radius * (1.05 - state.blast.ticks * .02) : 0);
    pulse(state.pulse, state.pulse ? pulseRadius(state.pulse) : 0);
    wake(state.dashTicks ? state.player : null, 16 + state.dashTicks, 2);
    scene.render();
  };
}
