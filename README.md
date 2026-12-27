This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Valter (assistente de IA) e MCP

Variáveis de ambiente:

- `ANTHROPIC_API_KEY`: chat e pesquisa de macros na web (Claude Haiku 5.5)
- `GEMINI_API_KEY`: análise de foto, texto e áudio
- `AUTH_SECRET`: assina a sessão e os tokens do MCP (mínimo de 32 caracteres, ex.: `openssl rand -base64 48`). Trocar o valor derruba todas as sessões e tokens.

As consultas e gráficos usam o papel `duofit_leitura`, criado em `prisma/migrations/20261226120000_leitura_assistente`.

O servidor MCP fica em `/api/mcp` (Streamable HTTP, cabeçalho `Authorization: Bearer <token>`). Cada pessoa copia a URL e o token na tela Valter (`/assistente`).

Testes: `npx tsx src/lib/assistente/assistente.test.ts`
