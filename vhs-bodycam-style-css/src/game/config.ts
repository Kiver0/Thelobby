export const CONFIG = {
  TILE_SIZE: 4,
  WALL_HEIGHT: 7.5,
  PLAYER_HEIGHT: 2.6,
  SPEED_WALK: 3.5,
  SPEED_RUN: 5.5,
  RENDER_DIST: 16,
  BB_HEIGHT: 0.65,
  BB_DEPTH_OFFSET: 0.28,
  COLLISION_RADIUS: 1.22,
  PLAYER_ACCELERATION: 40.0,
  PLAYER_DAMPING: 8.0,
  SHADOW_MAP_SIZE: 512,
  DEATH_DURATION: 1.5,
  LOADING_DURATION: 4200,
} as const;

/** All flashlight tuning lives here so the beam is easy to balance. */
export const FLASHLIGHT_CONFIG = {
  /** Warm-neutral modern LED tone (not pure blue-white). */
  COLOR: 0xffe9c4,

  /** Narrow, bright inner beam (candela — renderer uses physical light units). */
  CORE_INTENSITY: 24,
  CORE_ANGLE: Math.PI / 12,
  CORE_PENUMBRA: 0.42,
  CORE_DISTANCE: 34,
  CORE_DECAY: 1.55,

  /** Wide, soft spill so the beam edge fades instead of cutting off. */
  SPILL_INTENSITY: 5.5,
  SPILL_ANGLE: Math.PI / 4.6,
  SPILL_PENUMBRA: 0.95,
  SPILL_DISTANCE: 16,
  SPILL_DECAY: 1.9,

  /** Tiny bounce light right in front of the lens (keeps hands/props readable). */
  BOUNCE_INTENSITY: 1.1,
  BOUNCE_DISTANCE: 5.5,

  /** Battery: ~7 minutes of continuous use. */
  BATTERY_MAX: 100,
  BATTERY_DRAIN_PER_SEC: 0.24,

  /** Toggle guard so mashing F cannot spam the sound/animation. */
  TOGGLE_COOLDOWN: 0.28,

  /** Low battery thresholds (percent). */
  LOW_DIM: 25,
  LOW_MICRO: 15,
  LOW_FLICKER: 10,
  LOW_CRITICAL: 5,
} as const;
