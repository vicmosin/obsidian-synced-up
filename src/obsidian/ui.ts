import { requireApiVersion, type ButtonComponent } from "obsidian";

/**
 * Style a button as destructive. setDestructive() exists from 1.13.0; before
 * that the same look comes from the mod-warning class (what the deprecated
 * setWarning() added).
 */
export function markDestructive(b: ButtonComponent): ButtonComponent {
  if (requireApiVersion("1.13.0")) {
    b.setDestructive();
  } else {
    b.buttonEl.addClass("mod-warning");
  }
  return b;
}
