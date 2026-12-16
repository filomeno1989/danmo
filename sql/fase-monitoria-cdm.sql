-- ================================================================
-- PORTAL DANMO (nova geracao) - MONITORIA CDM (CLIENTE DE MONITORIA)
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
-- O QUE ISTO ACTIVA (a Monitoria das ordens de servico da CdM):
--   A disputa de sempre ("voces e que demoram" vs "voces e que nao
--   dao o numero de obra") passa a ter leitura objectiva: cada
--   estado da ordem tem UM dono claro (nos ou a CdM) e o sistema
--   guarda cada transicao com data/hora, autor e lado. Quem estiver
--   a demorar fica visivel em tempo real, sem discussao.
--
--   monitoria_ordens         -> a ordem de servico: equipamento
--                               (n de maquina), tipo de OS
--                               (corretiva/preventiva), turno, data
--                               de abertura, descricao, tempos
--                               estimados, n de obra da CdM e o
--                               estado actual (com o desde quando)
--   monitoria_ordem_estados  -> o historico: 1 linha por transicao
--                               (de estado -> para estado, nota,
--                               autor e lado responsavel). E daqui
--                               que saem os KPIs de transparencia
--                               (tempos por estado, quem demora)
--   monitoria_mcsq           -> o MCSQ de rececao (rubrica do
--                               levantamento e as 4 assinaturas; as
--                               tabelas do formulario fiel chegam na
--                               fase seguinte, atras do ficheiro)
--   monitoria_mcsq_pessoal   -> diario do pessoal (nome, caracha,
--                               empresa)
--   monitoria_mcsq_materiais -> diario de materiais (tudo manual,
--                               nada e puxado; o sistema so aprende
--                               para sugerir)
--   monitoria_mcsq_avarias   -> tabela das avarias (motivo, causa,
--                               solucao e consequencia, que quase
--                               sempre fica em branco)
--   monitoria_aprovacoes     -> cada decisao dos dois lados
--                               (aprovado/rejeitado com motivo, autor,
--                               lado e data/hora; nunca se apaga)
--
--   Estados da ordem (o ciclo da obra):
--     recebida          -> connosco, sem n de obra (bola nossa:
--                          preencher e entregar o MCSQ)
--     aguarda_obra      -> MCSQ entregue, a CdM deve atribuir o n de
--                          obra (bola deles: e o cronometro deles)
--     com_obra          -> n de obra fornecido, trabalho a andar
--                          (bola nossa)
--     operando          -> em circulacao: a maquina voltou a operar
--                          mas a obra segue aberta (bola nossa)
--     devolvida_fechar  -> devolvemos a obra a CdM para fechar
--                          (bola deles)
--     fechada           -> fechada pela CdM (fim)
-- ================================================================

-- 1) ORDENS DE SERVICO DA CDM ------------------------------------
create table if not exists public.monitoria_ordens (
  id bigint generated always as identity primary key,
  n_maquina text not null,
  equipamento text,
  tipo_os text not null check (tipo_os in ('corretiva', 'preventiva')),
  turno text not null check (turno in ('07/19', '19/07', '07/17')),
  data_abertura date not null,
  data_fecho date,
  descricao text,
  tempo_diag_horas numeric(6, 1),
  tempo_reparo_horas numeric(6, 1),
  n_obra_cdm text,
  data_obra_cdm date,
  estado text not null default 'recebida'
    check (estado in ('recebida', 'aguarda_obra', 'com_obra', 'operando', 'devolvida_fechar', 'fechada')),
  estado_desde timestamptz not null default now(),
  observacoes text,
  criado_por text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists monitoria_ordens_estado_idx
  on public.monitoria_ordens(estado);
create index if not exists monitoria_ordens_maquina_idx
  on public.monitoria_ordens(n_maquina);
create index if not exists monitoria_ordens_abertura_idx
  on public.monitoria_ordens(data_abertura);

-- 2) HISTORICO DE ESTADOS (1 linha = 1 transicao) ----------------
create table if not exists public.monitoria_ordem_estados (
  id bigint generated always as identity primary key,
  ordem_id bigint not null references public.monitoria_ordens(id) on delete cascade,
  estado text not null,
  estado_anterior text,
  nota text,
  autor text not null,
  lado text not null check (lado in ('danmo', 'cdm')),
  criado_em timestamptz not null default now()
);
create index if not exists monitoria_ordem_estados_ordem_idx
  on public.monitoria_ordem_estados(ordem_id, criado_em);
