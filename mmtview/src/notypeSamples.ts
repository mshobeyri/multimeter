import type { MmtFileType } from "mmt-core/parse/mmtFileType";
import { readBundledSample } from "mmt-core/samples/bundledSamples";

export type NotypeSampleType = MmtFileType;
export type NotypeStarterType = Exclude<NotypeSampleType, "report">;

export interface NotypeSample {
  type: NotypeSampleType;
  title: string;
  description: string;
  content: string;
}

const DOCS_BASE = "https://mmt.dev/docs";
const DEMOS_BASE = "https://mmt.dev/demos";

/** Site docs + demo-page section for each gallery file type. */
export const notypeHelpLinks: Record<NotypeSampleType, { docsUrl: string; demoUrl: string }> = {
  api: {
    docsUrl: `${DOCS_BASE}/files/api`,
    demoUrl: `${DEMOS_BASE}#api`,
  },
  env: {
    docsUrl: `${DOCS_BASE}/files/env`,
    demoUrl: `${DEMOS_BASE}#environment`,
  },
  test: {
    docsUrl: `${DOCS_BASE}/files/test`,
    demoUrl: `${DEMOS_BASE}#test`,
  },
  suite: {
    docsUrl: `${DOCS_BASE}/files/suite`,
    demoUrl: `${DEMOS_BASE}#suite`,
  },
  loadtest: {
    docsUrl: `${DOCS_BASE}/files/loadtest`,
    demoUrl: `${DEMOS_BASE}#load-test`,
  },
  doc: {
    docsUrl: `${DOCS_BASE}/files/doc`,
    demoUrl: `${DEMOS_BASE}#documentation`,
  },
  server: {
    docsUrl: `${DOCS_BASE}/files/server`,
    demoUrl: `${DEMOS_BASE}#mock-server`,
  },
  judge: {
    docsUrl: `${DOCS_BASE}/files/judge`,
    demoUrl: `${DEMOS_BASE}#judge`,
  },
  report: {
    docsUrl: `${DOCS_BASE}/files/report`,
    demoUrl: `${DEMOS_BASE}#report`,
  },
};

/** Minimal starters for the type icon row. */
export const notypeStarterByType: Record<NotypeStarterType, string> = {
  api: `type: api
url: https://test.mmt.dev
method: get
`,
  test: `type: test
steps:
  - http: https://test.mmt.dev
    expect:
      status: 200
`,
  env: `type: env
variables:
  base_url: https://test.mmt.dev
  api_key: your-api-key-here
`,
  suite: `type: suite
items:
  - path/to/first_test.mmt
  - path/to/second_test.mmt
`,
  loadtest: `type: loadtest
threads: 5
repeat: 30s
test: ./my_test.mmt
`,
  doc: `type: doc
sources:
  - api
`,
  server: `type: server
port: 9099
cors: true
endpoints:
  - method: get
    path: /hello
    status: 200
    format: json
    body:
      message: hello
`,
  judge: `type: judge
engine: ollama
model: qwen2.5-coder:7b
url: http://127.0.0.1:11434
options:
  temperature: 0
  timeout: 120s
`,
};

export function notypeStarterContent(type: NotypeSampleType): string {
  if (type in notypeStarterByType) {
    return notypeStarterByType[type as NotypeStarterType];
  }
  return `type: ${type}\n`;
}

function sampleContent(name: string): string {
  const text = readBundledSample(`mmt-gallery:${name}`);
  if (!text) {
    throw new Error(`Missing bundled sample ${name}`);
  }
  return text;
}

