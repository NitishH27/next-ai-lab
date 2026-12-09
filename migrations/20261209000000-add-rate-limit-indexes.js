module.exports = {
  // Better Auth's database rate limiter (lib/auth/rate-limit.ts) looks rows up by key
  // and prunes them by lastRequest.
  async up(db) {
    await db.collection('rateLimit').createIndex(
      { key: 1 },
      { unique: true, name: 'rateLimit_key_unique' },
    );
    await db.collection('rateLimit').createIndex(
      { lastRequest: 1 },
      { name: 'rateLimit_lastRequest' },
    );
  },

  async down(db) {
    try { await db.collection('rateLimit').dropIndex('rateLimit_key_unique'); } catch {}
    try { await db.collection('rateLimit').dropIndex('rateLimit_lastRequest'); } catch {}
  },
};
