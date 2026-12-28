const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const opacity = [0, 33, 53, 74, 97, 119];
const cycle = 1024;
const cosine = Float32Array.from({ length: cycle }, (_, i) => Math.cos(i * 2 * Math.PI / cycle));
const swirls = [
  { color: [35, 58, 103], center: [.12, .52], radius: .69, curl: 11, phase: 1.1, speed: .016 },
  { color: [76, 45, 101], center: [.76, .21], radius: .62, curl: -12, phase: 2.8, speed: -.012 },
  { color: [34, 78, 62], center: [.77, .81], radius: .64, curl: 12, phase: 3.7, speed: .009 },
];

export function makeVoid(context, width, height) {
  const size = width * height;
  const image = context.createImageData(width, height);
  const { data } = image;
  const threshold = new Float32Array(size);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      threshold[i] = (bayer[(y & 3) * 4 + (x & 3)] + .5) / 16;
      data[i * 4 + 3] = 255;
    }
  }

  const layers = swirls.map(({ color, center: [cx, cy], radius, curl, phase, speed }) => {
    const strength = new Float32Array(size);
    const core = new Float32Array(size);
    const angle = new Uint16Array(size);
    const limit = radius * radius;
    for (let y = 0, i = 0; y < height; y++) {
      const v = (y + .5) / height - cy;
      const dy = v * .86;
      const warp = .65 * Math.sin(v * 9 + phase);
      for (let x = 0; x < width; x++, i++) {
        const dx = (x + .5) / width - cx + v * .15;
        const distance = dx * dx + dy * dy;
        if (distance >= limit) continue;
        strength[i] = (1 - distance / limit) ** 2 * (opacity.length - 1);
        core[i] = Math.min(1, distance / .012);
        const radians = Math.atan2(dy, dx) * 2 + Math.sqrt(distance) * curl + warp + phase;
        angle[i] = Math.round(radians * cycle / (2 * Math.PI)) & (cycle - 1);
      }
    }
    return { color, speed, strength, core, angle, phase: 0 };
  });

  let previous;
  return (seconds) => {
    if (seconds === previous) {
      context.putImageData(image, 0, 0);
      return;
    }
    previous = seconds;
    // Change the phase at each address; never translate or resample the dither.
    for (const layer of layers) layer.phase = Math.round(seconds * layer.speed * cycle);
    for (let i = 0, pixel = 0; i < size; i++, pixel += 4) {
      let red = 9, green = 15, blue = 18;
      for (let j = 0; j < layers.length; j++) {
        const layer = layers[j];
        if (!layer.strength[i]) continue;
        const wave = cosine[(layer.angle[i] + layer.phase) & (cycle - 1)];
        const ribbon = .38 + (.12 + .5 * wave) * layer.core[i];
        const level = Math.floor(ribbon * ribbon * layer.strength[i] + threshold[i]);
        if (!level) continue;
        const mix = opacity[level] / 255;
        red += (layer.color[0] - red) * mix;
        green += (layer.color[1] - green) * mix;
        blue += (layer.color[2] - blue) * mix;
      }
      data[pixel] = red;
      data[pixel + 1] = green;
      data[pixel + 2] = blue;
    }
    context.putImageData(image, 0, 0);
  };
}

export function makeLamp(width, height, offsetX, offsetY) {
  const source = document.createElement('canvas');
  source.width = width;
  source.height = height;
  const context = source.getContext('2d');
  const image = context.createImageData(width, height);
  const { data } = image;
  const palette = [0x121f1e, 0x1d2f2a, 0x314435, 0x48573e, 0x646c4b];
  const center = width / 2;

  for (let y = 28; y <= 207; y++) {
    const haloY = ((y - 65) / 37) ** 2;
    const groundY = ((y - 172) / 35) ** 2;
    const depth = (y - 65) / 93;
    const beamWidth = 10 + depth * 50.5;
    const beamStrength = depth >= 0 && depth < 1 ? (.82 - depth * .3) * Math.min(1, (1 - depth) * 5) : 0;
    for (let x = center - 85; x <= center + 85; x++) {
      const dx = Math.abs(x - center);
      const halo = .57 * Math.max(0, 1 - haloY - (dx / 54) ** 2);
      const cone = beamStrength ? beamStrength * Math.max(0, 1 - (dx / beamWidth) ** 2) : 0;
      const ground = .5 * Math.max(0, 1 - groundY - (dx / 85.5) ** 2);
      const cell = ((y + offsetY) & 3) * 4 + ((x + offsetX) & 3);
      const level = Math.floor(Math.min(1, halo + cone + ground) * palette.length + (bayer[cell] + .5) / 16);
      if (!level) continue;
      const rgb = palette[level - 1];
      const pixel = (y * width + x) * 4;
      data[pixel] = rgb >> 16;
      data[pixel + 1] = (rgb >> 8) & 255;
      data[pixel + 2] = rgb & 255;
      data[pixel + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return source;
}
