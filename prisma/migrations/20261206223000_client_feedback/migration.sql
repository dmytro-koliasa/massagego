-- Private masseur tags about a client (#284). Not shown on public pages.

CREATE TABLE "ClientFeedback" (
    "id" TEXT NOT NULL,
    "masseurId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "tags" TEXT NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientFeedback_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ClientFeedback_masseurId_clientId_key" ON "ClientFeedback"("masseurId", "clientId");

CREATE INDEX "ClientFeedback_clientId_idx" ON "ClientFeedback"("clientId");

ALTER TABLE "ClientFeedback" ADD CONSTRAINT "ClientFeedback_masseurId_fkey" FOREIGN KEY ("masseurId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ClientFeedback" ADD CONSTRAINT "ClientFeedback_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
