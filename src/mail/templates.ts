import type { Mensagem } from './smtp';

export function emailRecuperacaoSenha(params: {
  para: string;
  nomeLoja: string;
  link: string;
  validadeMinutos: number;
}): Mensagem {
  return {
    para: params.para,
    assunto: 'Redefinição de senha — Pagro',
    texto: [
      `Olá, ${params.nomeLoja}.`,
      '',
      'Foi recebido um pedido para redefinir a senha da sua conta na Pagro.',
      `Use o link abaixo (válido por ${params.validadeMinutos} minutos e de uso único):`,
      '',
      params.link,
      '',
      'Se você não fez este pedido, ignore este e-mail: sua senha continua a mesma.',
      '',
    ].join('\r\n'),
  };
}
