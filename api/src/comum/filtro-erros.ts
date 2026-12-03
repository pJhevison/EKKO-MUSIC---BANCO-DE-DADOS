import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Neo4jError } from 'neo4j-driver';

@Catch()
export class FiltroErros implements ExceptionFilter {
  private readonly log = new Logger('Erro');
  catch(erro: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    if (res.headersSent) return;
    if (erro instanceof HttpException) {
      const corpo: any = erro.getResponse();
      const mensagem = Array.isArray(corpo?.message) ? corpo.message.join(' ') : corpo?.message ?? erro.message;
      return res.status(erro.getStatus()).json({ status: erro.getStatus(), mensagem, ...(corpo?.detalhes ? { detalhes: corpo.detalhes } : {}) });
    }
    if (erro instanceof Neo4jError && erro.code === 'Neo.ClientError.Schema.ConstraintValidationFailed') {
      return res.status(HttpStatus.CONFLICT).json({ status: 409, mensagem: 'Registro duplicado: a restrição de unicidade do banco impediu a operação.', restricao: erro.message });
    }
    if (erro instanceof Neo4jError && erro.code === 'Neo.ClientError.Statement.EntityNotFound') {
      return res.status(HttpStatus.CONFLICT).json({ status: 409, mensagem: 'O registro foi alterado ou excluído por outra operação ao mesmo tempo. Nada foi gravado; tente novamente.' });
    }
    this.log.error(erro?.message ?? erro, erro?.stack);
    return res.status(500).json({ status: 500, mensagem: 'Erro interno. Tente novamente em instantes.' });
  }
}
