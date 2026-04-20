import * as THREE from 'three';
import { contours } from 'd3-contour';

function smoothRing(ring: [number, number][], iterations = 2): [number, number][] {
  if (ring.length < 4) return ring;
  let result = [...ring];
  for (let iter = 0; iter < iterations; iter++) {
    const newRing: [number, number][] = [];
    const len = result.length;
    for (let i = 0; i < len; i++) {
      const p1 = result[(i - 1 + len) % len];
      const p2 = result[i];
      const p3 = result[(i + 1) % len];
      newRing.push([
        (p1[0] + p2[0] * 2 + p3[0]) / 4,
        (p1[1] + p2[1] * 2 + p3[1]) / 4
      ]);
    }
    result = newRing;
  }
  return result;
}

export function createExtrusionGeometryFromImage(
  image: HTMLImageElement,
  threshold: number,
  depth: number,
  bevelEnabled: boolean,
  bevelThickness: number,
  bevelSize: number,
): THREE.ExtrudeGeometry | null {
  const canvas = document.createElement('canvas');
  // Scale image to a reasonable size to keep performance snappy while maintaining detail
  const maxDim = 512;
  let w = image.width;
  let h = image.height;
  if (w > h && w > maxDim) {
    h = h * (maxDim / w);
    w = maxDim;
  } else if (h > maxDim) {
    w = w * (maxDim / h);
    h = maxDim;
  }
  
  w = Math.floor(w);
  h = Math.floor(h);

  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(image, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const values = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) {
    values[i] = data[i * 4 + 3]; 
  }

  const contourPolygons = contours().size([w, h]).thresholds([threshold * 255])(values);

  if (contourPolygons.length === 0) return null;

  const shapes: THREE.Shape[] = [];

  contourPolygons.forEach((multiPolygon) => {
    multiPolygon.coordinates.forEach((polygon) => {
      if (polygon.length === 0) return;

      const exterior = smoothRing(polygon[0], 3);
      const shape = new THREE.Shape();

      const mapPoint = (x: number, y: number) => {
        return {
          x: (x / w) - 0.5,
          y: -(y / h) + 0.5
        };
      };

      exterior.forEach(([x, y], i) => {
        const p = mapPoint(x, y);
        if (i === 0) shape.moveTo(p.x, p.y);
        else shape.lineTo(p.x, p.y);
      });

      if (polygon.length > 1) {
        for (let j = 1; j < polygon.length; j++) {
          const holeRing = smoothRing(polygon[j], 3);
          const holePath = new THREE.Path();
          holeRing.forEach(([x, y], i) => {
            const p = mapPoint(x, y);
            if (i === 0) holePath.moveTo(p.x, p.y);
            else holePath.lineTo(p.x, p.y);
          });
          shape.holes.push(holePath);
        }
      }

      shapes.push(shape);
    });
  });

  if (shapes.length === 0) return null;

  const extrudeSettings = {
    depth: depth,
    bevelEnabled: bevelEnabled,
    bevelSegments: 4,
    steps: 2,
    bevelSize: bevelSize,
    bevelThickness: bevelThickness
  };

  const geometry = new THREE.ExtrudeGeometry(shapes, extrudeSettings);
  geometry.computeVertexNormals();
  geometry.center(); 

  // Clean UV Mapping for the texture
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const width = box.max.x - box.min.x;
  const height = box.max.y - box.min.y;

  const posAttribute = geometry.attributes.position;
  const uvAttribute = geometry.attributes.uv;
  const normalAttribute = geometry.attributes.normal;

  for (let i = 0; i < posAttribute.count; i++) {
    const x = posAttribute.getX(i);
    const y = posAttribute.getY(i);
    const nz = normalAttribute.getZ(i);
    
    // Proper UV wrapping for the mapped PNG
    let u = (x - box.min.x) / width;
    const v = (y - box.min.y) / height;

    // Flip the horizontal UV mapping on the back face so text isn't mirrored!
    if (nz < -0.1) {
      u = 1.0 - u;
    }

    uvAttribute.setXY(i, u, v);
  }

  return geometry;
}
