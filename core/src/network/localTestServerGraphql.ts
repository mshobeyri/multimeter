import {
  findTestServerCountry,
  TEST_SERVER_COUNTRIES,
  TestServerCountry,
} from './localTestServerCountries';

export interface GraphqlRequestBody {
  query?: unknown;
  variables?: unknown;
  operationName?: unknown;
}

export interface GraphqlResult {
  data?: Record<string, unknown>|null;
  errors?: Array<{message: string}>;
}

type GqlValue = string|number|boolean|null|GqlValue[]|{[key: string]: GqlValue};

interface Selection {
  name: string;
  args: Record<string, GqlValue>;
  selections: Selection[];
}

interface ParsedOperation {
  name?: string;
  variableDefs: Record<string, boolean>;
  selections: Selection[];
}

const NAME = /^[_A-Za-z][_0-9A-Za-z]*/;

class GraphqlParseError extends Error {}

/** Execute the test-server GraphQL schema against one request body. */
export function executeTestServerGraphql(body: GraphqlRequestBody): GraphqlResult {
  if (typeof body.query !== 'string' || !body.query.trim()) {
    return {errors: [{message: 'GraphQL query is required'}]};
  }
  let variables: Record<string, unknown> = {};
  if (body.variables != null) {
    if (typeof body.variables === 'string') {
      try {
        const parsed = JSON.parse(body.variables);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return {errors: [{message: 'GraphQL variables must be an object'}]};
        }
        variables = parsed as Record<string, unknown>;
      } catch {
        return {errors: [{message: 'GraphQL variables must be JSON'}]};
      }
    } else if (typeof body.variables === 'object' && !Array.isArray(body.variables)) {
      variables = body.variables as Record<string, unknown>;
    } else {
      return {errors: [{message: 'GraphQL variables must be an object'}]};
    }
  }

  let operations: ParsedOperation[];
  try {
    operations = parseOperations(body.query);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid GraphQL query';
    return {errors: [{message}]};
  }
  if (operations.length === 0) {
    return {errors: [{message: 'GraphQL query is required'}]};
  }

  const wanted = typeof body.operationName === 'string' ? body.operationName.trim() : '';
  let operation = operations[0];
  if (wanted) {
    const match = operations.find((item) => item.name === wanted);
    if (!match) {
      return {errors: [{message: `Unknown operation "${wanted}"`}]};
    }
    operation = match;
  } else if (operations.length > 1) {
    return {errors: [{message: 'operationName is required when the query has multiple operations'}]};
  }

  for (const [name, required] of Object.entries(operation.variableDefs)) {
    if (required && !(name in variables)) {
      return {errors: [{message: `Variable $${name} is required`}]};
    }
  }

  try {
    return {data: executeSelections(operation.selections, variables, null)};
  } catch (err) {
    const message = err instanceof Error ? err.message : 'GraphQL execution failed';
    return {data: null, errors: [{message}]};
  }
}

function executeSelections(
    selections: Selection[], variables: Record<string, unknown>,
    country: TestServerCountry|null): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const selection of selections) {
    data[selection.name] = executeField(selection, variables, country);
  }
  return data;
}

function executeField(
    selection: Selection, variables: Record<string, unknown>,
    country: TestServerCountry|null): unknown {
  if (country) {
    if (selection.selections.length > 0) {
      throw new Error(`Field "${selection.name}" has no subfields`);
    }
    if (selection.name === 'code') {
      return country.code;
    }
    if (selection.name === 'name') {
      return country.name;
    }
    if (selection.name === 'capital') {
      return country.capital;
    }
    throw new Error(`Cannot query field "${selection.name}" on Country`);
  }

  if (selection.name === 'countries') {
    if (selection.selections.length === 0) {
      throw new Error('Field "countries" must have a selection of subfields');
    }
    return TEST_SERVER_COUNTRIES.map(
        (row) => executeSelections(selection.selections, variables, row));
  }
  if (selection.name === 'country') {
    if (selection.selections.length === 0) {
      throw new Error('Field "country" must have a selection of subfields');
    }
    const code = resolveArg(selection.args.code, variables);
    if (typeof code !== 'string' || !code.trim()) {
      throw new Error('Field "country" requires a code argument');
    }
    const found = findTestServerCountry(code);
    if (!found) {
      return null;
    }
    return executeSelections(selection.selections, variables, found);
  }
  throw new Error(`Cannot query field "${selection.name}" on Query`);
}

function resolveArg(value: GqlValue|undefined, variables: Record<string, unknown>): unknown {
  if (value && typeof value === 'object' && !Array.isArray(value) &&
      (value as {variable?: string}).variable) {
    const name = (value as {variable: string}).variable;
    return variables[name];
  }
  return value;
}

function parseOperations(source: string): ParsedOperation[] {
  const parser = new Parser(source);
  const operations: ParsedOperation[] = [];
  parser.skip();
  while (!parser.eof()) {
    operations.push(parser.parseOperation());
    parser.skip();
  }
  return operations;
}

class Parser {
  private index = 0;

  constructor(private readonly source: string) {}

  eof(): boolean {
    return this.index >= this.source.length;
  }

