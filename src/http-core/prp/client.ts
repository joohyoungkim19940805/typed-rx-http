import { ReactiveTransport } from "@byeolnaerim/pure-reactive-protocol";
import {
	connectWithRuntime,
	createRuntime,
	type ReactiveSession,
} from "@byeolnaerim/pure-reactive-protocol/core";
import {
	DATAGRAM_ROUTING_CAPABILITY_ID,
	DatagramPeer,
	datagramRoutingProfile,
} from "@byeolnaerim/pure-reactive-protocol/profile/datagram-routing";
import { rpcProfile } from "@byeolnaerim/pure-reactive-protocol/profile/rpc";
import { RxRpcPeer } from "@byeolnaerim/pure-reactive-protocol/rxjs";
import { BehaviorSubject, Observable, from, type ObservableInput } from "rxjs";
import type {
	PrpConnectionStatus,
	PrpDatagramRoute,
	PrpFireAndForgetRoute,
	PrpOperationRequest,
	PrpOperationResponse,
	PrpOperationsLike,
	PrpRequestChannelRoute,
	PrpRequestResponseRoute,
	PrpRequestStreamRoute,
} from "./types";

export interface PrpReconnectOptions {
	enabled?: boolean;
	maxRetry?: number;
	baseDelay?: number;
	maxDelay?: number;
	jitter?: number;
}

export interface PrpApiOptions {
	transportFactory: () => ReactiveTransport;
	sessionFactory?: (transport: ReactiveTransport) => Promise<ReactiveSession>;
	datagramRoutes?: readonly string[];
	reconnect?: PrpReconnectOptions;
}

interface ConnectedPrp {
	session: ReactiveSession;
	rpc: RxRpcPeer;
	datagram?: DatagramPeer;
}

class PrpConnectionManager {
	private current: ConnectedPrp | null = null;
	private connecting: Promise<ConnectedPrp> | null = null;
	private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
	private retry = 0;
	private manuallyClosed = false;
	private unlistenState: (() => void) | null = null;
	readonly status$ = new BehaviorSubject<PrpConnectionStatus>("CLOSED");

	constructor(private readonly options: PrpApiOptions) {}

	async get(): Promise<ConnectedPrp> {
		this.manuallyClosed = false;
		if (this.current?.session.state === "ready") return this.current;
		if (this.connecting) return this.connecting;
		return this.connect(false);
	}

	private async connect(reconnecting: boolean): Promise<ConnectedPrp> {
		if (this.connecting) return this.connecting;
		this.status$.next(reconnecting ? "RECONNECTING" : "CONNECTING");
		const transport = this.options.transportFactory();
		this.connecting = (
			this.options.sessionFactory
				? this.options.sessionFactory(transport)
				: this.createNativeSession(transport)
		)
			.then((session) => {
				if (this.manuallyClosed) {
					void session.close("client closed");
					throw new Error(
						"PRP connection was closed before it completed.",
					);
				}
				const connected: ConnectedPrp = {
					session,
					rpc: new RxRpcPeer(session),
					...(session.supports(DATAGRAM_ROUTING_CAPABILITY_ID)
						? { datagram: new DatagramPeer(session) }
						: {}),
				};
				this.current = connected;
				this.retry = 0;
				this.status$.next("CONNECTED");
				this.unlistenState?.();
				this.unlistenState = session.onStateChange((state) => {
					if (state === "detached" || state === "closed")
						this.handleDisconnected(connected);
				});
				return connected;
			})
			.catch((error) => {
				this.handleDisconnected(null);
				throw error;
			})
			.finally(() => {
				this.connecting = null;
			});
		return this.connecting;
	}

	private createNativeSession(transport: ReactiveTransport): Promise<ReactiveSession> {
		const datagramRoutes = [
			...new Set(this.options.datagramRoutes ?? []),
		].sort();
		const runtime = createRuntime({
			extensions: [
				rpcProfile(),
				...(datagramRoutes.length > 0
					? [datagramRoutingProfile({ routes: datagramRoutes })]
					: []),
			],
		});
		return connectWithRuntime(
			transport,
			runtime,
			{ origin: "initiator" },
		);
	}

