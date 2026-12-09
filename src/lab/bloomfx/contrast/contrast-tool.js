import { FORMATS } from "../color-converter/index.js";
import { Color } from "./color.js";
import { ContrastAdvisor } from "./contrast-advisor.js";
import {
  ContrastChecker,
  WCAG_TEXT_THRESHOLDS,
} from "./contrast-checker.js";
import { VISIONS, simulate } from "./vision.js";

const ROLES = ["foreground", "background"];
const OPPOSITE_ROLE = {
  foreground: "background",
  background: "foreground",
};

export const SUMMARIES = Object.freeze({
  all: "Passes at every level",
  aa: "Passes AA, not AAA",
  large: "Only passes as large text",
  none: "Fails at every level",
});

const levelOf = ({ standards }) => {
  if (standards["aaa-normal"].passes) return "all";
  if (standards["aa-normal"].passes) return "aa";
  if (standards["aa-large"].passes) return "large";
  return "none";
};

export class ContrastTool {
  #advisor;
  #bases;
  #checker;
  #clipboard;
  #colors;
  #connected = false;
  #format;
  #listeners = [];
  #originals;
  #required;
  #result;
  #root;
  #showPreview;
  #vision;

  constructor(root, options = {}) {
    if (!root?.querySelectorAll || !root?.style) {
      throw new TypeError("ContrastTool requires a DOM element");
    }

    const checker = options.checker || new ContrastChecker();
    const advisor = options.advisor || new ContrastAdvisor(checker);

    this.#root = root;
    this.#checker = checker;
    this.#advisor = advisor;
    this.#clipboard = options.clipboard ?? globalThis.navigator?.clipboard;
    this.#format = options.format ?? root.dataset.format ?? "hex";
    this.#assertFormat(this.#format);
    this.#showPreview =
      options.showPreview ?? root.dataset.showPreview !== "false";
    this.#originals = {
      foreground: Color.from(root.dataset.foreground || "#000000"),
      background: Color.from(root.dataset.background || "#ffffff"),
    };
    this.#bases = { ...this.#originals };
    this.#colors = { ...this.#originals };
    this.#required = Number(root.dataset.required || 4.5);
    this.#vision = options.vision ?? root.dataset.vision ?? "typical";
    this.#assertVision(this.#vision);
    this.#result = this.#check();
  }

  get result() {
    return this.#result;
  }

  get changed() {
    return ROLES.some(
      (role) => this.#colors[role].hex !== this.#originals[role].hex,
    );
  }

  connect() {
    if (this.#connected) return this;

    ROLES.forEach((role) => {
      this.#all(`[data-contrast-color="${role}"]`).forEach((input) => {
        this.#listen(input, "input", () => this.#readColor(role, input));
      });
      this.#all(`[data-contrast-lightness="${role}"]`).forEach((input) => {
        this.#listen(input, "input", () =>
          this.#setLightness(role, Number(input.value), input),
        );
      });
      this.#all(`[data-contrast-copy="${role}"]`).forEach((button) => {
        this.#listen(button, "click", () => this.copy(role));
      });
    });

    this.#listenChoice("[data-contrast-vision]", (vision) => this.setVision(vision));
    this.#listenChoice("[data-contrast-format]", (format) => this.setFormat(format));
    this.#all("[data-contrast-swap]").forEach((button) => {
      this.#listen(button, "click", () => this.swap());
    });
    this.#all("[data-contrast-reset]").forEach((button) => {
      this.#listen(button, "click", () => this.reset());
    });

    this.#connected = true;
    this.render();
    return this;
  }

  disconnect() {
    this.#listeners.forEach(([element, eventName, listener]) => {
      element.removeEventListener(eventName, listener);
    });
    this.#listeners = [];
    this.#connected = false;
  }

  setFormat(format) {
    this.#assertFormat(format);
    this.#format = format;
    return this.render();
  }

  async copy(role) {
    this.#assertRole(role);
    if (!this.#clipboard?.writeText) return false;

    await this.#clipboard.writeText(this.#colors[role].toFormat(this.#format));
    this.#all(`[data-contrast-copy="${role}"]`).forEach((button) => {
      button.dataset.copied = "true";
    });
    return true;
  }

  setColor(role, value) {
    this.#assertRole(role);
    this.#bases[role] = this.#colors[role] = Color.from(value);
    this.render();
    return this.#result;
  }

  setLightness(role, lightness) {
    this.#assertRole(role);
    return this.#setLightness(role, lightness);
  }

  setVision(vision) {
    this.#assertVision(vision);
    this.#vision = vision;
    return this.render();
  }

  swap() {
    [this.#bases.foreground, this.#bases.background] = [
      this.#bases.background,
      this.#bases.foreground,
    ];
    [this.#colors.foreground, this.#colors.background] = [
      this.#colors.background,
      this.#colors.foreground,
    ];
    this.render();
    return this.#result;
  }

  reset() {
    this.#bases = { ...this.#originals };
    this.#colors = { ...this.#originals };
    this.render();
    return this.#result;
  }

  render() {
    return this.#render();
  }

  #render(editing) {
    this.#result = this.#check();
    const level = levelOf(this.#result);

    this.#root.dataset.valid = "true";
    this.#root.dataset.passes = String(this.#result.passes);
    this.#root.dataset.ratio = this.#result.ratio.toFixed(2);
    this.#root.dataset.level = level;
    this.#root.style.setProperty(
      "--contrast-foreground",
      this.#result.foreground,
    );
    this.#root.style.setProperty(
      "--contrast-background",
      this.#result.background,
    );
    this.#all("[data-contrast-preview]").forEach((element) => {
      element.hidden = !this.#showPreview;
    });

    this.#root.dataset.format = this.#format;
    this.#renderChoice("[data-contrast-format]", this.#format);
    this.#all("[data-contrast-copy]").forEach((button) => {
      delete button.dataset.copied;
    });
    ROLES.forEach((role) => this.#renderRole(role, editing));
    this.#renderVision();
    this.#text("[data-contrast-ratio]", this.#result.ratio.toFixed(2));
    this.#text("[data-contrast-summary]", SUMMARIES[level]);
    this.#text(
      "[data-contrast-verdict]",
      this.#result.passes
        ? "Passes"
        : `Needs ${this.#result.required}:1`,
    );

    Object.entries(this.#result.standards).forEach(([name, standard]) => {
      this.#all(`[data-contrast-standard="${name}"]`).forEach((element) => {
        element.dataset.passes = String(standard.passes);
      });
      this.#text(
        `[data-contrast-standard="${name}"] [data-contrast-mark]`,
        standard.passes ? "✓" : "✗",
      );
    });

    this.#all("[data-contrast-reset]").forEach((button) => {
      button.disabled = !this.changed;
    });

    this.#dispatchChange();
    return this.#result;
  }

  #all(selector) {
    return [...this.#root.querySelectorAll(selector)];
  }

  #assertFormat(format) {
    if (!FORMATS.includes(format)) throw new RangeError(`Unknown format: ${format}`);
  }

  #assertRole(role) {
    if (!ROLES.includes(role)) throw new RangeError(`Unknown color role: ${role}`);
  }

  #assertVision(vision) {
    if (!VISIONS.includes(vision)) throw new RangeError(`Unknown vision: ${vision}`);
  }

  #check() {
    return this.#checker.check(
      this.#colors.foreground,
      this.#colors.background,
      this.#required,
    );
  }

  #dispatchChange() {
    const CustomEventConstructor =
      this.#root.ownerDocument?.defaultView?.CustomEvent ||
      globalThis.CustomEvent;

    if (!CustomEventConstructor || !this.#root.dispatchEvent) return;

    this.#root.dispatchEvent(
      new CustomEventConstructor("contrast:change", {
        bubbles: true,
        detail: this.#result,
      }),
    );
  }

  #listen(element, eventName, listener) {
    element.addEventListener(eventName, listener);
    this.#listeners.push([element, eventName, listener]);
  }

  #readColor(role, input) {
    const color = Color.parse(input.value);

    if (!color) {
      input.setAttribute("aria-invalid", "true");
      input.setCustomValidity?.(`Not a color: ${input.value}`);
      this.#root.dataset.valid = "false";
      return;
    }

    this.#bases[role] = this.#colors[role] = color;
    this.#all(`[data-contrast-color="${role}"]`).forEach((element) => {
      element.removeAttribute("aria-invalid");
      element.setCustomValidity?.("");
    });
    this.#render(input);
  }

  #setLightness(role, lightness, editing) {
    this.#colors[role] = this.#bases[role].withLightness(lightness);
    return this.#render(editing);
  }

  #renderRange(role, bands) {
    const base = this.#bases[role];
    const ranges = this.#advisor.passingRanges(
      base,
      this.#colors[OPPOSITE_ROLE[role]],
      this.#required,
      { bands },
    );
    const scale = [0, 50, 100]
      .map((stop) => base.withLightness(stop).hex)
      .join(", ");

    this.#all(`[data-contrast-range="${role}"]`).forEach((range) => {
      range.style.setProperty(
        "--contrast-scale",
        `linear-gradient(to right, ${scale})`,
      );
      range.style.setProperty(
        "--contrast-start",
        String(Math.round(base.hsl[2])),
      );
    });
    this.#all(`[data-contrast-range="${role}"] [data-contrast-marker]`).forEach(
      (element, index) => {
        const passing = ranges[index];
        element.hidden = !passing;
        element.dataset.reached = String(this.#result.passes);
        if (!passing) return;
        element.style.setProperty("--contrast-from", String(passing.from));
        element.style.setProperty("--contrast-to", String(passing.to));
      },
    );
  }

  #renderRole(role, editing) {
    const color = this.#colors[role];
    const bands = this.#advisor.passingBands(
      this.#bases[role],
      this.#colors[OPPOSITE_ROLE[role]],
      this.#required,
    );

    this.#all(`[data-contrast-color="${role}"]`).forEach((input) => {
      if (input === editing) return;
      input.value = input.type === "color" ? color.hex : color.toFormat(this.#format);
    });
    this.#text(`[data-contrast-started="${role}"]`, this.#bases[role].toFormat(this.#format));
    this.#all(`[data-contrast-lightness="${role}"]`).forEach((input) => {
      if (input !== editing) input.value = String(color.hsl[2]);
    });
    this.#text(`[data-contrast-value="${role}"]`, color.hex);
    this.#text(
      `[data-contrast-guidance="${role}"]`,
      bands.length
        ? `Passes at ${bands.map((band) => band.description).join(" or ")}`
        : "No lightness of this color passes; adjust the other color",
    );
    this.#renderRange(role, bands);
  }

  #renderVision() {
    const [foreground, background] = ROLES.map((role) =>
      simulate(this.#colors[role], this.#vision),
    );

    this.#root.dataset.vision = this.#vision;
    this.#root.style.setProperty("--contrast-seen-foreground", foreground.hex);
    this.#root.style.setProperty("--contrast-seen-background", background.hex);
    this.#text(
      "[data-contrast-seen-ratio]",
      this.#checker.ratio(foreground, background).toFixed(2),
    );
    this.#all("[data-contrast-vision-note]").forEach((element) => {
      element.hidden = this.#vision === "typical";
    });
    this.#all("[data-contrast-vision-caption]").forEach((element) => {
      element.hidden = element.dataset.contrastVisionCaption !== this.#vision;
    });
    this.#renderChoice("[data-contrast-vision]", this.#vision);
  }

  #listenChoice(selector, choose) {
    this.#all(selector).forEach((input) => {
      this.#listen(input, "change", () => {
        if (input.type !== "radio" || input.checked) choose(input.value);
      });
    });
  }

  #renderChoice(selector, value) {
    this.#all(selector).forEach((input) => {
      if (input.type === "radio") input.checked = input.value === value;
      else input.value = value;
    });
  }

  #text(selector, value) {
    this.#all(selector).forEach((element) => {
      element.textContent = value;
    });
  }
}

export { WCAG_TEXT_THRESHOLDS };
