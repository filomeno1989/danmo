/**
 * Departamento Técnico - Painel.
 *
 * Servidor: sessão + permissão "ver" no módulo dt.
 */

import { redirect } from "next/navigation";
import { obterSessao, pode } from "@/lib/auth";
import { SemAcesso } from "@/components/sem-acesso";
import { PainelClient } from "./painel-client";

export const metadata = { title: "Departamento Técnico | Portal Danmo" };

export default async function PaginaDT() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/login?motivo=sem_sessao");
  if (!pode(sessao, "dt", "ver")) return <SemAcesso pagina="dt" />;

  return <PainelClient />;
}
