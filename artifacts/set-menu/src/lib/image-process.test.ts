import { afterEach, describe, expect, it, vi } from "vitest";
import { createImageUploadRequest } from "../hooks/use-secure-image-upload";
import { processImageForUpload } from "./image-process";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("image upload processing", () => {
  it.each([
    [2400, 800, 1600, 533],
    [800, 2400, 533, 1600],
    [1080, 1080, 1080, 1080],
    [320, 240, 320, 240],
  ])("preserves the complete %i×%i image without cropping or upscaling", async (width, height, expectedWidth, expectedHeight) => {
    class FakeImage {
      naturalWidth = width;
      naturalHeight = height;
      onload: (() => void) | null = null;
      set src(_value: string) { queueMicrotask(() => this.onload?.()); }
    }
    const drawImage = vi.fn();
    const canvas = {
      width: 0, height: 0,
      getContext: () => ({ drawImage }),
      toBlob: (callback: BlobCallback) => callback(new Blob(["image"], { type: "image/webp" })),
    };
    vi.stubGlobal("window", { Image: FakeImage });
    vi.stubGlobal("document", { createElement: () => canvas });
    vi.stubGlobal("URL", { createObjectURL: () => "blob:test", revokeObjectURL: vi.fn() });
    await processImageForUpload(new File(["image"], "photo.jpg", { type: "image/jpeg" }), { maxWidth: 1600, maxHeight: 1600 });
    expect([canvas.width, canvas.height]).toEqual([expectedWidth, expectedHeight]);
    expect(drawImage).toHaveBeenCalledWith(expect.any(FakeImage), 0, 0, width, height, 0, 0, expectedWidth, expectedHeight);
  });

  it("uses the actual canvas fallback format and never puts a filename in request headers", async () => {
    class FakeImage {
      naturalWidth = 640;
      naturalHeight = 480;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;

      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }

    const pngBlob = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], {
      type: "image/png",
    });
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({ drawImage: vi.fn() }),
      toBlob: (callback: BlobCallback) => callback(pngBlob),
    };
    vi.stubGlobal("window", { Image: FakeImage });
    vi.stubGlobal("document", { createElement: () => canvas });
    vi.stubGlobal("URL", {
      createObjectURL: () => "blob:test",
      revokeObjectURL: vi.fn(),
    });

    const source = new File(["source"], "سجل تجاري & شعار (1).png", {
      type: "image/png",
    });
    const processed = await processImageForUpload(source);
    const logoRequest = createImageUploadRequest(source);
    const request = createImageUploadRequest(source, "commercial_register");

    expect(processed.type).toBe("image/png");
    expect(processed.name).toBe("processed-image.png");
    expect(logoRequest.headers).toEqual({
      "Content-Type": "image/png",
      "X-Upload-Purpose": "logo",
    });
    expect(request.headers).toEqual({
      "Content-Type": "image/png",
      "X-Upload-Purpose": "commercial_register",
    });
    expect(request.body).toBe(source);
  });
});