import * as THREE from "three";
import { PointerLockControls } from "three/examples/jsm/controls/PointerLockControls.js";
import { CONFIG } from "./config";
import { isWallGrid, generateMaze } from "./maze";
import { audio } from "./audio";
import { FlashlightSystem, type FlashlightHudState } from "./flashlight";
import {
  createCarpetTexture,
  createCeilingTexture,
  createWallMessageTexture,
  createWallpaperTexture,
} from "./textures";

export type GameHud = {
  flashlight: FlashlightHudState;
  running: boolean;
};

export interface EngineCallbacks {
  onPauseRequest: () => void;
  onDeath: () => void;
  onHud: (hud: GameHud) => void;
  onToast: (message: string) => void;
}

type EngineState = "idle" | "playing" | "paused" | "dying" | "dead";

export class LobbyGame {
  private container: HTMLElement;
  private cb: EngineCallbacks;

  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: PointerLockControls;
  private cameraRig = new THREE.Group();

  private wallMesh!: THREE.InstancedMesh;
  private baseboardMesh!: THREE.InstancedMesh;
  private floorMesh!: THREE.Mesh;
  private ceilingMesh!: THREE.Mesh;

  private flashlight: FlashlightSystem;

  private velocity = new THREE.Vector3();
  private keys = { f: false, b: false, l: false, r: false, run: false };
  private bobPhase = 0;
  private lastCellX = 99999;
  private lastCellZ = 99999;

  private state: EngineState = "idle";
  private deathTimer = 0;
  private prevTime = performance.now();
  private hudTimer = 0;
  private rafId = 0;
  private disposed = false;

  private dummyWall = new THREE.Object3D();
  private dummyBase = new THREE.Object3D();
  private tmpForward = new THREE.Vector3();
  private tmpRight = new THREE.Vector3();
  private tmpWish = new THREE.Vector3();

  constructor(container: HTMLElement, cb: EngineCallbacks) {
    this.container = container;
    this.cb = cb;

    generateMaze();

    this.scene.background = new THREE.Color("#050505");
    this.scene.fog = new THREE.FogExp2("#050505", 0.085);

    this.camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.05, 120);
    this.camera.position.set(0, CONFIG.PLAYER_HEIGHT, 0);

    this.scene.add(this.cameraRig);
    this.cameraRig.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    container.appendChild(this.renderer.domElement);

    this.controls = new PointerLockControls(this.camera, this.renderer.domElement);
    this.controls.addEventListener("unlock", this.handleUnlock);

    // --- Darkness first: the flashlight has to matter. --------------
    this.scene.add(new THREE.AmbientLight(0x2a3346, 0.09));
    this.scene.add(new THREE.HemisphereLight(0x415066, 0x1b1710, 0.07));

    this.buildWorld();

    this.flashlight = new FlashlightSystem(this.camera, this.scene);

    window.addEventListener("resize", this.handleResize);
    document.addEventListener("keydown", this.handleKeyDown);
    document.addEventListener("keyup", this.handleKeyUp);
    this.renderer.domElement.addEventListener("click", this.handleCanvasClick);

