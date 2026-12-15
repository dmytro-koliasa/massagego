/**
 * #343 — client photos are private objects with a random suffix.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const put = vi.hoisted(() =>
  vi.fn(
    async (
      _pathname: string,
      _body: unknown,
      _options: { access: string; addRandomSuffix?: boolean },
    ) => ({ url: "https://example.blob.vercel-storage.com/x" }),
  ),
);

vi.mock("@vercel/blob", () => ({
  put,
  del: vi.fn(),
  get: vi.fn(),
}));

vi.mock("@/lib/image-process", () => ({
  assertUploadSize: () => {},
  processUploadImage: async () => ({
    buffer: Buffer.from("img"),
    extension: "jpg" as const,
    contentType: "image/jpeg",
    width: 2,
    height: 2,
  }),
}));

import { storeUpload } from "@/lib/uploads";

const savedToken = process.env.BLOB_READ_WRITE_TOKEN;

afterEach(() => {
  put.mockClear();
  if (savedToken === undefined) {
    delete process.env.BLOB_READ_WRITE_TOKEN;
  } else {
    process.env.BLOB_READ_WRITE_TOKEN = savedToken;
  }
});

function photoFile() {
  return new File([Buffer.from("img")], "photo.jpg", { type: "image/jpeg" });
}

describe("client photo upload", () => {
  it("stores a client photo as a private blob with a random suffix", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = "test-token";
    const stored = await storeUpload({
      folder: "clients",
      ownerId: "client1",
      file: photoFile(),
    });

    expect(put).toHaveBeenCalledOnce();
    const [pathname, , options] = put.mock.calls[0]!;
    expect(pathname).toMatch(/^clients\/client1-[a-f0-9]{16}\.jpg$/);
    expect(options).toMatchObject({ access: "private", addRandomSuffix: false });
    expect(stored.url).toBe(`/api/uploads/${pathname}`);
    expect(stored.storage).toBe("blob");
    expect(stored.url).not.toMatch(/client1-\d{13}\.jpg/);
  });

  it("keeps masseur and gallery photos public", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = "test-token";
    await storeUpload({
      folder: "gallery",
      ownerId: "masseur1",
      file: photoFile(),
    });
    const [pathname, , options] = put.mock.calls[0]!;
    expect(pathname).toMatch(/^gallery\/masseur1-[a-f0-9]{16}\.jpg$/);
    expect(options).toMatchObject({ access: "public" });
  });
});
