// Next liest AsyncLocalStorage von globalThis. Ohne diesen Wert gibt es im Check keinen Request-Kontext.
globalThis.AsyncLocalStorage = require("node:async_hooks").AsyncLocalStorage;
