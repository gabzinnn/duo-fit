// Barreira extra ao papel duofit_leitura: só um SELECT, e só com funções desta lista. Sem isso, set_config()
// e query_to_xml() poderiam trocar o papel dentro da própria consulta.
const PERMITIDAS = new Set([
    // palavras-chave que aparecem antes de "("
    "select", "from", "where", "in", "as", "and", "or", "not", "on", "over", "filter", "exists", "any", "all", "values",
    "using", "by", "when", "then", "else", "case", "join", "lateral", "union", "having", "group", "within", "distinct",
    "between", "like", "ilike", "interval", "materialized", "limit", "offset", "partition", "except", "intersect",
    // tipos com precisão
    "numeric", "decimal", "varchar", "timestamp",
    // funções
    "sum", "count", "avg", "min", "max", "round", "floor", "ceil", "ceiling", "abs", "power", "sqrt", "greatest", "least",
    "coalesce", "nullif", "cast", "date", "date_trunc", "date_part", "extract", "to_char", "to_date", "make_date", "age", "now",
    "generate_series", "unnest", "array", "array_agg", "string_agg", "lower", "upper", "initcap", "trim", "length", "concat",
    "substring", "replace", "split_part", "left", "right", "position", "row_number", "rank", "dense_rank", "lag", "lead",
    "first_value", "last_value", "ntile", "percentile_cont", "percentile_disc", "stddev", "variance", "corr", "regr_slope",
    "bool_and", "bool_or", "mod", "unaccent",
])

/** Devolve a consulta limpa ou lança com o motivo (a mensagem volta para o modelo corrigir). */
export function validarSql(entrada: string): string {
    const sql = entrada.trim().replace(/;\s*$/, "")
    if (!/^(select|with)\b/i.test(sql)) throw new Error("Use apenas uma consulta SELECT (ou WITH ... SELECT).")
    if (/;|--|\/\*|\$|\\|\bu&|\be'/i.test(sql)) throw new Error("Não use ;, comentários, $, barra invertida nem strings E''/U&''.")
    // Tira textos e identificadores entre aspas, menos o identificador que está sendo chamado como função
    const semTextos = sql.replace(/'(?:[^']|'')*'|"[^"]*"/g, (trecho, inicio: number) =>
        trecho[0] === '"' && /^\s*\(/.test(sql.slice(inicio + trecho.length)) ? trecho.slice(1, -1) : "''"
    )
    for (const [, nome] of semTextos.matchAll(/([\p{L}_][\p{L}\p{N}_]*)\s*\(/gu)) {
        if (!PERMITIDAS.has(nome.toLowerCase())) throw new Error(`Função não permitida: ${nome}.`)
    }
    return sql
}
