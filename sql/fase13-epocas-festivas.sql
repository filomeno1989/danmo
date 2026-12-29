-- ================================================================
-- PORTAL DANMO (nova geracao) - Fase 13: EPOCAS FESTIVAS
-- ----------------------------------------------------------------
-- COMO CORRER (uma unica vez, ~30 segundos):
--   1. Abre o Supabase (supabase.com/dashboard) > o teu projecto
--   2. Menu lateral: SQL Editor > New query
--   3. Cola TODO este ficheiro e clica em RUN
--   4. Espera a mensagem verde de sucesso
--
-- SEGURANCA: pode correr-se mais do que uma vez sem partir nada
-- (usa "create or replace" e "on conflict do nothing"). NAO apaga
-- nem muda nenhum dado que ja consta. As epocas ficam na tabela
-- config_sistema (a mesma das fotos do login), com chaves
-- "epoca_festiva_*" - nada de tabelas novas.
--
-- O QUE ISTO ACTIVA (menu do utilizador > Definições > Épocas Festivas):
--   epocas_festivas_lista   -> lista das epocas (o portal lê para
--                              vestir o ambiente festivo)
--   epoca_festiva_guardar   -> cria/edita uma epoca (so administracao,
--                              com a chave de administracao)
--   epoca_festiva_apagar    -> apaga uma epoca (so administracao)
--   11 EPOCAS PRE-DEFINIDAS -> os feriados de Mocambique (Ano Novo,
--                              Herois, Mulher Mocambicana, Trabalhadores,
--                              Independencia, Cidade da Beira, Vitoria,
--                              Forcas Armadas, Paz e Reconciliacao, Natal)
--                              + "Natal e Fim de Ano" que entra JA ACTIVA
--                              (15 Dez a 2 Jan) para o ambiente natalicio
--                              de 2026 virar 2027. Depois basta DESLIGAR
--                              na pagina - sem tocar em codigo.
--
-- COMO FUNCIONA: cada epoca tem inicio e fim no formato MES-DIA
-- (ex.: 12-25 = 25 de Dezembro), por isso serve TODOS os anos sem
-- editar nada. Se o inicio for maior que o fim (12-15 -> 01-02), a
-- epoca VIRA O ANO, exactamente para o Natal e Fim de Ano.
-- ================================================================

-- 1) LISTA DAS EPOCAS (o portal lê; devolve os objectos guardados) --
create or replace function public.epocas_festivas_lista()
returns json
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(
    json_agg(
      cs.valor::json
      order by cs.valor::json->>'nome'
    ),
    '[]'::json
  )
    from public.config_sistema cs
   where cs.chave like 'epoca\_festiva\_%' escape '\';
$$;

-- 2) CRIAR / EDITAR UMA EPOCA - so administracao ------------------
--    p_id vazio = cria nova (o id nasce aqui); com id = edita.
create or replace function public.epoca_festiva_guardar(
  p_token text, p_chave text, p_id text, p_nome text, p_mensagem text,
  p_tema text, p_inicio text, p_fim text, p_ativa boolean, p_forcar boolean)
returns json
language plpgsql security definer set search_path = public, extensions as $$
declare
  s record;
  v_id text;
  v_chave text;
begin
  select * into s from public.sessao_utilizador(p_token);
  if s.id is null or s.nivel <> 'admin' then
    raise exception 'So a administracao pode fazer isto.';
  end if;
  if not public.chave_admin_ok(p_chave) then
    perform public.registar_acesso(s.id, s.usuario, 'chave_admin_errada', false, 'epoca_festiva_guardar');
    raise exception 'Chave de administracao errada.';
  end if;

  if p_nome is null or length(trim(p_nome)) = 0 then
    raise exception 'Escreve o nome da epoca.';
  end if;
  if p_tema is null or p_tema not in ('natal','ano_novo','feriado','beira','festa') then
    raise exception 'Tema invalido (usa natal, ano_novo, feriado, beira ou festa).';
  end if;
  if p_inicio is null or p_fim is null
     or p_inicio !~ '^\d{2}-\d{2}$'
     or p_fim !~ '^\d{2}-\d{2}$' then
    raise exception 'Datas invalidas (formato mes-dia, ex.: 12-25).';
  end if;
  if (split_part(p_inicio, '-', 1))::int not between 1 and 12
     or (split_part(p_inicio, '-', 2))::int not between 1 and 31
     or (split_part(p_fim, '-', 1))::int not between 1 and 12
     or (split_part(p_fim, '-', 2))::int not between 1 and 31 then
    raise exception 'Mes ou dia fora do intervalo.';
  end if;

  if p_id is null or length(trim(p_id)) = 0 then
    v_id := 'ep_' || replace(gen_random_uuid()::text, '-', '');
  else
    v_id := lower(regexp_replace(trim(p_id), '[^a-z0-9_-]', '', 'g'));
    if v_id = '' then
      v_id := 'ep_' || replace(gen_random_uuid()::text, '-', '');
    end if;
  end if;

  v_chave := 'epoca_festiva_' || v_id;

  insert into public.config_sistema (chave, valor)
  values (
    v_chave,
    json_build_object(
      'id', v_id,
      'nome', left(trim(p_nome), 80),
      'mensagem', coalesce(left(trim(coalesce(p_mensagem, '')), 160), ''),
      'tema', p_tema,
      'inicio', p_inicio,
      'fim', p_fim,
      'ativa', coalesce(p_ativa, false),
      'forcar', coalesce(p_forcar, false)
    )::text
  )
  on conflict (chave) do update
    set valor = excluded.valor;

  perform public.registar_acesso(s.id, s.usuario, 'epoca_festiva_guardar', true, v_chave);
  return json_build_object('ok', true, 'id', v_id);
end;
$$;

