import { NextResponse } from "next/server";
import { getSupabaseClient } from "@/lib/supabase";
import { filterSnippetsByQuery } from "@/lib/snippet-search";
import { snippetRateLimit } from "@/lib/rate-limit";

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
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

export async function GET(request: Request) {
  try {
    const supabase = getSupabaseClient();
    const searchParams = new URL(request.url).searchParams;
    const slug = searchParams.get("slug");
    const searchQuery = searchParams.get("q");

    if (slug !== null && !slug.trim()) {
      return NextResponse.json({ success: false, error: "Slug cannot be empty." }, { status: 400 });
    }

    if (searchQuery !== null && !searchQuery.trim()) {
      return NextResponse.json({ success: false, error: "Search query cannot be empty." }, { status: 400 });
    }

    if (slug && searchQuery !== null) {
      return NextResponse.json({ success: false, error: "Use either slug or q, not both." }, { status: 400 });
    }

    let query = supabase.from("Snippets").select("*").order("id", { ascending: false }).eq("verified", true);

    if (slug) {
      query = query.eq("slug", slug).limit(1);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    if (slug && !data?.length) {
      return NextResponse.json({ success: false, error: "Snippet not found." }, { status: 404 });
    }

    const snippets = data ?? [];
    return NextResponse.json({
      success: true,
      data: searchQuery ? filterSnippetsByQuery(snippets, searchQuery) : snippets,
    });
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