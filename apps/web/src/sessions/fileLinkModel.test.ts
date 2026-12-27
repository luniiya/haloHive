import { expect, it } from "vitest";

import { fileLink } from "./fileLinkModel";

const root = "/home/user/neon";
it.each([
    ["note.md", "note.md", undefined],
    ["reports/my%20note.md#L10-L20", "reports/my note.md", 10],
    ["a/../b.txt#L4", "b.txt", 4],
    ["b.txt:12", "b.txt", 12],
    ["a%23b%3A12", "a#b:12", undefined],
] as const)("opens %s under a root with a trailing slash", (url, relative, line) => {
    expect(fileLink(`file://${root}/${url}`, root + "/")).toEqual({ path: `${root}/${relative}`, relative, line });
});

it.each(["", "/", "2/file", "/../file", "/%2e%2e/file", "/a%2f..%2f..%2ffile", "/..%5cfile", "/%00", "/%ff"])(
    "rejects a root or unsafe suffix %s", (suffix) => {
        expect(fileLink("file://" + root + suffix, root)?.relative).toBeNull();
    },
);

it("normalizes Windows drive paths and respects drive boundaries", () => {
    expect(fileLink("file:///C:/Work/a.txt:8", "c:\\work\\")).toEqual({ path: "C:/Work/a.txt", relative: "a.txt", line: 8 });
    expect(fileLink("file:///D:/work/a.txt", "C:/work")?.relative).toBeNull();
});

it("requires a known root and a local file", () => {
    expect(fileLink("file:///file", "")?.relative).toBeNull();
    expect(fileLink("file:///file", "/")?.relative).toBe("file");
    expect(fileLink("file://remote/project/file", "/project")?.relative).toBeNull();
});

it.each(["http", "https", "javascript"])("ignores %s links", (scheme) => {
    expect(fileLink(scheme + "://example.com", root)).toBeNull();
});