create index if not exists monitoria_ordem_estados_estado_idx
  on public.monitoria_ordem_estados(estado);

-- 3) MCSQ DE RECECAO (cabecalho do formulario) -------------------
create table if not exists public.monitoria_mcsq (
  id bigint generated always as identity primary key,
  ordem_id bigint not null references public.monitoria_ordens(id) on delete cascade,
  estado text not null default 'rascunho'
    check (estado in ('rascunho', 'entregue', 'aprovada', 'rejeitada')),
  rubrica text,
  assin_responsavel text,
  assin_tecnico_cdm text,
  assin_superintendente_cdm text,
  assin_chefe_cdm text,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint monitoria_mcsq_uma_por_ordem unique (ordem_id)
);

-- 4) DIARIO DO PESSOAL (tecnicos a trabalhar na maquina) ---------
create table if not exists public.monitoria_mcsq_pessoal (
  id bigint generated always as identity primary key,
  mcsq_id bigint not null references public.monitoria_mcsq(id) on delete cascade,
  nome text not null,
  caracha text,
  empresa text not null default 'Danmo',
  linha integer not null default 0,
  criado_em timestamptz not null default now()
);
create index if not exists monitoria_mcsq_pessoal_mcsq_idx
  on public.monitoria_mcsq_pessoal(mcsq_id, linha);

-- 5) DIARIO DE MATERIAIS (tudo manual; a fase seguinte acerta as
--    colunas exactas do papel) -----------------------------------
create table if not exists public.monitoria_mcsq_materiais (
  id bigint generated always as identity primary key,
  mcsq_id bigint not null references public.monitoria_mcsq(id) on delete cascade,
  descricao text not null,
  unidade text,
  quantidade numeric(12, 3),
  observacao text,
  linha integer not null default 0,
  criado_em timestamptz not null default now()
);
create index if not exists monitoria_mcsq_materiais_mcsq_idx
  on public.monitoria_mcsq_materiais(mcsq_id, linha);

-- 6) TABELA DAS AVARIAS (motivo, causa, solucao, consequencia) ---
create table if not exists public.monitoria_mcsq_avarias (
  id bigint generated always as identity primary key,
  mcsq_id bigint not null references public.monitoria_mcsq(id) on delete cascade,
  motivo text not null,
  causa text,
  solucao text,
  consequencia text,
  linha integer not null default 0,
  criado_em timestamptz not null default now()
);
create index if not exists monitoria_mcsq_avarias_mcsq_idx
  on public.monitoria_mcsq_avarias(mcsq_id, linha);

-- 7) APROVACOES E ASSINATURAS (decisao por etapa, imutavel) ------
create table if not exists public.monitoria_aprovacoes (
  id bigint generated always as identity primary key,
  ordem_id bigint not null references public.monitoria_ordens(id) on delete cascade,
  mcsq_id bigint references public.monitoria_mcsq(id) on delete cascade,
  etapa text not null,
  decisao text not null check (decisao in ('aprovado', 'rejeitado')),
  motivo text,
  autor text not null,
  lado text not null check (lado in ('danmo', 'cdm')),
  criado_em timestamptz not null default now()
);
create index if not exists monitoria_aprovacoes_ordem_idx
  on public.monitoria_aprovacoes(ordem_id, criado_em);
create index if not exists monitoria_aprovacoes_mcsq_idx
  on public.monitoria_aprovacoes(mcsq_id);
