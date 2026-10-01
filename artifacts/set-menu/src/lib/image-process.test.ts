import { afterEach, describe, expect, it, vi } from "vitest";
import { createImageUploadRequest } from "../hooks/use-secure-image-upload";
import { processImageForUpload } from "./image-process";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("image upload processing", () => {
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