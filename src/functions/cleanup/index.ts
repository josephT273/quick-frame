import { Pool } from "pg";
import { attachDatabasePool } from "@neon/functions";
import { parseTriggerDelivery } from "@neon/functions/triggers";

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
attachDatabasePool(pool);

const RETENTION_HOURS = Number(process.env.RETENTION_HOURS || 72);

async function runCleanup() {
  const cutoff = new Date(Date.now() - RETENTION_HOURS * 60 * 60 * 1000);
  const client = await pool.connect();
  try {
    // Remove session photos for old publishing sessions.
    await client.query(
      `DELETE FROM session_photos WHERE session_id IN (SELECT id FROM publishing_sessions WHERE created_at < $1)`,
      [cutoff],
    );
    // Remove old publishing sessions.
    const sessionsRes = await client.query(
      `DELETE FROM publishing_sessions WHERE created_at < $1`,
      [cutoff],
    );
    // Remove old failed generation jobs.
    const jobsRes = await client.query(
      `DELETE FROM generation_jobs WHERE created_at < $1 AND status IN ('COMPLETED','FAILED')`,
      [cutoff],
    );
    return {
      ok: true,
      retentionHours: RETENTION_HOURS,
      cutoff: cutoff.toISOString(),
      deletedSessions: sessionsRes.rowCount ?? 0,
      deletedJobs: jobsRes.rowCount ?? 0,
    };
  } finally {
    client.release();
  }
}

export default async function handler(request: Request): Promise<Response> {
  // Authenticate trigger deliveries when present; otherwise allow manual runs.
  const parsed = await parseTriggerDelivery(request.clone());
  let scheduledAt: string | null = null;
  if (parsed.ok) {
    if (parsed.invocation.type === "schedule") {
      scheduledAt = parsed.invocation.data.scheduledAt;
    }
  } else if (parsed.error !== "missing_header") {
    const status = parsed.error === "invalid_body" ? 400 : 401;
    return new Response(parsed.error, { status });
  }

  try {
    const result = await runCleanup();
    return Response.json({ ...result, scheduledAt });
  } catch (error) {
    console.error("Cleanup function error:", error);
    return Response.json(
      { ok: false, error: error instanceof Error ? error.message : "Cleanup failed" },
      { status: 500 },
    );
  }
}
