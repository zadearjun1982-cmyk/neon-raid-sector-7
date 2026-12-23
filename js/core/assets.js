import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Assets — GLB models ek baar load karke cache karta hai, aur har model ka
 * bounding box (size / base offset) nikaal ke rakhta hai taaki hi sahi tarah
 * place aur scale kar saken.
 */
export class Assets {
  constructor() {
    this.loader = new GLTFLoader();
    this.gltf = new Map();   // key -> parsed gltf
    this._info = new Map();  // key -> { box, size, center }
  }

  /** Ek model load karo. */
  async load(key, url) {
    const gltf = await this.loader.loadAsync(url);
    gltf.scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = true;
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => {
            if ('envMapIntensity' in m) m.envMapIntensity = 0.85;
          });
        }
      }
    });
    this.gltf.set(key, gltf);
    return gltf;
  }

  /** Models ki list sequentially load karo (progress callback ke saath). */
  async loadAll(entries, onProgress) {
    let done = 0;
    for (const e of entries) {
      try {
        await this.load(e.key, e.url);
      } catch (err) {
        console.warn('[Assets] load fail:', e.url, err);
      }
      done++;
      if (onProgress) onProgress(done / entries.length, e);
    }
  }

  has(key) { return this.gltf.has(key); }

  get(key) {
    const g = this.gltf.get(key);
    return g ? g.scene : null;
  }

  clips(key) {
    const g = this.gltf.get(key);
    return g ? g.animations : [];
  }

  /** Model ka local bounding box info (ek baar compute hota hai). */
  info(key) {
    if (this._info.has(key)) return this._info.get(key);
    const root = this.get(key);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const info = { box, size, center, min: box.min.clone(), max: box.max.clone() };
    this._info.set(key, info);
    return info;
  }
}
