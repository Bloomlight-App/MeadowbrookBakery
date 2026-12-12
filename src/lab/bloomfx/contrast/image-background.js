import { Color } from "./color.js";

export const WORST_SHARE = 0.05;
export const PIXEL_BUDGET = 4096;
export const UNSHADED = 50;

const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];

const LINEAR = Array.from({ length: 256 }, (_, channel) => {
  const srgb = channel / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
});

const luminanceOf = ([red, green, blue]) =>
  0.2126 * LINEAR[red] + 0.7152 * LINEAR[green] + 0.0722 * LINEAR[blue];

// Rounded back to whole channels, as the browser paints them, so a measured
// pixel and the colour it is reported as are the same colour.
const blend = (below, above, alpha) =>
  below.map((channel, index) => Math.round(channel * (1 - alpha) + above[index] * alpha));

const contrast = (first, second) =>
  (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);

// The shade runs on the same 0–100 track as lightness: 0 lays black over the
// image at full strength, 50 leaves it alone, and 100 lays white over it. The
// strength is rounded to a whole percent, so what is measured is exactly what
// the copied CSS paints.
export const shadeLayer = (shade) => {
  const alpha = Math.round(Math.min(Math.abs(shade - UNSHADED) / UNSHADED, 1) * 100) / 100;
  return { rgb: shade < UNSHADED ? BLACK : WHITE, alpha };
};

export const overlayCss = (shade) => {
  const { rgb, alpha } = shadeLayer(shade);
  if (alpha === 0) return null;

  const layer = `rgb(${rgb.join(" ")} / ${Math.round(alpha * 100)}%)`;
  return `linear-gradient(${layer}, ${layer})`;
};

export class ImageBackground {
  #luminances = new Map();
  #pixels;

  // Takes RGBA pixels, as a canvas returns them. See-through pixels sit on
  // white, the colour of a page with no background of its own.
  constructor(rgba) {
    if (!rgba?.length || rgba.length % 4 !== 0) {
      throw new TypeError("ImageBackground requires RGBA pixels");
    }

    this.#pixels = [];
    for (let index = 0; index < rgba.length; index += 4) {
      const alpha = rgba[index + 3] / 255;
      this.#pixels.push(blend(WHITE, [rgba[index], rgba[index + 1], rgba[index + 2]], alpha));
    }
  }

  get size() {
    return this.#pixels.length;
  }

  average(shade = UNSHADED) {
    const total = this.#shaded(shade).reduce(
      (sum, pixel) => sum.map((channel, index) => channel + pixel[index]),
      [0, 0, 0],
    );
    return this.#color(total.map((channel) => Math.round(channel / this.size)));
  }

  // The background a reader has to fight: the pixel that falls the
  // `WORST_SHARE` of the way up from the lowest contrast, so a few stray dark
  // or light specks don't decide the verdict on their own.
  //
  // `ratio` gives the contrast with that pixel without finding it. The
  // lowest contrasts belong to the luminances nearest the text's, so it walks
  // out from there through the shade's sorted luminances. It is quick enough
  // to sweep a slider with.
  ratio(text, shade = UNSHADED) {
    const textLuminance = Color.from(text).relativeLuminance;
    const luminances = this.#sortedLuminances(shade);
    let above = luminances.findIndex((luminance) => luminance >= textLuminance);
    if (above === -1) above = luminances.length;
    let below = above - 1;
    let ratio;

    for (let taken = 0; taken <= Math.floor(luminances.length * WORST_SHARE); taken += 1) {
      const darker = below >= 0 ? contrast(textLuminance, luminances[below]) : Infinity;
      const lighter = above < luminances.length ? contrast(textLuminance, luminances[above]) : Infinity;
      if (darker <= lighter) {
        ratio = darker;
        below -= 1;
      } else {
        ratio = lighter;
        above += 1;
      }
    }

    return ratio;
  }

  worst(text, shade = UNSHADED) {
    const textLuminance = Color.from(text).relativeLuminance;
    const readings = this.#shaded(shade).map((pixel) => ({
      pixel,
      ratio: contrast(textLuminance, luminanceOf(pixel)),
    }));
    readings.sort((first, second) => first.ratio - second.ratio);
    return this.#color(readings[Math.floor(readings.length * WORST_SHARE)].pixel);
  }

  #sortedLuminances(shade) {
    const { rgb, alpha } = shadeLayer(shade);
    const key = `${rgb[0]}:${alpha}`;
    if (!this.#luminances.has(key)) {
      this.#luminances.set(key, Float64Array.from(this.#shaded(shade), luminanceOf).sort());
    }
    return this.#luminances.get(key);
  }

  #shaded(shade) {
    const { rgb, alpha } = shadeLayer(shade);
    return alpha === 0 ? this.#pixels : this.#pixels.map((pixel) => blend(pixel, rgb, alpha));
  }

  #color(rgb) {
    return new Color(`#${rgb.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`);
  }
}

// Reads an uploaded image in the browser, scaled down to `PIXEL_BUDGET`
// pixels. The file never leaves the page: the preview paints it from an object
// URL, which `release` frees.
export const BROWSER_IMAGES = Object.freeze({
  async read(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, Math.sqrt(PIXEL_BUDGET / (bitmap.width * bitmap.height)));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const context = new OffscreenCanvas(width, height).getContext("2d");
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    return {
      pixels: context.getImageData(0, 0, width, height).data,
      url: URL.createObjectURL(file),
      name: file.name,
    };
  },

  release(url) {
    URL.revokeObjectURL(url);
  },
});
