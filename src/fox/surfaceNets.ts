import type { Field } from "./sdf";

export interface Bounds {
  min: [number, number, number];
  max: [number, number, number];
}

export interface SurfaceMesh {
  /** xyz per vertex. */
  positions: number[];
  /** Three vertex indices per triangle, wound so normals face outwards. */
  indices: number[];
}

// The 12 edges of a cube, as pairs of corner numbers. Corner n sits at
// (n & 1, (n >> 1) & 1, (n >> 2) & 1).
const EDGES: [number, number][] = [
  [0, 1], [2, 3], [4, 5], [6, 7],
  [0, 2], [1, 3], [4, 6], [5, 7],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

/**
 * Turn a signed distance field into one connected mesh ("naive surface
 * nets"): sample the field on a grid, put a vertex in every cell the surface
 * passes through, and join neighbouring vertices into quads. The result has
 * shared vertices and even, low-poly topology. `bounds` must enclose the
 * whole surface with a cell or two to spare.
 */
export function surfaceNets(
  field: Field,
  bounds: Bounds,
  cell: number,
): SurfaceMesh {
  const [x0, y0, z0] = bounds.min;
  const nx = Math.ceil((bounds.max[0] - x0) / cell) + 1;
  const ny = Math.ceil((bounds.max[1] - y0) / cell) + 1;
  const nz = Math.ceil((bounds.max[2] - z0) / cell) + 1;
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);

  const values = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        values[at(i, j, k)] = field(x0 + i * cell, y0 + j * cell, z0 + k * cell);
      }
    }
  }

  // One vertex per cell the surface crosses, at the average of where it cuts
  // the cell's edges. Cells are indexed by their lowest corner.
  const cells = new Int32Array(nx * ny * nz).fill(-1);
  const positions: number[] = [];
  const corner = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let mask = 0;
        for (let n = 0; n < 8; n++) {
          const v = values[at(i + (n & 1), j + ((n >> 1) & 1), k + ((n >> 2) & 1))]!;
          corner[n] = v;
          if (v < 0) mask |= 1 << n;
        }
        if (mask === 0 || mask === 255) continue;

        let sx = 0;
        let sy = 0;
        let sz = 0;
        let count = 0;
        for (const [a, b] of EDGES) {
          const va = corner[a]!;
          const vb = corner[b]!;
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          sx += (a & 1) + ((b & 1) - (a & 1)) * t;
          sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
          count++;
        }
        cells[at(i, j, k)] = positions.length / 3;
        positions.push(
          x0 + (i + sx / count) * cell,
          y0 + (j + sy / count) * cell,
          z0 + (k + sz / count) * cell,
        );
      }
    }
  }

  // Every grid edge the surface crosses is shared by four cells; their
  // vertices make a quad. a-b-c-d runs anticlockwise seen from the positive
  // end of the edge, so it faces that way when the low end is inside.
  const indices: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, lowInside: boolean) => {
    if (lowInside) indices.push(a, b, c, a, c, d);
    else indices.push(a, c, b, a, d, c);
  };
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const inside = values[at(i, j, k)]! < 0;
        if (i < nx - 1 && j > 0 && k > 0 && inside !== values[at(i + 1, j, k)]! < 0) {
          quad(
            cells[at(i, j - 1, k - 1)]!,
            cells[at(i, j, k - 1)]!,
            cells[at(i, j, k)]!,
            cells[at(i, j - 1, k)]!,
            inside,
          );
        }
        if (j < ny - 1 && i > 0 && k > 0 && inside !== values[at(i, j + 1, k)]! < 0) {
          quad(
            cells[at(i - 1, j, k - 1)]!,
            cells[at(i - 1, j, k)]!,
            cells[at(i, j, k)]!,
            cells[at(i, j, k - 1)]!,
            inside,
          );
        }
        if (k < nz - 1 && i > 0 && j > 0 && inside !== values[at(i, j, k + 1)]! < 0) {
          quad(
            cells[at(i - 1, j - 1, k)]!,
            cells[at(i, j - 1, k)]!,
            cells[at(i, j, k)]!,
            cells[at(i - 1, j, k)]!,
            inside,
          );
        }
      }
    }
  }

  return { positions, indices };
}
