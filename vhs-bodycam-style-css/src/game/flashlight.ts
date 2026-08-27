import * as THREE from "three";
import { FLASHLIGHT_CONFIG as FC, CONFIG } from "./config";
import { audio } from "./audio";

export interface FlashlightHudState {
  on: boolean;
  battery: number;
  batteryMax: number;
  dead: boolean;
}

export interface FlashlightMotionInput {
  moving: boolean;
  running: boolean;
  /** Shared walk-bob phase from the player controller. */
  bobPhase: number;
}

/** Builds the handheld flashlight prop (kept close to the original model, better placed). */
function buildFlashlightModel() {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.32, metalness: 0.78 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x101112, roughness: 0.82, metalness: 0.15 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x080909, roughness: 0.95, metalness: 0.02 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.25, metalness: 0.9 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xfff3dc,
    emissive: 0xffe3b0,
    emissiveIntensity: 1.6,
    roughness: 0.12,
    metalness: 0.05,
  });
  const buttonMat = new THREE.MeshStandardMaterial({ color: 0x202326, roughness: 0.5, metalness: 0.45 });

  const mainBody = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.23, 18), bodyMat);
  mainBody.rotation.x = Math.PI / 2;
  mainBody.position.set(0, 0, 0.095);
  group.add(mainBody);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.037, 0.13, 18), gripMat);
  grip.rotation.x = Math.PI / 2;
  grip.position.set(0, 0, 0.16);
  group.add(grip);

  const ringGeo = new THREE.TorusGeometry(0.0375, 0.0032, 6, 16);
  for (let i = 0; i < 5; i++) {
    const ring = new THREE.Mesh(ringGeo, rubberMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0, 0.105 + i * 0.025);
    group.add(ring);
  }

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.075, 18), metalMat);
  head.rotation.x = Math.PI / 2;
  head.position.set(0, 0, -0.035);
  group.add(head);

  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.061, 0.055, 0.028, 20), bodyMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0, -0.083);
  group.add(bezel);

  const bezelRing = new THREE.Mesh(new THREE.TorusGeometry(0.053, 0.006, 8, 20), metalMat);
  bezelRing.rotation.x = Math.PI / 2;
  bezelRing.position.set(0, 0, -0.099);
  group.add(bezelRing);

  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.008, 20), lensMat);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, 0, -0.106);
  group.add(lens);

  const reflector = new THREE.Mesh(
    new THREE.ConeGeometry(0.042, 0.025, 20, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xd7d7d7, roughness: 0.22, metalness: 0.85, side: THREE.DoubleSide }),
  );
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.set(0, 0, -0.094);
  group.add(reflector);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), lensMat);
  bulb.position.set(0, 0, -0.108);
  group.add(bulb);

  const rearCap = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.039, 0.025, 16), metalMat);
  rearCap.rotation.x = Math.PI / 2;
  rearCap.position.set(0, 0, 0.235);
  group.add(rearCap);

  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.009, 10), buttonMat);
  button.rotation.z = Math.PI / 2;
  button.position.set(0.041, 0.018, 0.075);
  group.add(button);

  const buttonRing = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0025, 6, 10), metalMat);
  buttonRing.rotation.y = Math.PI / 2;
  buttonRing.position.set(0.046, 0.018, 0.075);
  group.add(buttonRing);

  group.rotation.y = Math.PI;
  group.rotation.z = -0.08;
  group.position.set(0.015, -0.005, 0);
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) child.castShadow = true;
  });

  return { group, lensMat };
}

/** Faint additive cone: only readable in true darkness / dust, never an opaque blob. */
function buildBeamCone() {
  const height = 11;
  const radius = Math.tan(FC.CORE_ANGLE * 1.25) * height;
  const geo = new THREE.ConeGeometry(radius, height, 22, 1, true);
  // Apex sits at the lens (z = 0), the wide base opens down -Z.
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, -height / 2);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(FC.COLOR) },
      uOpacity: { value: 0.0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormalW = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        // Bright close to the lens, fading out along the beam.
        float lengthFade = pow(clamp(vUv.y, 0.0, 1.0), 2.2);
        // Soften the silhouette so the cone edge is never a hard line.
        float rim = 1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir)));
        rim = pow(clamp(rim, 0.0, 1.0), 1.4);
        // Barely-there haze breathing.
        float haze = 0.86 + 0.14 * sin(uTime * 1.7 + vUv.y * 9.0);
        float alpha = uOpacity * lengthFade * (0.25 + 0.75 * rim) * haze;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return { mesh, mat };
}

