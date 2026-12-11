import { isValidEmail } from '../auth';
import { RequestError } from '../errors';
import type { Metodo } from '../types';
import { somenteDigitos, validarCep, validarCpf } from './documentos';

export interface EnderecoCliente {
  cep: string;
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
}

export interface Cliente {
  nome: string;
  email: string;
  cpf?: string;
  endereco?: EnderecoCliente;
}

function texto(corpo: Record<string, unknown>, chave: string): string {
  const v = corpo[chave];
  return typeof v === 'string' ? v.trim() : '';
}

function exigirTexto(corpo: Record<string, unknown>, chave: string, rotulo: string): string {
  const v = texto(corpo, chave);
  if (!v) throw new RequestError(`Informe ${rotulo}.`, chave);
  return v;
}

/** Lê e valida os dados do pagador; boleto exige CPF e endereço (regra do Mercado Pago). */
export function lerCliente(corpo: Record<string, unknown>, metodo: Metodo): Cliente {
  const nome = texto(corpo, 'clienteNome');
  if (nome.length < 3) throw new RequestError('Informe o nome completo do cliente.', 'clienteNome');
  const email = texto(corpo, 'email').toLowerCase();
  if (!isValidEmail(email))
    throw new RequestError('Informe um e-mail válido para o cliente.', 'email');
  if (metodo !== 'boleto') return { nome, email };

  const cpf = somenteDigitos(texto(corpo, 'cpf'));
  if (!validarCpf(cpf)) throw new RequestError('CPF inválido: confira os 11 dígitos.', 'cpf');
  const cep = somenteDigitos(texto(corpo, 'cep'));
  if (!validarCep(cep)) throw new RequestError('CEP inválido: informe os 8 dígitos.', 'cep');
  const uf = exigirTexto(corpo, 'uf', 'a UF').toUpperCase();
  if (!/^[A-Z]{2}$/.test(uf)) throw new RequestError('UF inválida: use 2 letras.', 'uf');
  return {
    nome,
    email,
    cpf,
    endereco: {
      cep,
      rua: exigirTexto(corpo, 'rua', 'a rua'),
      numero: exigirTexto(corpo, 'numero', 'o número'),
      bairro: exigirTexto(corpo, 'bairro', 'o bairro'),
      cidade: exigirTexto(corpo, 'cidade', 'a cidade'),
      uf,
    },
  };
}
