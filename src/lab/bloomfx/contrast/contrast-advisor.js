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

    return this.bands(this.#ratioAt(adjustable, fixed), required);
  }

  // `ratioAt` takes a position from 0 to 100 and returns the contrast there,
  // so the sweep works for anything a slider moves, not only lightness.
  bands(ratioAt, required = 4.5) {
    const bands = [];
    let start = null;

    for (let position = 0; position <= 100; position += 1) {
      const passes = ratioAt(position) >= required;

      if (passes && start === null) start = position;
      if (!passes && start !== null) {
        bands.push(this.#band(start, position - 1));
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
    return this.ranges(
      this.#ratioAt(Color.from(color), Color.from(against)),
      required,
      bands,
    );
  }

  ranges(ratioAt, required = 4.5, bands = this.bands(ratioAt, required)) {
    const passes = (position) => ratioAt(position) >= required;

    return Object.freeze(
      bands.map(({ from, to }) =>
        Object.freeze({
          from: from > 0 ? this.#refine(passes, from, from - 1) : 0,
          to: to < 100 ? this.#refine(passes, to, to + 1) : 100,
        }),
      ),
    );
  }

  #ratioAt(adjustable, fixed) {
    return (lightness) =>
      this.checker.ratio(adjustable.withLightness(lightness), fixed);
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
