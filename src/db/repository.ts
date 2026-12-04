import { db } from './index.ts';
import {
  users,
  documents,
  processingJobs,
  aiInteractions,
  systemSettings,
  auditLogs,
} from './schema.ts';
import { desc, eq, and, sql } from 'drizzle-orm';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName = '',
  forcedRole?: string
) {
  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (existing.length > 0) {
      const updates: Partial<typeof users.$inferInsert> = {
        email,
        lastActiveAt: new Date(),
      };
      if (displayName && !existing[0].displayName) {
        updates.displayName = displayName;
      }
      if (forcedRole === 'admin' && existing[0].role !== 'admin') {
        updates.role = 'admin';
      }
      const updated = await db
        .update(users)
        .set(updates)
        .where(eq(users.uid, uid))
        .returning();
      return updated[0];
    }

    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
        role: forcedRole || 'user',
        plan: 'free',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          lastActiveAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Failed to synchronize user profile.', { cause: error });
  }
}

export async function getUserByUid(uid: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('Database query failed in getUserByUid:', error);
    throw new Error('Failed to load user profile.', { cause: error });
  }
}

export async function createDocumentRecord(input: {
  userUid: string;
  fileKey: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  status: string;
  sourceTool: string;
  expiresAt: Date;
}) {
  try {
    const rows = await db.insert(documents).values(input).returning();
    if (input.userUid && !input.userUid.startsWith('guest:')) {
      await db
        .update(users)
        .set({
          storageBytesUsed: sql`${users.storageBytesUsed} + ${input.sizeBytes}`,
          lastActiveAt: new Date(),
        })
        .where(eq(users.uid, input.userUid));
    }
    return rows[0];
  } catch (error) {
    console.error('Database query failed in createDocumentRecord:', error);
    throw new Error('Failed to save document metadata.', { cause: error });
  }
}

export async function listDocumentsForUser(userUid: string) {
  try {
    return await db
      .select()
      .from(documents)
      .where(eq(documents.userUid, userUid))
      .orderBy(desc(documents.createdAt))
      .limit(100);
  } catch (error) {
    console.error('Database query failed in listDocumentsForUser:', error);
    throw new Error('Failed to load workspace documents.', { cause: error });
  }
}

export async function renameDocumentForUser(
  userUid: string,
  fileKey: string,
  newName: string
) {
  try {
    const rows = await db
      .update(documents)
      .set({ name: newName })
      .where(and(eq(documents.fileKey, fileKey), eq(documents.userUid, userUid)))
      .returning();
    return rows[0] || null;
  } catch (error) {
    console.error('Database query failed in renameDocumentForUser:', error);
    throw new Error('Failed to rename document.', { cause: error });
  }
}

export async function deleteDocumentForUser(userUid: string, fileKey: string) {
  try {
    const rows = await db
      .delete(documents)
      .where(and(eq(documents.fileKey, fileKey), eq(documents.userUid, userUid)))
      .returning();
    return rows[0] || null;
  } catch (error) {
    console.error('Database query failed in deleteDocumentForUser:', error);
    throw new Error('Failed to delete document.', { cause: error });
  }
}

export async function getDocumentByKey(fileKey: string) {
  try {
    const rows = await db
      .select()
      .from(documents)
      .where(eq(documents.fileKey, fileKey))
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('Database query failed in getDocumentByKey:', error);
    throw new Error('Failed to fetch document record.', { cause: error });
  }
}

export async function recordProcessingJob(input: {
  userUid: string;
  toolId: string;
  toolName: string;
  inputFileNames: string[];
  outputFileName: string;
  outputFileKey: string;
  inputBytes: number;
  outputBytes: number;
  durationMs: number;
  status: 'completed' | 'failed';
  errorMessage?: string;
}) {
  try {
    const rows = await db
      .insert(processingJobs)
      .values({
        userUid: input.userUid,
        toolId: input.toolId,
        toolName: input.toolName,
        inputFileNames: JSON.stringify(input.inputFileNames),
        outputFileName: input.outputFileName,
        outputFileKey: input.outputFileKey,
        inputBytes: input.inputBytes,
        outputBytes: input.outputBytes,
        durationMs: input.durationMs,
        status: input.status,
        errorMessage: input.errorMessage || '',
      })
      .returning();

    if (input.userUid && !input.userUid.startsWith('guest:')) {
      await db
        .update(users)
        .set({
          jobsProcessed: sql`${users.jobsProcessed} + 1`,
          lastActiveAt: new Date(),
        })
        .where(eq(users.uid, input.userUid));
    }
    return rows[0];
  } catch (error) {
    console.error('Database query failed in recordProcessingJob:', error);
    throw new Error('Failed to log processing job.', { cause: error });
  }
}

export async function listProcessingJobsForUser(userUid: string) {
  try {
    return await db
      .select()
      .from(processingJobs)
      .where(eq(processingJobs.userUid, userUid))
      .orderBy(desc(processingJobs.createdAt))
      .limit(50);
  } catch (error) {
    console.error('Database query failed in listProcessingJobsForUser:', error);
    throw new Error('Failed to load processing history.', { cause: error });
  }
}

