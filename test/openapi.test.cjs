const assert = require("node:assert/strict");
const { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { generateSwaggerServices, generateSwaggerFromFile } = require("@byeolnaerim/typed-rx-http/auto-node-script/openapi");

test("operations sharing a path retain both HTTP methods and JSON Schema response types", t => {
	const schema = { type: ["string", "null"] };
	const responses = { "2XX": { content: { "application/json": { schema } } } };
	const doc = { openapi: "3.2.1", paths: { "/api/books/find": { get: { responses }, post: { responses } }, "/api/books/find-post": { get: { responses } } } };
	const dir = mkdtempSync(path.join(os.tmpdir(), "typed-rx-http-"));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	generateSwaggerServices({ swaggerData: doc, serviceDir: dir, typesDir: path.join(dir, "types"),
		typesFile: path.join(dir, "types/ApiTypes.d.ts"), commonServiceFile: path.join(dir, "http.ts"), log: {} });
	const source = readFileSync(path.join(dir, "ApiBooksService.ts"), "utf8");
	assert.match(source, /export const find =/);
	assert.match(source, /export const findPost2 =/);
	assert.match(source, /export const findPost =/);
	assert.match(source, /method: 'post'/);
	assert.match(source, /callApi<string \| null>/);
});

test("file generation returns only after writing the services, and propagates type generator errors", t => {
	const dir = mkdtempSync(path.join(os.tmpdir(), "typed rx "));
	t.after(() => rmSync(dir, { recursive: true, force: true }));
	const swaggerFile = path.join(dir, "schema.json");
	const doc = { openapi: "3.2.1", paths: { "/api/books": { get: { responses: { 204: { description: "Empty" } } } } } };
	writeFileSync(swaggerFile, JSON.stringify(doc));
	const options = { swaggerFile, serviceDir: dir, typesDir: path.join(dir, "types"),
		typesFile: path.join(dir, "types/ApiTypes.d.ts"), commonServiceFile: path.join(dir, "http.ts"),
		generateUnionArraysFile: false, openApiTypescriptCommand: 'node -e "process.exit(0)"', log: {} };
	assert.deepEqual(generateSwaggerFromFile(options), doc);
	assert.ok(existsSync(path.join(dir, "ApiBooksService.ts")));
	assert.throws(() => generateSwaggerFromFile({...options, openApiTypescriptCommand: 'node -e "process.exit(1)"'}));
});

test("negotiated media generate distinct typed functions with explicit Accept headers", t => {
	const dir = mkdtempSync(path.join(os.tmpdir(), "typed-negotiation-"));
	t.after(() => rmSync(dir, {recursive:true, force:true}));
	const content = {
		"text/plain":{schema:{type:"string"}}, "application/json":{schema:{type:"integer"}},
		"text/event-stream":{itemSchema:{type:"object",properties:{data:{type:"string",contentMediaType:"application/json",contentSchema:{type:"boolean"}}}}},
	};
	const doc = {openapi:"3.2.1", paths:{"/books/choice":{get:{responses:{"200":{content}}}}}};
	generateSwaggerServices({swaggerData:doc,serviceDir:dir,typesDir:path.join(dir,"types"),
		typesFile:path.join(dir,"types/ApiTypes.d.ts"),commonServiceFile:path.join(dir,"http.ts"),log:{}});
	const service = readFileSync(path.join(dir,"BooksChoiceService.ts"),"utf8");
	assert.match(service, /export const get =/);
	assert.match(service, /export const getAsTextPlain =/);
	assert.match(service, /Accept: "application\/json"/);
	assert.match(service, /Accept: "text\/plain"/);
	assert.match(service, /callApiStream<boolean>/);
	assert.match(service, /streamDataFormat: "json"/);
});
