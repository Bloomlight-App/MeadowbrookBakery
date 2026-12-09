import { Color as ParsedColor } from "../color-converter/index.js";

const HEX_PATTERN = /^#(?:[\da-f]{3}|[\da-f]{6})$/i;

const clamp = (value, minimum, maximum) =>
  Math.min(Math.max(value, minimum), maximum);

const channelToHex = (channel) =>
  Math.round(channel).toString(16).padStart(2, "0");

const toLinear = (channel) => {
  const srgb = channel / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
};

const fromLinear = (linear) => {
  const value = clamp(linear, 0, 1);
  return (
    (value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055) *
    255
  );
};

export class Color {
  #rgb;

  constructor(value) {
    if (!Color.isValid(value)) {
      throw new TypeError(`Invalid hex color: ${value}`);
    }

    const shorthand = value.trim().toLowerCase().slice(1);
    const hex =
      shorthand.length === 3
        ? shorthand
            .split("")
            .map((character) => character.repeat(2))
            .join("")
        : shorthand;

    this.#rgb = [0, 2, 4].map((index) =>
      Number.parseInt(hex.slice(index, index + 2), 16),
    );
  }

  static isValid(value) {
    return typeof value === "string" && HEX_PATTERN.test(value.trim());
  }

  static parse(text) {
    const parsed = ParsedColor.parse(text);
    return parsed ? new Color(parsed.hex.slice(0, 7)) : null;
  }

  static from(value) {
    if (value instanceof Color) return value;
    return Color.parse(value) ?? new Color(value);
  }

  static fromHsl([hue, saturation, lightness]) {
    if (![hue, saturation, lightness].every(Number.isFinite)) {
      throw new TypeError("HSL channels must be finite numbers");
    }

    const h = ((hue % 360) + 360) % 360;
    const s = clamp(saturation, 0, 100) / 100;
    const l = clamp(lightness, 0, 100) / 100;
    const chroma = (1 - Math.abs(2 * l - 1)) * s;
    const second = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
    const match = l - chroma / 2;
    const sector = Math.floor(h / 60);
    const channels = [
      [chroma, second, 0],
      [second, chroma, 0],
      [0, chroma, second],
      [0, second, chroma],
      [second, 0, chroma],
      [chroma, 0, second],
    ][sector];

    return new Color(
      `#${channels
        .map((channel) => channelToHex((channel + match) * 255))
        .join("")}`,
    );
  }

  static fromLinear(channels) {
    return new Color(`#${channels.map(fromLinear).map(channelToHex).join("")}`);
  }

  get hex() {
    return `#${this.#rgb.map(channelToHex).join("")}`;
  }

  get rgb() {
    return [...this.#rgb];
  }

  get hsl() {
    const [red, green, blue] = this.#rgb.map((channel) => channel / 255);
    const maximum = Math.max(red, green, blue);
    const minimum = Math.min(red, green, blue);
    const span = maximum - minimum;
    const lightness = (maximum + minimum) / 2;

    if (span === 0) return [0, 0, lightness * 100];

    const saturation = span / (1 - Math.abs(2 * lightness - 1));
    const hue =
      maximum === red
        ? ((green - blue) / span) % 6
        : maximum === green
          ? (blue - red) / span + 2
          : (red - green) / span + 4;

    return [
      (((hue * 60) % 360) + 360) % 360,
      saturation * 100,
      lightness * 100,
    ];
  }

  toFormat(format) {
    return ParsedColor.parse(this.hex)[format];
  }

  get linearRgb() {
    return this.#rgb.map(toLinear);
  }

  get relativeLuminance() {
    const [red, green, blue] = this.linearRgb;

    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  }

  withLightness(lightness) {
    const [hue, saturation] = this.hsl;
    return Color.fromHsl([hue, saturation, lightness]);
  }
}
