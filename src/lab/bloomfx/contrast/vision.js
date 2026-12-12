import { Color } from "./color.js";

export const VISIONS = Object.freeze([
  "typical",
  "protanopia",
  "deuteranopia",
  "tritanopia",
  "achromatopsia",
]);

// Machado, Oliveira and Fernandes (2009), severity 1.0, applied to linear RGB.
// https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html
const MATRICES = Object.freeze({
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
});

export const simulate = (value, vision = "typical") => {
  if (!VISIONS.includes(vision)) {
    throw new RangeError(`Unknown vision: ${vision}`);
  }

  const color = Color.from(value);
  if (vision === "typical") return color;
  if (vision === "achromatopsia") {
    return Color.fromLinear(Array(3).fill(color.relativeLuminance));
  }

  const linear = color.linearRgb;
  return Color.fromLinear(
    MATRICES[vision].map((row) =>
      row.reduce((sum, weight, index) => sum + weight * linear[index], 0),
    ),
  );
};

const LUMINANCE = [0.2126, 0.7152, 0.0722];

// The same simulation as an SVG `feColorMatrix`, for an image: filters work
// in linear RGB by default, as the matrices do.
export const colorMatrix = (vision) => {
  if (!VISIONS.includes(vision)) {
    throw new RangeError(`Unknown vision: ${vision}`);
  }
  if (vision === "typical") return null;

  const rows = vision === "achromatopsia" ? [LUMINANCE, LUMINANCE, LUMINANCE] : MATRICES[vision];
  return [...rows.map((row) => [...row, 0, 0]), [0, 0, 0, 1, 0]].flat().join(" ");
};
