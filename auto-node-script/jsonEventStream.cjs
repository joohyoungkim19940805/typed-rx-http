function parseServerSentEvent(event, log = console) {
	const data = event.split(/\r\n|\r|\n/)
		.filter(line => line.startsWith("data:"))
		.map(line => line.slice(5).replace(/^ /, ""))
		.join("\n");
	if (!data) return null;
	try {
		return JSON.parse(data);
	} catch (err) {
		log.error?.("Failed to parse JSON event:", err.message);
		return null;
	}
}

function readJsonEvents(onDocument, log) {
	let buffer = "";
	let endedWithCR = false;
	return chunk => {
		if (endedWithCR && chunk.startsWith("\n")) chunk = chunk.slice(1);
		endedWithCR = chunk.endsWith("\r");
		buffer += chunk.replace(/\r\n?/g, "\n");
		let boundary;
		while ((boundary = buffer.indexOf("\n\n")) !== -1) {
			const document = parseServerSentEvent(buffer.slice(0, boundary), log);
			buffer = buffer.slice(boundary + 2);
			if (document) onDocument(document);
		}
	};
}

module.exports = { parseServerSentEvent, readJsonEvents };
