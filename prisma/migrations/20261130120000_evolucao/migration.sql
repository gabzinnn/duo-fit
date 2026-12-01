-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN "altura" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "ParametroUsuario" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "chave" TEXT,
    "nome" TEXT NOT NULL,
    "unidade" TEXT NOT NULL,
    "meta" DOUBLE PRECISION,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ParametroUsuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Medicao" (
    "id" SERIAL NOT NULL,
    "parametroId" INTEGER NOT NULL,
    "valor" DOUBLE PRECISION NOT NULL,
    "data" DATE NOT NULL,

    CONSTRAINT "Medicao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ParametroUsuario_usuarioId_chave_key" ON "ParametroUsuario"("usuarioId", "chave");

-- CreateIndex
CREATE UNIQUE INDEX "Medicao_parametroId_data_key" ON "Medicao"("parametroId", "data");

-- AddForeignKey
ALTER TABLE "ParametroUsuario" ADD CONSTRAINT "ParametroUsuario_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Medicao" ADD CONSTRAINT "Medicao_parametroId_fkey" FOREIGN KEY ("parametroId") REFERENCES "ParametroUsuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
