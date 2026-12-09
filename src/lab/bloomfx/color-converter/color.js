const HEX_PATTERN = /^(?:#|0x)?([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/;
const FUNCTION_PATTERN = /^(rgba?|hsla?|oklch)\((.*)\)$/;
const NUMBER_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:%|deg)?$/;
const HEX_PAIR_PATTERN = /^(?:0x)?[\da-f]{1,2}$/;
const SEPARATORS = /[\s,;/]+/;
const OKLCH_CHROMA_PERCENT = 0.4;

const clamp = (value, minimum, maximum) =>
  Math.min(Math.max(value, minimum), maximum);

const round = (value, places = 0) => Number(value.toFixed(places));

const isPercent = (token) => token.endsWith("%");

const numberOf = (token) => Number.parseFloat(token);

const tokensOf = (value) => value.split(SEPARATORS).filter(Boolean);

const channelOf = (token, scale = 1) =>
  isPercent(token) ? numberOf(token) * 2.55 : numberOf(token) * scale;

const alphaOf = (token, scale = 1) => {
  if (token === undefined) return 1;
  return isPercent(token) ? numberOf(token) / 100 : numberOf(token) / scale;
};

const toLinear = (channel) => {
  const srgb = channel / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
};

const fromLinear = (linear) =>
  255 *
  (linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055);

const formatAlpha = (alpha) => (alpha < 1 ? ` / ${round(alpha, 3)}` : "");

const parseHex = (value) => {
  const match = value.match(HEX_PATTERN);
  if (!match) return null;

  const digits =
    match[1].length <= 4
      ? match[1]
          .split("")
          .map((digit) => digit.repeat(2))
          .join("")
      : match[1];
  const [red, green, blue, alpha = 255] = digits
    .match(/../g)
    .map((pair) => Number.parseInt(pair, 16));

  return new Color([red, green, blue], alpha / 255);
};

const parseFunction = (value) => {
  const match = value.match(FUNCTION_PATTERN);
  if (!match) return null;

  const tokens = tokensOf(match[2]);
  if (![3, 4].includes(tokens.length)) return null;
  if (!tokens.every((token) => NUMBER_PATTERN.test(token))) return null;

  const [first, second, third, alpha] = tokens;
  const name = match[1];

  if (name.startsWith("rgb")) {
    return new Color(
      [first, second, third].map((token) => channelOf(token)),
      alphaOf(alpha),
    );
  }

  if (name.startsWith("hsl")) {
    return Color.fromHsl([first, second, third].map(numberOf), alphaOf(alpha));
  }

  return Color.fromOklch(
    [
      isPercent(first) ? numberOf(first) / 100 : numberOf(first),
      isPercent(second)
        ? (numberOf(second) / 100) * OKLCH_CHROMA_PERCENT
        : numberOf(second),
      numberOf(third),
    ],
    alphaOf(alpha),
  );
};

const parseHexPairs = (tokens) => {
  if (!tokens.every((token) => HEX_PAIR_PATTERN.test(token))) return null;
  if (!tokens.some((token) => /[a-f]/.test(token.replace(/^0x/, "")))) {
    return null;
  }

  const [red, green, blue, alpha = 255] = tokens.map((token) =>
    Number.parseInt(token.replace(/^0x/, ""), 16),
  );

  return new Color([red, green, blue], alpha / 255);
};

const parseNumbers = (tokens) => {
  if (!tokens.every((token) => NUMBER_PATTERN.test(token))) return null;

  const channels = tokens.slice(0, 3);
  const fractions =
    channels.every((token) => !isPercent(token) && numberOf(token) <= 1) &&
    channels.some((token) => token.includes("."));
  const scale = fractions ? 255 : 1;
  const alpha = tokens[3];
  const alphaScale =
    alpha && !isPercent(alpha) && numberOf(alpha) > 1 ? 255 : 1;

  return new Color(
    channels.map((token) => channelOf(token, scale)),
    alphaOf(alpha, alphaScale),
  );
};

