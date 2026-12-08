const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");
const { firstValueFrom } = require("rxjs");
const { createHttpClient } = require("@byeolnaerim/typed-rx-http");

test("HTTP JSON requests advertise the body type and multipart requests retain their boundary", async t => {
	const server = http.createServer(async (req, res) => {
		const chunks = [];
		for await (const chunk of req) chunks.push(chunk);
		res.setHeader("Content-Type", "application/json");
		res.end(JSON.stringify({contentType: req.headers["content-type"], body: Buffer.concat(chunks).toString()}));
	});
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	t.after(() => new Promise(resolve => server.close(resolve)));
	const {callApi} = createHttpClient({baseUrl: "http://127.0.0.1:" + server.address().port});
	const post = (body, headers) => firstValueFrom(callApi({method:"post", url:"/books", body, headers}));
	const json = await post({name:"book"});
	assert.equal(json.contentType, "application/json");
	assert.deepEqual(JSON.parse(json.body), {name:"book"});
	assert.equal((await post({}, {"content-type":"application/vnd.books+json"})).contentType, "application/vnd.books+json");
	const data = new FormData();
	data.append("name", "book");
	assert.match((await post(data, {"content-type":"application/json"})).contentType, /^multipart\/form-data; boundary=/);
});

test("SSE preserves text fields, split UTF-8 and multiline data, and decodes declared JSON", async t => {
	const { lastValueFrom, toArray } = require("rxjs");
	const server = http.createServer((req, res) => {
		res.writeHead(200, {"content-type":"text/event-stream; charset=utf-8"});
		const bytes = Buffer.from(req.url === "/text"
			? ": heartbeat\r\nid: 1\r\ndata: 123\r\ndata: 책\r\n\r\ndata:\n\ndata: unfinished"
			: 'data: {"name":"book"}\n\n');
		let index = 0;
		const timer = setInterval(() => {
			if (index >= bytes.length) { clearInterval(timer); res.end(); }
			else res.write(bytes.subarray(index, ++index));
		}, 1);
		res.on("close", () => clearInterval(timer));
	});
	await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
	t.after(() => new Promise(resolve => server.close(resolve)));
	const {callApiStream} = createHttpClient({baseUrl:"http://127.0.0.1:" + server.address().port});
	const collect = (url, streamDataFormat) => lastValueFrom(callApiStream({
		url, method:"get", headers:{Accept:"text/event-stream"}, streamDataFormat,
	}).pipe(toArray()));
	assert.deepEqual(await collect("/text", "text"), ["123\n책", ""]);
	assert.deepEqual(await collect("/json", "json"), [{name:"book"}]);
});
