'use strict';

class AppError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.name = 'AppError'; this.status = status; this.code = code;
    if (fields) this.fields = fields;
  }
}
const schemaNotConfigured = () => new AppError(503, 'SCHEMA_NOT_CONFIGURED', 'The isolated TV6 demo schema is missing or does not match the expected version.');
function fromMysql(error) {
  if (error instanceof AppError) return error;
  if (error?.type === 'entity.parse.failed') return new AppError(400, 'INVALID_JSON', 'Request body must be valid JSON.');
  if (error?.type === 'entity.too.large') return new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.');
  if (error?.errno === 1644 || error?.sqlState === '45000') return new AppError(409, 'BUSINESS_RULE', error.sqlMessage || 'The operation violates a database rule.');
  if (error?.code === 'ER_DUP_ENTRY') return new AppError(409, 'DUPLICATE', 'A record with one of these values already exists.');
  if (error?.errno === 1451) return new AppError(409, 'REFERENCED_RECORD', 'Bản ghi này đang được liên kết ở dữ liệu khác nên chưa thể xóa.');
  if (error?.errno === 1452) return new AppError(400, 'INVALID_REFERENCE', 'One or more referenced records do not exist.');
  if (error?.errno === 1205 || error?.errno === 1213) return new AppError(409, 'TRANSACTION_CONFLICT', 'The database transaction conflicted with another operation. Please retry.');
  if (error?.code === 'SCHEMA_NOT_CONFIGURED') return schemaNotConfigured();
  if (error?.code === 'ER_NO_SUCH_TABLE' || error?.code === 'ER_BAD_FIELD_ERROR') return schemaNotConfigured();
  return new AppError(500, 'INTERNAL_ERROR', 'An unexpected server error occurred.');
}
function errorHandler(error, req, res, _next) {
  const mapped = fromMysql(error);
  if (mapped.status >= 500 && mapped.code !== 'SCHEMA_NOT_CONFIGURED') console.error(error);
  const body = { code: mapped.code, message: mapped.message };
  if (mapped.fields) body.fields = mapped.fields;
  res.status(mapped.status).json({ error: body });
}
module.exports = { AppError, schemaNotConfigured, fromMysql, errorHandler };
