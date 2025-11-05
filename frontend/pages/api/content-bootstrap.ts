import type { NextApiRequest, NextApiResponse } from "next";
import { execute, query, queryOne } from "../../lib/database";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ ok: false, error: `Method ${req.method} not allowed` });
  }

  try {
    // Ensure required extensions (gen_random_uuid)
    try { await execute(`CREATE EXTENSION IF NOT EXISTS pgcrypto;`); } catch {}
    try { await execute(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`); } catch {}
    // Create tables if not exist
    await execute(`
      CREATE TABLE IF NOT EXISTS site_pages (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        slug text UNIQUE NOT NULL,
        title text,
        hero_title text,
        hero_subtitle text,
        created_at timestamptz DEFAULT now(),
        updated_at timestamptz DEFAULT now()
      );
    `);

    await execute(`
      CREATE TABLE IF NOT EXISTS site_sections (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        page_id uuid NOT NULL REFERENCES site_pages(id) ON DELETE CASCADE,
        key text NOT NULL,
        heading text,
        subheading text,
        content_json jsonb,
        order_index int DEFAULT 0,
        created_at timestamptz DEFAULT now(),
        updated_at timestamptz DEFAULT now()
      );
    `);

    await execute(`
      CREATE TABLE IF NOT EXISTS pricing_plans (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        page_id uuid NOT NULL REFERENCES site_pages(id) ON DELETE CASCADE,
        name text NOT NULL,
        price_label text,
        badge text,
        features jsonb,
        order_index int DEFAULT 0,
        is_active boolean DEFAULT true,
        created_at timestamptz DEFAULT now(),
        updated_at timestamptz DEFAULT now()
      );
    `);

    // Upsert home page hero
    const existing = await queryOne<{ id: string }>(`SELECT id FROM site_pages WHERE slug = $1`, ["home"]);
    let pageId = existing?.id;
    if (!pageId) {
      const inserted = await queryOne<{ id: string }>(
        `INSERT INTO site_pages(slug, title, hero_title, hero_subtitle)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [
          "home",
          "Home",
          "AI-Powered LinkedIn Search Builder",
          "Transform natural language into precise LinkedIn searches. Find companies, people, and jobs with AI-powered facet detection and URL generation.",
        ]
      );
      pageId = inserted?.id || null;
    } else {
      await execute(
        `UPDATE site_pages SET hero_title = COALESCE(hero_title, $1), hero_subtitle = COALESCE(hero_subtitle, $2), updated_at = now() WHERE id = $3`,
        [
          "AI-Powered LinkedIn Search Builder",
          "Transform natural language into precise LinkedIn searches. Find companies, people, and jobs with AI-powered facet detection and URL generation.",
          pageId,
        ]
      );
    }

    // Seed default sections and pricing for home if empty
    if (pageId) {
      const existingSections = await query(
        `SELECT id FROM site_sections WHERE page_id = $1 LIMIT 1`,
        [pageId]
      );
      if (!existingSections?.length) {
        // About section
        await execute(
          `INSERT INTO site_sections(page_id, key, heading, subheading, content_json, order_index)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            pageId,
            'about',
            'About Our AI Search Builder',
            'Our AI-powered LinkedIn Search Builder transforms natural language into precise search URLs.',
            JSON.stringify({
              body: 'No more guessing at LinkedIn\'s complex facet system - just describe what you need, and our AI handles the technical complexity of building accurate, targeted searches.'
            }),
            10,
          ]
        );
        // Features section (cards)
        await execute(
          `INSERT INTO site_sections(page_id, key, heading, subheading, content_json, order_index)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            pageId,
            'features',
            'Our Features',
            null,
            JSON.stringify({
              items: [
                { title: 'LinkedIn Search Builder', body: 'Convert natural language to precise LinkedIn search URLs with automatic facet detection, location mapping, and industry classification.' },
                { title: 'Lead Hunter Forms', body: 'Save and manage search configurations, track conversations, and build reusable search templates for consistent lead generation.' },
                { title: 'Session Management', body: 'Manage multiple LinkedIn sessions, store profile data, and maintain authenticated connections for seamless search execution.' },
              ]
            }),
            20,
          ]
        );
        // How it works (steps)
        await execute(
          `INSERT INTO site_sections(page_id, key, heading, subheading, content_json, order_index)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            pageId,
            'how_it_works',
            'How It Works',
            null,
            JSON.stringify({
              steps: [
                { num: 1, title: 'Describe Your Search', body: 'Tell us what you\'re looking for in plain English' },
                { num: 2, title: 'AI Processing', body: 'Our AI extracts facets, keywords, and filters' },
                { num: 3, title: 'URL Generation', body: 'Get a precise LinkedIn search URL ready to use' },
                { num: 4, title: 'Save & Execute', body: 'Save your search and execute with your LinkedIn session' },
              ]
            }),
            30,
          ]
        );
        // All plans include
        await execute(
          `INSERT INTO site_sections(page_id, key, heading, subheading, content_json, order_index)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            pageId,
            'pricing_includes',
            'All Plans Include',
            null,
            JSON.stringify({
              left: ['Natural language to LinkedIn URL conversion','Smart location and industry detection','Boolean keyword support'],
              right: ['Session management and storage','Search form templates','Real-time facet resolution']
            }),
            40,
          ]
        );
      }

      const existingPlans = await query(
        `SELECT id FROM pricing_plans WHERE page_id = $1 LIMIT 1`,
        [pageId]
      );
      if (!existingPlans?.length) {
        await execute(
          `INSERT INTO pricing_plans(page_id, name, price_label, badge, features, order_index)
           VALUES ($1,$2,$3,$4,$5,$6), ($1,$7,$8,$9,$10,$11), ($1,$12,$13,$14,$15,$16)`,
          [
            pageId,
            'Starter','Free',null, JSON.stringify(['10 AI searches per day','Basic facet detection','1 LinkedIn session','Community support']), 10,
            'Professional','$29','Most Popular', JSON.stringify(['Unlimited AI searches','Advanced facet detection','5 LinkedIn sessions','Lead Hunter forms','Priority support']), 20,
            'Enterprise','$99',null, JSON.stringify(['Everything in Professional','Unlimited LinkedIn sessions','Custom facet mapping','API access','Dedicated support']), 30,
          ]
        );
      }
    }

    // Upsert ABOUT page and sections
    const about = await queryOne<{ id: string }>(`SELECT id FROM site_pages WHERE slug = $1`, ["about"]);
    let aboutId = about?.id || null;
    if (!aboutId) {
      const inserted = await queryOne<{ id: string }>(
        `INSERT INTO site_pages(slug, title, hero_title, hero_subtitle)
         VALUES ($1,$2,$3,$4) RETURNING id`,
        [
          'about', 'About', 'About Our AI Search Builder',
          'We make complex LinkedIn searches as simple as natural language.'
        ]
      );
      aboutId = inserted?.id || null;
    }
    if (aboutId) {
      const s = await query(`SELECT id FROM site_sections WHERE page_id = $1 LIMIT 1`, [aboutId]);
      if (!s?.length) {
        await execute(
          `INSERT INTO site_sections(page_id,key,heading,subheading,content_json,order_index) VALUES
           ($1,'mission','Our Mission',NULL,$2,10),
           ($1,'technology','How It Works',NULL,$3,20),
           ($1,'use_cases','Who Benefits',NULL,$4,30)`,
          [
            aboutId,
            JSON.stringify({ body: "LinkedIn's search is powerful but complex. We translate intent into precise URLs with correct facets and parameters." }),
            JSON.stringify({ bullets: [
              'Natural Language Understanding',
              'Facet Detection (locations, industries, sizes)',
              'URL Construction & Validation'
            ]}),
            JSON.stringify({ items: [
              { title: 'Sales Professionals', body: 'Find decision-makers with precise filters.' },
              { title: 'Recruiters', body: 'Locate candidates with specific skills and experience.' },
              { title: 'Business Development', body: 'Identify partners, clients, and opportunities.' }
            ]})
          ]
        );
      }
    }

    // Upsert SERVICES page and sections
    const services = await queryOne<{ id: string }>(`SELECT id FROM site_pages WHERE slug = $1`, ["services"]);
    let servicesId = services?.id || null;
    if (!servicesId) {
      const inserted = await queryOne<{ id: string }>(
        `INSERT INTO site_pages(slug, title, hero_title, hero_subtitle)
         VALUES ($1,$2,$3,$4) RETURNING id`,
        [
          'services', 'Services', 'Our AI-Powered Services',
          'Transform your prospecting with AI-driven search and lead generation.'
        ]
      );
      servicesId = inserted?.id || null;
    }
    if (servicesId) {
      const s2 = await query(`SELECT id FROM site_sections WHERE page_id = $1 LIMIT 1`, [servicesId]);
      if (!s2?.length) {
        await execute(
          `INSERT INTO site_sections(page_id,key,heading,subheading,content_json,order_index) VALUES
           ($1,'core_features','Core Features',NULL,$2,10),
           ($1,'advanced_capabilities','Advanced Capabilities',NULL,$3,20),
           ($1,'use_cases','Perfect For',NULL,$4,30)`,
          [
            servicesId,
            JSON.stringify({ items: [
              { title: 'LinkedIn Search Builder', body: 'Natural language → precise URLs with facet detection.' },
              { title: 'Lead Hunter Forms', body: 'Reusable search templates and conversation tracking.' },
              { title: 'Session Management', body: 'Multiple LinkedIn sessions and profile data storage.' }
            ]}),
            JSON.stringify({ bullets: [
              'Session State Persistence',
              'Facet Carry-Forward',
              'Root Change Detection',
              'Keyword Hygiene',
              'Replace Instructions'
            ]}),
            JSON.stringify({ items: [
              { title: 'Sales Teams', body: 'B2B prospecting, ABM, territory planning.' },
              { title: 'Recruiters', body: 'Technical recruiting, executive search, passive sourcing.' },
              { title: 'Business Development', body: 'Partnership identification, market research, competitive analysis.' }
            ]})
          ]
        );
      }
    }

    // Upsert PRICING page and plans
    const pricing = await queryOne<{ id: string }>(`SELECT id FROM site_pages WHERE slug = $1`, ["pricing"]);
    let pricingId = pricing?.id || null;
    if (!pricingId) {
      const inserted = await queryOne<{ id: string }>(
        `INSERT INTO site_pages(slug, title, hero_title, hero_subtitle)
         VALUES ($1,$2,$3,$4) RETURNING id`,
        [
          'pricing','Pricing','Simple, Transparent Pricing',
          'Choose the plan that fits your LinkedIn search needs.'
        ]
      );
      pricingId = inserted?.id || null;
    }
    if (pricingId) {
      const p = await query(`SELECT id FROM pricing_plans WHERE page_id = $1 LIMIT 1`, [pricingId]);
      if (!p?.length) {
        await execute(
          `INSERT INTO pricing_plans(page_id, name, price_label, badge, features, order_index) VALUES
           ($1,'Starter','Free',NULL,$2,10),
           ($1,'Professional','$29','Most Popular',$3,20),
           ($1,'Enterprise','$99',NULL,$4,30)`,
          [
            pricingId,
            JSON.stringify(['10 AI searches per day','Basic facet detection','1 LinkedIn session','Community support']),
            JSON.stringify(['Unlimited AI searches','Advanced facet detection','5 LinkedIn sessions','Lead Hunter forms','Priority support']),
            JSON.stringify(['Everything in Professional','Unlimited LinkedIn sessions','Custom facet mapping','API access','Dedicated support'])
          ]
        );
      }
    }

    return res.status(200).json({ ok: true, pageId });
  } catch (e: any) {
    console.error("content-bootstrap error", e);
    return res.status(200).json({ ok: false, error: e?.message || "bootstrap failed" });
  }
}


