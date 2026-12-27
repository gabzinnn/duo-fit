// Rodar: npx tsx src/lib/assistente/assistente.test.ts
import assert from "node:assert/strict"
import { calcularSequencia } from "../../utils/sequencia"
import { criarToken, lerToken } from "../token"
import { validarSql } from "./validar-sql"

// Sequência: registrar um dia passado preenche o buraco em vez de zerar
assert.deepEqual(calcularSequencia(["2026-12-24", "2026-12-26"]), { atual: 1, maior: 1, ultimoDia: "2026-12-26" })
assert.deepEqual(calcularSequencia(["2026-12-24", "2026-12-26", "2026-12-25", "2026-12-25"]), { atual: 3, maior: 3, ultimoDia: "2026-12-26" })
assert.deepEqual(calcularSequencia(["2025-12-30", "2025-12-31", "2026-01-01", "2026-01-05"]), { atual: 1, maior: 3, ultimoDia: "2026-01-05" })

// Token: uso, adulteração e validade
process.env.AUTH_SECRET = "x".repeat(32)
const t = criarToken("mcp", 2)
assert.equal(lerToken("mcp", t), 2)
assert.equal(lerToken("sessao", t), null)
assert.equal(lerToken("mcp", t.replace(/^2/, "1")), null)
assert.equal(lerToken("mcp", undefined), null)
assert.equal(lerToken("sessao", criarToken("sessao", 1, -1000)), null)

// SQL: aceita consultas normais, recusa escrita, vários comandos e funções perigosas
for (const ok of [
    `SELECT data, SUM("caloriasIngeridas") FILTER (WHERE "usuarioId" = 1) AS "Ana (kcal)" FROM "CaloriasDiarias" GROUP BY data ORDER BY data;`,
    `WITH d AS (SELECT (data AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo')::date AS dia FROM "Refeicao") SELECT dia, COUNT(*) FROM d GROUP BY 1`,
    `SELECT nome FROM "Alimento" WHERE nome ILIKE '%pão (de forma%' LIMIT 3`,
]) validarSql(ok)
for (const ruim of [
    `DELETE FROM "Refeicao"`,
    `SELECT 1; DROP TABLE "Refeicao"`,
    `SELECT set_config('role','postgres',true)`,
    `SELECT "set_config" ('role','postgres',true), "nome" FROM "Usuario"`,
    `SELECT query_to_xml('select senha from "Usuario"',true,false,'')`,
    `SELECT set_config/**/('role','postgres',true)`,
    `SELECT pg_catalog."pg_read_file"('/etc/passwd') AS "a"`,
    `SELECT E'\\'' || set_config('role','postgres',true)`,
]) assert.throws(() => validarSql(ruim), ruim)

console.log("assistente: ok")
