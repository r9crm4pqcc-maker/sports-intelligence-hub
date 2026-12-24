import { createFileRoute } from "@tanstack/react-router";
import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";

const requestSchema = z.object({
  image: z.string().min(32).max(10_000_000),
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

const SLIP_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["book", "legs"],
  properties: {
    book: { type: "string" },
    legs: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["sport", "date", "market", "pick", "team", "opponent", "line", "odds", "stake"],
        properties: {
          sport: { type: "string" },
          date: { type: "string" },
          market: { type: "string" },
          pick: { type: "string" },
          team: { type: "string" },
          opponent: { type: "string" },
          line: { type: "string" },
          odds: { type: "string" },
          stake: { type: "string" },
        },
      },
    },
  },
} as const;

export const Route = createFileRoute("/api/read-ticket")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let image: string;
        try {
          const parsed = requestSchema.parse(await request.json());
          if (!/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(parsed.image)) {
            return json({ ok: false, error: "Invalid image format" }, 400);
          }
          image = parsed.image;
        } catch {
          return json({ ok: false, error: "Missing slip image" }, 400);
        }

        try {
          const stream = await streamResponse({
            model: "openai/gpt-6-astra",
            input: [
              {
                role: "user",
                content: [
                  {
                    type: "input_text",
                    text: "Extract every bet leg from this sportsbook betting slip photo. Return JSON with book (sportsbook name or empty string) and legs array. For each leg: sport (NFL, NBA, NHL, MLB, Soccer, or UFC), date (YYYY-MM-DD or empty string), market (moneyline, spread, total, or player), pick (team or player name), team (for player props, player's team if shown, else empty string), opponent (opposing team if shown, else empty string), line (spread/total/prop line like -3.5, Over 47.5, Anytime TD), odds (like -110 or +240), stake (dollar amount or empty string).",
                  },
                  {
                    type: "input_image",
                    image_url: image,
                    detail: "high",
                  },
                ],
              },
            ],
            text: {
              format: {
                type: "json_schema",
                name: "betting_slip",
                strict: true,
                schema: SLIP_SCHEMA,
              },
            },
          });

          let finalText = "";
          let completed = false;
          for await (const event of stream) {
            if (event.type === "response.output_text.delta") {
              finalText += event.delta;
            } else if (event.type === "response.completed") {
              completed = true;
            }
          }
          if (!completed || !finalText) {
            return json({ ok: false, error: "Could not read betting slip" }, 502);
          }
          const parsed = JSON.parse(finalText) as { book?: string; legs?: unknown[] };
          return json({
            ok: true,
            book: typeof parsed.book === "string" ? parsed.book : "",
            legs: Array.isArray(parsed.legs) ? parsed.legs : [],
          });
        } catch (err) {
          if (err instanceof GatewayError) {
            return json({ ok: false, error: "Slip reader unavailable right now" }, err.httpStatus || 502);
          }
          return json({ ok: false, error: "Could not read betting slip" }, 500);
        }
      },
    },
  },
});