const parseTokens = (value) => {
  const tokens = tokensOf(value);
  if (![3, 4].includes(tokens.length)) return null;

  return parseHexPairs(tokens) ?? parseNumbers(tokens);
};

export class Color {
  #alpha;
  #rgb;

  constructor(rgb, alpha = 1) {
    if (![...rgb, alpha].every(Number.isFinite)) {
      throw new TypeError("Color channels must be finite numbers");
    }

    this.#rgb = rgb.map((channel) => clamp(channel, 0, 255));
    this.#alpha = clamp(alpha, 0, 1);
  }

  static parse(text) {
    const value = String(text ?? "")
      .trim()
      .toLowerCase()
      .replace(/;$/, "");
    if (!value) return null;

    return parseHex(value) ?? parseFunction(value) ?? parseTokens(value);
  }

  static fromHsl([hue, saturation, lightness], alpha = 1) {
    const h = ((hue % 360) + 360) % 360;
    const s = clamp(saturation, 0, 100) / 100;
    const l = clamp(lightness, 0, 100) / 100;
    const chroma = (1 - Math.abs(2 * l - 1)) * s;
    const second = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
    const match = l - chroma / 2;
    const channels = [
      [chroma, second, 0],
      [second, chroma, 0],
      [0, chroma, second],
      [0, second, chroma],
      [second, 0, chroma],
      [chroma, 0, second],
    ][Math.floor(h / 60)];

    return new Color(
      channels.map((channel) => (channel + match) * 255),
      alpha,
    );
  }

  static fromOklch([lightness, chroma, hue], alpha = 1) {
    const radians = (hue * Math.PI) / 180;
    const a = chroma * Math.cos(radians);
    const b = chroma * Math.sin(radians);
    const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;

    return new Color(
      [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
      ].map(fromLinear),
      alpha,
    );
  }

  get hex() {
    const channels =
      this.#alpha < 1 ? [...this.#rgb, this.#alpha * 255] : this.#rgb;
    return `#${channels
      .map((channel) => Math.round(channel).toString(16).padStart(2, "0"))
      .join("")}`;
  }

  get rgb() {
    const [red, green, blue] = this.#rgb.map((channel) => Math.round(channel));
    return `rgb(${red} ${green} ${blue}${formatAlpha(this.#alpha)})`;
  }

  get hsl() {
    const [red, green, blue] = this.#rgb.map((channel) => channel / 255);
    const maximum = Math.max(red, green, blue);
    const minimum = Math.min(red, green, blue);
    const span = maximum - minimum;
    const lightness = (maximum + minimum) / 2;
    const saturation =
      span === 0 ? 0 : span / (1 - Math.abs(2 * lightness - 1));
    const hue =
      span === 0
        ? 0
        : maximum === red
          ? ((green - blue) / span) % 6
          : maximum === green
            ? (blue - red) / span + 2
            : (red - green) / span + 4;
    const degrees = Math.round((((hue * 60) % 360) + 360) % 360) % 360;

    return `hsl(${degrees} ${Math.round(saturation * 100)}% ${Math.round(
      lightness * 100,
    )}%${formatAlpha(this.#alpha)})`;
  }

  get oklch() {
    const [red, green, blue] = this.#rgb.map(toLinear);
    const l = Math.cbrt(
      0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue,
    );
    const m = Math.cbrt(
      0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue,
    );
    const s = Math.cbrt(
      0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue,
    );
    const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
    const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    const chroma = Math.hypot(a, b);
    const hue =
      round(chroma, 5) === 0
        ? 0
        : ((((Math.atan2(b, a) * 180) / Math.PI) % 360) + 360) % 360;

    return `oklch(${round(lightness * 100, 2)}% ${round(chroma, 5)} ${round(
      hue,
      2,
    )}${formatAlpha(this.#alpha)})`;
  }
}
