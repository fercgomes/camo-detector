import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { getPostHogClient } from "@/lib/posthog-server";

const client = new Anthropic();

export async function POST(request: NextRequest) {
  const distinctId = request.headers.get("x-posthog-distinct-id") ?? "anonymous";
  const posthog = getPostHogClient();

  const { image } = await request.json();

  if (!image) {
    posthog.capture({
      distinctId,
      event: "detection_api_failed",
      properties: { reason: "no_image" },
    });
    return NextResponse.json({ error: "No image provided" }, { status: 400 });
  }

  // Extract media type and base64 data from data URL
  const match = image.match(/^data:(image\/\w+);base64,(.+)$/);
  if (!match) {
    posthog.capture({
      distinctId,
      event: "detection_api_failed",
      properties: { reason: "invalid_image_format" },
    });
    return NextResponse.json({ error: "Invalid image format" }, { status: 400 });
  }

  const mediaType = match[1] as "image/jpeg" | "image/png" | "image/gif" | "image/webp";
  const base64Data = match[2];

  posthog.capture({
    distinctId,
    event: "detection_api_requested",
    properties: { media_type: mediaType },
  });

  const response = await client.messages.create({
    model: "claude-haiku-4-5-20251001",
    max_tokens: 300,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: mediaType,
              data: base64Data,
            },
          },
          {
            type: "text",
            text: `You are the world's foremost camouflage detection expert. Look at this image and determine: is this camouflage or not?

Respond in this exact JSON format:
{
  "is_camouflage": true/false,
  "confidence": "low" | "medium" | "high" | "absolute",
  "verdict": "A short, funny, dramatic one-liner verdict (max 15 words)",
  "explanation": "A brief funny explanation (1-2 sentences max)"
}

Be dramatic and funny. If it IS camouflage, act like you've uncovered a military secret. If it's NOT camouflage, act disappointed or relieved. Respond ONLY with valid JSON.`,
          },
        ],
      },
    ],
  });

  const text = response.content[0].type === "text" ? response.content[0].text : "";

  try {
    const result = JSON.parse(text);
    posthog.capture({
      distinctId,
      event: "detection_api_succeeded",
      properties: {
        is_camouflage: result.is_camouflage,
        confidence: result.confidence,
        media_type: mediaType,
      },
    });
    return NextResponse.json(result);
  } catch {
    posthog.capture({
      distinctId,
      event: "detection_api_failed",
      properties: { reason: "json_parse_error" },
    });
    return NextResponse.json({
      is_camouflage: false,
      confidence: "low",
      verdict: "I'm confused",
      explanation: text,
    });
  }
}
