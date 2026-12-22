# Cargas - Fountain

Sistema interno de controle de cargas, dividido em dois perfis de trabalho:

- **Faturamento** — processa as cargas que a Remessa importou. Emite CT-e, registra
  corte/impedimento, confirma saída e finaliza. Não importa carga.
- **Remessa** — importa as cargas e acompanha o status pelo resto do dia.

Manipulação de dados para notas fiscais de entrada e saída de materiais, sistema de devoluções 
e cargas organizados em cards e de interface intuitíva

Roda em [faturamentocc.lovable.app](https://faturamentocc.lovable.app).

## Linguagens

TanStack Start/Router, React 19, Tailwind 4, shadcn + Radix, Supabase (Postgres),
Drizzle, Vitest.
