-- ================================================================
-- PORTAL DANMO (nova geracao) - DEPARTAMENTO TECNICO: DIARIO DE BORDO
-- ----------------------------------------------------------------
-- COMO CORRER (uma unica vez, ~1 minuto):
--   1. Abre o Supabase (supabase.com/dashboard) > o teu projecto
--   2. Menu lateral: SQL Editor > New query
--   3. Cola TODO este ficheiro e clica em RUN
--   4. Espera a mensagem verde de sucesso
--
-- SEGURANCA: pode correr-se mais do que uma vez sem partir nada
-- (usa "create table if not exists").
--
-- O QUE ISTO ACTIVA (o Diario de Bordo de Viaturas do DT):
--   O papel "DIARIO DE BORDO - VIATURA LIGEIRA" (folha mensal por
--   viatura, preenchida a mao e arquivada sem nunca ser relida)
--   passa a sistema:
--
--   dt_viaturas  -> as viaturas ligeiras da empresa: marca/modelo,
--                   matricula, condutor habitual, activa (gestao
--                   propria, separada da frota de equipamentos)
--   dt_diario    -> 1 linha por viagem, as colunas do papel: data,
--                   hora de saida, km de saida, objetivo, local de
--                   saida, hora de chegada, local de chegada, km de
--                   chegada, condutor da viagem e o abastecimento
--                   (litros + valor em MTn) quando houver
--
--   O painel do DT agrega tudo isto no servidor (km por viatura,
--   litros e custo de combustivel, comparacao mes a mes) e a folha
--   fiel do papel imprime-se em /imprimir/dt-diario.
-- ================================================================

-- 1) VIATURAS -----------------------------------------------------
create table if not exists public.dt_viaturas (
  id bigint generated always as identity primary key,
  marca_modelo text not null,
  matricula text not null,
  condutor_habitual text,
  active boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint dt_viaturas_matricula_unica unique (matricula)
);

-- 2) DIARIO DE BORDO (as linhas da folha, 1 linha = 1 viagem) -----
create table if not exists public.dt_diario (
  id bigint generated always as identity primary key,
  viatura_id bigint not null references public.dt_viaturas(id) on delete cascade,
  data date not null,
  hora_saida text,
  km_saida numeric(10),
  objetivo text,
  local_saida text,
  hora_chegada text,
  local_chegada text,
  km_chegada numeric(10),
  litros numeric(8, 2),
  valor_abastecimento numeric(12, 2),
  condutor text,
  criado_por text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists dt_diario_viatura_data_idx
  on public.dt_diario(viatura_id, data);
create index if not exists dt_diario_data_idx on public.dt_diario(data);
