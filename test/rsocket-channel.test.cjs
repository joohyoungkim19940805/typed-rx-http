const assert = require("node:assert/strict");
const test = require("node:test");
const { setImmediate: tick } = require("node:timers/promises");
const { RSocketApi } = require("@byeolnaerim/typed-rx-http/rsocket");

test("channel input respects peer demand, sends metadata once and cancels the producer", async () => {
	let peer;
	let closed = false;
	let cancelled = false;
	const frames = [];
	async function* source() {
		try { yield "one"; yield "two"; yield "three"; } finally { closed = true; }
	}
	const socket = {
		requestChannel(input) {
			return {subscribe(output) {
				output.onSubscribe({request() {}, cancel() { cancelled = true; }});
				input.subscribe({onSubscribe(sub) { peer = sub; }, onNext(frame) { frames.push(frame); },
					onError: assert.fail, onComplete: assert.fail});
			}};
		},
	};
	const api = new RSocketApi({connector:{get: async () => socket}});
	const sub = api.channel("chat", source()).subscribe();
	await tick();
	assert.equal(frames.length, 0);
	peer.request(1);
	await tick();
	assert.deepEqual(frames.map(f => f.data.toString()), ["one"]);
	assert.ok(frames[0].metadata.length);
	peer.request(1);
	await tick();
	assert.equal(frames[1].metadata, undefined);
	sub.unsubscribe();
	await tick();
	assert.ok(closed && cancelled);
	assert.equal(frames.length, 2);
});

test("unsubscribing before connection avoids opening a channel", async () => {
	let open;
	let calls = 0;
	const connecting = new Promise(resolve => {open = resolve;});
	const api = new RSocketApi({connector:{get: () => connecting}});
	const sub = api.channel("chat", []).subscribe();
	sub.unsubscribe();
	open({requestChannel() {calls++;}});
	await tick();
	assert.equal(calls, 0);
});
