"use strict";

function resolveRef(ref, document) {
	if (!ref?.startsWith("#/")) return null;
	return decodeURIComponent(ref.slice(2)).split("/").reduce((value, part) =>
		value?.[part.replace(/~1/g, "/").replace(/~0/g, "~")], document);
}

function dereference(value, document) {
	const seen = new Set();
	while (value?.$ref) {
		const ref = value.$ref;
		if (seen.has(ref)) throw new Error(`Circular AsyncAPI reference: ${ref}`);
		seen.add(ref);
		value = resolveRef(ref, document);
		if (!value) throw new Error(`Unresolved AsyncAPI reference: ${ref}`);
	}
	return value;
}

function messagesFor(operation, channel, document) {
	const refs = operation.messages ?? Object.values(channel.messages || {});
	return refs.map(ref => dereference(ref, document));
}

function readRSocketOperations(document) {
	const entries = new Map();
	function entry(destination, channel) {
		if (!entries.has(destination)) {
			entries.set(destination, { destination, channel, requests: [], replies: [], stream: false });
		}
		return entries.get(destination);
	}

	if (String(document.asyncapi).startsWith("2.")) {
		for (const [destination, channelRef] of Object.entries(document.channels || {})) {
			const channel = dereference(channelRef, document);
			const route = entry(destination, channel);
			for (const [operation, messages] of [[channel.publish, route.requests], [channel.subscribe, route.replies]]) {
				const message = dereference(operation?.message, document);
				if (message) messages.push(...(message.oneOf || [message]).map(item => dereference(item, document)));
			}
			route.stream = Boolean(channel.subscribe?.["x-rsocket"]?.stream);
		}
	} else if (String(document.asyncapi).startsWith("3.")) {
		for (const raw of Object.values(document.operations || {})) {
			const operation = dereference(raw, document);
			const channel = dereference(operation.channel, document);
			if (!channel?.address) throw new Error("RSocket operation requires a channel address");
			const messages = messagesFor(operation, channel, document);
			const reply = dereference(operation.reply, document);
			// A document can describe the server (receive request) or the client (send request).
			const direction = messages[0]?.["x-rsocket"]?.direction;
			const request = reply || direction !== "response";
			const route = entry(channel.address, channel);
			if (request) {
				route.requests.push(...messages);
				if (reply) {
					const replyChannel = dereference(reply.channel, document) || channel;
					route.replies.push(...messagesFor(reply, replyChannel, document));
				}
			} else {
				route.replies.push(...messages);
			}
			route.stream ||= Boolean(operation["x-rsocket"]?.stream);
		}
	} else {
		throw new Error(`Unsupported AsyncAPI version: ${document.asyncapi}`);
	}

	return Array.from(entries.values(), ({ destination, channel, requests, replies, stream }) => {
		const request = requests[0]?.["x-rsocket"] || {};
		const reply = replies[0]?.["x-rsocket"] || {};
		const meta = channel["x-rsocket"]?.routes?.[0] || {};
		return {
			destination, requests, replies,
			controller: request.controller || reply.controller || meta.controller,
			method: request.method || reply.method || meta.method,
			interaction: request.interaction || reply.interaction || meta.interaction || (stream ? "requestStream" : "requestResponse"),
			fireAndForget: Boolean(request.fireAndForget || reply.fireAndForget),
		};
	});
}

module.exports = { readRSocketOperations, resolveRef };
