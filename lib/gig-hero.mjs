import { loadPhotoSet, findPhoto, photoVariants } from "./photo-sets.mjs";
import { pictureElement, IMAGE_WIDTHS, IMAGE_FORMATS } from "./shortcodes.mjs";
import { escapeHtml } from "./slideshow.mjs";

/**
 * The photo at the top of a gig: `name`, from the gig's own photo set. It
 * loads eagerly, being near the top of the page. An unknown name throws, so a
 * typo fails the build. `label` is the alt text of a photo with no caption.
 */
export function heroShortcode(mediaUrl, setId, name, label, setsDir = undefined) {
  if (!setId) throw new Error(`hero "${name}" needs a photo set: add \`photos\` to the front matter`);
  const photo = findPhoto(setId, name, setsDir);
  const picture = pictureElement(
    photoVariants(mediaUrl, setId, photo, IMAGE_WIDTHS, IMAGE_FORMATS),
    escapeHtml(photo.caption || label),
    undefined,
    undefined,
    "eager"
  );
  const caption = photo.caption ? `<figcaption>${escapeHtml(photo.caption)}</figcaption>` : "";
  return `<figure class="gig-hero">${picture}${caption}</figure>`;
}

/** Whether a gig needs a gallery: not when its only photo is already the hero. */
export function hasGallery(setId, hero, setsDir = undefined) {
  return !(hero && loadPhotoSet(setId, setsDir).photos.length === 1);
}
