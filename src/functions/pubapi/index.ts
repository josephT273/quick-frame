import { Pool } from "pg";
import { attachDatabasePool } from "@neon/functions";

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
attachDatabasePool(pool);

export default async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  // CORS for browser clients.
  const corsHeaders = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type",
  };
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  try {
    if (path === "/" || path === "/health") {
      const res = await pool.query("SELECT count(*)::int AS c FROM publishing_sessions");
      return Response.json(
        { ok: true, service: "frames-publishing-api", sessions: res.rows[0]?.c ?? 0 },
        { headers: corsHeaders },
      );
    }

    if (path === "/destinations" && request.method === "GET") {
      const res = await pool.query(
        "SELECT id, name, chat_id AS \"chatId\", is_active AS \"isActive\", created_at AS \"createdAt\" FROM publishing_destinations ORDER BY name",
      );
      return Response.json({ destinations: res.rows }, { headers: corsHeaders });
    }

    if (path === "/destinations" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const name = String(body?.name || "").trim();
      const chatId = String(body?.chatId || "").trim();
      if (!name || !chatId) {
        return Response.json({ error: "name and chatId required" }, { status: 400, headers: corsHeaders });
      }
      const res = await pool.query(
        "INSERT INTO publishing_destinations (name, chat_id, is_active) VALUES ($1,$2,true) RETURNING id, name, chat_id AS \"chatId\"",
        [name, chatId],
      );
      return Response.json({ destination: res.rows[0] }, { status: 201, headers: corsHeaders });
    }

    if (path === "/sessions" && request.method === "GET") {
      const limit = Math.min(Number(url.searchParams.get("limit") || 20), 100);
      const res = await pool.query(
        "SELECT id, status, active_template_id AS \"activeTemplateId\", destination_id AS \"destinationId\", created_at AS \"createdAt\" FROM publishing_sessions ORDER BY created_at DESC LIMIT $1",
        [limit],
      );
      return Response.json({ sessions: res.rows }, { headers: corsHeaders });
    }

    return Response.json({ error: "Not found" }, { status: 404, headers: corsHeaders });
  } catch (error) {
    console.error("Publishing API error:", error);
    return Response.json(
      { ok: false, error: error instanceof Error ? error.message : "Server error" },
      { status: 500, headers: corsHeaders },
    );
  }
}
