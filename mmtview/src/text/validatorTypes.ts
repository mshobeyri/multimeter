import type {CompatibilityFix} from "./compatibility";

export type MissingImportEntry = { alias: string; path: string };

export type ProblemEntry = {
  message: string;
  severity: "error" | "warning";
  line?: number;
  column?: number;
  endColumn?: number;
  category?: "compatibility";
  applyFix?: import("./compatibility").CompatibilityFix;
  inputKey?: string;
  alias?: string;
};

export type OrderingIssue = {
  line: number;
  key: string;
  prevKey?: string;
  message: string;
};

export type CallSiteInfo = {
  alias: string;
  line: number;
};

export type CallInputKeyInfo = {
  alias: string;
  inputKey: string;
  line: number;
  offset: number;
};

export type ExampleLineInfo = {
  line: number;
  index: number;
};

export type CallExpectKeyInfo = {
  alias: string;
  expectKey: string;
  line: number;
  offset: number;
};

export type SuiteTestLineInfo = {
  path: string;
  line: number;
  column: number;
};

export type SuiteThenLineInfo = {
  line: number;
  column: number;
};

export type DocFileLineInfo = {
  path: string;
  line: number;
  column: number;
};

export type ExampleKeySiteInfo = {
  key: string;
  section: "inputs" | "outputs";
  exampleIndex: number;
  offset: number;
  line: number;
};

export type InputRefSiteInfo = {
  name: string;
  offset: number;
  length: number;
  line: number;
};

export type EnvRefSiteInfo = {
  name: string;
  offset: number;
  length: number;
  line: number;
};

export type RuntimeRefSiteInfo = {
  prefix: 'r' | 'c';
  name: string;
  offset: number;
  length: number;
  line: number;
};

export type OutputValueSiteInfo = {
  key: string;
  value: string;
  offset: number;
  line: number;
};

export type StageAfterSiteInfo = {
  afterValue: string;
  line: number;
  offset: number;
};
