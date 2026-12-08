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
