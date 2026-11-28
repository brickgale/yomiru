-- CreateTable
CREATE TABLE "Profile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "initials" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "pinHash" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- Default profile so existing history, bookmarks, and progress stay reachable.
INSERT INTO "Profile" ("id", "name", "initials", "color", "pinHash", "createdAt", "updatedAt")
VALUES ('00000000-0000-4000-8000-000000000001', 'Default', 'D', '#197a7a', NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- AlterTable
ALTER TABLE "AppSettings" ADD COLUMN "activeProfileId" TEXT;
UPDATE "AppSettings" SET "activeProfileId" = '00000000-0000-4000-8000-000000000001' WHERE "id" = 1;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

CREATE TABLE "new_ReadingHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "mangaId" TEXT NOT NULL,
    "chapterPath" TEXT NOT NULL,
    "pageNumber" INTEGER NOT NULL,
    "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReadingHistory_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReadingHistory_mangaId_fkey" FOREIGN KEY ("mangaId") REFERENCES "Manga" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_ReadingHistory" ("id", "profileId", "mangaId", "chapterPath", "pageNumber", "timestamp")
SELECT "id", '00000000-0000-4000-8000-000000000001', "mangaId", "chapterPath", "pageNumber", "timestamp" FROM "ReadingHistory";
DROP TABLE "ReadingHistory";
ALTER TABLE "new_ReadingHistory" RENAME TO "ReadingHistory";
CREATE INDEX "ReadingHistory_mangaId_idx" ON "ReadingHistory"("mangaId");
CREATE INDEX "ReadingHistory_timestamp_idx" ON "ReadingHistory"("timestamp");
CREATE INDEX "ReadingHistory_profileId_idx" ON "ReadingHistory"("profileId");

CREATE TABLE "new_Bookmark" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "mangaId" TEXT NOT NULL,
    "chapterPath" TEXT NOT NULL,
    "pageNumber" INTEGER NOT NULL,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Bookmark_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Bookmark_mangaId_fkey" FOREIGN KEY ("mangaId") REFERENCES "Manga" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Bookmark" ("id", "profileId", "mangaId", "chapterPath", "pageNumber", "note", "createdAt")
SELECT "id", '00000000-0000-4000-8000-000000000001', "mangaId", "chapterPath", "pageNumber", "note", "createdAt" FROM "Bookmark";
DROP TABLE "Bookmark";
ALTER TABLE "new_Bookmark" RENAME TO "Bookmark";
CREATE INDEX "Bookmark_mangaId_idx" ON "Bookmark"("mangaId");
CREATE INDEX "Bookmark_profileId_idx" ON "Bookmark"("profileId");

CREATE TABLE "new_ReadingProgress" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "profileId" TEXT NOT NULL,
    "mangaId" TEXT NOT NULL,
    "lastChapterPath" TEXT NOT NULL,
    "lastPageNumber" INTEGER NOT NULL,
    "farthestChapterPath" TEXT NOT NULL,
    "farthestPageNumber" INTEGER NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ReadingProgress_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReadingProgress_mangaId_fkey" FOREIGN KEY ("mangaId") REFERENCES "Manga" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_ReadingProgress" ("id", "profileId", "mangaId", "lastChapterPath", "lastPageNumber", "farthestChapterPath", "farthestPageNumber", "updatedAt")
SELECT "id", '00000000-0000-4000-8000-000000000001', "mangaId", "lastChapterPath", "lastPageNumber", "farthestChapterPath", "farthestPageNumber", "updatedAt" FROM "ReadingProgress";
DROP TABLE "ReadingProgress";
ALTER TABLE "new_ReadingProgress" RENAME TO "ReadingProgress";
CREATE UNIQUE INDEX "ReadingProgress_profileId_mangaId_key" ON "ReadingProgress"("profileId", "mangaId");
CREATE INDEX "ReadingProgress_profileId_idx" ON "ReadingProgress"("profileId");

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
