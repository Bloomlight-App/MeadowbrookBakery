import { FORMATS } from "../color-converter/index.js";
import { WCAG_TEXT_THRESHOLDS } from "./contrast-checker.js";
import { VISIONS } from "./vision.js";

export const ROLES = ["foreground", "background"];

export const STANDARDS = ["aa-normal", "aa-large", "aaa-normal", "aaa-large"];

export { FORMATS };

export const LABELS = {
  foreground: "Text color",
  background: "Background color",
  hint: "Hex, RGB, HSL or OKLCH. Paste it as it is.",
  swap: "Swap text and background colors",
  reset: "Reset colors",
  copy: "Copy",
  foregroundCopy: "Copy the text color",
  backgroundCopy: "Copy the background color",
  format: "Color format",
  startedAs: "Started as",
  foregroundPicker: "Pick the text color",
  backgroundPicker: "Pick the background color",
  foregroundLightness: "Text lightness",
  backgroundLightness: "Background lightness",
  previewHeading: "The quick brown fox",
  previewBody: "The quick brown fox jumps over the lazy dog",
  previewSmall: "Small text at 14px",
  previewSmallBold: "bold small text",
  previewAs: "Preview as",
  typical: "Typical vision",
  protanopia: "Red-blind",
  deuteranopia: "Green-blind",
  tritanopia: "Blue-blind",
  achromatopsia: "Grayscale",
  protanopiaCaption: "Can’t see red (protanopia), so reds look darker and blur into greens",
  deuteranopiaCaption: "Can’t see green (deuteranopia), so reds and greens blur together",
  tritanopiaCaption: "Can’t see blue (tritanopia), so blues blur into greens",
  achromatopsiaCaption: "No color at all (achromatopsia), or a grayscale screen",
  seenAs: "about {ratio}:1 as they see it",
  editing: "Color to edit",
  foregroundTab: "Text",
  backgroundTab: "Background",
  shortNote: "Drag into the green to pass",
  "aa-normal": "AA",
  "aa-large": "AA large",
  "aaa-normal": "AAA",
  "aaa-large": "AAA large",
  note:
    "Drag either slider into its green range. The green shows every lightness that makes the pair pass for normal-size text, and it moves when you change the other color. The sliders only change how light or dark a color is, so it keeps its hue. The little mark under each slider is where you started.",
};

const labelsFor = (labels) => ({ ...LABELS, ...labels });

const SWAP_ICON = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 7h13m0 0-3-3m3 3-3 3M17 17H4m0 0 3 3m-3-3 3-3"></path>
  </svg>`;

const RESET_ICON = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5"></path>
  </svg>`;

