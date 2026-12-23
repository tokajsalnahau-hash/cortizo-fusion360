import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { aiAuditLogs, cadProjects, engineeringNotes, users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName = '') {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email, displayName })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName },
      })
      .returning();
    const row = result[0];
    if (!row) {
      throw new Error('User upsert returned no row.');
    }
    return row;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listCadProjectsByUid(uid: string) {
  try {
    return await db
      .select({
        id: cadProjects.id,
        name: cadProjects.name,
        clientName: cadProjects.clientName,
        paramsJson: cadProjects.paramsJson,
        createdAt: cadProjects.createdAt,
        updatedAt: cadProjects.updatedAt,
      })
      .from(cadProjects)
      .innerJoin(users, eq(cadProjects.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(cadProjects.updatedAt))
      .limit(50);
  } catch (error) {
    console.error('Database list projects failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createCadProject(
  userId: number,
  input: { name: string; clientName: string; paramsJson: string },
) {
  try {
    const [row] = await db
      .insert(cadProjects)
      .values({
        userId,
        name: input.name.slice(0, 120),
        clientName: input.clientName.slice(0, 120),
        paramsJson: input.paramsJson.slice(0, 20000),
      })
      .returning();
    return row ?? null;
  } catch (error) {
    console.error('Database create project failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteCadProjectForUser(userId: number, projectId: number) {
  try {
    const [deleted] = await db
      .delete(cadProjects)
      .where(and(eq(cadProjects.id, projectId), eq(cadProjects.userId, userId)))
      .returning();
    return Boolean(deleted);
  } catch (error) {
    console.error('Database delete project failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listAiAuditLogsByUid(uid: string) {
  try {
    return await db
      .select({
        id: aiAuditLogs.id,
        kind: aiAuditLogs.kind,
        model: aiAuditLogs.model,
        promptSummary: aiAuditLogs.promptSummary,
        resultSummary: aiAuditLogs.resultSummary,
        metadataJson: aiAuditLogs.metadataJson,
        createdAt: aiAuditLogs.createdAt,
      })
      .from(aiAuditLogs)
      .innerJoin(users, eq(aiAuditLogs.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(aiAuditLogs.createdAt))
      .limit(40);
  } catch (error) {
    console.error('Database list audit logs failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createAiAuditLog(
  userId: number,
  input: {
    kind: string;
    model: string;
    promptSummary: string;
    resultSummary: string;
    metadataJson?: string;
  },
) {
  try {
    const [row] = await db
      .insert(aiAuditLogs)
      .values({
        userId,
        kind: input.kind.slice(0, 40),
        model: input.model.slice(0, 80),
        promptSummary: input.promptSummary.slice(0, 400),
        resultSummary: input.resultSummary.slice(0, 1200),
        metadataJson: (input.metadataJson ?? '{}').slice(0, 10000),
      })
      .returning();
    return row ?? null;
  } catch (error) {
    console.error('Database create audit log failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listEngineeringNotesByUid(uid: string) {
  try {
    return await db
      .select({
        id: engineeringNotes.id,
        title: engineeringNotes.title,
        content: engineeringNotes.content,
        category: engineeringNotes.category,
        sourceTranscript: engineeringNotes.sourceTranscript,
        createdAt: engineeringNotes.createdAt,
      })
      .from(engineeringNotes)
      .innerJoin(users, eq(engineeringNotes.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(engineeringNotes.createdAt))
      .limit(50);
  } catch (error) {
    console.error('Database list engineering notes failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createEngineeringNote(
  userId: number,
  input: { title: string; content: string; category?: string; sourceTranscript?: string },
) {
  try {
    const [row] = await db
      .insert(engineeringNotes)
      .values({
        userId,
        title: input.title.slice(0, 140),
        content: input.content.slice(0, 4000),
        category: (input.category ?? 'general').slice(0, 40),
        sourceTranscript: (input.sourceTranscript ?? '').slice(0, 2000),
      })
      .returning();
    return row ?? null;
  } catch (error) {
    console.error('Database create engineering note failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteEngineeringNoteForUser(userId: number, noteId: number) {
  try {
    const [deleted] = await db
      .delete(engineeringNotes)
      .where(and(eq(engineeringNotes.id, noteId), eq(engineeringNotes.userId, userId)))
      .returning();
    return Boolean(deleted);
  } catch (error) {
    console.error('Database delete note failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