    this.updateMaze(true);
    this.animate();
  }

  // ================================================================
  // World
  // ================================================================
  private buildWorld() {
    const wallTex = createWallpaperTexture();
    wallTex.repeat.set(1, 1.6);
    wallTex.anisotropy = 4;
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.92, metalness: 0.02 });

    const baseboardMat = new THREE.MeshStandardMaterial({ color: 0x2a1e10, roughness: 0.7, metalness: 0.08 });

    const floorTex = createCarpetTexture();
    floorTex.repeat.set(48, 48);
    floorTex.anisotropy = 4;
    const floorGeo = new THREE.PlaneGeometry(340, 340);
    floorGeo.rotateX(-Math.PI / 2);
    this.floorMesh = new THREE.Mesh(
      floorGeo,
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.98, metalness: 0 }),
    );
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    const ceilTex = createCeilingTexture();
    ceilTex.repeat.set(64, 64);
    const ceilGeo = new THREE.PlaneGeometry(340, 340);
    ceilGeo.rotateX(Math.PI / 2);
    this.ceilingMesh = new THREE.Mesh(
      ceilGeo,
      new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 1, metalness: 0 }),
    );
    this.ceilingMesh.position.y = CONFIG.WALL_HEIGHT;
    this.scene.add(this.ceilingMesh);

    const maxInstances = (CONFIG.RENDER_DIST * 2 + 1) ** 2;

    const wallGeo = new THREE.BoxGeometry(CONFIG.TILE_SIZE, CONFIG.WALL_HEIGHT, CONFIG.TILE_SIZE);
    this.wallMesh = new THREE.InstancedMesh(wallGeo, wallMat, maxInstances);
    this.wallMesh.castShadow = true;
    this.wallMesh.receiveShadow = true;
    this.wallMesh.frustumCulled = false;
    this.scene.add(this.wallMesh);

    const bbGeo = new THREE.BoxGeometry(
      CONFIG.TILE_SIZE + CONFIG.BB_DEPTH_OFFSET,
      CONFIG.BB_HEIGHT,
      CONFIG.TILE_SIZE + CONFIG.BB_DEPTH_OFFSET,
    );
    this.baseboardMesh = new THREE.InstancedMesh(bbGeo, baseboardMat, maxInstances);
    this.baseboardMesh.receiveShadow = true;
    this.baseboardMesh.frustumCulled = false;
    this.scene.add(this.baseboardMesh);

    this.buildWallMessage();
  }

  /**
   * The scrawled message on the wall the player faces at spawn.
   * Sits flush against the wall face (z = -10) and shifted to the right.
   */
  private buildWallMessage() {
    const { texture } = createWallMessageTexture(["FsionZgmr", "Was Here"]);
    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      roughness: 1,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.3), mat);
    // x shifted right onto the wall panel, z flush with the wall surface.
    mesh.position.set(1.55, 3.5, -9.995);
    mesh.rotation.z = -0.09;
    mesh.renderOrder = 2;
    this.scene.add(mesh);
  }

  private updateMaze(force = false) {
    const px = Math.floor(this.cameraRig.position.x / CONFIG.TILE_SIZE);
    const pz = Math.floor(this.cameraRig.position.z / CONFIG.TILE_SIZE);
    if (!force && px === this.lastCellX && pz === this.lastCellZ) return;
    this.lastCellX = px;
    this.lastCellZ = pz;

    let id = 0;
    for (let x = -CONFIG.RENDER_DIST; x <= CONFIG.RENDER_DIST; x++) {
      for (let z = -CONFIG.RENDER_DIST; z <= CONFIG.RENDER_DIST; z++) {
        const gx = px + x;
        const gz = pz + z;
        if (!isWallGrid(gx, gz)) continue;
        const wx = gx * CONFIG.TILE_SIZE;
        const wz = gz * CONFIG.TILE_SIZE;

        this.dummyWall.position.set(wx, CONFIG.WALL_HEIGHT / 2, wz);
        this.dummyWall.updateMatrix();
        this.wallMesh.setMatrixAt(id, this.dummyWall.matrix);

        this.dummyBase.position.set(wx, CONFIG.BB_HEIGHT / 2, wz);
        this.dummyBase.updateMatrix();
        this.baseboardMesh.setMatrixAt(id, this.dummyBase.matrix);
        id++;
      }
    }

    this.dummyWall.position.set(0, -1000, 0);
    this.dummyWall.updateMatrix();
    for (let i = id; i < this.wallMesh.count; i++) {
      this.wallMesh.setMatrixAt(i, this.dummyWall.matrix);
      this.baseboardMesh.setMatrixAt(i, this.dummyWall.matrix);
    }
    this.wallMesh.instanceMatrix.needsUpdate = true;
    this.baseboardMesh.instanceMatrix.needsUpdate = true;

    this.floorMesh.position.set(px * CONFIG.TILE_SIZE, 0, pz * CONFIG.TILE_SIZE);
    this.ceilingMesh.position.set(px * CONFIG.TILE_SIZE, CONFIG.WALL_HEIGHT, pz * CONFIG.TILE_SIZE);
  }

  // ================================================================
  // Movement / collision
  // ================================================================
  private collides(x: number, z: number) {
    const r = CONFIG.COLLISION_RADIUS;
    const pts = [
      [x - r, z - r],
      [x + r, z - r],
      [x - r, z + r],
      [x + r, z + r],
    ];
    for (const [px, pz] of pts) {
      if (
        isWallGrid(
          Math.floor((px + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE),
          Math.floor((pz + CONFIG.TILE_SIZE / 2) / CONFIG.TILE_SIZE),
        )
      ) {
        return true;
      }
    }
    return false;
  }

  private tryMove(dx: number, dz: number) {
    const nx = this.cameraRig.position.x + dx;
    const nz = this.cameraRig.position.z + dz;
    if (!this.collides(nx, nz)) {
      this.cameraRig.position.x = nx;
      this.cameraRig.position.z = nz;
      return;
    }
    if (!this.collides(nx, this.cameraRig.position.z)) {
      this.cameraRig.position.x = nx;
      this.velocity.z = 0;
      return;
    }
    if (!this.collides(this.cameraRig.position.x, nz)) {
      this.cameraRig.position.z = nz;
      this.velocity.x = 0;
      return;
    }
    this.velocity.set(0, 0, 0);
  }

  // ================================================================
  // Loop
  // ================================================================
  private animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const now = performance.now();
    const dt = Math.min((now - this.prevTime) / 1000, 0.1);
    this.prevTime = now;

    if (this.state === "paused" || this.state === "idle" || this.state === "dead") return;

    if (this.state === "dying") {
      this.deathTimer += dt;
      this.velocity.set(0, 0, 0);
      this.camera.position.y = Math.max(0.7, this.camera.position.y - dt * 2.2);
      this.camera.rotation.z += dt * 0.35;
      if (this.deathTimer >= CONFIG.DEATH_DURATION) {
        this.state = "dead";
        this.flashlight.setSuspended(true);
        audio.suspend();
        this.cb.onDeath();
      }
    } else if (this.controls.isLocked) {
      this.updatePlayer(dt);
    }

    const moving = this.keys.f || this.keys.b || this.keys.l || this.keys.r;
    this.flashlight.update(dt, {
      moving: moving && this.state === "playing",
      running: this.keys.run && moving && this.state === "playing",
      bobPhase: this.bobPhase,
    });

    this.hudTimer += dt;
    if (this.hudTimer > 0.15) {
      this.hudTimer = 0;
      this.cb.onHud({ flashlight: this.flashlight.getHudState(), running: this.keys.run && moving });
    }

    this.renderer.render(this.scene, this.camera);
  };

  private updatePlayer(dt: number) {
    const speed = this.keys.run ? CONFIG.SPEED_RUN : CONFIG.SPEED_WALK;

    this.velocity.x -= this.velocity.x * CONFIG.PLAYER_DAMPING * dt;
    this.velocity.z -= this.velocity.z * CONFIG.PLAYER_DAMPING * dt;

    let ix = 0;
    let iz = 0;
    if (this.keys.f) iz += 1;
    if (this.keys.b) iz -= 1;
    if (this.keys.l) ix -= 1;
    if (this.keys.r) ix += 1;

    const moving = ix !== 0 || iz !== 0;
    if (moving) {
      this.tmpForward.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      this.tmpForward.y = 0;
      this.tmpForward.normalize();
      this.tmpRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
      this.tmpRight.y = 0;
      this.tmpRight.normalize();

      this.tmpWish
        .set(0, 0, 0)
        .addScaledVector(this.tmpForward, iz)
        .addScaledVector(this.tmpRight, ix)
        .normalize();

      this.velocity.x += this.tmpWish.x * CONFIG.PLAYER_ACCELERATION * dt;
      this.velocity.z += this.tmpWish.z * CONFIG.PLAYER_ACCELERATION * dt;
    }

    this.tryMove(this.velocity.x * dt * (speed / 3.4), this.velocity.z * dt * (speed / 3.4));

    if (moving) {
      this.bobPhase += dt * (this.keys.run ? 13.5 : 9.0);
      this.camera.position.y =
        CONFIG.PLAYER_HEIGHT + Math.sin(this.bobPhase) * (this.keys.run ? 0.075 : 0.038);
    } else {
      this.bobPhase += dt * 1.2;
      this.camera.position.y +=
        (CONFIG.PLAYER_HEIGHT + Math.sin(this.bobPhase * 0.8) * 0.008 - this.camera.position.y) *
        Math.min(1, dt * 6);
    }

    this.updateMaze();
  }

  // ================================================================
  // Input
  // ================================================================
  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.state !== "playing") return;
    switch (e.code) {
      case "KeyW":
        this.keys.f = true;
        break;
      case "KeyS":
        this.keys.b = true;
        break;
      case "KeyA":
        this.keys.l = true;
        break;
      case "KeyD":
        this.keys.r = true;
        break;
      case "ShiftLeft":
      case "ShiftRight":
        this.keys.run = true;
        break;
      case "KeyF":
        if (!e.repeat) this.toggleFlashlight();
        break;
      case "KeyR":
        if (!e.repeat) this.replaceBattery();
        break;
      case "KeyT":
        this.triggerDeath();
        break;
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    switch (e.code) {
      case "KeyW":
        this.keys.f = false;
        break;
      case "KeyS":
        this.keys.b = false;
        break;
      case "KeyA":
        this.keys.l = false;
        break;
      case "KeyD":
        this.keys.r = false;
        break;
      case "ShiftLeft":
      case "ShiftRight":
        this.keys.run = false;
        break;
    }
  };

  private handleCanvasClick = () => {
    if (this.state === "playing" && !this.controls.isLocked) this.lock();
  };

  private handleUnlock = () => {
    if (this.state === "playing") this.cb.onPauseRequest();
  };

  private handleResize = () => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private clearKeys() {
    this.keys.f = this.keys.b = this.keys.l = this.keys.r = this.keys.run = false;
  }

  private lock() {
    try {
      this.controls.lock();
    } catch {
      /* browser may reject rapid re-locks; the canvas click handler retries */
    }
  }

  // ================================================================
  // Public API
  // ================================================================
  toggleFlashlight() {
    const changed = this.flashlight.toggle();
    const s = this.flashlight.getHudState();
    if (changed) this.cb.onToast(s.on ? "FLASHLIGHT ON" : "FLASHLIGHT OFF");
    else if (!s.on && s.dead) this.cb.onToast("BATTERY DEAD — PRESS R");
    this.cb.onHud({ flashlight: s, running: false });
  }

  replaceBattery() {
    this.flashlight.replaceBattery();
    this.cb.onToast("BATTERY REPLACED");
    this.cb.onHud({ flashlight: this.flashlight.getHudState(), running: false });
  }

  triggerDeath() {
    if (this.state !== "playing") return;
    this.state = "dying";
    this.deathTimer = 0;
    this.clearKeys();
    this.controls.unlock();
  }

  beginPlay() {
    this.state = "playing";
    this.flashlight.setSuspended(false);
    audio.startAmbient();
    this.prevTime = performance.now();
    setTimeout(() => this.lock(), 60);
  }

  pause() {
    if (this.state !== "playing") return;
    this.state = "paused";
    this.clearKeys();
    this.flashlight.setSuspended(true);
    audio.suspend();
    if (this.controls.isLocked) this.controls.unlock();
  }

  resume() {
    if (this.state !== "paused") return;
    this.state = "playing";
    this.flashlight.setSuspended(false);
    audio.resume();
    this.prevTime = performance.now();
    setTimeout(() => this.lock(), 60);
  }

  respawn() {
    this.cameraRig.position.set(0, 0, 0);
    this.camera.position.set(0, CONFIG.PLAYER_HEIGHT, 0);
    this.camera.rotation.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
    this.clearKeys();
    this.flashlight.reset();
    this.updateMaze(true);
    this.beginPlay();
  }

  toMenu() {
    this.state = "idle";
    this.clearKeys();
    this.cameraRig.position.set(0, 0, 0);
    this.camera.position.set(0, CONFIG.PLAYER_HEIGHT, 0);
    this.camera.rotation.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
    this.flashlight.reset();
    this.flashlight.setSuspended(true);
    audio.suspend();
    if (this.controls.isLocked) this.controls.unlock();
    this.updateMaze(true);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);
    document.removeEventListener("keydown", this.handleKeyDown);
    document.removeEventListener("keyup", this.handleKeyUp);
    this.renderer.domElement.removeEventListener("click", this.handleCanvasClick);
    this.controls.removeEventListener("unlock", this.handleUnlock);
    this.controls.disconnect();
    this.flashlight.dispose();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
        const m = mesh.material as THREE.Material | THREE.Material[];
        if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
        else m?.dispose();
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    audio.suspend();
  }
}
