"use client";

import { useState, useRef, useCallback } from "react";
import posthog from "posthog-js";

type Result = {
  is_camouflage: boolean;
  confidence: string;
  verdict: string;
  explanation: string;
};

export default function Home() {
  const [image, setImage] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      setImage(e.target?.result as string);
      setResult(null);
      posthog.capture("image_uploaded", {
        file_type: file.type,
        file_size_bytes: file.size,
      });
    };
    reader.readAsDataURL(file);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) processFile(file);
    },
    [processFile]
  );

  const analyze = async () => {
    if (!image) return;
    setLoading(true);
    posthog.capture("detection_started");
    try {
      const res = await fetch("/api/detect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image }),
      });
      const data = await res.json();
      setResult(data);
      posthog.capture("detection_completed", {
        is_camouflage: data.is_camouflage,
        confidence: data.confidence,
      });
    } catch (err) {
      posthog.captureException(err);
      posthog.capture("detection_failed");
      setResult({
        is_camouflage: false,
        confidence: "low",
        verdict: "Something went wrong",
        explanation: "Could not analyze the image. Try again.",
      });
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    posthog.capture("image_reset");
    setImage(null);
    setResult(null);
  };

  return (
    <main className="flex-1 flex flex-col items-center justify-center p-6 gap-8">
      <div className="text-center">
        <h1 className="text-4xl font-bold tracking-tight">Camo Detector</h1>
        <p className="text-foreground/60 mt-2">
          Upload an image. We&apos;ll tell you if it&apos;s camouflage.
        </p>
      </div>

      {!image ? (
        <div
          className={`w-full max-w-md aspect-square border-2 border-dashed rounded-2xl flex flex-col items-center justify-center gap-4 cursor-pointer transition-colors ${
            dragOver
              ? "border-green-500 bg-green-500/10"
              : "border-foreground/20 hover:border-foreground/40"
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <svg
            className="w-12 h-12 text-foreground/40"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
            />
          </svg>
          <p className="text-foreground/60 text-sm">
            Drop image here or click to upload
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) processFile(file);
            }}
          />
        </div>
      ) : (
        <div className="w-full max-w-md flex flex-col items-center gap-6">
          <div className="relative w-full aspect-square rounded-2xl overflow-hidden border border-foreground/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={image}
              alt="Uploaded"
              className="w-full h-full object-cover"
            />
            {result && (
              <div
                className={`absolute inset-0 flex items-center justify-center ${
                  result.is_camouflage ? "bg-green-900/70" : "bg-red-900/70"
                }`}
              >
                <span className="text-7xl">
                  {result.is_camouflage ? "\u{1FA96}" : "\u274C"}
                </span>
              </div>
            )}
          </div>

          {result && (
            <div
              className={`w-full rounded-xl p-5 text-center ${
                result.is_camouflage
                  ? "bg-green-500/15 border border-green-500/30"
                  : "bg-red-500/15 border border-red-500/30"
              }`}
            >
              <p className="text-xl font-bold">
                {result.is_camouflage
                  ? "CAMOUFLAGE DETECTED"
                  : "NOT CAMOUFLAGE"}
              </p>
              <p className="text-sm text-foreground/60 mt-1">
                Confidence: {result.confidence}
              </p>
              <p className="mt-3 text-lg font-medium">{result.verdict}</p>
              <p className="mt-1 text-sm text-foreground/70">
                {result.explanation}
              </p>
            </div>
          )}

          <div className="flex gap-3">
            {!result && (
              <button
                onClick={analyze}
                disabled={loading}
                className="px-6 py-3 bg-foreground text-background rounded-full font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                {loading ? "Analyzing..." : "Is this camo?"}
              </button>
            )}
            <button
              onClick={reset}
              className="px-6 py-3 border border-foreground/20 rounded-full font-medium hover:bg-foreground/5 transition-colors"
            >
              Try another
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
