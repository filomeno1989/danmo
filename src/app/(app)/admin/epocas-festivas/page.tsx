/**
 * Épocas Festivas - gestão do ambiente festivo do portal (Fase 13,
 * só administração).
 *
 * Aqui a administração liga e desliga as épocas festivas (Natal e Fim
 * de Ano, os feriados de Moçambique e datas da empresa que quiser
 * acrescentar). Enquanto uma época está activa e dentro das datas,
 * TODAS as páginas do portal vestem o ambiente: faixa de boas-vindas
 * no topo + decoração suave do tema. Desligar na página e o portal
 * volta ao normal - sem tocar em código, sem voltar a publicar nada.
 *
 * As datas são MES-DIA (ex.: 25/12), por isso uma época serve todos os
 * anos: o "Natal e Fim de Ano" (15/12 → 2/1) que entra já activo para
 * 2026 virar 2027 pode ser desligado a 3 de Janeiro e re-ligado no
 * Dezembro seguinte com um clique.
 *
 * Segurança igual às outras acções sensíveis: exige sessão de
 * administração e a chave de administração para gravar. O servidor
 * valida as duas coisas.
 */

import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { obterSessao } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { GestorEpocas } from "./gestor-epocas";

export const metadata = { title: "Épocas Festivas | Portal Danmo" };

export default async function PaginaEpocasFestivas() {
  const sessao = await obterSessao();

  if (!sessao) {
    redirect("/login?motivo=sem_sessao");
  }
  if (sessao.utilizador.nivel !== "admin") {
    redirect("/");
  }

  return (
    <div className="space-y-6">
      <section className="entrada-suave space-y-3 pt-1">
        <Button variant="outline" size="sm" asChild>
          <Link href="/">
            <ArrowLeft aria-hidden />
            Voltar ao painel
          </Link>
        </Button>
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-[1.35rem]">
            Épocas Festivas
          </h1>
          <p className="mt-0.5 max-w-3xl text-sm text-muted-foreground">
            Liga uma época e o portal inteiro veste o ambiente festivo: faixa de
            boas-vindas e decoração suave no topo de todas as páginas. As datas
            são mês-dia, por isso servem todos os anos - depois de entrarmos em
            2027 basta desligar o &quot;Natal e Fim de Ano&quot; aqui, sem mexer
            no código.
          </p>
        </div>
      </section>

      <GestorEpocas />
    </div>
  );
}
