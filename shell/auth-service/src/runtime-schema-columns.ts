import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import type {
  SqliteBooleanColumn,
  SqliteIntegerColumn,
  SqliteTable,
  SqliteTextColumn,
} from "@brains/db";

export type AuthTextColumn<
  TTableName extends string,
  TName extends string,
  TNotNull extends boolean,
  TPrimaryKey extends boolean = false,
  TData = string,
  TEnumValues extends [string, ...string[]] = [string, ...string[]],
  THasDefault extends boolean = false,
> = SqliteTextColumn<
  TTableName,
  TName,
  TNotNull,
  THasDefault,
  TPrimaryKey,
  false,
  TData,
  TEnumValues
>;

export type AuthIntegerColumn<
  TTableName extends string,
  TName extends string,
  TNotNull extends boolean,
  TPrimaryKey extends boolean = false,
  THasDefault extends boolean = false,
> = SqliteIntegerColumn<
  TTableName,
  TName,
  TNotNull,
  THasDefault,
  false,
  TPrimaryKey
>;

export type AuthBooleanColumn<
  TTableName extends string,
  TName extends string,
  TNotNull extends boolean,
  THasDefault extends boolean = false,
> = SqliteBooleanColumn<TTableName, TName, TNotNull, THasDefault>;

export type AuthTable<
  TName extends string,
  TColumns extends Record<string, SQLiteColumn>,
> = SqliteTable<TName, TColumns>;