-- 3) APAGAR UMA EPOCA - so administracao -------------------------
create or replace function public.epoca_festiva_apagar(
  p_token text, p_chave text, p_id text)
returns json
language plpgsql security definer set search_path = public, extensions as $$
declare
  s record;
begin
  select * into s from public.sessao_utilizador(p_token);
  if s.id is null or s.nivel <> 'admin' then
    raise exception 'So a administracao pode fazer isto.';
  end if;
  if not public.chave_admin_ok(p_chave) then
    perform public.registar_acesso(s.id, s.usuario, 'chave_admin_errada', false, 'epoca_festiva_apagar');
    raise exception 'Chave de administracao errada.';
  end if;

  if p_id is null or length(trim(p_id)) = 0 then
    raise exception 'Epoca invalida.';
  end if;

  delete from public.config_sistema
   where chave = 'epoca_festiva_' || lower(regexp_replace(trim(p_id), '[^a-z0-9_-]', '', 'g'));

  perform public.registar_acesso(s.id, s.usuario, 'epoca_festiva_apagar', true, p_id);
  return json_build_object('ok', true);
end;
$$;

-- 4) EPOCAS PRE-DEFINIDAS (feriados de Mocambique + Natal/Fim de Ano)
--    Todas DESLIGADAS excepto "Natal e Fim de Ano", que entra activa
--    para o fim de 2026. Se ja existirem (correr 2x), nada muda.
insert into public.config_sistema (chave, valor) values
  ('epoca_festiva_ano_novo',
   json_build_object('id','ano_novo','nome','Ano Novo','mensagem','Feliz Ano Novo! Que 2027 traga saude e trabalho bem feito. 🎉✨','tema','ano_novo','inicio','01-01','fim','01-01','ativa',false,'forcar',false)::text),
  ('epoca_festiva_herois_mocambicanos',
   json_build_object('id','herois_mocambicanos','nome','Heróis Moçambicanos','mensagem','Dia dos Heróis Moçambicanos - homenagem a Eduardo Mondlane. 🇲🇿✨','tema','feriado','inicio','02-03','fim','02-03','ativa',false,'forcar',false)::text),
  ('epoca_festiva_mulher_mocambicana',
   json_build_object('id','mulher_mocambicana','nome','Mulher Moçambicana','mensagem','Dia da Mulher Moçambicana - memória de Josina Machel. 💐🇲🇿','tema','feriado','inicio','04-07','fim','04-07','ativa',false,'forcar',false)::text),
  ('epoca_festiva_trabalhadores',
   json_build_object('id','trabalhadores','nome','Dia do Trabalhador','mensagem','Feliz Dia do Trabalhador! Obrigado a toda a equipa Danmo. 👷✨','tema','feriado','inicio','05-01','fim','05-01','ativa',false,'forcar',false)::text),
  ('epoca_festiva_independencia',
   json_build_object('id','independencia','nome','Independência Nacional','mensagem','Feliz Dia da Independência Nacional! Proclamação de 1975. 🇲🇿✨','tema','feriado','inicio','06-25','fim','06-25','ativa',false,'forcar',false)::text),
  ('epoca_festiva_cidade_beira',
   json_build_object('id','cidade_beira','nome','Dia da Cidade da Beira','mensagem','Feliz Dia da Cidade da Beira! Elevada a cidade a 20 de Agosto de 1907. 🌊🏙️','tema','beira','inicio','08-20','fim','08-20','ativa',false,'forcar',false)::text),
  ('epoca_festiva_vitoria',
   json_build_object('id','vitoria','nome','Dia da Vitória','mensagem','Dia da Vitória - Acordos de Lusaka de 1974. 🇲🇿✨','tema','feriado','inicio','09-07','fim','09-07','ativa',false,'forcar',false)::text),
  ('epoca_festiva_forcas_armadas',
   json_build_object('id','forcas_armadas','nome','Dia das Forças Armadas','mensagem','Dia das Forças Armadas de Libertação - início da luta em 1964. 🇲🇿✨','tema','feriado','inicio','09-25','fim','09-25','ativa',false,'forcar',false)::text),
  ('epoca_festiva_paz_reconciliacao',
   json_build_object('id','paz_reconciliacao','nome','Paz e Reconciliação','mensagem','Dia da Paz e Reconciliação - acordo geral de 1992. 🕊️🇲🇿','tema','feriado','inicio','10-04','fim','10-04','ativa',false,'forcar',false)::text),
  ('epoca_festiva_natal',
   json_build_object('id','natal','nome','Natal (Dia da Família)','mensagem','Feliz Natal! Dia da Família. 🎄✨','tema','natal','inicio','12-25','fim','12-25','ativa',false,'forcar',false)::text),
  ('epoca_festiva_natal_fim_ano',
   json_build_object('id','natal_fim_ano','nome','Natal e Fim de Ano','mensagem','Boas Festas e um Próspero Ano 2027! 🎄✨','tema','natal','inicio','12-15','fim','01-02','ativa',true,'forcar',false)::text)
on conflict (chave) do nothing;

-- ================================================================
-- FIM. Depois de correr:
--   - Entra no portal com o ambiente natalicio JA ACTIVO
--     (faixa "Boas Festas..." + decoracao no topo de todas as paginas).
--   - Para gerir: menu do utilizador > Definições > Épocas Festivas
--     (ou o novo item "Épocas Festivas" da barra lateral, so para
--     administracao). Aí ligas/desligas, crias novas epocas com as
--     datas que quiseres e escolhes o tema - sem tocar em codigo.
--   - Depois de entrarmos em 2027: basta DESLIGAR o "Natal e Fim de
--     Ano" na mesma pagina. O ano que vem ele pode voltar a ligar-se
--     (as datas sao mes-dia, servem todos os anos).
-- ================================================================
