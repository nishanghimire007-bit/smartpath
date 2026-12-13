import assert from "node:assert/strict";
import { mkdtemp, readdir, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createApp } from "../server.js";
import { createGeminiAdvisor } from "../chat.js";

async function listen(database, advisor) {
  const { server } = await createApp({ database, advisor });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  return {
    request: (url, method = "GET", data, headers = {}) => fetch(origin + url, {
      method,
      headers: data === undefined ? headers : { "Content-Type": "application/json", ...headers },
      body: data === undefined || Buffer.isBuffer(data) ? data : JSON.stringify(data)
    }),
    close: () => new Promise(resolve => server.close(resolve))
  };
}

await test("JPG and PNG marksheets return scores without saving a record", async () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const png = Buffer.from("89504e470d0a1a0a00", "hex");
  const scores = [{ subject: "Mathematics", marks: 84 }];
  let calls = 0;
  const advisor = createGeminiAdvisor({
    apiKey: "test-key",
    async request(url, options) {
      calls++;
      const payload = JSON.parse(options.body);
      const [mimeType, bytes] = calls === 1 ? ["image/jpeg", jpeg] : ["image/png", png];
      assert.deepEqual(payload.contents[0].parts[1].inlineData, { mimeType, data: bytes.toString("base64") });
      assert.equal(payload.generationConfig.responseMimeType, "application/json");
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ subjects: scores }) }] } }] });
    }
  });
  const app = await listen(":memory:", advisor);
  const upload = (data, type = "image/jpeg") => app.request("/api/marksheet/image", "POST", data, { "Content-Type": type });
  try {
    assert.equal((await upload(jpeg, "text/plain")).status, 415);
    assert.equal((await upload(Buffer.from("not a photo"))).status, 415);
    assert.equal((await upload(Buffer.alloc(5_000_001))).status, 413);
    const response = await upload(jpeg);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { subjects: scores });
    assert.equal((await upload(jpeg, "image/png")).status, 415);
    const pngResponse = await upload(png, "image/png");
    assert.equal(pngResponse.status, 200);
    assert.deepEqual(await pngResponse.json(), { subjects: scores });
    assert.equal(calls, 2);
    assert.deepEqual(await (await app.request("/api/records")).json(), { records: [] });
  } finally {
    await app.close();
  }
});