	private handleDisconnected(expected: ConnectedPrp | null): void {
		if (expected && this.current !== expected) return;
		this.unlistenState?.();
		this.unlistenState = null;
		try {
			this.current?.rpc.dispose();
		} catch {}
		this.current = null;
		if (this.manuallyClosed) {
			this.status$.next("CLOSED");
			return;
		}
		this.status$.next("CLOSED");
		this.scheduleReconnect();
	}

	private scheduleReconnect(): void {
		const options = this.options.reconnect ?? {};
		if (
			options.enabled === false ||
			this.reconnectTimer ||
			this.connecting ||
			this.current
		)
			return;
		const maxRetry = options.maxRetry ?? 8;
		if (this.retry >= maxRetry) return;
		const baseDelay = options.baseDelay ?? 500;
		const maxDelay = options.maxDelay ?? 10_000;
		const jitter = options.jitter ?? 250;
		const delay =
			Math.min(maxDelay, baseDelay * Math.pow(2, this.retry)) +
			Math.floor(Math.random() * jitter);
		this.retry += 1;
		this.status$.next("RECONNECTING");
		this.reconnectTimer = setTimeout(() => {
			this.reconnectTimer = null;
			void this.connect(true).catch(() => this.scheduleReconnect());
		}, delay);
	}

	async close(): Promise<void> {
		this.manuallyClosed = true;
		if (this.reconnectTimer) {
			clearTimeout(this.reconnectTimer);
			this.reconnectTimer = null;
		}
		this.unlistenState?.();
		this.unlistenState = null;
		const current = this.current;
		this.current = null;
		try {
			current?.rpc.dispose();
		} catch {}
		if (current) await current.session.close("client closed");
		this.status$.next("CLOSED");
	}
}

export class PrpApi<Operations extends PrpOperationsLike = PrpOperationsLike> {
	private readonly manager: PrpConnectionManager;
	readonly status$: Observable<PrpConnectionStatus>;

	constructor(options: PrpApiOptions) {
		this.manager = new PrpConnectionManager(options);
		this.status$ = this.manager.status$.asObservable();
	}

	requestResponse<
		TRoute extends PrpRequestResponseRoute<Operations> & string,
	>(
		route: TRoute,
		request: PrpOperationRequest<Operations, TRoute, "REQUEST_RESPONSE">,
	): Observable<PrpOperationResponse<Operations, TRoute, "REQUEST_RESPONSE">>;
	requestResponse<TResponse = unknown>(
		route: string,
		request?: unknown,
	): Observable<TResponse>;
	requestResponse(route: string, request?: unknown): Observable<unknown> {
		return this.withConnection((connected) =>
			connected.rpc.requestResponse(route, request),
		);
	}

	fireAndForget<TRoute extends PrpFireAndForgetRoute<Operations> & string>(
		route: TRoute,
		request: PrpOperationRequest<Operations, TRoute, "FIRE_AND_FORGET">,
	): Observable<void>;
	fireAndForget(route: string, request?: unknown): Observable<void>;
	fireAndForget(route: string, request?: unknown): Observable<void> {
		return this.withConnection((connected) =>
			connected.rpc.fireAndForget(route, request),
		);
	}

	requestStream<TRoute extends PrpRequestStreamRoute<Operations> & string>(
		route: TRoute,
		request: PrpOperationRequest<Operations, TRoute, "REQUEST_STREAM">,
	): Observable<PrpOperationResponse<Operations, TRoute, "REQUEST_STREAM">>;
	requestStream<TResponse = unknown>(
		route: string,
		request?: unknown,
	): Observable<TResponse>;
	requestStream(route: string, request?: unknown): Observable<unknown> {
		return this.withConnection((connected) =>
			connected.rpc.requestStream(route, request),
		);
	}

	requestChannel<TRoute extends PrpRequestChannelRoute<Operations> & string>(
		route: TRoute,
		request: ObservableInput<
			PrpOperationRequest<Operations, TRoute, "REQUEST_CHANNEL">
		>,
	): Observable<PrpOperationResponse<Operations, TRoute, "REQUEST_CHANNEL">>;
	requestChannel<TResponse = unknown>(
		route: string,
		request: ObservableInput<unknown>,
	): Observable<TResponse>;
	requestChannel(
		route: string,
		request: ObservableInput<unknown>,
	): Observable<unknown> {
		return this.withConnection((connected) =>
			connected.rpc.requestChannel(route, request),
		);
	}

