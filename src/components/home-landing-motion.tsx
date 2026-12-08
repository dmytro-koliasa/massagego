"use client";

import { useEffect } from "react";
import {
  HOME_SCROLL_LOCK_CLASS,
  watchHomeMediaPreloader,
} from "@/lib/home-media";

const HERO_PHOTO_ID = "home-hero-photo";

/**
 * Tiny client island (#302 A1): Ken Burns after hero decode + scroll-lock for
 * client navigations. Markup/copy stay on the server.
 * Also dismisses the media overlay on soft navigations (locale switch) where
 * the inline ready-script does not re-run.
 */
export function HomeLandingMotion() {
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    html.classList.add(HOME_SCROLL_LOCK_CLASS);
    html.style.overflow = "";
    body.style.overflow = "";

    const stopWatchingOverlay = watchHomeMediaPreloader();

    const photo = document.getElementById(HERO_PHOTO_ID);
    const startMotion = () => {
      photo?.classList.remove("hero-photo-still");
      photo?.classList.add("animate-ken-burns");
    };
    if (photo instanceof HTMLImageElement) {
      if (photo.complete && photo.naturalWidth > 0) {
        requestAnimationFrame(startMotion);
      } else {
        photo.addEventListener(
          "load",
          () => requestAnimationFrame(startMotion),
          { once: true },
        );
      }
    }

    return () => {
      stopWatchingOverlay();
      html.classList.remove(HOME_SCROLL_LOCK_CLASS);
    };
  }, []);

  return null;
}

export const HOME_HERO_PHOTO_ID = HERO_PHOTO_ID;
