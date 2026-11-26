-- Additive only: new expense categories for daily gym operations.
-- No existing value, column or row is altered, so data and relations are untouched.
ALTER TYPE "ExpenseCategory" ADD VALUE IF NOT EXISTS 'ELECTRICITY';
ALTER TYPE "ExpenseCategory" ADD VALUE IF NOT EXISTS 'WATER';
ALTER TYPE "ExpenseCategory" ADD VALUE IF NOT EXISTS 'TRAINER_SALARY';
ALTER TYPE "ExpenseCategory" ADD VALUE IF NOT EXISTS 'CLEANING';
ALTER TYPE "ExpenseCategory" ADD VALUE IF NOT EXISTS 'REPAIRS';
