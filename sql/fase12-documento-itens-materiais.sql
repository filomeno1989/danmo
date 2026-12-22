-- ================================================================
-- PORTAL DANMO - Correcção: gravar MATERIAIS na Faturação
-- (erro visto no ecrã: new row for relation "documento_itens"
--  violates check constraint "documento_itens_item_tipo_check")
-- ----------------------------------------------------------------
-- COMO CORRER (uma unica vez, ~30 segundos):
--   1. Abre o Supabase (supabase.com/dashboard) > o teu projecto
--   2. Menu lateral: SQL Editor > New query
--   3. Cola TODO este ficheiro e clica em RUN
--   4. Espera a mensagem verde de sucesso
--
-- O QUE ACONTECIA:
--   A tabela documento_itens nasceu com uma regra (CHECK) que só
--   aceitava os tipos de linha antigos. Quando o editor passou a
--   gravar linhas de MATERIAL do stock (item_tipo 'material'), a
--   base recusava a gravação inteira e aparecia o erro
--   "...violates check constraint documento_itens_item_tipo_check".
--   Nada ficava gravado (ou ficava só o cabeçalho, sem linhas).
--
-- O QUE ISTO FAZ:
--   Substitui a regra antiga por uma nova que aceita os TRÊS tipos
--   que o editor usa hoje:
--     mao              -> mão-de-obra (técnico + horas + tarifa)
--     material         -> material faturado (do catálogo do Stock)
--     material_cliente -> material fornecido pelo cliente (valor 0,
--                         sai no Anexo de Material na impressão)
--
-- SEGURANÇA: pode correr-se mais do que uma vez sem partir nada
-- (só troca a regra; não toca em dados).
-- ================================================================

-- 1) Tira a regra antiga (se existir)
alter table public.documento_itens
  drop constraint if exists documento_itens_item_tipo_check;

-- 2) Põe a regra nova, com os três tipos de linha
alter table public.documento_itens
  add constraint documento_itens_item_tipo_check
  check (item_tipo in ('mao', 'material', 'material_cliente'));

-- 3) Confirmação: deve listar a regra nova
select conname, pg_get_constraintdef(oid) as regra
  from pg_constraint
 where conrelid = 'public.documento_itens'::regclass
   and conname = 'documento_itens_item_tipo_check';
