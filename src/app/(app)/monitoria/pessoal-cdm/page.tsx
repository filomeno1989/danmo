/**
 * Monitoria CdM - Pessoal CdM (o cadastre do pessoal da Cornelder).
 *
 * Servidor: sessão + permissão "ver" na página monitoria.pessoal.
 * As acções de escrever são verificadas de novo na API em cada pedido.
 */

import { redirect } from "next/navigation";
import { obterSessao, pode } from "@/lib/auth";
import { SemAcesso } from "@/components/sem-acesso";
import { PessoalCdMClient } from "./pessoal-cdm-client";

export const metadata = { title: "Monitoria CdM - Pessoal CdM | Portal Danmo" };

export default async function PaginaPessoalCdM() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login?motivo=sem_sessao");
  if (!pode(sessao, "monitoria.pessoal", "ver")) {
    return <SemAcesso pagina="monitoria.pessoal" />;
  }

  return (
    <PessoalCdMClient
      podeMexer={pode(sessao, "monitoria.pessoal", "mexer")}
      podeApagar={pode(sessao, "monitoria.pessoal", "apagar")}
    />
  );
}
