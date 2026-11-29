import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { verifyPassword } from './auth.js';
import { sanitizeUser } from './access.js';
import { config } from './config.js';
import { RepositoryStore } from './store.js';

test('repository seeds metadata, credentials, and upload folders', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'paperlesslink-store-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const repository = new RepositoryStore(path.join(root, 'data'), path.join(root, 'uploads'));
  repository.init();

  assert.equal(repository.users().length, 5);
  assert.equal(repository.data.folders.length, 6);
  assert.equal(repository.data.documents.length, 12);
  assert.ok(repository.data.activities.length > 0);
  assert.ok(fs.existsSync(repository.dbPath));
  assert.ok(fs.existsSync(repository.uploadsDir));

  const admin = repository.users().find((user) => user.id === 'usr-elena');
  assert.ok(admin);
  assert.equal(verifyPassword(config.demoPassword, admin), true);
  assert.equal(verifyPassword(`${config.demoPassword}-wrong`, admin), false);

  const publicAdmin = sanitizeUser(admin);
  assert.equal('passwordHash' in publicAdmin, false);
  assert.equal('passwordSalt' in publicAdmin, false);

  const folderIds = new Set(repository.data.folders.map((folder) => folder.id));
  const userIds = new Set(repository.users().map((user) => user.id));
  for (const document of repository.data.documents) {
    assert.ok(folderIds.has(document.folderId), `${document.id} has a valid folder`);
    assert.ok(userIds.has(document.ownerId), `${document.id} has a valid owner`);
    assert.equal(document.hasStoredFile, undefined);
  }

  repository.update((db) => {
    db.documents = [];
  });
  assert.equal(repository.data.documents.length, 0);
  repository.reset();
  assert.equal(repository.data.documents.length, 12);
});
