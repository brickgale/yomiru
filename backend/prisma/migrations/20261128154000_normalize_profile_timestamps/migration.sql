-- Prisma stores SQLite DateTime as integer Unix milliseconds, but the initial
-- profiles migration inserted ISO-8601 text for the default profile. SQLite
-- sorts integers before text, so the oldest profile appeared last.

UPDATE "Profile"
SET
  "createdAt" = CAST(strftime('%s', replace(replace(CAST("createdAt" AS TEXT), 'T', ' '), 'Z', '')) AS INTEGER) * 1000,
  "updatedAt" = CAST(strftime('%s', replace(replace(CAST("updatedAt" AS TEXT), 'T', ' '), 'Z', '')) AS INTEGER) * 1000
WHERE typeof("createdAt") = 'text'
   OR typeof("updatedAt") = 'text';
