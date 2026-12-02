"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { audioApi } from "@/lib/audio";

type Props = {
  src: string;
  onTranscript: (text: string) => void;
  onApply: (file: File) => Promise<void>;
};

type ProcessOptions = {
  start: number;
  end: number;
  denoise: boolean;
  normalize: boolean;
  compress: boolean;
  sensitivity: number;
};

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

async function loadBuffer(src: string): Promise<AudioBuffer> {
  const response = await fetch(src, { credentials: "same-origin" });
  if (!response.ok) throw new Error("That audio could not be loaded for editing.");
  const data = await response.arrayBuffer();
  const context = new AudioContext();
  try {
    return await context.decodeAudioData(data);
  } finally {
    await context.close();
  }
}

function peaksFrom(buffer: AudioBuffer, buckets = 480): number[] {
  const channel = buffer.getChannelData(0);
  const size = Math.max(1, Math.floor(channel.length / buckets));
  const peaks: number[] = [];
  for (let index = 0; index < buckets; index += 1) {
    const from = index * size;
    const to = Math.min(channel.length, from + size);
    let peak = 0;
    for (let sample = from; sample < to; sample += 1) {
      const value = Math.abs(channel[sample]);
      if (value > peak) peak = value;
    }
    peaks.push(peak);
  }
  return peaks;
}

function highPass(data: Float32Array, sampleRate: number, cutoff = 80): void {
  const rc = 1 / (2 * Math.PI * cutoff);
  const dt = 1 / sampleRate;
  const alpha = rc / (rc + dt);
  let previousInput = 0;
  let previousOutput = 0;
  for (let index = 0; index < data.length; index += 1) {
    const input = data[index];
    const output = alpha * (previousOutput + input - previousInput);
    data[index] = output;
    previousInput = input;
    previousOutput = output;
  }
}

function noiseGate(data: Float32Array, sampleRate: number, strength: number): void {
  const frame = Math.max(1, Math.round(sampleRate * 0.02));
  const frames: number[] = [];
  for (let start = 0; start < data.length; start += frame) {
    let sum = 0;
    const end = Math.min(data.length, start + frame);
    for (let index = start; index < end; index += 1) sum += data[index] * data[index];
    frames.push(Math.sqrt(sum / Math.max(1, end - start)));
  }
  if (!frames.length) return;

  const sorted = [...frames].sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.2)] || 0.0005;
  const threshold = Math.max(0.0015, floor * (1.2 + strength * 0.45));
  const closed = 1 - Math.min(0.92, 0.2 + strength * 0.06);
  const attack = 1 - Math.exp(-1 / (sampleRate * 0.004));
  const release = 1 - Math.exp(-1 / (sampleRate * 0.09));

  let gain = 1;
  for (let index = 0; index < data.length; index += 1) {
    const frameIndex = Math.floor(index / frame);
    const target = frames[frameIndex] < threshold ? closed : 1;
    gain += (target - gain) * (target > gain ? attack : release);
    data[index] *= gain;
  }
}

function compress(data: Float32Array, threshold = 0.55, ratio = 3): void {
  for (let index = 0; index < data.length; index += 1) {
    const value = data[index];
    const magnitude = Math.abs(value);
    if (magnitude > threshold) {
      const reduced = threshold + (magnitude - threshold) / ratio;
      data[index] = Math.sign(value) * reduced;
    }
  }
}

function normalize(data: Float32Array, target = 0.89): void {
  let peak = 0;
  for (let index = 0; index < data.length; index += 1) {
    const value = Math.abs(data[index]);
    if (value > peak) peak = value;
  }
  if (peak < 0.0001) return;
  const gain = target / peak;
  for (let index = 0; index < data.length; index += 1) data[index] *= gain;
}

function processBuffer(source: AudioBuffer, options: ProcessOptions): AudioBuffer {
  const sampleRate = source.sampleRate;
  const from = Math.max(0, Math.floor(options.start * sampleRate));
  const to = Math.min(source.length, Math.floor(options.end * sampleRate));
  const length = Math.max(1, to - from);
  const output = new AudioBuffer({
    length,
    numberOfChannels: source.numberOfChannels,
    sampleRate,
  });

  for (let channel = 0; channel < source.numberOfChannels; channel += 1) {
    const data = new Float32Array(source.getChannelData(channel).slice(from, to));
    if (options.denoise) {
      highPass(data, sampleRate);
      noiseGate(data, sampleRate, options.sensitivity);
    }
    if (options.compress) compress(data);
    if (options.normalize) normalize(data);
    output.copyToChannel(data, channel);
  }
  return output;
}

