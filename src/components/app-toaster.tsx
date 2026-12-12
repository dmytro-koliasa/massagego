"use client";

import { Toaster } from "sonner";
import { useLanguage } from "@/components/language-provider";

export function AppToaster() {
  const { t } = useLanguage();
  return (
    <Toaster
      containerAriaLabel={t.toastRegionLabel}
      position="top-right"
      richColors
      closeButton
      duration={3500}
      toastOptions={{
        classNames: {
          toast: "font-sans text-[15px]",
          title: "text-[15px]",
          description: "text-[14px]",
        },
      }}
    />
  );
}
