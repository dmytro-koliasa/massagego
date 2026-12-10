import "next-auth/jwt";
import type { Portal } from "@/lib/portals";

declare module "next-auth" {
  interface User {
    portal?: Portal;
  }

  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      portal?: Portal;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    sub?: string;
    portal?: Portal;
    /** Epoch ms of User.passwordChangedAt stamped at sign-in (#79). */
    pwdChangedAt?: number;
  }
}
