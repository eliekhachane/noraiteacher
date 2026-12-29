export type DeviceCapabilities = {
  webgpu: boolean;
  wasm: boolean;
  crossOriginIsolated: boolean;
  memoryGB: number | null;
  cores: number | null;
  mobile: boolean;
  recommendedTextModel: "Llama-3.2-1B-Instruct-q4f16_1-MLC" | "Llama-3.2-3B-Instruct-q4f16_1-MLC" | null;
  recommendedSttModel: "Xenova/whisper-tiny.en" | "Xenova/whisper-base.en";
};

export async function detectCapabilities(): Promise<DeviceCapabilities> {
  const nav = typeof navigator !== "undefined" ? navigator : undefined;
  const webgpu = Boolean((nav as any)?.gpu);
  const wasm = typeof WebAssembly !== "undefined";
  const crossOriginIsolated = typeof globalThis !== "undefined" && Boolean((globalThis as any).crossOriginIsolated);
  const memoryGB = typeof (nav as any)?.deviceMemory === "number" ? (nav as any).deviceMemory as number : null;
  const cores = typeof nav?.hardwareConcurrency === "number" ? nav.hardwareConcurrency : null;
  const mobile = typeof nav !== "undefined" ? /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent) : false;

  let recommendedTextModel: DeviceCapabilities["recommendedTextModel"] = null;
  if (webgpu) {
    // Conservative defaults: smaller model for mobile/low-memory devices.
    if (mobile || (memoryGB !== null && memoryGB <= 4)) recommendedTextModel = "Llama-3.2-1B-Instruct-q4f16_1-MLC";
    else recommendedTextModel = "Llama-3.2-3B-Instruct-q4f16_1-MLC";
  }

  const recommendedSttModel = mobile || (memoryGB !== null && memoryGB <= 4)
    ? "Xenova/whisper-tiny.en"
    : "Xenova/whisper-base.en";

  return { webgpu, wasm, crossOriginIsolated, memoryGB, cores, mobile, recommendedTextModel, recommendedSttModel };
}