function encodeWav(buffer: AudioBuffer): Blob {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const bytes = frames * channels * 2;
  const array = new ArrayBuffer(44 + bytes);
  const view = new DataView(array);

  const write = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) {
      view.setUint8(offset + index, text.charCodeAt(index));
    }
  };

  write(0, "RIFF");
  view.setUint32(4, 36 + bytes, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, bytes, true);

  let offset = 44;
  const data = Array.from({ length: channels }, (_, channel) => buffer.getChannelData(channel));
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = Math.max(-1, Math.min(1, data[channel][frame]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([array], { type: "audio/wav" });
}

export default function AudioEditor({ src, onTranscript, onApply }: Props) {
  const [buffer, setBuffer] = useState<AudioBuffer | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [denoise, setDenoise] = useState(true);
  const [normalize, setNormalize] = useState(true);
  const [compressAudio, setCompressAudio] = useState(false);
  const [sensitivity, setSensitivity] = useState(5);
  const [previewing, setPreviewing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const contextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setError(null);
    setNotice(null);
    setBuffer(null);
    setPeaks([]);
    setStart(0);
    setEnd(0);
    loadBuffer(src)
      .then((loaded) => {
        if (cancelled) return;
        setBuffer(loaded);
        setPeaks(peaksFrom(loaded));
        setEnd(Number(loaded.duration.toFixed(2)));
        setStatus("ready");
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus("error");
        setError(
          err instanceof Error
            ? err.message
            : "This audio could not be opened. Upload the file directly to edit it.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [src]);

  const stopPreview = useCallback(() => {
    try {
      sourceRef.current?.stop();
    } catch {
      /* already stopped */
    }
    sourceRef.current = null;
    contextRef.current?.close().catch(() => undefined);
    contextRef.current = null;
    setPreviewing(false);
  }, []);

  useEffect(() => stopPreview, [stopPreview]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !peaks.length) return;

    const draw = () => {
      const width = canvas.clientWidth || 480;
      const height = 96;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const context = canvas.getContext("2d");
      if (!context) return;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);

      const duration = buffer?.duration || 1;
      const fromX = (start / duration) * width;
      const toX = (end / duration) * width;

      context.fillStyle = "rgba(15,20,36,0.18)";
      const barWidth = width / peaks.length;
      peaks.forEach((peak, index) => {
        const x = index * barWidth;
        const inSelection = x >= fromX && x <= toX;
        const barHeight = Math.max(2, peak * (height - 12));
        context.fillStyle = inSelection ? "#b58b46" : "rgba(15,20,36,0.16)";
        context.fillRect(x, (height - barHeight) / 2, Math.max(1, barWidth - 1), barHeight);
      });

      context.strokeStyle = "rgba(15,20,36,0.35)";
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(fromX, 0);
      context.lineTo(fromX, height);
      context.moveTo(toX, 0);
      context.lineTo(toX, height);
      context.stroke();
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [buffer, peaks, start, end]);

  const duration = buffer?.duration || 0;
  const selected = Math.max(0, end - start);

  const options: ProcessOptions = {
    start,
    end,
    denoise,
    normalize,
    compress: compressAudio,
    sensitivity,
  };

  const preview = () => {
    if (!buffer) return;
    if (previewing) {
      stopPreview();
      return;
    }
    setError(null);
    try {
      const processed = processBuffer(buffer, options);
      const context = new AudioContext();
      const source = context.createBufferSource();
      source.buffer = processed;
      source.connect(context.destination);
      source.onended = () => {
        setPreviewing(false);
        context.close().catch(() => undefined);
        if (contextRef.current === context) contextRef.current = null;
        if (sourceRef.current === source) sourceRef.current = null;
      };
      contextRef.current = context;
      sourceRef.current = source;
      setPreviewing(true);
      source.start();
    } catch {
      setError("This browser could not preview the edited clip.");
    }
  };

  const apply = async () => {
    if (!buffer || applying) return;
    stopPreview();
    setError(null);
    setNotice(null);
    setApplying(true);
    try {
      const processed = processBuffer(buffer, options);
      const blob = encodeWav(processed);
      if (blob.size > 40 * 1024 * 1024) {
        setError("That edit is larger than 40 MB. Trim a shorter section or use a lower sample rate file.");
        return;
      }
      const file = new File([blob], `edited-${Date.now()}.wav`, { type: "audio/wav" });
      await onApply(file);
      setNotice(
        `Edited clip ready: ${formatTime(processed.duration)} at ${Math.round(processed.sampleRate / 1000)} kHz.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "The edited audio could not be saved.");
    } finally {
      setApplying(false);
    }
  };

  const transcribe = async () => {
    if (!buffer || transcribing) return;
    stopPreview();
    setError(null);
    setNotice(null);
    setTranscribing(true);
    try {
      const processed = processBuffer(buffer, options);
      const blob = encodeWav(processed);
      const file = new File([blob], "transcribe.wav", { type: "audio/wav" });
      const result = await audioApi.transcribe(file);
      onTranscript(result.text);
      setNotice(
        result.text
          ? `Transcribed ${formatTime(result.duration)} of audio with local open source Whisper.`
          : "The transcriber did not hear any speech in this clip.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "The transcription could not be completed.");
    } finally {
      setTranscribing(false);
    }
  };

  return (
    <div className="mt-4 border border-gold/30 bg-parchment/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold">Studio editor</p>
          <p className="mt-1 text-sm text-ink/60">
            Trim, reduce noise and set the level before the piece is sent for review.
          </p>
        </div>
        {status === "ready" ? (
          <p className="text-[10.5px] uppercase tracking-[0.14em] text-ink/40">
            {formatTime(duration)} source · {buffer?.numberOfChannels === 1 ? "mono" : "stereo"} ·{" "}
            {buffer ? Math.round(buffer.sampleRate / 1000) : 0} kHz
          </p>
        ) : null}
      </div>

      {status === "loading" ? <p className="mt-4 text-sm text-ink/50">Reading the waveform…</p> : null}
      {status === "error" ? (
        <p className="mt-4 border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      ) : null}

      {status === "ready" && buffer ? (
        <>
          <canvas ref={canvasRef} className="mt-4 h-24 w-full" aria-label="Audio waveform with trim selection" />

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="flex justify-between text-[10px] uppercase tracking-[0.14em] text-ink/45">
                <span>Start</span>
                <span>{formatTime(start)}</span>
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(0.1, duration - 0.1)}
                step={0.05}
                value={start}
                onChange={(event) =>
                  setStart(Math.min(Number(event.target.value), Math.max(0, end - 0.1)))
                }
                className="mt-1 w-full accent-[#b58b46]"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-[10px] uppercase tracking-[0.14em] text-ink/45">
                <span>End</span>
                <span>{formatTime(end)}</span>
              </span>
              <input
                type="range"
                min={0.1}
                max={duration}
                step={0.05}
                value={end}
                onChange={(event) =>
                  setEnd(Math.max(Number(event.target.value), Math.min(duration, start + 0.1)))
                }
                className="mt-1 w-full accent-[#b58b46]"
              />
            </label>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-3 text-[10.5px] uppercase tracking-[0.14em] text-ink/45">
            <span>
              Selection {formatTime(start)} to {formatTime(end)} ({formatTime(selected)})
            </span>
            <button
              type="button"
              onClick={() => {
                setStart(0);
                setEnd(Number(duration.toFixed(2)));
              }}
              className="text-gold hover:underline"
            >
              Use full clip
            </button>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="flex items-start gap-2 text-sm text-ink/65">
              <input
                type="checkbox"
                checked={denoise}
                onChange={(event) => setDenoise(event.target.checked)}
                className="mt-1 accent-[#b58b46]"
              />
              <span>
                Reduce background noise
                <span className="block text-[11px] text-ink/45">
                  High pass and a smoothed noise gate for room hum and hiss.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2 text-sm text-ink/65">
              <input
                type="checkbox"
                checked={normalize}
                onChange={(event) => setNormalize(event.target.checked)}
                className="mt-1 accent-[#b58b46]"
              />
              <span>
                Normalize the level
                <span className="block text-[11px] text-ink/45">
                  Lift quiet recordings to a consistent peak without clipping.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2 text-sm text-ink/65">
              <input
                type="checkbox"
                checked={compressAudio}
                onChange={(event) => setCompressAudio(event.target.checked)}
                className="mt-1 accent-[#b58b46]"
              />
              <span>
                Even out the dynamics
                <span className="block text-[11px] text-ink/45">
                  A gentle compressor keeps loud and soft passages closer together.
                </span>
              </span>
            </label>
            {denoise ? (
              <label className="block text-sm text-ink/65">
                <span className="text-[10px] uppercase tracking-[0.14em] text-ink/45">
                  Noise reduction strength
                </span>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={sensitivity}
                  onChange={(event) => setSensitivity(Number(event.target.value))}
                  className="mt-1 w-full accent-[#b58b46]"
                />
              </label>
            ) : null}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={preview} className="btn-outline px-4 py-2.5 text-[10px]">
              {previewing ? "Stop preview" : "Preview cleaned clip"}
            </button>
            <button
              type="button"
              onClick={apply}
              disabled={applying}
              className="btn-gold px-4 py-2.5 text-[10px] disabled:opacity-60"
            >
              {applying ? "Saving edit…" : "Use edited audio"}
            </button>
          </div>

          <div className="mt-5 border-t border-ink/10 pt-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold">
                  Transcription
                </p>
                <p className="mt-1 text-sm text-ink/60">
                  Runs open source Whisper on this server. No API key and no per minute cost.
                </p>
              </div>
              <button
                type="button"
                onClick={transcribe}
                disabled={transcribing}
                className="btn-dark px-4 py-2.5 text-[10px] disabled:opacity-60"
              >
                {transcribing ? "Transcribing…" : "Transcribe this clip"}
              </button>
            </div>
            {transcribing ? (
              <p className="mt-2 text-[11px] text-ink/45">
                The first run loads the local model and can take a minute. Keep this page open.
              </p>
            ) : null}
            <p className="mt-2 text-[11px] text-ink/45">
              The transcript appears in the field below the description, ready to edit before you send the piece.
            </p>
          </div>
        </>
      ) : null}

      {notice ? (
        <p className="mt-3 border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>
      ) : null}
      {status === "ready" && error ? (
        <p className="mt-3 border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      ) : null}
    </div>
  );
}
