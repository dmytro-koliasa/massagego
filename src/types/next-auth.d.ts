import "next-auth/jwt";
import type { Portal } from "@/lib/portals";

declare module "next-auth" {
  interface User {
    portal?: Portal;
    adminMfaGrant?: { scope: "full" | "enroll" | "recovery"; version: number; issuedAt: number };
  }

  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      portal?: Portal;
      adminMfaScope?: "full" | "enroll" | "recovery";
      adminMfaVersion?: number;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    sub?: string;
    portal?: Portal;
    /** Epoch ms of User.passwordChangedAt stamped at sign-in (#79). */
    pwdChangedAt?: number;
    adminMfaScope?: "full" | "enroll" | "recovery";
    adminMfaVersion?: number;
    adminMfaIssuedAt?: number;
  }
}