  skip(): void {
    while (this.index < this.source.length) {
      const ch = this.source[this.index];
      if (ch === ' ' || ch === '\n' || ch === '\r' || ch === '\t' || ch === ',') {
        this.index++;
        continue;
      }
      if (ch === '#') {
        while (this.index < this.source.length && this.source[this.index] !== '\n') {
          this.index++;
        }
        continue;
      }
      break;
    }
  }

  parseOperation(): ParsedOperation {
    this.skip();
    let name: string|undefined;
    const variableDefs: Record<string, boolean> = {};
    const keyword = this.peekName();
    if (keyword === 'query' || keyword === 'mutation' || keyword === 'subscription') {
      if (keyword !== 'query') {
        throw new GraphqlParseError('Only GraphQL queries are supported');
      }
      this.readName();
      this.skip();
      if (!this.eof() && this.source[this.index] !== '{' && this.source[this.index] !== '(') {
        name = this.readName();
        this.skip();
      }
      if (this.source[this.index] === '(') {
        this.parseVariableDefs(variableDefs);
      }
    }
    const selections = this.parseSelectionSet();
    return {name, variableDefs, selections};
  }

  private parseVariableDefs(variableDefs: Record<string, boolean>): void {
    this.expect('(');
    this.skip();
    while (this.source[this.index] !== ')') {
      this.expect('$');
      const name = this.readName();
      this.skip();
      this.expect(':');
      this.skip();
      this.readName();
      let required = false;
      if (this.source[this.index] === '!') {
        required = true;
        this.index++;
      }
      variableDefs[name] = required;
      this.skip();
    }
    this.expect(')');
    this.skip();
  }

  private parseSelectionSet(): Selection[] {
    this.expect('{');
    const selections: Selection[] = [];
    this.skip();
    while (this.source[this.index] !== '}') {
      if (this.eof()) {
        throw new GraphqlParseError('Unclosed GraphQL selection set');
      }
      selections.push(this.parseSelection());
      this.skip();
    }
    this.expect('}');
    return selections;
  }

  private parseSelection(): Selection {
    const name = this.readName();
    this.skip();
    const args: Record<string, GqlValue> = {};
    if (this.source[this.index] === '(') {
      this.index++;
      this.skip();
      while (this.source[this.index] !== ')') {
        const argName = this.readName();
        this.skip();
        this.expect(':');
        this.skip();
        args[argName] = this.parseValue();
        this.skip();
      }
      this.expect(')');
      this.skip();
    }
    let selections: Selection[] = [];
    if (this.source[this.index] === '{') {
      selections = this.parseSelectionSet();
    }
    return {name, args, selections};
  }

  private parseValue(): GqlValue {
    const ch = this.source[this.index];
    if (ch === '$') {
      this.index++;
      return {variable: this.readName()};
    }
    if (ch === '"') {
      return this.parseString();
    }
    if (ch === '[') {
      this.index++;
      const items: GqlValue[] = [];
      this.skip();
      while (this.source[this.index] !== ']') {
        items.push(this.parseValue());
        this.skip();
      }
      this.expect(']');
      return items;
    }
    if (ch === '{') {
      this.index++;
      const obj: {[key: string]: GqlValue} = {};
      this.skip();
      while (this.source[this.index] !== '}') {
        const key = this.readName();
        this.skip();
        this.expect(':');
        this.skip();
        obj[key] = this.parseValue();
        this.skip();
      }
      this.expect('}');
      return obj;
    }
    const name = this.peekName();
    if (name === 'true') {
      this.readName();
      return true;
    }
    if (name === 'false') {
      this.readName();
      return false;
    }
    if (name === 'null') {
      this.readName();
      return null;
    }
    if (ch === '-' || (ch >= '0' && ch <= '9')) {
      return this.parseNumber();
    }
    throw new GraphqlParseError('Invalid GraphQL value');
  }

  private parseString(): string {
    this.expect('"');
    let out = '';
    while (!this.eof() && this.source[this.index] !== '"') {
      const ch = this.source[this.index++];
      if (ch === '\\') {
        const next = this.source[this.index++];
        out += next === 'n' ? '\n' : next === 't' ? '\t' : next;
      } else {
        out += ch;
      }
    }
    this.expect('"');
    return out;
  }

  private parseNumber(): number {
    const start = this.index;
    if (this.source[this.index] === '-') {
      this.index++;
    }
    while (this.index < this.source.length && /[0-9.]/.test(this.source[this.index])) {
      this.index++;
    }
    const value = Number(this.source.slice(start, this.index));
    if (!Number.isFinite(value)) {
      throw new GraphqlParseError('Invalid GraphQL number');
    }
    return value;
  }

  private peekName(): string|undefined {
    const match = NAME.exec(this.source.slice(this.index));
    return match ? match[0] : undefined;
  }

  private readName(): string {
    const name = this.peekName();
    if (!name) {
      throw new GraphqlParseError('Expected a GraphQL name');
    }
    this.index += name.length;
    return name;
  }

  private expect(ch: string): void {
    if (this.source[this.index] !== ch) {
      throw new GraphqlParseError(`Expected "${ch}"`);
    }
    this.index++;
  }
}
