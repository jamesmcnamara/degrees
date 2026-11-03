import { afterAll, afterEach, expect, spyOn, test } from "bun:test";
import { GistError, ProdGistService } from "./gist";

const fetchSpy = spyOn(globalThis, "fetch");
const service = new ProdGistService();
const rawUrl = "https://gist.githubusercontent.com/example/raw/backup.json";
const content = '{"movies":{},"actors":{},"appearances":[]}';

afterEach(() => {
  fetchSpy.mockReset();
});

afterAll(() => {
  fetchSpy.mockRestore();
});

const gistResponse = (file: {
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}) =>
  Response.json({
    id: "gist123",
    files: {
      "backup-2026-11.json": { filename: "backup-2026-11.json", ...file },
    },
  });

test("fetches the full raw file when inline content is truncated", async () => {
  fetchSpy
    .mockResolvedValueOnce(
      gistResponse({
        content: content.slice(0, 20),
        truncated: true,
        raw_url: rawUrl,
      }),
    )
    .mockResolvedValueOnce(new Response(content));

  const gist = await service.get("test-token", "gist123");

  expect(gist.files["backup-2026-11.json"]?.content).toBe(content);
  expect(fetchSpy).toHaveBeenCalledTimes(2);
  expect(fetchSpy.mock.calls[1]).toEqual([rawUrl]);
  expect(fetchSpy.mock.calls[0]?.[1]).toEqual({
    headers: expect.objectContaining({
      Authorization: "Bearer test-token",
      "X-GitHub-Api-Version": "2022-11-28",
    }),
  });
});

test("fetches the raw file when inline content is missing", async () => {
  fetchSpy
    .mockResolvedValueOnce(gistResponse({ raw_url: rawUrl }))
    .mockResolvedValueOnce(new Response(content));

  const gist = await service.get("test-token", "gist123");

  expect(gist.files["backup-2026-11.json"]?.content).toBe(content);
  expect(fetchSpy).toHaveBeenCalledTimes(2);
  expect(fetchSpy.mock.calls[1]).toEqual([rawUrl]);
});

test("uses complete inline content without fetching the raw file", async () => {
  for (const truncated of [false, undefined]) {
    fetchSpy.mockReset();
    fetchSpy.mockResolvedValueOnce(
      gistResponse({ content, truncated, raw_url: rawUrl }),
    );

    const gist = await service.get("test-token", "gist123");

    expect(gist.files["backup-2026-11.json"]?.content).toBe(content);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  }
});

test("rejects truncated content without a raw URL", async () => {
  fetchSpy.mockResolvedValueOnce(
    gistResponse({ content: content.slice(0, 20), truncated: true }),
  );

  await expect(service.get("test-token", "gist123")).rejects.toThrow(
    "Gist file content missing (no raw_url)",
  );
  expect(fetchSpy).toHaveBeenCalledTimes(1);
});

test("surfaces raw file download errors instead of returning truncated content", async () => {
  fetchSpy
    .mockResolvedValueOnce(
      gistResponse({
        content: content.slice(0, 20),
        truncated: true,
        raw_url: rawUrl,
      }),
    )
    .mockResolvedValueOnce(
      Response.json({ message: "Not Found" }, { status: 404 }),
    );

  await expect(service.get("test-token", "gist123")).rejects.toBeInstanceOf(
    GistError,
  );
  expect(fetchSpy).toHaveBeenCalledTimes(2);
});
