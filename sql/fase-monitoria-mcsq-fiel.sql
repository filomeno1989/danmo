-- ================================================================
-- PORTAL DANMO (nova geracao) - MONITORIA CDM, FASE 2 (MCSQ FIEL)
-- ----------------------------------------------------------------
-- COMO CORRER (uma unica vez, ~30 segundos):
--   1. Abre o Supabase (supabase.com/dashboard) > o teu projecto
--   2. Menu lateral: SQL Editor > New query
--   3. Cola TODO este ficheiro e clica em RUN
--   4. Espera a mensagem verde de sucesso
--
-- ATENCAO: correr DEPOIS do fase-monitoria-cdm.sql (fase 1) - este
-- ficheiro ajusta as tabelas que a fase 1 criou.
-- SEGURANCA: pode correr-se mais do que uma vez sem partir nada
-- ("if not exists" / "if exists" em tudo).
--
-- O QUE ISTO ACTIVA (o MCSQ fiel ao papel da Cornelder):
--   A leitura do modelo original (Service Annual Spreader) mostrou
--   duas diferencas em relacao ao que a fase 1 adivinhou:
--
--   1) A DESCRICAO DA ORDEM DE SERVICO e uma tabela de linhas
--      numeradas (Sequencia 1-5), cada linha com a SUA RUBRICA
--      (as iniciais de quem escreveu). Nasce a tabela
--      monitoria_mcsq_descricoes (1 linha do papel = 1 linha da
--      tabela). A rubrica o servidor poe sozinho: e do utilizador
--      com sessao (a excecao combinada: nada se puxa, excepto a
--      rubrica).
--
--   2) O DIARIO DE MATERIAIS tem as colunas exactas do papel:
--      Data | Cod. | Descricao | Qty | Rubrica (nao unidade/
--      observacao como estava). As colunas adivinhadas saem e
--      entram as do papel - tabelas novas, sem dados, zero risco.
--
--   O resto bate certo com a fase 1: Diario de Pessoal (Sequencia,
--   Nome, Caracha, Empresa), Tabela das Avarias (Motivo, Causa,
--   Solucao, Consequencia) e as 4 assinaturas no monitoria_mcsq.
--
--   3) A CRIACAO COMPLETA: o preenchimento do MCSQ agora abre as duas
--      frentes de uma vez. A ordem do Monitoria passa a ter a coluna
--      os_oficina_id para guardar a OS que nasce la na oficina
--      (mesma maquina, mesma avaria), evitando criar duas vezes.
-- ================================================================

-- 1) LINHAS DA DESCRICAO DA ORDEM (Sequencia 1-5 + Rubrica) ------
create table if not exists public.monitoria_mcsq_descricoes (
  id bigint generated always as identity primary key,
  mcsq_id bigint not null references public.monitoria_mcsq(id) on delete cascade,
  linha integer not null default 0,
  descricao text not null,
  rubrica text,
  criado_em timestamptz not null default now()
);
create index if not exists monitoria_mcsq_descricoes_mcsq_idx
  on public.monitoria_mcsq_descricoes(mcsq_id, linha);

-- 2) DIARIO DE MATERIAIS: as colunas exactas do papel -------------
--    (Data | Cod. | Descricao | Qty | Rubrica); as colunas
--    adivinhadas na fase 1 (unidade, observacao) saem - as tabelas
--    sao novas, nao ha dados, zero risco.
alter table public.monitoria_mcsq_materiais add column if not exists data date;
alter table public.monitoria_mcsq_materiais add column if not exists codigo text;
alter table public.monitoria_mcsq_materiais add column if not exists rubrica text;
alter table public.monitoria_mcsq_materiais drop column if exists unidade;
alter table public.monitoria_mcsq_materiais drop column if exists observacao;

-- 3) O LINK COM A OFICINA -----------------------------------------
--    A ordem do Monitoria guarda o id da OS que nasceu na oficina
--    quando o MCSQ foi preenchido (as duas aberturas em um so
--    preenchimento, sem duplicar trabalho).
alter table public.monitoria_ordens add column if not exists os_oficina_id bigint;
