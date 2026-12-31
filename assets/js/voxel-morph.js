/**
 * Turns a flat picture into a 3D model: the picture becomes a wall of cubes
 * that lines up with the <img> exactly, the background drops away, and the
 * rest swirls once around the model and lands on its surface as it pops up.
 *
 * Library-agnostic about timing: call update(dt) from whatever loop you have.
 *
 *   const morph = createVoxelMorph(THREE, { image, camera, target, model });
 *   scene.add(morph.object);
 *   // each frame: if (morph.update(dt)) { scene.remove(morph.object); morph.dispose(); }
 *
 * `image` must be decoded and same-origin (or CORS-enabled). `target` is the
 * point the camera looks at. The canvas must cover the same square as the image.
 */
export function createVoxelMorph(THREE, { image, camera, target, model, grid = 56, duration = 2.6, tolerance = 36 }) {
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smooth = (v) => v * v * v * (v * (v * 6 - 15) + 10);
  const backOut = (v) => 1 + 2.2 * (v - 1) ** 3 + 1.2 * (v - 1) ** 2;

  /* ── picture -> cells ── */
  const sampler = document.createElement('canvas');
  sampler.width = sampler.height = grid;
  const ctx = sampler.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, grid, grid);
  const px = ctx.getImageData(0, 0, grid, grid).data;

  camera.updateMatrixWorld();
  model.updateMatrixWorld(true);
  const distance = camera.position.distanceTo(target);
  const size = 2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / grid;
  const cells = [];
  for (let i = 0; i < grid * grid; i++) {
    const o = i * 4;
    if (px[o + 3] < 128) continue;
    const col = i % grid, row = Math.floor(i / grid);
    // Whatever matches the top-left corner counts as background.
    const background = Math.hypot(px[o] - px[0], px[o + 1] - px[1], px[o + 2] - px[2]) < tolerance;
    cells.push({
      background,
      color: new THREE.Color().setRGB(px[o] / 255, px[o + 1] / 255, px[o + 2] / 255, THREE.SRGBColorSpace),
      from: camera.localToWorld(new THREE.Vector3((col + 0.5 - grid / 2) * size, (grid / 2 - row - 0.5) * size, -distance - size / 2)),
      delay: background ? Math.random() * 0.22 : 0.08 + 0.27 * (1 - row / grid) + Math.random() * 0.08,
      axis: new THREE.Vector3().randomDirection(),
    });
  }

  /* ── landing spots: points on the model, matched to cells by height ── */
  const meshes = [];
  let total = 0;
  model.traverse((mesh) => {
    if (!mesh.isMesh || mesh.material.side === THREE.BackSide) return; // skip outline shells
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    total += mesh.geometry.boundingSphere.radius ** 2;
    meshes.push({ mesh, upTo: total });
  });
  const flying = cells.filter((c) => !c.background).sort((a, b) => a.from.y - b.from.y);
  const spots = flying.map(() => {
    const roll = Math.random() * total;
    const { mesh } = meshes.find((m) => roll <= m.upTo);
    const position = mesh.geometry.attributes.position;
    return new THREE.Vector3().fromBufferAttribute(position, Math.floor(Math.random() * position.count)).applyMatrix4(mesh.matrixWorld);
  }).sort((a, b) => a.y - b.y);
  flying.forEach((c, i) => { c.to = spots[i]; });

  /* ── cubes: front face keeps the exact pixel colour, the sides are darker ── */
  const geometry = new THREE.BoxGeometry(size, size, size);
  const shade = [0.72, 0.6, 0.88, 0.5, 1, 0.55].flatMap((s) => Array(12).fill(s)); // +x -x +y -y +z -z
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const object = new THREE.InstancedMesh(geometry, material, cells.length);
  object.frustumCulled = false;
  cells.forEach((c, i) => object.setColorAt(i, c.color));

  const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), scale = new THREE.Vector3();
  const facing = camera.quaternion.clone(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  let elapsed = 0;

  /** Advances by dt seconds. Returns true once the model stands alone. */
  function update(dt) {
    elapsed += dt;
    const t = clamp01(elapsed / duration);
    const vanish = 1 - smooth(clamp01((t - 0.8) / 0.2));
    cells.forEach((c, i) => {
      const p = smooth(clamp01((t - c.delay) / (c.background ? 0.18 : 0.42)));
      let s;
      if (c.background) {
        position.copy(c.from);
        s = 1 - p;
      } else {
        position.lerpVectors(c.from, c.to, p);
        const swell = 1 + 0.35 * Math.sin(Math.PI * p);
        position.x *= swell;
        position.z *= swell;
        position.applyAxisAngle(up, Math.PI * 2 * p);
        s = (1 - 0.45 * p) * vanish;
      }
      turn.setFromAxisAngle(c.axis, p * Math.PI * 2).premultiply(facing);
      object.setMatrixAt(i, matrix.compose(position, turn, scale.setScalar(s)));
    });
    object.instanceMatrix.needsUpdate = true;
    const pop = clamp01((t - 0.55) / 0.35);
    model.visible = pop > 0;
    model.scale.setScalar(Math.max(0.001, 0.55 + 0.45 * backOut(pop)));
    if (t < 1) return false;
    model.scale.setScalar(1);
    return true;
  }

  /** Call when finished or interrupted; always leaves the model complete. */
  function dispose() {
    model.visible = true;
    model.scale.setScalar(1);
    object.dispose();
    geometry.dispose();
    material.dispose();
  }

  update(0);
  return { object, update, dispose };
}
