const CUSTOM_PROPERTIES = {
  foreground: "--contrast-foreground",
  background: "--contrast-background",
};

export class ContrastTarget {
  #element;
  #listener;
  #properties;
  #source;

  // Defaults to the custom properties, for a host whose markup already reads
  // them. Pass real properties (`color`, `background-color`) to recolour an
  // element that has its own styles, such as one on someone else's page.
  constructor(element, { properties = CUSTOM_PROPERTIES } = {}) {
    if (!element?.style) {
      throw new TypeError("ContrastTarget requires a DOM element");
    }

    this.#element = element;
    this.#properties = properties;
  }

  connect(source) {
    if (!source?.addEventListener) {
      throw new TypeError("ContrastTarget requires an event source");
    }

    this.disconnect();
    this.#source = source;
    this.#listener = ({ detail }) => this.apply(detail);
    this.#source.addEventListener("contrast:change", this.#listener);
    return this;
  }

  disconnect() {
    this.#source?.removeEventListener("contrast:change", this.#listener);
    this.#source = undefined;
    this.#listener = undefined;
  }

  // With an image, `result.background` is only the pixel that limits the
  // text, so painting it would cover the image with a flat colour.
  apply(result) {
    Object.entries(this.#properties).forEach(([role, property]) => {
      if (role === "background" && result.image) return;
      this.#element.style.setProperty(property, result[role]);
    });
  }
}

