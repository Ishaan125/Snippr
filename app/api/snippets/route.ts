import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { getSnippetsRoute } from "@/lib/snippets";
import { snippetRateLimit } from "@/lib/rate-limit";

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export async function GET(request: Request) {
  return getSnippetsRoute(request);
}

export async function POST(request: Request) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const { success, limit, remaining, reset } = await snippetRateLimit.limit(`ip:${ip}`);

    if (!success) {
      return NextResponse.json(
        {
          success: false,
          error: "Too many submissions. Please try again later.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(
              Math.max(1, Math.ceil((reset - Date.now()) / 1000))
            ),
            "X-RateLimit-Limit": String(limit),
            "X-RateLimit-Remaining": String(remaining),
          },
        }
      );
    }

    const body = await request.json();
    const title = String(body?.title || "").trim();
    const description = String(body?.description || "").trim();
    const code = String(body?.code || "").trim();
    const language = String(body?.language || "").trim();
    const featured = false;
    const verified = false;

    if (!title || !description || !code || !language) {
      return NextResponse.json(
        { success: false, error: "Title, description, code, and language are required." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseClient();
    const slug = `${slugify(title)}-${Date.now().toString(36)}`;
    const { error } = await supabase.from("Snippets").insert({slug,title,description,code,language,featured,verified});

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  } 
  catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
        hint: typeof error === "object" && error !== null && "hint" in error ? error.hint : null,
      },
      { status: 500 }
    );
  }
}
