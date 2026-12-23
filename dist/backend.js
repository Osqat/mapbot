"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Unreachable = exports.NotFound = void 0;
exports.createBackend = createBackend;
// The game's level server (BrainCloud), signed in to anonymously. Nothing is ever written there, and a
// download is never counted.
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
class NotFound extends Error {
}
exports.NotFound = NotFound;
class Unreachable extends Error {
}
exports.Unreachable = Unreachable;
const TIMEOUT = 30_000;
const MAX_LEVEL = 2_000_000;
const SESSION_GONE = [40303, 40304];
const SCRIPT = "events/getleveluploadurl";
function createBackend(cfg, fetch = globalThis.fetch) {
    const identityFile = node_path_1.default.join(cfg.dataDir, "identity.json");
    let session = "", packet = 0;
    let queue = Promise.resolve();
    async function send(service, operation, data) {
        const body = JSON.stringify({ messages: [{ service, operation, data }], gameId: cfg.appId, sessionId: session, packetId: packet++ });
        const signature = node_crypto_1.default.createHash("md5").update(body + cfg.secret).digest("hex").toUpperCase();
        // Error statuses carry the same JSON, so the status line doesn't matter.
        const response = await fetch(cfg.url, {
            method: "POST", body, signal: AbortSignal.timeout(TIMEOUT),
            headers: { "Content-Type": "application/json", "X-APPID": cfg.appId, "X-SIG": signature },
        });
        const message = (await response.json()).responses?.[0];
        if (!message)
            throw new Unreachable("The game server sent an unreadable reply");
        return message;
    }
    function identity() {
        try {
            const saved = JSON.parse(node_fs_1.default.readFileSync(identityFile, "utf8"));
            if (saved.anonymousId)
                return { anonymousId: saved.anonymousId, profileId: saved.profileId ?? "" };
        }
        catch {
            // No identity yet.
        }
        return { anonymousId: node_crypto_1.default.randomUUID(), profileId: "" };
    }
    async function signIn() {
        const { anonymousId, profileId } = identity();
        session = "";
        const reply = await send("authenticationV2", "AUTHENTICATE", {
            externalId: anonymousId, authenticationToken: "", authenticationType: "Anonymous", forceCreate: true,
            compressResponses: false, profileId, anonymousId, gameId: cfg.appId, releasePlatform: "WINDOWS",
            gameVersion: cfg.appVersion, clientLibVersion: "4.12.2", clientLib: "csharp-unity",
            extraJson: { "@class": ".DeviceAuthenticationRequest", displayName: "map-preview" },
        });
        if (reply.status !== 200 || !reply.data?.sessionId)
            throw new Unreachable(`Sign-in refused (${reply.reason_code})`);
        session = reply.data.sessionId;
        node_fs_1.default.mkdirSync(cfg.dataDir, { recursive: true });
        node_fs_1.default.writeFileSync(identityFile, JSON.stringify({ anonymousId, profileId: reply.data.userId ?? profileId }));
    }
    async function lookUp(code) {
        const ask = () => send("script", "RUN", {
            scriptName: SCRIPT,
            scriptData: { eventKey: SCRIPT, code, scriptData: {}, incrementGetCount: 0, maxLevelVersion: 999 },
        });
        if (!session)
            await signIn();
        let reply = await ask();
        if (SESSION_GONE.includes(reply.reason_code ?? 0)) {
            await signIn();
            reply = await ask();
        }
        if (reply.status !== 200)
            throw new Unreachable(`The game server refused the request (${reply.reason_code})`);
        const info = reply.data?.response?.scriptData ?? reply.data?.response;
        if (typeof info?.error === "string" && info.error.startsWith("Could not retrieve record"))
            throw new NotFound("No such level");
        if (typeof info?.url !== "string")
            throw new Unreachable("The game server sent no level file");
        return { url: info.url, name: typeof info.name === "string" ? info.name : "" };
    }
    async function download(address) {
        const cut = address.indexOf("uploadedLevels/");
        if (!address.startsWith("https://") || cut < 0)
            throw new Unreachable("Unexpected level file address");
        const start = cut + "uploadedLevels/".length;
        const response = await fetch(address.slice(0, start) + encodeURIComponent(address.slice(start)), {
            signal: AbortSignal.timeout(TIMEOUT),
        });
        if (!response.ok || !response.body)
            throw new Unreachable(`Level file download failed (${response.status})`);
        const chunks = [];
        let size = 0;
        for await (const chunk of response.body) {
            size += chunk.length;
            if (size > MAX_LEVEL)
                throw new Unreachable("Level file is too large");
            chunks.push(chunk);
        }
        return Buffer.concat(chunks);
    }
    return {
        async getLevel(code) {
            // One conversation at a time: the server expects the packets of a session in order.
            const looked = queue.then(() => lookUp(code));
            queue = looked.catch(() => undefined);
            try {
                const { url, name } = await looked;
                return { name, file: await download(url), created: null };
            }
            catch (error) {
                if (error instanceof NotFound || error instanceof Unreachable)
                    throw error;
                // Network errors can quote the request, so their text is dropped.
                throw new Unreachable("Couldn't reach the game's servers");
            }
        },
    };
}
