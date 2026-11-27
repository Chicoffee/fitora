require("../scripts/register-typescript.cjs");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const { photoContentType } = require("../src/lib/photo-bytes.ts");
const { createMediaRepository } = require("../src/repositories/media.ts");
const { createOwnerRepository } = require("../src/repositories/owner.ts");
const bytes = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const png = bytes(fs.readFileSync("tests/fixtures/photo.png"));

test("rejects the exact corrupt payload found in both live uploads", async () => {
  const corrupt = bytes(Buffer.from("File not found"));
  let requests = 0;
  const client = {
    storage: {
      from() {
        requests++;
        throw new Error("must not upload");
      },
    },
  };
  for (const bucket of ["avatars", "shop-images"])
    await assert.rejects(
      createMediaRepository(client).upload(bucket, "x", corrupt, "image/jpeg"),
      /could not be read/,
    );
  await assert.rejects(
    createOwnerRepository(client).uploadPhoto("x", corrupt, "image/jpeg"),
    /could not be read/,
  );
  assert.equal(requests, 0);
});
test("accepts real image bytes and rejects empty, oversized and mismatched files", async () => {
  assert.equal(photoContentType(png), "image/png");
  assert.throws(
    () => photoContentType(new ArrayBuffer(0)),
    /could not be read/,
  );
  assert.throws(
    () => photoContentType(new ArrayBuffer(6291457)),
    /smaller than 6 MB/,
  );
  await assert.rejects(
    createMediaRepository({}).upload("avatars", "x", png, "image/jpeg"),
    /does not match/,
  );
});
function nativeReader(exists, size = png.byteLength) {
  const exports = {};
  const source = ts.transpileModule(
    fs.readFileSync("src/lib/read-photo.native.ts", "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  vm.runInNewContext(source, {
    exports,
    Error,
    require(name) {
      if (name === "./photo-bytes") return { photoContentType };
      if (name === "expo-file-system")
        return {
          File: class {
            constructor(uri) {
              assert.equal(uri, "file:///photo.png");
              this.exists = exists;
              this.size = size;
            }
            async arrayBuffer() {
              return png;
            }
          },
        };
      throw new Error(name);
    },
    fetch() {
      throw new Error("Native files must not use HTTP fetch");
    },
  });
  return exports.readPhoto;
}
test("native reader uses file bytes directly, without fetching a local URI", async () => {
  const result = await nativeReader(true)("file:///photo.png");
  assert.equal(result.bytes, png);
  assert.equal(result.mime, "image/png");
});
test("missing and oversized native files fail before upload", async () => {
  await assert.rejects(
    nativeReader(false)("file:///photo.png"),
    /no longer available/,
  );
  await assert.rejects(
    nativeReader(true, 6291457)("file:///photo.png"),
    /smaller than 6 MB/,
  );
});
