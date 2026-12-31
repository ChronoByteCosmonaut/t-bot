import { expect, test } from "bun:test";
import { parseAuthMessage } from "./realtime";

test("accepts a well-formed auth message", () => {
  expect(parseAuthMessage(JSON.stringify({ type: "auth", token: "abc" }))).toBe("abc");
});

test("rejects malformed JSON", () => {
  expect(parseAuthMessage("{not json")).toBeNull();
});

test("rejects other message types", () => {
  expect(parseAuthMessage(JSON.stringify({ type: "subscribe", token: "abc" }))).toBeNull();
});

test("rejects an empty token", () => {
  expect(parseAuthMessage(JSON.stringify({ type: "auth", token: "" }))).toBeNull();
});