function buildLensGlow() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,240,210,1)");
  g.addColorStop(0.35, "rgba(255,225,170,0.45)");
  g.addColorStop(1, "rgba(255,210,150,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.34, 0.34, 0.34);
  sprite.position.set(0, 0, -0.12);
  return { sprite, mat };
}

/** Cheap dust motes that catch the beam. One Points object, recycled forever. */
function buildDust() {
  const COUNT = 170;
  const positions = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    positions[i * 3 + 0] = (Math.random() - 0.5) * 12;
    positions[i * 3 + 1] = Math.random() * 5;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 12;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));

  // Motes only catch light when they are actually inside the beam cone.
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xffe9c4) },
      uOrigin: { value: new THREE.Vector3() },
      uDir: { value: new THREE.Vector3(0, 0, -1) },
      uOpacity: { value: 0 },
      uCos: { value: Math.cos(FC.SPILL_ANGLE) },
    },
    vertexShader: /* glsl */ `
      uniform vec3 uOrigin;
      uniform vec3 uDir;
      uniform float uCos;
      varying float vAlpha;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec3 toP = world.xyz - uOrigin;
        float dist = length(toP);
        float ca = dot(normalize(toP + 1e-5), uDir);
        float inBeam = smoothstep(uCos, mix(uCos, 1.0, 0.55), ca);
        float near = 1.0 - smoothstep(1.0, 13.0, dist);
        vAlpha = inBeam * near;
        vec4 mv = viewMatrix * world;
        gl_PointSize = 2.6 * (12.0 / max(0.4, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec2 d = gl_PointCoord - vec2(0.5);
        float r = 1.0 - smoothstep(0.15, 0.5, length(d));
        gl_FragColor = vec4(uColor, r * vAlpha * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, mat, positions, COUNT };
}

export class FlashlightSystem {
  private camera: THREE.PerspectiveCamera;
  private scene: THREE.Scene;

  /** Everything handheld lives on this rig, which is parented to the camera. */
  private rig = new THREE.Group();
  private aimTarget = new THREE.Object3D();

  private core: THREE.SpotLight;
  private spill: THREE.SpotLight;
  private bounce: THREE.PointLight;

  private model: THREE.Group;
  private lensMat: THREE.MeshStandardMaterial;
  private beamMesh: THREE.Mesh;
  private beamMat: THREE.ShaderMaterial;
  private glow: THREE.Sprite;
  private glowMat: THREE.SpriteMaterial;
  private dust: ReturnType<typeof buildDust>;

  // ---- state ----
  private on = true;
  private battery: number = FC.BATTERY_MAX;
  private toggleCooldown = 0;
  private clock = 0;

  // flicker
  private flickerMul = 1;
  private flickerTarget = 1;
  private nextFlickerAt = 3;
  private flickerHold = 0;

  // handheld motion
  private swayX = 0;
  private swayY = 0;
  private lagYaw = 0;
  private lagPitch = 0;
  private prevYaw = 0;
  private prevPitch = 0;
  private idlePhase = Math.random() * 10;
  private turnOnEase = 1;

  // gamepad edge detection
  private padPressed = false;

  /** Paused / dead: keep the beam and motes from rendering. */
  private suspended = false;

  private basePos = new THREE.Vector3(0.19, -0.17, -0.3);
  private tmpEuler = new THREE.Euler(0, 0, 0, "YXZ");
  private tmpQuat = new THREE.Quaternion();
  private tmpVec = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera, scene: THREE.Scene) {
    this.camera = camera;
    this.scene = scene;

    this.rig.position.copy(this.basePos);
    camera.add(this.rig);

    // Aim target is a child of the rig => beam direction always tracks the
    // camera exactly (no jitter, no snapping), with only the rig adding lag.
    this.aimTarget.position.set(0, 0, -18);
    this.rig.add(this.aimTarget);

    this.core = new THREE.SpotLight(
      FC.COLOR,
      FC.CORE_INTENSITY,
      FC.CORE_DISTANCE,
      FC.CORE_ANGLE,
      FC.CORE_PENUMBRA,
      FC.CORE_DECAY,
    );
    this.core.castShadow = true;
    this.core.shadow.mapSize.set(CONFIG.SHADOW_MAP_SIZE, CONFIG.SHADOW_MAP_SIZE);
    this.core.shadow.bias = -0.0015;
    this.core.shadow.camera.near = 0.4;
    this.core.shadow.camera.far = FC.CORE_DISTANCE;
    this.core.position.set(0, 0, -0.1);
    this.core.target = this.aimTarget;
    this.rig.add(this.core);

    this.spill = new THREE.SpotLight(
      FC.COLOR,
      FC.SPILL_INTENSITY,
      FC.SPILL_DISTANCE,
      FC.SPILL_ANGLE,
      FC.SPILL_PENUMBRA,
      FC.SPILL_DECAY,
    );
    this.spill.castShadow = false;
    this.spill.position.set(0, 0, -0.1);
    this.spill.target = this.aimTarget;
    this.rig.add(this.spill);

    this.bounce = new THREE.PointLight(FC.COLOR, FC.BOUNCE_INTENSITY, FC.BOUNCE_DISTANCE, 2.0);
    this.bounce.position.set(0, 0, -0.3);
    this.rig.add(this.bounce);

    const built = buildFlashlightModel();
    this.model = built.group;
    this.lensMat = built.lensMat;
    this.rig.add(this.model);

    const beam = buildBeamCone();
    this.beamMesh = beam.mesh;
    this.beamMat = beam.mat;
    this.beamMesh.position.set(0, 0, -0.11); // apex at the lens glass
    this.rig.add(this.beamMesh);

    const glow = buildLensGlow();
    this.glow = glow.sprite;
    this.glowMat = glow.mat;
    this.rig.add(this.glow);

    this.dust = buildDust();
    scene.add(this.dust.points);

    this.applyLightState(1);
  }

  // ------------------------------------------------------------------
  // Public API
  // ------------------------------------------------------------------

  getHudState(): FlashlightHudState {
    return {
      on: this.on,
      battery: this.battery,
      batteryMax: FC.BATTERY_MAX,
      dead: this.battery <= 0,
    };
  }

  /** F key / gamepad / UI all funnel through here. Guarded against spam. */
  toggle(): boolean {
    if (this.toggleCooldown > 0) return false;
    if (!this.on && this.battery <= 0) {
      // Dead battery: dry click only.
      this.toggleCooldown = FC.TOGGLE_COOLDOWN;
      audio.flashlightOff();
      return false;
    }
    this.toggleCooldown = FC.TOGGLE_COOLDOWN;
    this.on = !this.on;
    if (this.on) {
      this.turnOnEase = 0;
      audio.flashlightOn();
    } else {
      audio.flashlightOff();
    }
    return true;
  }

  /** Swap in a fresh cell (used by the pause menu / pickups). */
  replaceBattery() {
    this.battery = FC.BATTERY_MAX;
    audio.flashlightOn();
  }

  reset() {
    this.on = true;
    this.battery = FC.BATTERY_MAX;
    this.flickerMul = 1;
    this.flickerTarget = 1;
    this.turnOnEase = 1;
    this.swayX = this.swayY = 0;
    this.lagYaw = this.lagPitch = 0;
    this.rig.position.copy(this.basePos);
    this.rig.rotation.set(0, 0, 0);
  }

  /** Called when paused / dead so nothing keeps draining or humming. */
  setSuspended(suspended: boolean) {
    this.suspended = suspended;
    this.beamMesh.visible = !suspended && this.on;
    this.dust.points.visible = !suspended && this.on;
  }

  update(dt: number, motion: FlashlightMotionInput) {
    this.clock += dt;
    if (this.toggleCooldown > 0) this.toggleCooldown = Math.max(0, this.toggleCooldown - dt);

    this.pollGamepad();
    this.updateBattery(dt);
    this.updateFlicker(dt);
    this.updateFlashlightMovement(dt, motion);
    this.updateDust(dt);

    const output = this.computeOutputLevel(dt);
    this.applyLightState(output);
  }

  dispose() {
    this.rig.removeFromParent();
    this.scene.remove(this.dust.points);
    this.dust.points.geometry.dispose();
    this.dust.mat.dispose();
    this.beamMesh.geometry.dispose();
    this.beamMat.dispose();
    this.glowMat.dispose();
    this.model.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry.dispose();
        const m = mesh.material as THREE.Material | THREE.Material[];
        if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
        else m.dispose();
      }
    });
  }

  // ------------------------------------------------------------------
  // Internals
  // ------------------------------------------------------------------

  private pollGamepad() {
    if (typeof navigator === "undefined" || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    let pressed = false;
    for (const pad of pads) {
      if (!pad) continue;
      // X / Square (2) or Y / Triangle (3) toggles the light.
      if (pad.buttons[2]?.pressed || pad.buttons[3]?.pressed) pressed = true;
    }
    if (pressed && !this.padPressed) this.toggle();
    this.padPressed = pressed;
  }

  private updateBattery(dt: number) {
    if (!this.on) return;
    this.battery = Math.max(0, this.battery - FC.BATTERY_DRAIN_PER_SEC * dt);
    if (this.battery <= 0) {
      this.on = false;
      audio.flashlightOff();
    } else if (this.battery < FC.LOW_FLICKER) {
      audio.lowBatteryBuzz(this.clock);
    }
  }

  /**
   * Brightness is stable by default. Healthy batteries get extremely rare
   * micro-variations; failing batteries flicker more with dimming moments.
   */
  private updateFlicker(dt: number) {
    if (!this.on) {
      this.flickerMul = 1;
      this.flickerTarget = 1;
      return;
    }

    const b = this.battery;
    this.flickerHold -= dt;

    if (this.clock >= this.nextFlickerAt && this.flickerHold <= 0) {
      let interval: number;
      let depth: number;
      let hold: number;

      if (b <= FC.LOW_CRITICAL) {
        interval = 0.35 + Math.random() * 1.1;
        depth = 0.15 + Math.random() * 0.35;
        hold = 0.05 + Math.random() * 0.22;
      } else if (b <= FC.LOW_FLICKER) {
        interval = 1.6 + Math.random() * 3.2;
        depth = 0.3 + Math.random() * 0.4;
        hold = 0.05 + Math.random() * 0.16;
      } else if (b <= FC.LOW_MICRO) {
        interval = 3.5 + Math.random() * 5.5;
        depth = 0.72 + Math.random() * 0.2;
        hold = 0.04 + Math.random() * 0.08;
      } else {
        // Healthy: a barely perceptible ripple every several seconds.
        interval = 6 + Math.random() * 9;
        depth = 0.93 + Math.random() * 0.05;
        hold = 0.05 + Math.random() * 0.1;
      }

      this.flickerTarget = depth;
      this.flickerHold = hold;
      this.nextFlickerAt = this.clock + interval;
    }

    if (this.flickerHold <= 0) this.flickerTarget = 1;

    const speed = this.battery <= FC.LOW_FLICKER ? 34 : 16;
    this.flickerMul += (this.flickerTarget - this.flickerMul) * (1 - Math.exp(-speed * dt));
  }

  /** Subtle, physical handheld motion — bob, sway, idle drift, aim lag. */
  private updateFlashlightMovement(dt: number, motion: FlashlightMotionInput) {
    const { moving, running, bobPhase } = motion;

    // --- 1. Bob & sway driven by the shared walk phase -----------------
    const amount = running ? 1.0 : moving ? 0.55 : 0.14;
    const targetSwayX = Math.sin(bobPhase * (running ? 1.05 : 0.95)) * 0.017 * amount;
    const targetSwayY = Math.cos(bobPhase * (running ? 2.0 : 1.85)) * 0.013 * amount;

    // --- 2. Idle breathing when standing still ------------------------
    this.idlePhase += dt * 0.9;
    const idleX = Math.sin(this.idlePhase * 0.7) * 0.0022;
    const idleY = Math.sin(this.idlePhase * 1.15 + 1.3) * 0.0028;

    const posSmooth = 1 - Math.exp(-11 * dt);
    this.swayX += (targetSwayX + idleX - this.swayX) * posSmooth;
    this.swayY += (targetSwayY + idleY - this.swayY) * posSmooth;

    this.rig.position.set(
      this.basePos.x + this.swayX,
      this.basePos.y + this.swayY,
      this.basePos.z,
    );

    // --- 3. Aim lag: rig counter-rotates against camera angular speed --
    this.camera.getWorldQuaternion(this.tmpQuat);
    this.tmpEuler.setFromQuaternion(this.tmpQuat, "YXZ");
    const yaw = this.tmpEuler.y;
    const pitch = this.tmpEuler.x;

    let dYaw = yaw - this.prevYaw;
    if (dYaw > Math.PI) dYaw -= Math.PI * 2;
    if (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const dPitch = pitch - this.prevPitch;
    this.prevYaw = yaw;
    this.prevPitch = pitch;

    const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));
    const targetLagYaw = clamp(-dYaw * 0.55, 0.075);
    const targetLagPitch = clamp(-dPitch * 0.45, 0.06);

    const rotSmooth = 1 - Math.exp(-13 * dt);
    this.lagYaw += (targetLagYaw - this.lagYaw) * rotSmooth;
    this.lagPitch += (targetLagPitch - this.lagPitch) * rotSmooth;

    this.rig.rotation.y = this.lagYaw;
    this.rig.rotation.x = this.lagPitch + this.swayY * 0.55;
    this.rig.rotation.z = -this.swayX * 3.2 - this.lagYaw * 0.35;
  }

  /** Dust drifts slowly and is only visible where the beam can catch it. */
  private updateDust(dt: number) {
    const pts = this.dust.points;
    this.camera.getWorldPosition(this.tmpVec);
    pts.position.set(this.tmpVec.x, 0, this.tmpVec.z);

    // Feed the beam origin / direction to the mote shader.
    const uniforms = this.dust.mat.uniforms;
    const origin = uniforms.uOrigin.value as THREE.Vector3;
    const dir = uniforms.uDir.value as THREE.Vector3;
    this.core.getWorldPosition(origin);
    this.aimTarget.getWorldPosition(dir);
    dir.sub(origin).normalize();

    const arr = this.dust.positions;
    for (let i = 0; i < this.dust.COUNT; i++) {
      const iy = i * 3 + 1;
      arr[iy] += dt * (0.05 + (i % 7) * 0.01);
      if (arr[iy] > 5.2) {
        arr[iy] = 0.1;
        arr[i * 3] = (Math.random() - 0.5) * 12;
        arr[i * 3 + 2] = (Math.random() - 0.5) * 12;
      }
      arr[i * 3] += Math.sin(this.clock * 0.4 + i) * dt * 0.012;
    }
    pts.geometry.attributes.position.needsUpdate = true;
  }

  /** Combines battery level, flicker and power-on easing into a 0..1 level. */
  private computeOutputLevel(dt: number) {
    if (!this.on) return 0;

    const b = this.battery;
    let level = 1;
    if (b <= FC.LOW_CRITICAL) level = 0.45;
    else if (b <= FC.LOW_FLICKER) level = 0.68;
    else if (b <= FC.LOW_MICRO) level = 0.82;
    else if (b <= FC.LOW_DIM) level = 0.9;

    this.turnOnEase = Math.min(1, this.turnOnEase + dt * 9);
    // Filament-style quick ramp on power-up.
    const ease = 1 - Math.pow(1 - this.turnOnEase, 3);

    return level * this.flickerMul * ease;
  }

  private applyLightState(level: number) {
    const active = level > 0.001;

    this.core.intensity = FC.CORE_INTENSITY * level;
    this.spill.intensity = FC.SPILL_INTENSITY * level;
    this.bounce.intensity = FC.BOUNCE_INTENSITY * level;
    this.core.visible = active;
    this.spill.visible = active;
    this.bounce.visible = active;

    this.lensMat.emissiveIntensity = 1.9 * level;

    this.beamMesh.visible = active && !this.suspended;
    (this.beamMat.uniforms.uOpacity as THREE.IUniform).value = 0.052 * level;
    (this.beamMat.uniforms.uTime as THREE.IUniform).value = this.clock;

    this.glowMat.opacity = 0.5 * level;
    (this.dust.mat.uniforms.uOpacity as THREE.IUniform).value = 0.55 * level;
    this.dust.points.visible = !this.suspended && active;
  }
}
