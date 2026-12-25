export function buildMockKeySuggestions(monaco: any, dataImportSuggestion: any) {
    const mockSuggestions = [
        {
            label: "title",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "title: ",
            detail: 'Mock server title [string]',
            documentation: 'A descriptive title for this mock server.'
        },
        {
            label: "description",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "description: ",
            detail: 'Mock server description [string]',
            documentation: 'Optional description of the mock server.'
        },
        {
            label: "tags",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "tags:\n\t- ",
            detail: 'Mock server tags [array of strings]',
            documentation: 'Tags for categorizing mock servers.'
        },
        dataImportSuggestion,
        {
            label: "protocol",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "protocol: ",
            detail: 'Server protocol [http, https, ws]',
            documentation: 'Server protocol. Defaults to http. Use protocol: https with connection.mode for TLS or mTLS.\nOptions:\n\t- http: Plain HTTP server\n\t- https: HTTPS server\n\t- ws: WebSocket server'
        },
        {
            label: "port",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "port: ",
            detail: 'Listen port [number, 1-65535]',
            documentation: 'Port number the mock server will listen on.\nExample: port: 3000'
        },
        {
            label: "connection",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "connection:\n\tmode: tls\n\tcert: ./certs/server.crt\n\tkey: ./certs/server.key",
            detail: 'Connection security [object]',
            documentation: 'Connection security configuration. mode can be plain, tls, or mtls. cert, key, and client_ca are file paths resolved relative to the server .mmt file. TLS can use built-in self-signed certs when cert/key are omitted. mTLS requires client_ca.\nExample:\nconnection:\n  mode: mtls\n  cert: ./certs/server.crt\n  key: ./certs/server.key\n  client_ca: ./certs/ca.crt'
        },
        {
            label: "cors",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "cors: true",
            detail: 'Enable CORS [boolean]',
            documentation: 'When true, adds Access-Control-Allow-Origin: * and related CORS headers to all responses.'
        },
        {
            label: "delay",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "delay: ",
            detail: 'Global response delay [number, ms]',
            documentation: 'Global response delay in milliseconds applied to all endpoints. Can be overridden per endpoint.\nExample: delay: 200'
        },
        {
            label: "headers",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "headers:\n\t",
            detail: 'Global response headers [object]',
            documentation: 'Default response headers applied to all endpoints. Per-endpoint headers are merged on top.\nExample:\nheaders:\n  X-Powered-By: multimeter-mock'
        },
        {
            label: "endpoints",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "endpoints:\n\t- path: /\n\t  status: 200\n\t  body: ",
            detail: 'Endpoint definitions [array]',
            documentation: 'Array of endpoint definitions. First matching endpoint wins.\nEach endpoint defines a path, optional method/match, and a response (status, headers, body).\nExample:\nendpoints:\n  - path: /users\n    method: get\n    status: 200\n    format: json\n    body:\n      users: []'
        },
        {
            label: "proxy",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "proxy: ",
            detail: 'Proxy URL for unmatched requests [string]',
            documentation: 'Forward unmatched requests to this URL. Useful for partial mocking.\nExample: proxy: https://test.mmt.dev'
        },
        {
            label: "fallback",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "fallback:\n\tstatus: 404\n\tbody: ",
            detail: 'Default response for unmatched routes [object]',
            documentation: 'Response returned when no endpoint matches and no proxy is configured.\nExample:\nfallback:\n  status: 404\n  format: json\n  body:\n    error: "Not found"'
        },
    ];
    const mockEndpointSuggestions = [
        {
            label: "method",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "method: ",
            detail: 'HTTP method [string]',
            documentation: 'HTTP method to match. If omitted, matches any method.\nOptions: get, post, put, delete, patch, head, options'
        },
        {
            label: "path",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "path: ",
            detail: 'URL path pattern [string]',
            documentation: 'URL path to match. Supports Express-style parameters.\nExamples:\n  path: /users\n  path: /users/:id\n  path: /files/:folder/:name'
        },
        {
            label: "name",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "name: ",
            detail: 'Endpoint name [string]',
            documentation: 'Optional name for this endpoint. Callers can select it via the x-mock-example header.\nExample: name: admin-user'
        },
        {
            label: "match",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "match:\n\t",
            detail: 'Conditional matching [object]',
            documentation: 'Additional match criteria beyond method+path. Supports partial body, headers, and query matching.\nExample:\nmatch:\n  headers:\n    Authorization: Bearer admin-token\n  query:\n    page: "1"'
        },
        {
            label: "status",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "status: ",
            detail: 'HTTP status code [number, 100-599]',
            documentation: 'Response status code. Defaults to 200.\nExample: status: 201'
        },
        {
            label: "format",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "format: ",
            detail: 'Response format [json, xml, text]',
            documentation: 'Response body format. Auto-detected from body if not specified.'
        },
        {
            label: "headers",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "headers:\n\t",
            detail: 'Response headers [object]',
            documentation: 'Response headers for this endpoint. Merged with global headers.\nExample:\nheaders:\n  Cache-Control: no-cache'
        },
        {
            label: "body",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "body: ",
            detail: 'Response body [any]',
            documentation: 'Response body content. Supports JSON objects, strings, or any YAML value.\nTokens like <<r:uuid>>, <<c:timestamp>>, <<e:VAR>> are resolved at runtime.\n' +
                `Echo request data with \${url.id}, \${body.name}, \${header.authorization}, or \${query.page}.`
        },
        {
            label: "delay",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "delay: ",
            detail: 'Response delay [number, ms]',
            documentation: 'Per-endpoint response delay in milliseconds. Overrides the global delay.\nExample: delay: 500'
        },
        {
            label: "reflect",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "reflect: true",
            detail: 'Echo request body [boolean]',
            documentation: 'When true, echoes the request body back as the response body. Useful for testing.'
        },
    ];
    const mockMatchSuggestions = [
        {
            label: "body",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "body:\n\t",
            detail: 'Partial body match [object]',
            documentation: 'Partial JSON match against the request body. All specified keys must match (deep partial).\nExample:\nmatch:\n  body:\n    action: create'
        },
        {
            label: "headers",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "headers:\n\t",
            detail: 'Header match [object]',
            documentation: 'Match specific request headers (case-insensitive values).\nExample:\nmatch:\n  headers:\n    Authorization: Bearer admin-token'
        },
        {
            label: "query",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "query:\n\t",
            detail: 'Query parameter match [object]',
            documentation: 'Match specific query string parameters.\nExample:\nmatch:\n  query:\n    page: "1"\n    sort: name'
        },
    ];
    const mockConnectionSuggestions = [
        {
            label: "mode",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "mode: tls",
            detail: 'Connection mode [plain, tls, mtls]',
            documentation: 'plain is the default. tls starts an HTTPS server. mtls starts an HTTPS server and requires client_ca.'
        },
        {
            label: "cert",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "cert: ",
            detail: 'Certificate path [string]',
            documentation: 'Optional path to the server certificate file (PEM format). If omitted for TLS, Multimeter uses built-in self-signed certs.\nExample: cert: ./certs/server.crt'
        },
        {
            label: "key",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "key: ",
            detail: 'Private key path [string]',
            documentation: 'Optional path to the server private key file (PEM format). Must be provided with cert.\nExample: key: ./certs/server.key'
        },
        {
            label: "client_ca",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "client_ca: ",
            detail: 'CA certificate path [string]',
            documentation: 'Path to the CA certificate used to verify client certificates. Required when mode is mtls.\nExample: client_ca: ./certs/ca.pem'
        },
    ];
    const mockFallbackSuggestions = [
        {
            label: "status",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "status: ",
            detail: 'Fallback status code [number]',
            documentation: 'Status code for unmatched routes. Defaults to 404.\nExample: status: 404'
        },
        {
            label: "format",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "format: ",
            detail: 'Fallback format [json, xml, text]',
            documentation: 'Response format for the fallback response.'
        },
        {
            label: "headers",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "headers:\n\t",
            detail: 'Fallback headers [object]',
            documentation: 'Headers returned with the fallback response.'
        },
        {
            label: "body",
            kind: monaco.languages.CompletionItemKind.Property,
            insertText: "body: ",
            detail: 'Fallback body [any]',
            documentation: 'Body content for the fallback response.\nExample:\nfallback:\n  body:\n    error: "Not found"'
        },
    ];

    return {
        mockSuggestions,
        mockEndpointSuggestions,
        mockMatchSuggestions,
        mockConnectionSuggestions,
        mockFallbackSuggestions,
    };
}
