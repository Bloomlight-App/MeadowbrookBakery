import { FORMATS } from "../color-converter/index.js";
import { Color } from "./color.js";
import { ContrastAdvisor } from "./contrast-advisor.js";
import {
  ContrastChecker,
  WCAG_TEXT_THRESHOLDS,
} from "./contrast-checker.js";
import { BROWSER_IMAGES, ImageBackground, UNSHADED, overlayCss, shadeLayer } from "./image-background.js";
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

const shadeName = (shade) => {
  const { rgb, alpha } = shadeLayer(shade);
  if (alpha === 0) return "No shade";
  return `${Math.round(alpha * 100)}% ${rgb[0] ? "white" : "black"} shade`;
};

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
  #image = null;
  #images;
  #listeners = [];
  #originals;
  #required;
  #result;
  #root;
  #shade = UNSHADED;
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
    this.#images = options.images ?? BROWSER_IMAGES;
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
    return (
      this.#shade !== UNSHADED ||
      ROLES.some((role) => this.#colors[role].hex !== this.#originals[role].hex)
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
    this.#all("[data-contrast-image]").forEach((input) => {
      this.#listen(input, "change", () => {
        const [file] = input.files;
        input.value = "";
        if (!file) return;
        input.removeAttribute("aria-invalid");
        this.loadImage(file).catch(() => input.setAttribute("aria-invalid", "true"));
      });
    });
    this.#all("[data-contrast-image-remove]").forEach((button) => {
      this.#listen(button, "click", () => this.clearImage());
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
    this.#releaseImage();
  }

  setFormat(format) {
    this.#assertFormat(format);
    this.#format = format;
    return this.render();
  }

  async copy(role) {
    this.#assertRole(role);
    if (!this.#clipboard?.writeText) return false;

    await this.#clipboard.writeText(
      role === "background" && this.#image
        ? this.#imageCss()
        : this.#colors[role].toFormat(this.#format),
    );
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

  async loadImage(file) {
    return this.setImage(await this.#images.read(file));
  }

  // `pixels` are RGBA, as a canvas returns them; keep them to a few thousand,
  // because every slider move measures them. `url` paints the preview, and
  // `layers` are the `background-image` layers the shade goes over, which
  // default to the file `name`. A host shading something already on a page,
  // with no file of its own, passes that element's layers and no `url`.
  setImage({ pixels, url = null, name = null, layers = `url("${name}")` }) {
    const background = new ImageBackground(pixels);
    this.#releaseImage();
    this.#image = { background, url, name, layers };
    this.#shade = UNSHADED;
    this.render();
    return this.#result;
  }

  clearImage() {
    this.#releaseImage();
    this.#shade = UNSHADED;
    this.render();
    return this.#result;
  }

  swap() {
    if (this.#image) return this.#result;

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
    this.#shade = UNSHADED;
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
    this.#root.dataset.image = String(Boolean(this.#image));
    this.#root.style.setProperty(
      "--contrast-image",
      this.#image?.url ? this.#shaded(`url("${this.#image.url}")`) : "none",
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
    this.#all("[data-contrast-swap]").forEach((button) => {
      button.disabled = Boolean(this.#image);
    });
    this.#text("[data-contrast-image-name]", this.#image ? (this.#image.name ?? shadeName(this.#shade)) : "");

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

  // With an image, the background is the pixel a reader has to fight, and the
  // result carries the shade so a host recolouring a real page lays it over
  // the image rather than painting that pixel as a solid colour.
  #check() {
    if (!this.#image) {
      return this.#checker.check(
        this.#colors.foreground,
        this.#colors.background,
        this.#required,
      );
    }

    const result = this.#checker.check(
      this.#colors.foreground,
      this.#image.background.worst(this.#colors.foreground, this.#shade),
      this.#required,
    );
    return Object.freeze({
      ...result,
      image: Object.freeze({
        shade: this.#shade,
        overlay: overlayCss(this.#shade),
        url: this.#image.url,
        name: this.#image.name,
        backgroundImage: this.#shaded(this.#image.layers),
      }),
    });
  }

  #shaded(layers) {
    const overlay = overlayCss(this.#shade);
    if (!overlay) return layers;
    return layers === "none" ? overlay : `${overlay}, ${layers}`;
  }

  #imageCss() {
    return `background-image: ${this.#shaded(this.#image.layers)};`;
  }

  #releaseImage() {
    if (this.#image?.url) this.#images.release(this.#image.url);
    this.#image = null;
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

  // With an image, the background's slider sets the shade over it instead of
  // a colour's lightness, on the same 0–100 track.
  #shading(role) {
    return role === "background" && Boolean(this.#image);
  }

  #setLightness(role, lightness, editing) {
    if (this.#shading(role)) this.#shade = lightness;
    else this.#colors[role] = this.#bases[role].withLightness(lightness);
    return this.#render(editing);
  }

  // The contrast at each slider position. With an image, both sliders are
  // measured against it, because which pixels limit the text depends on how
  // light the text is.
  #ratioAt(role) {
    const base = this.#bases[role];
    const image = this.#image?.background;

    if (this.#shading(role)) {
      return (shade) => image.ratio(this.#colors.foreground, shade);
    }
    if (image) {
      return (lightness) => image.ratio(base.withLightness(lightness), this.#shade);
    }

    const other = this.#colors[OPPOSITE_ROLE[role]];
    return (lightness) => this.#checker.ratio(base.withLightness(lightness), other);
  }

  #renderRange(role, ratioAt, bands) {
    const ranges = this.#advisor.ranges(ratioAt, this.#required, bands);
    const shading = this.#shading(role);
    const scale = [0, 50, 100]
      .map((stop) =>
        shading
          ? this.#image.background.average(stop).hex
          : this.#bases[role].withLightness(stop).hex,
      )
      .join(", ");
    const start = shading ? UNSHADED : Math.round(this.#bases[role].hsl[2]);

    this.#all(`[data-contrast-range="${role}"]`).forEach((range) => {
      range.style.setProperty(
        "--contrast-scale",
        `linear-gradient(to right, ${scale})`,
      );
      range.style.setProperty("--contrast-start", String(start));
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
    const ratioAt = this.#ratioAt(role);
    const bands = this.#advisor.bands(ratioAt, this.#required);
    const position = this.#shading(role) ? this.#shade : color.hsl[2];

    this.#all(`[data-contrast-color="${role}"]`).forEach((input) => {
      if (input === editing) return;
      input.value = input.type === "color" ? color.hex : color.toFormat(this.#format);
    });
    this.#text(`[data-contrast-started="${role}"]`, this.#bases[role].toFormat(this.#format));
    this.#all(`[data-contrast-lightness="${role}"]`).forEach((input) => {
      if (input !== editing) input.value = String(position);
    });
    this.#text(`[data-contrast-value="${role}"]`, color.hex);
    this.#text(
      `[data-contrast-guidance="${role}"]`,
      this.#shading(role)
        ? ""
        : bands.length
          ? `Passes at ${bands.map((band) => band.description).join(" or ")}`
          : "No lightness of this color passes; adjust the other color",
    );
    this.#renderRange(role, ratioAt, bands);
  }

  #renderVision() {
    const [foreground, background] = ROLES.map((role) =>
      simulate(this.#result[role], this.#vision),
    );

    this.#root.dataset.vision = this.#vision;
    const filter = this.#all(`[data-contrast-vision-filter="${this.#vision}"]`)[0];
    this.#root.style.setProperty(
      "--contrast-vision-filter",
      filter ? `url("#${filter.id}")` : "none",
    );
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
