-- CreateTable
CREATE TABLE "awards" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "owner_id" TEXT NOT NULL,
    "member" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "service" TEXT NOT NULL,
    "created_at" TEXT NOT NULL,
    CONSTRAINT "awards_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "people" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "awards_by_member" ON "awards"("owner_id", "member");
