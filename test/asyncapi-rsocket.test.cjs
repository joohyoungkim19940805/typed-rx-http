const assert = require("node:assert/strict");
const { mkdtempSync, readFileSync, rmSync } = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { generateAsyncApiTypes, generateAsyncApiRSocketServices } = require("@byeolnaerim/typed-rx-http/auto-node-script/asyncapi-rsocket");

const ref = $ref => ({ $ref });
const components = { messages: {
	query: { payload: { type: "string" }, "x-rsocket": { method: "search", controller: "Books", interaction: "requestStream" } },
	result: { payload: { type: "array", items: { oneOf: [{type: "integer"}, {type: "string"}] } } },
} };
const query = ref("#/components/messages/query");
const result = ref("#/components/messages/result");
const legacy = { asyncapi: "2.6.0", components, channels: {
	"books.search": { publish: { message: query }, subscribe: { message: result } },
} };
const modern = { asyncapi: "3.1.0", components, channels: {
	"command/1": { address: "books.search", messages: { query } },
	results: { address: "books.results", messages: { result } },
}, operations: { search: {
	action: "receive", channel: ref("#/channels/command~11"), messages: [ref("#/channels/command~11/messages/query")],
	reply: { channel: ref("#/channels/results"), messages: [ref("#/channels/results/messages/result")] },
} } };

test("2.6 and 3.1 generate identical service and payload types", t => {
	const root = mkdtempSync(path.join(os.tmpdir(), "typed-rx-"));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	const outputs = [legacy, modern].map((doc, index) => {
		const dir = path.join(root, String(index));
		const types = generateAsyncApiTypes(doc, "asyncapi.json");
		generateAsyncApiRSocketServices({asyncapiData: doc, serviceDir: dir, typesDir: path.join(dir, "types"),
			typesFile: path.join(dir, "types/AsyncApiTypes.ts"), commonRSocketServiceFile: path.join(dir, "common.ts"), log: {}});
		return [types, readFileSync(path.join(dir, "BooksRSocketService.ts"), "utf8"),
			readFileSync(path.join(dir, "types/BooksRSocketTypes.ts"), "utf8")];
	});
	assert.deepEqual(outputs[0], outputs[1]);
	assert.match(outputs[0][0], /response: Array<number \| string>/);
	assert.match(outputs[0][1], /callRSocketStream<"books.search">\("books.search", body\)/);
});

test("empty channel maps still export the common adapter types", () => {
	for (const version of ["2.6.0", "3.1.0"]) {
		const output = generateAsyncApiTypes({asyncapi:version, channels:{}});
		assert.match(output, /AsyncApiRSocketRoute = never/);
		assert.match(output, /export type AsyncApiRSocketStreamRoute/);
		assert.match(output, /export type AsyncApiRSocketRequest</);
	}
});

test("one-way send without extensions retains its payload", () => {
	const doc = { ...modern, operations: { call: { action: "send", channel: ref("#/channels/command~11") } } };
	const output = generateAsyncApiTypes(doc);
	assert.match(output, /request: string;/);
	assert.match(output, /response: void;/);
});

test("unresolvable operation message references report the offending pointer", () => {
	const op = {...modern.operations.search, messages:[ref("#/channels/missing")]};
	assert.throws(() => generateAsyncApiTypes({...modern, operations:{search:op}}), {message: "Unresolved AsyncAPI reference: #/channels/missing"});
});

test("SSE handles CRLF split across chunks and multiple documents", () => {
	const { readJsonEvents } = require("../auto-node-script/jsonEventStream.cjs");
	const docs = [];
	const read = readJsonEvents(doc => docs.push(doc));
	for (const chunk of ['data: {\r', '\ndata: "asyncapi":"2.6.0"}\r\n\r', '\ndata: {"asyncapi":"3.1.0"}\n\n']) read(chunk);
	assert.deepEqual(docs, [{asyncapi:"2.6.0"}, {asyncapi:"3.1.0"}]);
});

test("a channel service accepts an input stream and imports the channel adapter", t => {
	const dir = mkdtempSync(path.join(os.tmpdir(), "typed-channel-"));
	t.after(() => rmSync(dir, {recursive:true, force:true}));
	const request = {...components.messages.query, "x-rsocket":{controller:"Books",method:"search",interaction:"requestChannel"}};
	for (const base of [legacy, modern]) {
		const doc = {...base, components:{messages:{...components.messages,query:request}}};
		generateAsyncApiRSocketServices({asyncapiData:doc,serviceDir:dir,typesDir:path.join(dir,"types"),
			typesFile:path.join(dir,"types/AsyncApiTypes.ts"),commonRSocketServiceFile:path.join(dir,"common.ts"),log:{}});
		const service = readFileSync(path.join(dir,"BooksRSocketService.ts"),"utf8");
		assert.match(service, /body: RSocketChannelInput<SearchRequest>/);
		assert.match(service, /return callRSocketChannel<"books.search">/);
		assert.doesNotMatch(service, /callRSocketStream/);
	}
});
