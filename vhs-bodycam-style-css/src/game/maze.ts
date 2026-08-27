/**
 * Deterministic Backrooms maze.
 * Odd grid coordinates = corridors, even = wall separators.
 * Generated once and cached; the layout never changes while the player moves.
 */
const MAZE = {
  SIZE: 123,
  SEED: 73421,
  ROOM_CHANCE: 0.055,
  ROOM_RADIUS: 2,
  generated: false,
  grid: null as boolean[][] | null,
};

/** Cells that are forced solid so the spawn always faces a readable wall. */
const FORCED_WALL_CELLS: Array<[number, number]> = [
  [-1, -3],
  [0, -3],
  [1, -3],
  [2, -3],
];

function mazeRandom(seed: number) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453123;
  return x - Math.floor(x);
}

function mazeIndex(gx: number, gz: number) {
  const half = Math.floor(MAZE.SIZE / 2);
  return { x: gx + half, z: gz + half };
}

function mazeInside(gx: number, gz: number) {
  const p = mazeIndex(gx, gz);
  return p.x >= 0 && p.x < MAZE.SIZE && p.z >= 0 && p.z < MAZE.SIZE;
}

export function generateMaze() {
  if (MAZE.generated) return;

  const grid: boolean[][] = [];
  for (let z = 0; z < MAZE.SIZE; z++) {
    grid[z] = [];
    for (let x = 0; x < MAZE.SIZE; x++) grid[z][x] = true;
  }
  MAZE.grid = grid;

  const half = Math.floor(MAZE.SIZE / 2);
  const visited = new Set<string>();
  const stack: Array<{ x: number; z: number }> = [];
  const key = (x: number, z: number) => `${x},${z}`;

  visited.add(key(half, half));
  grid[half][half] = false;
  stack.push({ x: half, z: half });

  const directions = [
    { x: 2, z: 0 },
    { x: -2, z: 0 },
    { x: 0, z: 2 },
    { x: 0, z: -2 },
  ];

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const shuffled = directions
      .map((dir, index) => ({
        dir,
        sort: mazeRandom(MAZE.SEED + current.x * 9176 + current.z * 7127 + index * 31337),
      }))
      .sort((a, b) => a.sort - b.sort)
      .map((item) => item.dir);

    let foundUnvisited = false;
    for (const dir of shuffled) {
      const nx = current.x + dir.x;
      const nz = current.z + dir.z;
      if (nx <= 0 || nz <= 0 || nx >= MAZE.SIZE - 1 || nz >= MAZE.SIZE - 1) continue;
      if (visited.has(key(nx, nz))) continue;

      visited.add(key(nx, nz));
      grid[current.z + dir.z / 2][current.x + dir.x / 2] = false;
      grid[nz][nx] = false;
      stack.push({ x: nx, z: nz });
      foundUnvisited = true;
      break;
    }
    if (!foundUnvisited) stack.pop();
  }

  // Occasional open rooms so the maze feels less mathematically perfect.
  for (let z = 3; z < MAZE.SIZE - 3; z += 2) {
    for (let x = 3; x < MAZE.SIZE - 3; x += 2) {
      if (mazeRandom(MAZE.SEED + x * 3817 + z * 1291) > MAZE.ROOM_CHANCE) continue;
      const radius = MAZE.ROOM_RADIUS;
      for (let rz = -radius; rz <= radius; rz++) {
        for (let rx = -radius; rx <= radius; rx++) {
          const px = x + rx;
          const pz = z + rz;
          if (px > 1 && pz > 1 && px < MAZE.SIZE - 2 && pz < MAZE.SIZE - 2) {
            grid[pz][px] = false;
          }
        }
      }
    }
  }

  // Guarantee an open spawn pocket.
  for (let z = -2; z <= 2; z++) {
    for (let x = -2; x <= 2; x++) {
      const p = mazeIndex(x, z);
      if (p.x > 1 && p.z > 1 && p.x < MAZE.SIZE - 2 && p.z < MAZE.SIZE - 2) {
        grid[p.z][p.x] = false;
      }
    }
  }

  // Guarantee the "message wall" directly in front of the spawn point.
  for (const [gx, gz] of FORCED_WALL_CELLS) {
    const p = mazeIndex(gx, gz);
    grid[p.z][p.x] = true;
  }

  MAZE.generated = true;
}

export function isWallGrid(gx: number, gz: number) {
  generateMaze();
  if (!mazeInside(gx, gz)) return true;
  const p = mazeIndex(gx, gz);
  return MAZE.grid![p.z][p.x];
}
