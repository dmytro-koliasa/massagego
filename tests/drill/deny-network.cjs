/* eslint-disable @typescript-eslint/no-require-imports -- Node preload must be CommonJS. */
// Loaded only in the synthetic restore worker. Allow the ephemeral local DB,
// and reject any other network destination before a connection can be made.
const net = require("node:net");
const dns = require("node:dns");
const originalConnect = net.Socket.prototype.connect;
const allowedPort = Number(process.env.MASSAGEGO_DRILL_DB_PORT);
if (!Number.isInteger(allowedPort) || allowedPort < 1024 || allowedPort > 65535) throw new Error("Invalid drill DB port");
net.Socket.prototype.connect = function (...args) {
  const first = args[0];
  const opts = typeof first === "object" && first !== null ? first : { port: first, host: args[1] };
  if (opts.host !== "127.0.0.1" || Number(opts.port) !== allowedPort) throw new Error("Synthetic drill denies external network access");
  return originalConnect.apply(this, args);
};
const originalLookup = dns.lookup;
dns.lookup = function (host, ...args) {
  if (host !== "127.0.0.1") throw new Error("Synthetic drill denies DNS lookup");
  return originalLookup.call(this, host, ...args);
};
if (dns.promises) {
  const originalPromiseLookup = dns.promises.lookup;
  dns.promises.lookup = function (host, ...args) {
    if (host !== "127.0.0.1") return Promise.reject(new Error("Synthetic drill denies DNS lookup"));
    return originalPromiseLookup.call(this, host, ...args);
  };
}
