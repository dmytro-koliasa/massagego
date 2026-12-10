import { NextResponse } from "next/server";
import { cityDisplayName, toCityWriteData } from "@/lib/city";
import { requireClientSession } from "@/lib/client-session.server";
import {
  parseCommunicationLanguages,
  serializeCommunicationLanguages,
} from "@/lib/communication-languages";
import { createAndSendVerificationLink } from "@/lib/email/verification";
import {
  enforceIpAccountRateLimit,
  resolveRequestLocale,
} from "@/lib/http/rate-limit-response";
import { logRouteError } from "@/lib/http/route-error";
import { findPortalUserByEmail } from "@/lib/portals.server";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/rate-limit";
import {
  ImageProcessError,
  MAX_UPLOAD_BYTES,
} from "@/lib/image-process";
import { deleteUpload, storeUpload } from "@/lib/uploads";
import { clientProfileSchema, parseWithSchema } from "@/lib/validation";

async function enforceClientProfileWriteLimit(request: Request, userId: string) {
  return enforceIpAccountRateLimit({
    request,
    userId,
    ipScope: "profile-write:ip",
    accountScope: "profile-write:account",
    ip: RATE_LIMITS.profileWriteIp,
    account: RATE_LIMITS.profileWriteAccount,
    locale: resolveRequestLocale(request),
  });
}

const profileSelect = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  image: true,
  city: true,
  cityPlaceId: true,
  cityCountryCode: true,
  cityNameEn: true,
  cityNameUk: true,
  cityLat: true,
  cityLon: true,
  preferredLocale: true,
  communicationLanguages: true,
} as const;

function toProfile(
  user: {
    id: string;
    name: string | null;
    email: string;
    emailVerified: Date | null;
    image: string | null;
    city: string | null;
    cityPlaceId: string | null;
    cityCountryCode: string | null;
    cityNameEn: string | null;
    cityNameUk: string | null;
    cityLat: number | null;
    cityLon: number | null;
    preferredLocale: string;
    communicationLanguages: string;
  },
  displayLocale: "en" | "uk",
) {
  const { communicationLanguages: rawLanguages, ...rest } = user;
  return {
    ...rest,
    communicationLanguages: parseCommunicationLanguages(rawLanguages),
    cityLabel: cityDisplayName(user, displayLocale),
    profileComplete: Boolean(
      user.cityPlaceId?.trim() &&
        user.email &&
        !user.email.toLowerCase().endsWith("@client.local"),
    ),
    emailVerified: Boolean(user.emailVerified),
  };
}

export async function GET(request: Request) {
  const client = await requireClientSession();
  if (!client.ok) return client.response;

  const user = await prisma.user.findUnique({
    where: { id: client.userId },
    select: profileSelect,
  });

  if (!user) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  return NextResponse.json({
    user: toProfile(user, resolveRequestLocale(request)),
  });
}

export async function PATCH(request: Request) {
  const client = await requireClientSession();
  if (!client.ok) return client.response;

  const limited = await enforceClientProfileWriteLimit(request, client.userId);
  if (limited) return limited;

  try {
    const body = await request.json();
    const parsed = parseWithSchema(clientProfileSchema, body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const { name, email, city, preferredLocale, communicationLanguages } =
      parsed.data;
    const current = await prisma.user.findUnique({
      where: { id: client.userId },
      select: {
        name: true,
        email: true,
        preferredLocale: true,
      },
    });
    if (!current) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const uiLocale = resolveRequestLocale(request);

    const data: Record<string, unknown> = {};

    if (preferredLocale) data.preferredLocale = preferredLocale;

    if (communicationLanguages !== undefined) {
      data.communicationLanguages = serializeCommunicationLanguages(
        communicationLanguages,
      );
    }

    if (name !== undefined) data.name = name;

    if (city) {
      Object.assign(data, toCityWriteData(city, uiLocale));
    }

    let emailChanged = false;
    if (email && email !== current.email.toLowerCase()) {
      const taken = await findPortalUserByEmail(email, "client");
      if (taken && taken.id !== client.userId) {
        return NextResponse.json({ error: "email_taken" }, { status: 409 });
      }
      data.email = email;
      data.emailVerified = null;
      emailChanged = true;
    }

    const user = await prisma.user.update({
      where: { id: client.userId },
      data,
      select: profileSelect,
    });

    if (emailChanged) {
      await createAndSendVerificationLink({
        userId: client.userId,
        email: user.email,
        locale: uiLocale,
      });
    }

    return NextResponse.json({ user: toProfile(user, uiLocale) });
  } catch (error) {
    logRouteError("client/profile", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const client = await requireClientSession();
  if (!client.ok) return client.response;

  const limited = await enforceClientProfileWriteLimit(request, client.userId);
  if (limited) return limited;

  try {
    const formData = await request.formData();
    const file = formData.get("photo");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "missing_file" }, { status: 400 });
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: "too_large" }, { status: 400 });
    }

    const current = await prisma.user.findUnique({
      where: { id: client.userId },
      select: { image: true },
    });

    const uploaded = await storeUpload({
      folder: "clients",
      ownerId: client.userId,
      file,
    });

    const user = await prisma.user.update({
      where: { id: client.userId },
      data: { image: uploaded.url },
      select: profileSelect,
    });

    await deleteUpload(current?.image);

    return NextResponse.json({
      user: toProfile(user, resolveRequestLocale(request)),
    });
  } catch (error) {
    if (error instanceof ImageProcessError) {
      return NextResponse.json({ error: error.code }, { status: 400 });
    }
    logRouteError("client/profile", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const client = await requireClientSession();
  if (!client.ok) return client.response;

  const limited = await enforceClientProfileWriteLimit(request, client.userId);
  if (limited) return limited;

  try {
    const current = await prisma.user.findUnique({
      where: { id: client.userId },
      select: { image: true },
    });

    const user = await prisma.user.update({
      where: { id: client.userId },
      data: { image: null },
      select: profileSelect,
    });

    await deleteUpload(current?.image);

    return NextResponse.json({
      user: toProfile(user, resolveRequestLocale(request)),
    });
  } catch (error) {
    logRouteError("client/profile", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
