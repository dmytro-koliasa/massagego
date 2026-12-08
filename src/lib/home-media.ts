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

/**
 * Runs after the home markup (inline). Hides the preloader when both card
 * photos are decoded — does not wait for React hydration (#302 D8).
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
