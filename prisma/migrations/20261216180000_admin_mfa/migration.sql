-- CreateTable
CREATE TABLE "AdminMfa" (
    "userId" TEXT NOT NULL,
    "secretCiphertext" TEXT,
    "pendingSecretCiphertext" TEXT,
    "pendingExpiresAt" TIMESTAMP(3),
    "lastAcceptedStep" BIGINT,
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AdminMfa_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "AdminMfaRecoveryCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "digest" TEXT NOT NULL,

    CONSTRAINT "AdminMfaRecoveryCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminMfaSetupUse" (
    "digest" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminMfaSetupUse_pkey" PRIMARY KEY ("digest")
);

-- CreateIndex
CREATE UNIQUE INDEX "AdminMfaRecoveryCode_digest_key" ON "AdminMfaRecoveryCode"("digest");

-- CreateIndex
CREATE INDEX "AdminMfaRecoveryCode_userId_idx" ON "AdminMfaRecoveryCode"("userId");

-- AddForeignKey
ALTER TABLE "AdminMfa" ADD CONSTRAINT "AdminMfa_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminMfaRecoveryCode" ADD CONSTRAINT "AdminMfaRecoveryCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AdminMfa"("userId") ON DELETE CASCADE ON UPDATE CASCADE;