const COPY_ICON = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="9" y="9" width="11" height="11" rx="2"></rect>
    <path d="M5 15V6a2 2 0 0 1 2-2h9"></path>
  </svg>`;

let formatPickers = 0;

export const formatPicker = ({ labels } = {}) => {
  const copy = labelsFor(labels);
  const name = `contrast-format-${(formatPickers += 1)}`;

  return `
    <fieldset data-contrast-formats>
      <legend>${copy.format}</legend>
      <span>
        ${FORMATS.map(
          (format) => `
        <label>
          <input type="radio" name="${name}" value="${format}" data-contrast-format>
          ${format.toUpperCase()}
        </label>`,
        ).join("")}
      </span>
    </fieldset>`;
};

// The markers frame the lightnesses that pass: a dark range, a light range, or
// both. They and the start tick sit over the range in the same box, so the
// tool can place them with the thumb's own arithmetic.
const range = (role, copy) => `
  <span data-contrast-range="${role}">
    <input type="range" min="0" max="100" step="0.1"
      aria-label="${copy[`${role}Lightness`]}" data-contrast-lightness="${role}">
    <span data-contrast-marker aria-hidden="true"></span>
    <span data-contrast-marker aria-hidden="true"></span>
    <span data-contrast-start aria-hidden="true"></span>
  </span>`;

// Both inputs write the same role, so a host can offer the picker, the text
// field, or keep both in step without wiring anything.
const colorField = (role, copy) => `
  <div data-contrast-role="${role}">
    <span data-contrast-heading>
      ${copy[role]}
      <small>${copy.startedAs} <output data-contrast-started="${role}"></output></small>
    </span>
    <span data-contrast-field>
      <input type="color" aria-label="${copy[`${role}Picker`]}" data-contrast-color="${role}">
      <input type="text" inputmode="text" autocomplete="off" spellcheck="false"
        aria-label="${copy[role]}" data-contrast-color="${role}">
      <button type="button" data-contrast-copy="${role}"
        aria-label="${copy[`${role}Copy`]}" title="${copy[`${role}Copy`]}">
        ${COPY_ICON}
        <span>${copy.copy}</span>
      </button>
    </span>
    <small data-contrast-hint>${copy.hint}</small>
    ${range(role, copy)}
    <span data-contrast-role-footer>
      <small>${copy.shortNote}</small>
      <select aria-label="${copy.format}" data-contrast-format>
        ${FORMATS.map((format) => `<option value="${format}">${format.toUpperCase()}</option>`).join("")}
      </select>
    </span>
  </div>`;

const swapButton = (copy) => `
    <button type="button" data-contrast-swap aria-label="${copy.swap}" title="${copy.swap}">
      ${SWAP_ICON}
    </button>`;

const resetButton = (copy, label = "") => `
    <button type="button" data-contrast-reset${label ? "" : ` aria-label="${copy.reset}" title="${copy.reset}"`}>
      ${RESET_ICON}
      ${label}
    </button>`;

let roleTabs = 0;

// On a narrow tool only one colour shows at a time. These radios pick which,
// in CSS alone, and gather the swap and reset buttons beside them.
const tabs = (copy, { swap, reset }) => {
  const name = `contrast-role-${(roleTabs += 1)}`;

  return `
    <div data-contrast-tabs>
      <fieldset>
        <legend>${copy.editing}</legend>
        ${ROLES.map(
          (role, index) => `
        <label>
          <input type="radio" name="${name}" value="${role}" data-contrast-tab${index === 0 ? " checked" : ""}>
          <span data-contrast-swatch="${role}"></span>
          ${copy[`${role}Tab`]}
        </label>`,
        ).join("")}
      </fieldset>
      ${swap ? swapButton(copy) : ""}
      ${reset ? resetButton(copy) : ""}
    </div>`;
};

export const colorFields = ({ swap = true, reset = true, labels } = {}) => {
  const copy = labelsFor(labels);

  return `
    <div data-contrast-colors>
      ${tabs(copy, { swap, reset })}
      ${colorField("foreground", copy)}${swap ? swapButton(copy) : ""}${colorField("background", copy)}
    </div>`;
};

export const note = ({ labels } = {}) => `
  <p data-contrast-note>
    <span data-contrast-marker-key aria-hidden="true"></span>
    ${labelsFor(labels).note}
  </p>`;

let previews = 0;

export const preview = ({ labels } = {}) => {
  const copy = labelsFor(labels);
  const name = `contrast-vision-${(previews += 1)}`;

  return `
    <section data-contrast-preview>
      <fieldset data-contrast-visions>
        <legend>${copy.previewAs}</legend>
        ${VISIONS.map(
          (vision) => `
        <label>
          <input type="radio" name="${name}" value="${vision}" data-contrast-vision>
          ${copy[vision]}
        </label>`,
        ).join("")}
      </fieldset>
      <article data-contrast-sample>
        <p data-contrast-vision-note hidden>
          ${VISIONS.filter((vision) => vision !== "typical")
            .map(
              (vision) =>
                `<span data-contrast-vision-caption="${vision}" hidden>${copy[`${vision}Caption`]}</span>`,
            )
            .join("")}
          · ${copy.seenAs.replace("{ratio}", "<output data-contrast-seen-ratio></output>")}
        </p>
        <header>
          <h2>${copy.previewHeading}</h2>
          <select aria-label="${copy.previewAs}" data-contrast-vision>
            ${VISIONS.map((vision) => `<option value="${vision}">${copy[vision]}</option>`).join("")}
          </select>
        </header>
        <p>${copy.previewBody}</p>
        <small>${copy.previewSmall} · <b>${copy.previewSmallBold}</b></small>
      </article>
    </section>`;
};

export const verdict = ({ reset = true, labels } = {}) => {
  const copy = labelsFor(labels);

  return `
    <section data-contrast-verdicts>
      <div data-contrast-score aria-live="polite">
        <p><output data-contrast-ratio></output><span>:1</span></p>
        <p data-contrast-summary></p>
      </div>
      <ul>
        ${STANDARDS.map(
          (standard) => `
        <li data-contrast-standard="${standard}">
          <span data-contrast-mark></span>
          <span data-contrast-long>
            ${WCAG_TEXT_THRESHOLDS[standard].label}
            <small>≥ ${WCAG_TEXT_THRESHOLDS[standard].ratio}</small>
          </span>
          <span data-contrast-short>${copy[standard]}</span>
        </li>`,
        ).join("")}
      </ul>
      ${reset ? resetButton(copy, copy.reset) : ""}
    </section>`;
};

// The whole tool. `preview: false` drops the sample text, for a host whose page
// is already showing the colours on something real.
export const tool = (options = {}) => `
  ${options.preview === false ? "" : preview(options)}
  ${verdict(options)}
  <form>
    ${formatPicker(options)}
    ${colorFields(options)}
    ${note(options)}
  </form>`;
