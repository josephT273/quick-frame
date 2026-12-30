import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from './index.js';
import {
  publishingDestinations,
  publishingSessions,
  sessionPhotos,
} from './schema.js';

export type PublishingDestinationRecord = {
  id: number;
  name: string;
  chatId: string;
  isActive: boolean;
  createdAt: string;
};

export type PublishingSessionRecord = {
  id: number;
  adminUserId: number | null;
  status: string;
  activeTemplateId: number | null;
  destinationId: number | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export type SessionPhotoRecord = {
  id: number;
  sessionId: number;
  storageKey: string;
  originalWidth: number;
  originalHeight: number;
  orderIndex: number;
  generatedImageKey: string | null;
  status: string;
  errorMessage: string | null;
};

export async function createPublishingSession(
  adminUserId: number | null,
  activeTemplateId: number | null,
): Promise<PublishingSessionRecord> {
  const inserted = await db
    .insert(publishingSessions)
    .values({ adminUserId, activeTemplateId, status: 'COLLECTING' })
    .returning();
  const row = inserted[0];
  return {
    id: row.id,
    adminUserId: row.adminUserId,
    status: row.status,
    activeTemplateId: row.activeTemplateId,
    destinationId: row.destinationId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  };
}

export async function getPublishingSession(
  id: number,
): Promise<PublishingSessionRecord | null> {
  const rows = await db
    .select()
    .from(publishingSessions)
    .where(eq(publishingSessions.id, id))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    adminUserId: row.adminUserId,
    status: row.status,
    activeTemplateId: row.activeTemplateId,
    destinationId: row.destinationId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  };
}

export async function updatePublishingSession(
  id: number,
  patch: Partial<{
    status: string;
    activeTemplateId: number | null;
    destinationId: number | null;
    completedAt: Date | null;
  }>,
): Promise<void> {
  await db
    .update(publishingSessions)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(publishingSessions.id, id));
}

export async function addSessionPhoto(
  sessionId: number,
  storageKey: string,
  width: number,
  height: number,
  orderIndex: number,
): Promise<SessionPhotoRecord> {
  const inserted = await db
    .insert(sessionPhotos)
    .values({
      sessionId,
      storageKey,
      originalWidth: width,
      originalHeight: height,
      orderIndex,
      status: 'PENDING',
    })
    .returning();
  const row = inserted[0];
  return {
    id: row.id,
    sessionId: row.sessionId,
    storageKey: row.storageKey,
    originalWidth: row.originalWidth,
    originalHeight: row.originalHeight,
    orderIndex: row.orderIndex,
    generatedImageKey: row.generatedImageKey,
    status: row.status,
    errorMessage: row.errorMessage,
  };
}

export async function listSessionPhotos(
  sessionId: number,
): Promise<SessionPhotoRecord[]> {
  const rows = await db
    .select()
    .from(sessionPhotos)
    .where(eq(sessionPhotos.sessionId, sessionId))
    .orderBy(asc(sessionPhotos.orderIndex), asc(sessionPhotos.id));
  return rows.map((row) => ({
    id: row.id,
    sessionId: row.sessionId,
    storageKey: row.storageKey,
    originalWidth: row.originalWidth,
    originalHeight: row.originalHeight,
    orderIndex: row.orderIndex,
    generatedImageKey: row.generatedImageKey,
    status: row.status,
    errorMessage: row.errorMessage,
  }));
}

export async function updateSessionPhoto(
  id: number,
  patch: Partial<{
    generatedImageKey: string | null;
    status: string;
    errorMessage: string | null;
  }>,
): Promise<void> {
  await db.update(sessionPhotos).set(patch).where(eq(sessionPhotos.id, id));
}

export async function listPublishingDestinations(
  includeInactive = false,
): Promise<PublishingDestinationRecord[]> {
  const conditions = includeInactive ? [] : [eq(publishingDestinations.isActive, true)];
  const query =
    conditions.length > 0
      ? db
          .select()
          .from(publishingDestinations)
          .where(and(...conditions))
          .orderBy(publishingDestinations.name)
      : db.select().from(publishingDestinations).orderBy(publishingDestinations.name);
  const rows = await query;
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    chatId: row.chatId,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function createPublishingDestination(
  name: string,
  chatId: string,
  createdByUserId: number | null,
): Promise<PublishingDestinationRecord> {
  const inserted = await db
    .insert(publishingDestinations)
    .values({ name, chatId, createdByUserId, isActive: true })
    .returning();
  const row = inserted[0];
  return {
    id: row.id,
    name: row.name,
    chatId: row.chatId,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function deletePublishingDestination(id: number): Promise<boolean> {
  const deleted = await db
    .delete(publishingDestinations)
    .where(eq(publishingDestinations.id, id))
    .returning({ id: publishingDestinations.id });
  return deleted.length > 0;
}

export async function listRecentPublishingSessions(
  adminUserId: number | null,
  limit = 10,
): Promise<PublishingSessionRecord[]> {
  const condition = adminUserId
    ? eq(publishingSessions.adminUserId, adminUserId)
    : undefined;
  const query = condition
    ? db
        .select()
        .from(publishingSessions)
        .where(condition)
        .orderBy(desc(publishingSessions.createdAt))
        .limit(limit)
    : db
        .select()
        .from(publishingSessions)
        .orderBy(desc(publishingSessions.createdAt))
        .limit(limit);
  const rows = await query;
  return rows.map((row) => ({
    id: row.id,
    adminUserId: row.adminUserId,
    status: row.status,
    activeTemplateId: row.activeTemplateId,
    destinationId: row.destinationId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  }));
}
