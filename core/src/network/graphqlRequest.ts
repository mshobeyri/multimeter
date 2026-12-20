import type {GraphQLConfig} from '../data/APIData';

/** Request fields needed to build the GraphQL HTTP wire payload. */
export interface GraphqlWireRequest {
  protocol?: string;
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  graphql?: GraphQLConfig;
}

/** JSON body GraphQL servers expect: `{ query, variables, operationName? }`. */
export function graphqlWireBody(graphql: GraphQLConfig|undefined): string {
  const variables = graphql?.variables && typeof graphql.variables === 'object' &&
          !Array.isArray(graphql.variables) ?
      graphql.variables :
      {};
  const payload: {
    query: string;
    variables: Record<string, unknown>;
    operationName?: string;
  } = {
    query: String(graphql?.operation ?? ''),
    variables: variables as Record<string, unknown>,
  };
  if (graphql?.operationName) {
    payload.operationName = String(graphql.operationName);
  }
  return JSON.stringify(payload);
}

/**
 * Turn a resolved GraphQL API request into the HTTP request that is sent.
 * GraphQL YAML has `graphql.operation` and no `body`; Send snapshots keep that
 * shape, so the wire body, POST method, and JSON content type are applied here.
 * Requests that already carry a body and no operation are left unchanged.
 */
export function applyGraphqlWireRequest<T extends GraphqlWireRequest>(
    request: T): T {
  if (!request || request.protocol !== 'graphql') {
    return request;
  }
  const operation = request.graphql?.operation;
  if (typeof operation !== 'string' || !operation.trim()) {
    return request;
  }
  const headers = {...(request.headers || {})};
  const hasContentType =
      Object.keys(headers).some((key) => key.toLowerCase() === 'content-type');
  if (!hasContentType) {
    headers['Content-Type'] = 'application/json';
  }
  return {
    ...request,
    method: 'post',
    headers,
    body: graphqlWireBody(request.graphql),
  };
}
