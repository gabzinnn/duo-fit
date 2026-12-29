-- CreateEnum
CREATE TYPE "EtapaSuplemento" AS ENUM ('JEJUM', 'ALMOCO', 'JANTA', 'CEIA');

-- CreateTable
CREATE TABLE "Suplemento" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "nome" TEXT NOT NULL,
    "dose" TEXT,
    "etapa" "EtapaSuplemento" NOT NULL,
    "inicio" DATE NOT NULL,
    "fim" DATE,

    CONSTRAINT "Suplemento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SuplementoTomado" (
    "suplementoId" INTEGER NOT NULL,
    "data" DATE NOT NULL,

    CONSTRAINT "SuplementoTomado_pkey" PRIMARY KEY ("suplementoId","data")
);

-- CreateTable
CREATE TABLE "LimiteSuplemento" (
    "usuarioId" INTEGER NOT NULL,
    "etapa" "EtapaSuplemento" NOT NULL,
    "hora" TEXT NOT NULL,

    CONSTRAINT "LimiteSuplemento_pkey" PRIMARY KEY ("usuarioId","etapa")
);

-- CreateIndex
CREATE INDEX "Suplemento_usuarioId_idx" ON "Suplemento"("usuarioId");

-- AddForeignKey
ALTER TABLE "Suplemento" ADD CONSTRAINT "Suplemento_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SuplementoTomado" ADD CONSTRAINT "SuplementoTomado_suplementoId_fkey" FOREIGN KEY ("suplementoId") REFERENCES "Suplemento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LimiteSuplemento" ADD CONSTRAINT "LimiteSuplemento_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Valter (assistente) também lê os suplementos
GRANT SELECT ON "Suplemento", "SuplementoTomado", "LimiteSuplemento" TO duofit_leitura;
