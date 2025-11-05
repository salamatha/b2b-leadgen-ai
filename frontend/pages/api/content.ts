import type { NextApiRequest, NextApiResponse } from "next";
import { execute, query, queryOne } from "../../lib/database";

type ContentResponse = {
  ok: boolean;
  slug: string;
  hero: { title: string; subtitle: string };
  sections?: any[];
  pricing?: any;
  source: "db" | "fallback";
};

function fallbackFor(slug: string): ContentResponse {
  // Safe defaults that mirror current hardcoded UI so functionality doesn't change
  if (slug === "home") {
    return {
      ok: true,
      slug,
      hero: {
        title: "AI-Powered LinkedIn Search Builder",
        subtitle:
          "Transform natural language into precise LinkedIn searches. Find companies, people, and jobs with AI-powered facet detection and URL generation.",
      },
      source: "fallback",
    };
  }
  return {
    ok: true,
    slug,
    hero: { title: "", subtitle: "" },
    source: "fallback",
  };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ContentResponse | { ok: false; error: string }>
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).json({ ok: false, error: `Method ${req.method} not allowed` });
  }

  const slug = (req.query.slug as string) || "home";

  // Try DB first; fall back to defaults if tables not present or empty
  try {
    // Ensure pool available and enable UUID extensions if possible
    await execute("SELECT 1");
    try { await execute(`CREATE EXTENSION IF NOT EXISTS pgcrypto;`); } catch {}
    try { await execute(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`); } catch {}

    // site_pages (slug -> id, hero fields)
    const page = await queryOne<{ id: string; slug: string; title?: string; hero_title?: string; hero_subtitle?: string }>(
      `SELECT id, slug, title, hero_title, hero_subtitle FROM site_pages WHERE slug = $1 LIMIT 1`,
      [slug]
    );

    if (!page) {
      return res.status(200).json(fallbackFor(slug));
    }

    // site_sections (optional)
    const sections = await query(
      `SELECT key, heading, subheading, content_json, order_index
       FROM site_sections WHERE page_id = $1 ORDER BY order_index ASC`,
      [page.id]
    );

    // pricing_plans (optional, only for pricing/home)
    let pricing: any = null;
    if (slug === "pricing" || slug === "home") {
      const plans = await query(
        `SELECT name, price_label, badge, features, order_index, is_active
         FROM pricing_plans WHERE page_id = $1 AND (is_active IS NULL OR is_active = true)
         ORDER BY order_index ASC`,
        [page.id]
      );
      pricing = { plans };
    }

    return res.status(200).json({
      ok: true,
      slug,
      hero: {
        title: page.hero_title || fallbackFor(slug).hero.title,
        subtitle: page.hero_subtitle || fallbackFor(slug).hero.subtitle,
      },
      sections: Array.isArray(sections) ? sections : [],
      pricing,
      source: "db",
    });
  } catch (e: any) {
    // Tables may not exist yet or DB may be unavailable: return fallback content
    return res.status(200).json(fallbackFor(slug));
  }
}


