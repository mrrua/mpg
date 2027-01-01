import { expect, test } from "vitest";
import { invitePage, nextPage, withNext } from "@/lib/next-page";

const invite = `/invite/${"a".repeat(32)}`;

test("logging in leads back to the app's own pages and nowhere else", () => {
  for (const p of [invite, "/log", "/vehicles/3f2a-9/events/new?type=fuel", "/reports?range=12m&c=fuel%2Ctires"]) expect(nextPage(p)).toBe(p);
  for (const p of ["//evil.example", "https://evil.example", "/\\evil.example", "/garage//evil.example", "/garage/../api/export", "/api/export", "/login", "/garage?next=https://evil.example", "/logout", "/log\n", "", null, ["/log"], `/log?${"a".repeat(600)}`])
    expect(nextPage(p)).toBeUndefined();
});

test("signing up only leads on to an invite", () => {
  expect(invitePage(invite)).toBe(invite);
  expect(invitePage("/log")).toBeUndefined();
  expect(withNext("/log?a=b")).toBe("?next=%2Flog%3Fa%3Db");
});