/** Gallery cards, ordered so each one adds the next testing idea. */
export const notypeSamples: NotypeSample[] = [
  {
    type: "api",
    title: "Simple GET",
    description: "Send a GET request and read the JSON response.",
    content: sampleContent("simple_get_api.mmt"),
  },
  {
    type: "api",
    title: "Simple POST",
    description: "Send a JSON body and read the echoed response.",
    content: sampleContent("simple_post_api.mmt"),
  },
  {
    type: "api",
    title: "GET with inputs",
    description: "Pass a status code into the request URL.",
    content: sampleContent("get_with_inputs_api.mmt"),
  },
  {
    type: "api",
    title: "POST with inputs and outputs",
    description: "Send a dynamic body field and extract the echoed value.",
    content: sampleContent("post_inputs_outputs_api.mmt"),
  },
  {
    type: "test",
    title: "Simple test",
    description: "Send an HTTP request from the test and check the response.",
    content: sampleContent("simple_test.mmt"),
  },
  {
    type: "test",
    title: "Simple GET test",
    description: "Call the sample GET API and check the JSON body.",
    content: sampleContent("simple_get_test.mmt"),
  },
  {
    type: "test",
    title: "Simple POST test",
    description: "Call the sample POST API and check the echoed message.",
    content: sampleContent("simple_post_test.mmt"),
  },
  {
    type: "test",
    title: "Control flow",
    description: "Pass a value from the first call, then branch, pause, and loop.",
    content: sampleContent("control_flow_test.mmt"),
  },
  {
    type: "test",
    title: "Check operators",
    description: "Compare status, text, and a number from one response.",
    content: sampleContent("operators_test.mmt"),
  },
  {
    type: "test",
    title: "Dynamic values and operations",
    description: "Send random and current values and check them with operators.",
    content: sampleContent("dynamic_values_test.mmt"),
  },
  {
    type: "test",
    title: "CSV data-driven test",
    description: "Call the sample POST API once for each CSV row.",
    content: sampleContent("csv_echo_test.mmt"),
  },
  {
    type: "test",
    title: "JavaScript helper",
    description: "Import a sample helper and use the echoed response.",
    content: sampleContent("js_helpers_test.mmt"),
  },
  {
    type: "api",
    title: "GraphQL query",
    description: "Fetch countries from the Multimeter test GraphQL server.",
    content: sampleContent("graphql_api.mmt"),
  },
  {
    type: "api",
    title: "SOAP request",
    description: "Ask the Multimeter test SOAP server for a country name.",
    content: sampleContent("soap_api.mmt"),
  },
  {
    type: "api",
    title: "WebSocket echo",
    description: "Send a message to the test WebSocket echo server.",
    content: sampleContent("websocket_api.mmt"),
  },
  {
    type: "env",
    title: "Environment file",
    description: "Define base_url for requests that use e: tokens.",
    content: sampleContent("simple_env.mmt"),
  },
  {
    type: "env",
    title: "Environment with presets",
    description: "Switch base_url and mode together with a preset.",
    content: sampleContent("env_presets.mmt"),
  },
  {
    type: "suite",
    title: "Simple suite",
    description: "Run the sample GET and POST tests together.",
    content: `type: suite
title: Simple suite
items:
  - mmt-gallery:simple_get_test.mmt
  - mmt-gallery:simple_post_test.mmt
`,
  },
  {
    type: "suite",
    title: "Suite with environment",
    description: "Run the sample environment API with the sample env file.",
    content: `type: suite
title: Environment suite
environment:
  file: mmt-gallery:simple_env.mmt
items:
  - mmt-gallery:env_get_api.mmt
`,
  },
  {
    type: "server",
    title: "Mock server",
    description: "Start a local health check and echo endpoint.",
    content: sampleContent("mock_server.mmt"),
  },
  {
    type: "test",
    title: "Test the mock server",
    description: "Start the sample mock and check its health endpoint.",
    content: sampleContent("mock_health_test.mmt"),
  },
  {
    type: "suite",
    title: "Suite tag filter",
    description: "Run only the sample tests tagged smoke.",
    content: `type: suite
title: Smoke suite
filter:
  only:
    - smoke
items:
  - mmt-gallery:simple_get_test.mmt
  - mmt-gallery:simple_post_test.mmt
`,
  },
  {
    type: "doc",
    title: "API documentation",
    description: "Render docs from the sample GET and POST APIs.",
    content: `type: doc
title: Sample APIs
sources:
  - mmt-gallery:simple_get_api.mmt
  - mmt-gallery:simple_post_api.mmt
`,
  },
  {
    type: "loadtest",
    title: "Load test",
    description: "Run the sample POST test with a few workers.",
    content: `type: loadtest
title: Sample load test
threads: 2
repeat: 3
test: mmt-gallery:simple_post_test.mmt
`,
  },
];
