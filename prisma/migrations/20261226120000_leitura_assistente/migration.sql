-- Papel sem login usado pelo assistente (SET LOCAL ROLE) para consultas livres.
-- Só enxerga o que está listado aqui: sem e-mail, sem hash de senha, sem escrita.
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'duofit_leitura') THEN
        CREATE ROLE duofit_leitura NOLOGIN;
    END IF;
END $$;

GRANT duofit_leitura TO CURRENT_USER;
GRANT USAGE ON SCHEMA public TO duofit_leitura;

GRANT SELECT ON "Exercicio", "Refeicao", "AlimentoRefeicao", "Alimento", "CaloriasDiarias",
    "PontuacaoDiaria", "Sequencia", "Desafio", "ParametroUsuario", "Medicao" TO duofit_leitura;

GRANT SELECT ("id", "nome", "cor", "metaCalorias", "metaProteinas", "metaCarboidratos", "metaGorduras", "altura")
    ON "Usuario" TO duofit_leitura;