export async function recordAiInteraction(input: {
  userUid: string;
  documentName: string;
  action: string;
  model: string;
  promptPreview: string;
  tokensApprox: number;
  status: string;
}) {
  try {
    const rows = await db.insert(aiInteractions).values(input).returning();
    if (input.userUid && !input.userUid.startsWith('guest:')) {
      await db
        .update(users)
        .set({
          aiRequestsUsed: sql`${users.aiRequestsUsed} + 1`,
          lastActiveAt: new Date(),
        })
        .where(eq(users.uid, input.userUid));
    }
    return rows[0];
  } catch (error) {
    console.error('Database query failed in recordAiInteraction:', error);
    throw new Error('Failed to record AI interaction.', { cause: error });
  }
}

export async function recordAuditLog(
  level: 'info' | 'warn' | 'error' | 'security',
  event: string,
  actorUid: string,
  details: string
) {
  try {
    const rows = await db
      .insert(auditLogs)
      .values({ level, event, actorUid, details })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Database query failed in recordAuditLog:', error);
    return null;
  }
}

export const DEFAULT_SYSTEM_SETTINGS = {
  aiModel: 'gemini-4-hydrogen',
  retentionHours: 24,
  maxUploadMbFree: 25,
  maxUploadMbPro: 200,
  dailyJobsFree: 25,
  dailyAiFree: 20,
  pricing: {
    freePrice: 0,
    proPriceMonthly: 14,
    teamPriceMonthly: 39,
  },
};

export async function getSystemSettings(): Promise<typeof DEFAULT_SYSTEM_SETTINGS> {
  try {
    const rows = await db
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.settingKey, 'platform_config'))
      .limit(1);
    if (rows.length === 0) {
      return DEFAULT_SYSTEM_SETTINGS;
    }
    return { ...DEFAULT_SYSTEM_SETTINGS, ...JSON.parse(rows[0].settingValue) };
  } catch (error) {
    console.error('Database query failed in getSystemSettings:', error);
    return DEFAULT_SYSTEM_SETTINGS;
  }
}

export async function updateSystemSettings(
  nextConfig: Partial<typeof DEFAULT_SYSTEM_SETTINGS>,
  updatedBy: string
) {
  try {
    const current = await getSystemSettings();
    const merged = { ...current, ...nextConfig };
    const valueStr = JSON.stringify(merged);
    await db
      .insert(systemSettings)
      .values({
        settingKey: 'platform_config',
        settingValue: valueStr,
        updatedBy,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: systemSettings.settingKey,
        set: {
          settingValue: valueStr,
          updatedBy,
          updatedAt: new Date(),
        },
      });
    return merged;
  } catch (error) {
    console.error('Database query failed in updateSystemSettings:', error);
    throw new Error('Failed to save system settings.', { cause: error });
  }
}

export async function getAdminAnalytics() {
  try {
    const allUsers = await db.select().from(users).orderBy(desc(users.createdAt)).limit(100);
    const recentJobs = await db
      .select()
      .from(processingJobs)
      .orderBy(desc(processingJobs.createdAt))
      .limit(100);
    const allDocs = await db.select().from(documents).orderBy(desc(documents.createdAt)).limit(100);
    const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(60);
    const aiLogs = await db
      .select()
      .from(aiInteractions)
      .orderBy(desc(aiInteractions.createdAt))
      .limit(50);

    const totalStorageBytes = allDocs.reduce((acc, d) => acc + (d.sizeBytes || 0), 0);
    const failedJobs = recentJobs.filter((j) => j.status === 'failed');

    const toolUsageMap: Record<string, { toolId: string; toolName: string; count: number }> = {};
    for (const job of recentJobs) {
      if (!toolUsageMap[job.toolId]) {
        toolUsageMap[job.toolId] = { toolId: job.toolId, toolName: job.toolName, count: 0 };
      }
      toolUsageMap[job.toolId].count += 1;
    }

    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const activeUsersCount = allUsers.filter(
      (u) => u.lastActiveAt && new Date(u.lastActiveAt).getTime() >= oneDayAgo
    ).length;

    return {
      totalUsers: allUsers.length,
      activeUsers: activeUsersCount,
      totalJobs: recentJobs.length,
      failedJobsCount: failedJobs.length,
      totalStorageBytes,
      totalAiRequests: aiLogs.length,
      users: allUsers,
      recentJobs,
      failedJobs,
      toolUsage: Object.values(toolUsageMap).sort((a, b) => b.count - a.count),
      auditLogs: logs,
    };
  } catch (error) {
    console.error('Database query failed in getAdminAnalytics:', error);
    throw new Error('Failed to load admin analytics.', { cause: error });
  }
}

export async function adminUpdateUserPlanAndRole(
  targetUid: string,
  updates: { plan?: string; role?: string }
) {
  try {
    const rows = await db
      .update(users)
      .set(updates)
      .where(eq(users.uid, targetUid))
      .returning();
    return rows[0] || null;
  } catch (error) {
    console.error('Database query failed in adminUpdateUserPlanAndRole:', error);
    throw new Error('Failed to update user account.', { cause: error });
  }
}