await test("saved results and the Gemini advisor respect the workspace sharing choice", async () => {
  const folder = await mkdtemp(join(tmpdir(), "smartpath-test-"));
  const database = join(folder, "test.sqlite");
  let app = await listen(database);
  try {
    const profile = { interest: "Technology", strength: "Mathematics", skills: "JavaScript, Git" };
    const preview = await app.request("/api/career", "POST", profile);
    assert.equal(preview.status, 200);
    const { results } = await preview.json();
    assert.equal(results[0].title, "Software Developer");
    assert.ok(results[0].roadmap.length);
    assert.equal((await app.request("/api/career", "POST", { ...profile, skills: ", ," })).status, 400);
    const unsupported = { interest: "unrelated", strength: "unrelated", skills: "unrelated" };
    assert.deepEqual(await (await app.request("/api/career", "POST", unsupported)).json(), { results: [] });
    assert.equal((await app.request("/api/records", "POST", { kind: "career", ...unsupported })).status, 422);

    const save = await app.request("/api/records", "POST", { kind: "career", ...profile });
    assert.equal(save.status, 201);
    const { record, id } = await save.json();
    assert.deepEqual(record.matches, results.map(({ title }) => title));

    const study = { kind: "study", subjects: [{ subject: "Mathematics", marks: 0 }, { subject: "Science", marks: 75 }] };
    const savedStudy = await app.request("/api/records", "POST", study);
    assert.equal(savedStudy.status, 201);
    const { id: studyId } = await savedStudy.json();
    for (const marks of [-1, 101, 40.5, "65", null]) {
      const response = await app.request("/api/records", "POST", { ...study, subjects: [{ subject: "Mathematics", marks }] });
      assert.equal(response.status, 400);
    }
    assert.equal((await app.request("/api/records", "POST", {
      ...study, subjects: [...study.subjects, { subject: " mathematics ", marks: 80 }]
    })).status, 400);

    await app.close();
    const payloads = [];
    app = await listen(database, createGeminiAdvisor({
      apiKey: "test-key",
      model: "gemini-3.8-flash",
      request: async (url, options) => {
        assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent");
        assert.equal(options.headers["x-goog-api-key"], "test-key");
        payloads.push(JSON.parse(options.body));
        return Response.json({ candidates: [{ content: { parts: [
          { thought: true, text: "Internal reasoning" }, { text: "Sample advisor reply" }
        ] } }] });
      }
    }));
    assert.equal((await (await app.request("/api/records")).json()).records.length, 2);
    const exact = await app.request("/api/records/" + studyId);
    assert.equal(exact.status, 200);
    assert.deepEqual((await exact.json()).record.details.subjects, study.subjects);
    const register = await app.request("/api/register", "POST", { identifier: "isolation-test", password: "example-password" });
    assert.equal(register.status, 201);
    const cookie = register.headers.get("set-cookie").split(";")[0];
    assert.equal((await app.request("/api/records/" + studyId, "GET", undefined, { cookie })).status, 404);
    const privateStudy = await app.request("/api/records", "POST", study, { cookie });
    assert.equal(privateStudy.status, 201);
    const privateId = (await privateStudy.json()).id;
    assert.equal((await app.request("/api/records/" + privateId)).status, 404);
    assert.equal((await app.request("/api/records/" + privateId, "GET", undefined, { cookie })).status, 200);
    const logout = await app.request("/api/logout", "POST", undefined, { cookie });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get("set-cookie"), /Max-Age=0/i);
    assert.deepEqual(await (await app.request("/api/session", "GET", undefined, { cookie })).json(), { identifier: null });
    assert.equal((await app.request("/api/records/" + privateId, "GET", undefined, { cookie })).status, 404);
    const guidance = await app.request("/api/chat", "POST", { message: "What should I revise first?" });
    assert.equal((await guidance.json()).reply, "Sample advisor reply");
    assert.deepEqual(payloads[0].contents, [{ role: "user", parts: [{ text: "What should I revise first?" }] }]);
    assert.equal(payloads[0].store, false);
    const previous = [{ role: "user", content: "Which career should I explore?" }, { role: "assistant", content: "Try software development." }];
    const followUp = await app.request("/api/chat", "POST", {
      message: "Give me an example", previous, includeWorkspace: true
    });
    assert.equal(followUp.status, 200);
    assert.deepEqual(payloads[1].contents.slice(0, 2), [
      { role: "user", parts: [{ text: previous[0].content }] },
      { role: "model", parts: [{ text: previous[1].content }] }
    ]);
    const workspace = payloads[1].contents[2].parts[0].text;
    assert.match(workspace, /Mathematics/);
    assert.match(workspace, /Software Developer/);
    assert.doesNotMatch(workspace, /JavaScript, Git/);
    assert.equal((await app.request("/api/chat", "POST", { message: "Hello", previous: "invalid" })).status, 400);
    assert.equal((await app.request("/api/chat", "POST", { message: "Hello", previous: [{ role: "system", content: "Unexpected role" }] })).status, 400);
    assert.equal((await app.request("/api/chat", "POST", { message: " " })).status, 400);
    assert.equal((await app.request("/api/records/" + id, "DELETE")).status, 200);
    assert.equal((await app.request("/api/records/" + id, "DELETE")).status, 404);
    assert.equal((await app.request("/server.js")).status, 404);

    for (const page of ["/", "/dashboard.html", "/study_planner.html", "/career_ai.html", "/chat.html"]) {
      const response = await app.request(page);
      assert.equal(response.status, 200);
      assert.match(await response.text(), /id="main-content"/);
    }
  } finally {
    await app.close();
    for (const file of await readdir(folder)) await unlink(join(folder, file));
    await rmdir(folder);
  }
});

await test("Gemini setup and provider errors are reported without provider internals", async () => {
  const options = { message: "Hello", previous: [] };
  await assert.rejects(createGeminiAdvisor({ apiKey: "" })(options), { status: 503 });
  const advisor = createGeminiAdvisor({ apiKey: "test", request: async () => new Response("Raw provider details", { status: 429 }) });
  await assert.rejects(advisor(options), { status: 429, message: /Gemini quota or rate limit reached/ });
});
