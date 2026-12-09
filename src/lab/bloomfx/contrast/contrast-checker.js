import { Color } from "./color.js";

export const WCAG_TEXT_THRESHOLDS = Object.freeze({
  "aa-normal": Object.freeze({ label: "AA normal text", ratio: 4.5 }),
  "aa-large": Object.freeze({ label: "AA large text", ratio: 3 }),
  "aaa-normal": Object.freeze({ label: "AAA normal text", ratio: 7 }),
  "aaa-large": Object.freeze({ label: "AAA large text", ratio: 4.5 }),
});

const validateRequiredRatio = (required) => {
  const ratio = Number(required);

  if (!Number.isFinite(ratio) || ratio < 1 || ratio > 21) {
    throw new RangeError("Required contrast ratio must be between 1 and 21");
  }

  return ratio;
};

export class ContrastChecker {
  ratio(foreground, background) {
    const luminances = [foreground, background]
      .map((color) => Color.from(color).relativeLuminance)
      .sort((first, second) => second - first);

    return (luminances[0] + 0.05) / (luminances[1] + 0.05);
  }

  check(foreground, background, required = 4.5) {
    const foregroundColor = Color.from(foreground);
    const backgroundColor = Color.from(background);
    const requiredRatio = validateRequiredRatio(required);
    const ratio = this.ratio(foregroundColor, backgroundColor);
    const standards = Object.fromEntries(
      Object.entries(WCAG_TEXT_THRESHOLDS).map(([name, standard]) => [
        name,
        Object.freeze({ ...standard, passes: ratio >= standard.ratio }),
      ]),
    );

    return Object.freeze({
      foreground: foregroundColor.hex,
      background: backgroundColor.hex,
      ratio,
      required: requiredRatio,
      passes: ratio >= requiredRatio,
      standards: Object.freeze(standards),
    });
  }
}