	sendDatagram<TRoute extends PrpDatagramRoute<Operations> & string>(
		route: TRoute,
		data: PrpOperationRequest<
			Operations,
			TRoute,
			"DATAGRAM"
		> extends Uint8Array
			? PrpOperationRequest<Operations, TRoute, "DATAGRAM">
			: Uint8Array,
	): Observable<void>;
	sendDatagram(route: string, data: Uint8Array): Observable<void>;
	sendDatagram(route: string, data: Uint8Array): Observable<void> {
		return this.withConnection((connected) =>
			from(this.requireDatagram(connected).send(route, data)),
		);
	}

	sendLatestDatagram<TRoute extends PrpDatagramRoute<Operations> & string>(
		route: TRoute,
		data: Uint8Array,
	): Observable<void>;
	sendLatestDatagram(route: string, data: Uint8Array): Observable<void>;
	sendLatestDatagram(route: string, data: Uint8Array): Observable<void> {
		return this.withConnection((connected) =>
			from(this.requireDatagram(connected).sendLatest(route, data)),
		);
	}

	datagrams<TRoute extends PrpDatagramRoute<Operations> & string>(
		route: TRoute,
	): Observable<Uint8Array>;
	datagrams(route: string): Observable<Uint8Array> {
		return new Observable<Uint8Array>((subscriber) => {
			let disposeRoute: (() => void) | undefined;
			let boundSession: ReactiveSession | undefined;
			let binding: Promise<void> | undefined;
			let cancelled = false;

			const unbind = () => {
				disposeRoute?.();
				disposeRoute = undefined;
				boundSession = undefined;
			};
			const bind = (): Promise<void> => {
				if (binding) return binding;
				binding = this.manager
					.get()
					.then((connected) => {
						if (cancelled || connected.session === boundSession)
							return;
						unbind();
						disposeRoute = this.requireDatagram(connected).route(
							route,
							({ data }) => {
								if (!cancelled) subscriber.next(data);
							},
						);
						boundSession = connected.session;
					})
					.finally(() => {
						binding = undefined;
					});
				return binding;
			};

			const statusSubscription = this.manager.status$.subscribe({
				next: (status) => {
					if (status === "CONNECTED")
						void bind().catch((error) => {
							if (!cancelled) subscriber.error(error);
						});
					else if (status === "CLOSED" || status === "RECONNECTING")
						unbind();
				},
			});
			void bind().catch((error) => {
				if (!cancelled) subscriber.error(error);
			});

			return () => {
				cancelled = true;
				statusSubscription.unsubscribe();
				unbind();
			};
		});
	}

	close(): Promise<void> {
		return this.manager.close();
	}

	private withConnection<T>(
		factory: (connected: ConnectedPrp) => Observable<T>,
	): Observable<T> {
		return new Observable<T>((subscriber) => {
			let inner: { unsubscribe(): void } | undefined;
			let cancelled = false;
			void this.manager
				.get()
				.then((connected) => {
					if (cancelled) return;
					inner = factory(connected).subscribe(subscriber);
				})
				.catch((error) => {
					if (!cancelled) subscriber.error(error);
				});
			return () => {
				cancelled = true;
				inner?.unsubscribe();
			};
		});
	}

	private requireDatagram(connected: ConnectedPrp): DatagramPeer {
		if (!connected.datagram)
			throw new Error(
				"PRP routed datagrams are unavailable on the negotiated transport/session.",
			);
		return connected.datagram;
	}
}

let defaultPrpApi: PrpApi<any> | undefined;

export function setDefaultPrpApi<Operations extends PrpOperationsLike>(
	api: PrpApi<Operations>,
): PrpApi<Operations> {
	defaultPrpApi = api;
	return api;
}

export function getDefaultPrpApi<
	Operations extends PrpOperationsLike = PrpOperationsLike,
>(): PrpApi<Operations> {
	if (!defaultPrpApi)
		throw new Error(
			"Default PRP API is not configured. Call configureDefaultPrpBrowser(), configureDefaultPrpNode(), configureDefaultPrpRSocketBrowser(), configureDefaultPrpRSocketNode(), or setDefaultPrpApi() first.",
		);
	return defaultPrpApi as PrpApi<Operations>;
}

export function clearDefaultPrpApi(): void {
	defaultPrpApi = undefined;
}
