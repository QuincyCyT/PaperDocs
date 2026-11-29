import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { hashPassword } from './auth.js';
import {
  INITIAL_ACTIVITY,
  INITIAL_DOCUMENTS,
  INITIAL_FOLDERS,
  INITIAL_USERS,
} from './data/seedData.js';
import type { ActivityAction, ActivityEntry, Database, StoredUser, UserAccount } from './types.js';

const SCHEMA_VERSION = 1 as const;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function buildSeedDatabase(): Database {
  const users: StoredUser[] = INITIAL_USERS.map((user) => ({
    ...clone(user),
    ...hashPassword(config.demoPassword),
  }));

  return {
    schemaVersion: SCHEMA_VERSION,
    users,
    folders: clone(INITIAL_FOLDERS),
    documents: clone(INITIAL_DOCUMENTS),
    activities: clone(INITIAL_ACTIVITY),
  };
}

export class RepositoryStore {
  readonly dataDir: string;
  readonly uploadsDir: string;
  readonly dbPath: string;
  private db!: Database;

  constructor(dataDir = config.dataDir, uploadsDir = config.uploadsDir) {
    this.dataDir = dataDir;
    this.uploadsDir = uploadsDir;
    this.dbPath = path.join(dataDir, 'repository.json');
  }

  init(): void {
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.mkdirSync(this.uploadsDir, { recursive: true });

    if (!fs.existsSync(this.dbPath)) {
      this.db = buildSeedDatabase();
      this.save();
      return;
    }

    const raw = fs.readFileSync(this.dbPath, 'utf8');
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(`Repository data at ${this.dbPath} is not valid JSON.`);
    }
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      (parsed as Database).schemaVersion !== SCHEMA_VERSION ||
      !Array.isArray((parsed as Database).users) ||
      !Array.isArray((parsed as Database).folders) ||
      !Array.isArray((parsed as Database).documents) ||
      !Array.isArray((parsed as Database).activities)
    ) {
      throw new Error(`Repository data at ${this.dbPath} has an unsupported shape.`);
    }
    this.db = parsed as Database;
  }

  get data(): Database {
    return this.db;
  }

  users(): StoredUser[] {
    return this.db.users;
  }

  save(): void {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const tempPath = `${this.dbPath}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(this.db, null, 2), 'utf8');
    fs.renameSync(tempPath, this.dbPath);
  }

  update<T>(mutator: (db: Database) => T): T {
    const result = mutator(this.db);
    this.save();
    return result;
  }

  reset(): Database {
    this.db = buildSeedDatabase();
    this.save();
    fs.rmSync(this.uploadsDir, { recursive: true, force: true });
    fs.mkdirSync(this.uploadsDir, { recursive: true });
    return this.db;
  }

  addActivity(
    actor: UserAccount,
    action: ActivityAction,
    targetName: string,
    details: string,
    recordId?: string
  ): ActivityEntry {
    const entry: ActivityEntry = {
      id: `act-${randomUUID()}`,
      timestamp: new Date().toISOString(),
      actorId: actor.id,
      workstationId: actor.workstationId,
      action,
      targetName,
      details,
      ...(recordId ? { recordId } : {}),
    };
    this.db.activities.unshift(entry);
    return entry;
  }

  filePathFor(documentId: string, fileName: string): string {
    const ext =
      fileName
        .split('.')
        .pop()
        ?.toLowerCase()
        .replace(/[^a-z0-9]/g, '') ?? 'bin';
    return path.join(this.uploadsDir, `${documentId}.${ext || 'bin'}`);
  }
}

export const store = new RepositoryStore();
