'use strict';

/** 利用者にそのまま見せてよいメッセージを持つエラー */
class AppError extends Error {
  constructor(status, userMessage, options) {
    super(userMessage, options);
    this.name = 'AppError';
    this.status = status;
    this.userMessage = userMessage;
  }
}

module.exports = { AppError };
