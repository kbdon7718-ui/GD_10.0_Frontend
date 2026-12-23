import * as React from "react";

/**
 * Associates legacy sibling Label/control pairs while sections migrate to
 * explicit htmlFor/id. Explicit accessible names always take precedence.
 */
export function useAccessibleControl(props = {}) {
  const ref = React.useRef(null);
  const generatedId = React.useId();

  React.useLayoutEffect(() => {
    const control = ref.current;
    if (!control) return;

    const hasName = control.getAttribute("aria-label") || control.getAttribute("aria-labelledby");
    const explicitId = control.getAttribute("id");
    const explicitLabel = explicitId
      ? Array.from(document.querySelectorAll("label[for]")).find((item) => item.htmlFor === explicitId)
      : null;
    if (hasName || explicitLabel) return;

    const container = control.parentElement;
    const previous = container?.previousElementSibling;
    const label = container?.querySelector(":scope > [data-slot='label']")
      || (previous?.matches?.("[data-slot='label']") ? previous : null);

    if (label) {
      const id = explicitId || `field-${generatedId.replaceAll(":", "")}`;
      control.setAttribute("id", id);
      label.setAttribute("for", id);
      return;
    }

    const fallback = props.placeholder || props.title || props.name
      || (control.matches("[data-slot='select-trigger']") ? control.textContent?.trim() : "");
    if (fallback) control.setAttribute("aria-label", String(fallback));
  }, [generatedId, props.name, props.placeholder, props.title]);

  return ref;
}
