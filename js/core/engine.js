import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FX } from '../config.js?v=13';

/**
 * Engine — renderer, scene, camera, post-processing (bloom) aur main loop.
 * Yahi game ka "dil" hai: PBR lighting + shadows + tone mapping + 60fps loop.
 */
export class Engine {
  constructor(canvas) {
    this.canvas = canvas;

    // ---------- Renderer ----------
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // ---------- Scene + Camera ----------
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62, window.innerWidth / window.innerHeight, 0.1, 4000
    );
    this.camera.position.set(0, 12, 24);

    this.clock = new THREE.Clock();
    this._raf = 0;
    this._update = null;
    this._fpsAccum = 0;
    this._fpsFrames = 0;
    this.fps = 0;

    this._buildSky();
    this._buildLights();
    this._buildComposer();

    window.addEventListener('resize', () => this.resize());
  }

  // Procedural dusk/neon sky (canvas -> equirect) + environment map for reflections
  _buildSky() {
    const c = document.createElement('canvas');
    c.width = 2048; c.height = 1024;
    const ctx = c.getContext('2d');

    const g = ctx.createLinearGradient(0, 0, 0, c.height);
    g.addColorStop(0.00, '#04030c');
    g.addColorStop(0.32, '#150a33');
    g.addColorStop(0.46, '#3a1450');
    g.addColorStop(0.535, '#8b1f5f');
    g.addColorStop(0.575, '#ff5a4d');
    g.addColorStop(0.62, '#5a1740');
    g.addColorStop(0.75, '#1a0a24');
    g.addColorStop(1.00, '#05030a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);

    // stars (upper hemisphere only)
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * c.width;
      const y = Math.random() * 430;
      const a = Math.random() * 0.75 + 0.08;
      const r = Math.random() * 1.5 + 0.25;
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }

    // horizon city glow (emissive haze jo bloom ko feed karta hai)
    const glow = ctx.createRadialGradient(c.width * 0.5, 600, 40, c.width * 0.5, 600, 700);
    glow.addColorStop(0, 'rgba(255,120,90,0.45)');
    glow.addColorStop(1, 'rgba(255,120,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 470, c.width, 320);

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;

    this.scene.background = tex;
    this.scene.fog = new THREE.Fog(0x2a1240, 140, 780);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromEquirectangular(tex).texture;
    pmrem.dispose();
  }

  _buildLights() {
    const hemi = new THREE.HemisphereLight(0x7b6bff, 0x150a1e, 0.5);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    // Lightning flash light (WorldFX iski intensity drive karta hai; normally 0)
    const flash = new THREE.DirectionalLight(0xcfe0ff, 0);
    flash.position.set(60, 160, -90);
    this.scene.add(flash);
    this.flashLight = flash;

    // Low sun / key light (shadows yahi deta hai)
    const sun = new THREE.DirectionalLight(0xffc49a, 2.0);
    sun.position.set(-150, 190, 130);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const d = 230;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 800;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.7;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;

    // Neon rim light (magenta, shadows off) -> cinematics depth
    const rim = new THREE.DirectionalLight(0xff2f8e, 0.5);
    rim.position.set(120, 90, -160);
    this.scene.add(rim);
  }

  _buildComposer() {
    const size = new THREE.Vector2(window.innerWidth, window.innerHeight);
    this.composer = new EffectComposer(this.renderer);
    this.composer.setSize(size.x, size.y);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    const B = (FX && FX.bloom) || { strength: 0.85, radius: 0.62, threshold: 0.82 };
    this.bloom = new UnrealBloomPass(size, B.strength, B.radius, B.threshold);
    this.composer.addPass(this.bloom);

    this.composer.addPass(new OutputPass());
  }

  /**
   * Graphics quality preset (Phase 5).
   * low  = no bloom, no shadows, DPR 1 (Intel HD 520 friendly)
   * med  = bloom on, shadows on, DPR 1.5
   * high = bloom on, shadows on, DPR 2 (full neon)
   */
  applyQuality(q = 'high') {
    this.quality = q;
    const dprCap = q === 'low' ? 1 : (q === 'med' ? 1.5 : 2);
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    this.renderer.setPixelRatio(dpr);
    this.composer.setPixelRatio(dpr);
    const shadows = q !== 'low';
    this.renderer.shadowMap.enabled = shadows;
    if (this.sun) this.sun.castShadow = shadows;
    if (this.bloom) this.bloom.enabled = q !== 'low';
    this.scene.traverse((o) => { if (o.isMesh && o.material) o.material.needsUpdate = true; });
    this.resize();
  }
  setQuality(q) { this.applyQuality(q); }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    if (this.bloom) this.bloom.resolution.set(w, h);
  }

  renderOnce() {
    this.composer.render();
  }

  start(update) {
    this._update = update;
    this.clock.start();
    const loop = () => {
      this._raf = requestAnimationFrame(loop);
      const dt = Math.min(this.clock.getDelta(), 0.05); // clamp -> no physics explosions
      if (this._update) this._update(dt);
      this.composer.render();

      this._fpsAccum += dt;
      this._fpsFrames++;
      if (this._fpsAccum >= 0.5) {
        this.fps = Math.round(this._fpsFrames / this._fpsAccum);
        this._fpsAccum = 0;
        this._fpsFrames = 0;
      }
    };
    loop();
  }

  stop() {
    cancelAnimationFrame(this._raf);
    this._raf = 0;
    this._update = null;
  }
}
