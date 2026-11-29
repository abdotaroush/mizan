export type DataErrorCode = 'VALIDATION' | 'NOT_FOUND' | 'CONFLICT' | 'BACKUP_INVALID';

export class DataError extends Error {
  constructor(
    public readonly code: DataErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DataError';
  }
}
