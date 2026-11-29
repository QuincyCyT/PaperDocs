import 'dotenv/config';
import path from 'node:path';

const backendRoot = path.resolve(import.meta.dirname, '..');

function envBoolean(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  return !['0', 'false', 'no', 'off'].includes(raw.trim().toLowerCase());
}

function envInteger(name: string, fallback: number): number {
  const parsed = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function resolveFromBackend(value: string | undefined, fallback: string): string {
  return path.resolve(backendRoot, value?.trim() || fallback);
}

export const config = {
  backendRoot,
  port: envInteger('PORT', 4000),
  clientOrigins: (process.env.CLIENT_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  dataDir: resolveFromBackend(process.env.DATA_DIR, 'data'),
  uploadsDir: resolveFromBackend(process.env.UPLOADS_DIR, 'uploads'),
  demoPassword: process.env.DEMO_PASSWORD?.trim() || 'paperless123',
  allowDemoSwitch: envBoolean('ALLOW_DEMO_SWITCH', true),
  allowDemoReset: envBoolean('ALLOW_DEMO_RESET', true),
  sessionTtlMs: Math.max(1, envInteger('SESSION_TTL_HOURS', 12)) * 60 * 60 * 1000,
  maxUploadBytes: Math.max(1, envInteger('MAX_UPLOAD_MB', 25)) * 1024 * 1024,
  maxUploadFiles: Math.max(1, envInteger('MAX_UPLOAD_FILES', 10)),
};
