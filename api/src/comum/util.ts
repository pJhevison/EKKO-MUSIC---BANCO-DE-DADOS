import { BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';

export const novoId = () => randomUUID();

export function exigir<T>(valor: T | undefined | null, mensagem = 'Registro não encontrado.'): T {
  if (valor === undefined || valor === null) throw new NotFoundException(mensagem);
  return valor;
}

export function limite(valor: unknown, padrao: number, maximo: number) {
  const n = Number(valor ?? padrao);
  if (!Number.isFinite(n) || n < 1) return padrao;
  return Math.min(Math.trunc(n), maximo);
}

export const normalizarTexto = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export function validarData(data: string) {
  const d = new Date(data + 'T12:00:00');
  if (Number.isNaN(d.getTime())) throw new BadRequestException('Data de nascimento inválida.');
  const anos = (Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000);
  if (anos < 0) throw new BadRequestException('A data de nascimento não pode estar no futuro.');
  if (anos > 120) throw new BadRequestException('Data de nascimento inválida.');
}
