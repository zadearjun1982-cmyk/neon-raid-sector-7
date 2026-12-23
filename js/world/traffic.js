import * as THREE from 'three';

/**
 * AmbientTraffic — lightweight neon traffic cars (visual open-world life).
 * Simple boxy cars/vans drive on axis-aligned lanes; no physics/collisions (cheap).
 * Configurable via count in constructor.
 */
export class AmbientTraffic {
  constructor(scene, city, { count = 7 } = {}) {
    this.scene = scene;
    this.city = city;
    this.count = count;
    this.cars = [];
    this._tmp = new THREE.Vector3();
  }

  build() {
    const geoLight = new THREE.BoxGeometry(0.35, 0.12, 0.08);
    const palette = [0x22e3ff, 0xff2f8e, 0x8b5dff, 0xffb020, 0x39ff9e, 0x7cff6b];
    for (let i = 0; i < this.count; i++) {
      const color = palette[i % palette.length];
      const kind = i % 3 === 0 ? 'van' : 'car';
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: kind === 'van' ? 0x1a1f2e : 0x151826, metalness: 0.75, roughness: 0.35 });
      const bodyGeo = kind === 'van' ? new THREE.BoxGeometry(1.9, 0.85, 3.8) : new THREE.BoxGeometry(1.7, 0.55, 3.4);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = kind === 'van' ? 0.62 : 0.45;
      body.castShadow = false;
      g.add(body);
      const topGeo = kind === 'van' ? new THREE.BoxGeometry(1.7, 0.6, 2.0) : new THREE.BoxGeometry(1.2, 0.45, 1.5);
      const top = new THREE.Mesh(topGeo, new THREE.MeshStandardMaterial({ color: 0x0b0d14, metalness: 0.5, roughness: 0.25 }));
      top.position.set(0, kind === 'van' ? 1.25 : 0.9, kind === 'van' ? -0.3 : -0.1);
      g.add(top);
      const glowMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, toneMapped: false });
      const frontZ = kind === 'van' ? 1.88 : 1.68;
      const rearZ = kind === 'van' ? -1.88 : -1.68;
      const hl = new THREE.Mesh(geoLight, glowMat); hl.position.set(0.5, 0.42, frontZ); g.add(hl);
      const hr = new THREE.Mesh(geoLight, glowMat); hr.position.set(-0.5, 0.42, frontZ); g.add(hr);
      const tlMat = new THREE.MeshBasicMaterial({ color: 0xff3a4a, transparent: true, opacity: 0.85, toneMapped: false });
      const tl = new THREE.Mesh(geoLight, tlMat); tl.position.set(0.5, 0.42, rearZ); g.add(tl);
      const tr = new THREE.Mesh(geoLight, tlMat); tr.position.set(-0.5, 0.42, rearZ); g.add(tr);
      const under = new THREE.PointLight(color, 1.0, 5.5, 2);
      under.position.set(0, 0.25, 0);
      g.add(under);

      const axis = Math.random() < 0.5 ? 'x' : 'z';
      const dir = Math.random() < 0.5 ? 1 : -1;
      const lane = this._pickLane();
      const b = (this.city.bounds || 140) - 18;
      const pos = { x: lane.x, z: lane.z };
      if (axis === 'x') pos.x = (Math.random() * 2 - 1) * b; else pos.z = (Math.random() * 2 - 1) * b;
      g.position.set(pos.x, 0, pos.z);
      g.rotation.y = axis === 'x' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI);
      this.scene.add(g);
      this.cars.push({ g, axis, dir, speed: (kind === 'van' ? 4.5 : 6) + Math.random() * 6.5, b, laneOffset: (Math.random() - 0.5) * 2.2, kind });
    }
  }

  _pickLane() {
    // Snap to road-ish grid lines (city is block-based; roads fall around multiples of block spacing)
    const step = 46; // approx block+road spacing used by city
    const max = 3;
    const ix = (Math.floor(Math.random() * (max * 2 + 1)) - max) * step;
    const iz = (Math.floor(Math.random() * (max * 2 + 1)) - max) * step;
    return { x: ix, z: iz };
  }

  update(dt) {
    const b = (this.city.bounds || 140) - 16;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      const move = c.speed * c.dir * dt;
      if (c.axis === 'x') {
        c.g.position.x += move;
        c.g.position.z = this._pickLaneZ(c);
        if (c.g.position.x > b) { c.g.position.x = b; c.dir *= -1; c.g.rotation.y = -Math.PI / 2; }
        if (c.g.position.x < -b) { c.g.position.x = -b; c.dir *= -1; c.g.rotation.y = Math.PI / 2; }
      } else {
        c.g.position.z += move;
        c.g.position.x = this._pickLaneX(c);
        if (c.g.position.z > b) { c.g.position.z = b; c.dir *= -1; c.g.rotation.y = Math.PI; }
        if (c.g.position.z < -b) { c.g.position.z = -b; c.dir *= -1; c.g.rotation.y = 0; }
      }
      c.g.position.y = this.city.groundHeightAt(c.g.position.x, c.g.position.z);
    }
  }

  _pickLaneX(c) { return Math.round(c.g.position.x / 46) * 46 + c.laneOffset; }
  _pickLaneZ(c) { return Math.round(c.g.position.z / 46) * 46 + c.laneOffset; }
}
