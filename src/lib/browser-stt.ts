"use client";

type Transcriber = (
  audio: Float32Array,
  options?: { language?: string; task?: string },
) => Promise<{ text?: string }>;

let transcriberPromise: Promise<Transcriber> | null = null;

function resample(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const length = Math.floor(input.length / ratio);
  const output = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const position = i * ratio;
    const index = Math.floor(position);
    const fraction = position - index;
    const current = input[index] ?? 0;
    const next = input[index + 1] ?? current;
    output[i] = current + (next - current) * fraction;
  }
  return output;
}

async function getTranscriber(onProgress?: (text: string) => void): Promise<Transcriber> {
  if (!transcriberPromise) {
    transcriberPromise = (async () => {
      const { pipeline } = await import("@huggingface/transformers");
      const model = (await pipeline("automatic-speech-recognition", "Xenova/whisper-tiny", {
        progress_callback: (event: { status?: string; progress?: number; file?: string }) => {
          if (event.status === "progress" && typeof event.progress === "number") {
            onProgress?.(`Loading speech model ${Math.round(event.progress)}%`);
          }
        },
      })) as unknown as Transcriber;
      return model;
    })();
  }
  return transcriberPromise;
}

/** Transcribe recorded audio locally in the browser - no API key or credits. */
export async function browserTranscribe(
  blob: Blob,
  language: "en" | "ar",
  onProgress?: (text: string) => void,
): Promise<string> {
  const transcriber = await getTranscriber(onProgress);
  const context = new AudioContext({ sampleRate: 16000 });
  try {
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    const mono = buffer.getChannelData(0);
    const samples = resample(mono, buffer.sampleRate, 16000);
    onProgress?.("Listening…");
    const result = await transcriber(samples, {
      language: language === "ar" ? "arabic" : "english",
      task: "transcribe",
    });
    return (result.text ?? "").trim();
  } finally {
    void context.close().catch(() => undefined);
  }
}
