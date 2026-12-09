import { Color } from "./color.js";
import { ContrastChecker } from "./contrast-checker.js";

export class ContrastAdvisor {
  constructor(checker = new ContrastChecker()) {
    this.checker = checker;
  }

  passingBands(color, against, required = 4.5) {
    const adjustable = Color.from(color);
    const fixed = Color.from(against);
    this.checker.check(adjustable, fixed, required);
    const bands = [];
    let start = null;

    for (let lightness = 0; lightness <= 100; lightness += 1) {
      const passes =
        this.checker.ratio(adjustable.withLightness(lightness), fixed) >=
        required;

      if (passes && start === null) start = lightness;
      if (!passes && start !== null) {
        bands.push(this.#band(start, lightness - 1));
        start = null;
      }
    }

    if (start !== null) bands.push(this.#band(start, 100));

    return Object.freeze(bands);
  }

  nearestPassing(
    color,
    against,
    required = 4.5,
    {
      bands = this.passingBands(color, against, required),
      lightness = Color.from(color).hsl[2],
    } = {},
  ) {
    const adjustable = Color.from(color);
    const fixed = Color.from(against);
    const passes = (value) =>
      this.checker.ratio(adjustable.withLightness(value), fixed) >= required;

    if (passes(lightness)) return lightness;

    const edges = bands.map(({ from, to }) =>
      Math.min(Math.max(Math.round(lightness), from), to),
    );
    if (!edges.length) return null;

    const edge = edges.reduce((nearest, candidate) =>
      Math.abs(candidate - lightness) < Math.abs(nearest - lightness)
        ? candidate
        : nearest,
    );
    return this.#refine(passes, edge, edge > lightness ? edge - 1 : edge + 1);
  }

  passingRanges(
    color,
    against,
    required = 4.5,
    { bands = this.passingBands(color, against, required) } = {},
  ) {
    const adjustable = Color.from(color);
    const fixed = Color.from(against);
    const passes = (value) =>
      this.checker.ratio(adjustable.withLightness(value), fixed) >= required;

    return Object.freeze(
      bands.map(({ from, to }) =>
        Object.freeze({
          from: from > 0 ? this.#refine(passes, from, from - 1) : 0,
          to: to < 100 ? this.#refine(passes, to, to + 1) : 100,
        }),
      ),
    );
  }

  #refine(passes, passing, failing) {
    for (let step = 0; step < 12; step += 1) {
      const middle = (passing + failing) / 2;
      if (passes(middle)) passing = middle;
      else failing = middle;
    }

    return passing;
  }

  #band(from, to) {
    let description = `${from}–${to}% lightness`;
    if (from === 0) description = `≤ ${to}% lightness`;
    if (to === 100) description = `≥ ${from}% lightness`;

    return Object.freeze({ from, to, description });
  }
}
