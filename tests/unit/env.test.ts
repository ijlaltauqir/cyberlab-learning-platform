import { describe, expect, test } from "vitest";
import { strictTls } from "@/lib/env";

describe("database connection string", () => {
  test("weaker names for TLS become verify-full", () => {
    expect(strictTls("postgresql://u:p@h/db?sslmode=require")).toBe("postgresql://u:p@h/db?sslmode=verify-full");
    expect(strictTls("postgresql://u:p@h/db?a=1&sslmode=verify-ca&channel_binding=require")).toBe("postgresql://u:p@h/db?a=1&sslmode=verify-full&channel_binding=require");
  });
  test("other strings stay as they are", () => {
    for (const url of ["postgres://u:p@127.0.0.1:5433/db", "postgres://h/db?sslmode=disable", "postgres://h/db?sslmode=verify-full", "postgres://h/db?sslmode=require&uselibpqcompat=true"]) expect(strictTls(url)).toBe(url);
  });
});
