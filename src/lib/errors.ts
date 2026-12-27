export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode = 400,
    public readonly code = 'BAD_REQUEST',
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Faça login para continuar.') {
    super(message, 401, 'UNAUTHORIZED')
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Você não tem permissão para acessar este recurso.') {
    super(message, 403, 'FORBIDDEN')
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Recurso não encontrado.') {
    super(message, 404, 'NOT_FOUND')
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Conflito de versão: o registro foi alterado em outro dispositivo.') {
    super(message, 409, 'VERSION_CONFLICT')
  }
}

import { ZodError } from 'zod'

export function handleApiError(error: unknown): Response {
  if (error instanceof ZodError) {
    return Response.json(
      { error: error.issues[0]?.message ?? 'Dados inválidos.', code: 'VALIDATION_ERROR', issues: error.issues },
      { status: 400 },
    )
  }
  if (error instanceof AppError) {
    return Response.json({ error: error.message, code: error.code }, { status: error.statusCode })
  }
  console.error('[api] erro não tratado:', error instanceof Error ? error.message : 'desconhecido')
  return Response.json({ error: 'Ocorreu um erro inesperado. Tente novamente.' }, { status: 500 })
}
