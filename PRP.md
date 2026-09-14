# PRP facade and generator

`@byeolnaerim/typed-rx-http` now provides an RxJS facade over `@byeolnaerim/pure-reactive-protocol` and a generator for `prp.json` produced by `webflux-fe-dev-assistant`.

`pure-reactive-protocol` is a regular dependency of `typed-rx-http`; application projects do not need to install or import it directly.

## Generate

The default watcher endpoint is `/for-local/get-prp` on `localhost:8123`.

```bash
npx typed-rx-http-prp-watch
```

One-shot HTTP and file modes are also available:

```bash
node node_modules/@byeolnaerim/typed-rx-http/auto-node-script/prp/generatePrp.cjs --http
node node_modules/@byeolnaerim/typed-rx-http/auto-node-script/prp/generatePrp.cjs --file
```

Generated output includes:

- `PrpApiTypes.ts` with the complete typed route/interaction map
- controller-grouped `*PrpService.ts` files
- `@prp/browser.ts` and `@prp/node.ts` connection helpers
- the negotiated datagram route list

## Browser / Next.js Client Component

```ts
import { configurePrpBrowser } from '@/handler/service/@prp/browser';
import { get } from '@/handler/service/CountryPrpService';

configurePrpBrowser({
  url: 'https://api.example.com/prp/native',
  websocketUrl: 'wss://api.example.com/prp/native',
  transport: 'auto',
});

get({ body: { countryId: 'KR' } }).subscribe(console.log);
```

`transport: "auto"` tries native WebTransport first and falls back to WebSocket. Routed datagrams are only negotiated when the selected physical carrier has a real best-effort datagram lane.

## Next.js Node runtime

```ts
import { configurePrpNode } from '@/handler/service/@prp/node';

configurePrpNode({
  endpoint: {
    transport: 'tcp',
    host: 'backend.internal',
    port: 9000,
    tls: true,
  },
});
```

The generated service modules are platform-neutral and can be reused by browser and Node runtimes.

## Existing RSocket API

The pre-existing `@byeolnaerim/typed-rx-http/rsocket` runtime and `auto-node-script/asyncapi-rsocket` generator are intentionally retained unchanged for existing users. PRP is an additional path, not a breaking replacement.
