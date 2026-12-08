/** Self-hosted home landing media (#302). Served as static WebP — no `/_next/image`. */
export const HOME_HERO_IMAGE = "/media/hero.webp";
export const HOME_MASSEUR_CARD_IMAGE = "/media/masseur-card.webp";
export const HOME_CLIENT_CARD_IMAGE = "/media/client-card.webp";

/** Class on <html> to lock scroll on the home landing (CSS in globals.css). */
export const HOME_SCROLL_LOCK_CLASS = "home-scroll-lock";

export const HOME_CARD_IMAGE_SELECTOR = "img[data-home-card]";
export const HOME_MEDIA_PRELOADER_ID = "home-media-preloader";

/** Fail-open so a hung image cannot leave the overlay forever. */
export const HOME_MEDIA_TIMEOUT_MS = 8_000;

function hideHomeMediaPreloader(overlay: HTMLElement) {
  overlay.hidden = true;
  overlay.setAttribute("aria-busy", "false");
}

function homeCardImages(): HTMLImageElement[] {
  return Array.prototype.slice.call(
    document.querySelectorAll(HOME_CARD_IMAGE_SELECTOR),
  );
}

function homeCardImagesReady(imgs: HTMLImageElement[]) {
  return (
    imgs.length >= 2 &&
    imgs.every((img) => img.complete && img.naturalWidth > 0)
  );
}

/**
 * Hide the home media overlay once both card photos are decoded.
 * Used on soft navigations (locale switch) where the inline script does not
 * re-run — returns a cleanup for listeners / timeout (#302).
 */
export function watchHomeMediaPreloader(): () => void {
  const overlay = document.getElementById(HOME_MEDIA_PRELOADER_ID);
  if (!(overlay instanceof HTMLElement)) return () => {};

  const hide = () => hideHomeMediaPreloader(overlay);
  const tick = () => {
    if (homeCardImagesReady(homeCardImages())) hide();
  };
  const imgs = homeCardImages();
  for (const img of imgs) {
    if (img.complete) tick();
    else {
      img.addEventListener("load", tick, { once: true });
      img.addEventListener("error", tick, { once: true });
    }
  }
  tick();
  const timer = window.setTimeout(hide, HOME_MEDIA_TIMEOUT_MS);
  return () => window.clearTimeout(timer);
}

/**
 * Runs after the home markup (inline). Hides the preloader when both card
 * photos are decoded — does not wait for React hydration on full load (#302 D8).
 */
export const homeMediaReadyScript = `
(() => {
  try {
    var overlay = document.getElementById(${JSON.stringify(HOME_MEDIA_PRELOADER_ID)});
    if (!overlay) return;
    var hide = function () {
      overlay.hidden = true;
      overlay.setAttribute("aria-busy", "false");
    };
    var cards = function () {
      return Array.prototype.slice.call(
        document.querySelectorAll(${JSON.stringify(HOME_CARD_IMAGE_SELECTOR)}),
      );
    };
    var ready = function () {
      var imgs = cards();
      return (
        imgs.length >= 2 &&
        imgs.every(function (img) {
          return img.complete && img.naturalWidth > 0;
        })
      );
    };
    var tick = function () {
      if (ready()) hide();
    };
    cards().forEach(function (img) {
      if (img.complete) tick();
      else {
        img.addEventListener("load", tick, { once: true });
        img.addEventListener("error", tick, { once: true });
      }
    });
    tick();
    setTimeout(hide, ${HOME_MEDIA_TIMEOUT_MS});
  } catch (e) {}
})();
`;
