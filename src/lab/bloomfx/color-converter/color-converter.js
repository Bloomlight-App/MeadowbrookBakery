import { Color } from "./color.js";

export const FORMATS = Object.freeze(["hex", "rgb", "hsl", "oklch"]);

const isEditable = (element) =>
  Boolean(
    element?.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(element?.tagName),
  );

export class ColorConverter {
  #clipboard;
  #color = null;
  #connected = false;
  #listeners = [];
  #pasteTarget;
  #root;
  #value;

  constructor(root, options = {}) {
    if (!root?.querySelectorAll) {
      throw new TypeError("ColorConverter requires a DOM element");
    }

    this.#root = root;
    this.#clipboard = options.clipboard || globalThis.navigator?.clipboard;
    this.#pasteTarget = options.pasteTarget;
    this.#value = String(
      options.value ??
        root.dataset.color ??
        root.querySelector("[data-color-converter-input]")?.value ??
        "",
    );
  }

  get color() {
    return this.#color;
  }

  get value() {
    return this.#value;
  }

  connect() {
    if (this.#connected) return this;

    this.#all("[data-color-converter-input]").forEach((input) => {
      this.#listen(input, "input", () => this.setValue(input.value));
    });
    this.#all("[data-color-converter-copy]").forEach((button) => {
      this.#listen(button, "click", () =>
        this.copy(button.dataset.colorConverterCopy),
      );
    });
    if (this.#pasteTarget) {
      this.#listen(this.#pasteTarget, "paste", (event) => this.#paste(event));
    }

    this.#connected = true;
    this.setValue(this.#value);
    return this;
  }

  disconnect() {
    this.#listeners.forEach(([element, eventName, listener]) => {
      element.removeEventListener(eventName, listener);
    });
    this.#listeners = [];
    this.#connected = false;
  }

  setValue(value) {
    this.#value = String(value);
    const color = Color.parse(this.#value);
    if (color) this.#color = color;

    this.#root.dataset.status = !this.#value.trim()
      ? "empty"
      : color
        ? "valid"
        : "invalid";
    delete this.#root.dataset.copied;
    this.render();
    return color;
  }

  render() {
    this.#all("[data-color-converter-input]").forEach((input) => {
      if (input.value !== this.#value) input.value = this.#value;
    });
    if (!this.#color) return;

    this.#root.style.setProperty("--color-converter-color", this.#color.rgb);
    FORMATS.forEach((format) => {
      this.#all(`[data-color-converter-value="${format}"]`).forEach(
        (element) => {
          element.textContent = this.#color[format];
        },
      );
    });
    this.#dispatch("color-converter:change", {
      color: this.#color,
      value: this.#value,
    });
  }

  async copy(format) {
    if (!this.#color || !FORMATS.includes(format)) return false;
    if (!this.#clipboard?.writeText) return false;

    await this.#clipboard.writeText(this.#color[format]);
    this.#root.dataset.copied = format;
    return true;
  }

  #paste(event) {
    if (isEditable(event.target)) return;

    const text = event.clipboardData?.getData("text");
    if (!text) return;

    event.preventDefault();
    this.setValue(text.trim());
  }

  #all(selector) {
    return [...this.#root.querySelectorAll(selector)];
  }

  #dispatch(type, detail) {
    const CustomEventConstructor =
      this.#root.ownerDocument?.defaultView?.CustomEvent ||
      globalThis.CustomEvent;
    if (!CustomEventConstructor || !this.#root.dispatchEvent) return;
    this.#root.dispatchEvent(
      new CustomEventConstructor(type, { bubbles: true, detail }),
    );
  }

  #listen(element, eventName, listener) {
    element.addEventListener(eventName, listener);
    this.#listeners.push([element, eventName, listener]);
  }
}
