import {
  applyGraphqlWireRequest,
  graphqlWireBody,
  type GraphqlWireRequest,
} from './graphqlRequest';

describe('graphqlWireBody', () => {
  it('serializes query, variables, and operationName', () => {
    expect(JSON.parse(graphqlWireBody({
      operation: 'query Q($id: ID!) { item(id: $id) { id } }',
      variables: {id: 7},
      operationName: 'Q',
    }))).toEqual({
      query: 'query Q($id: ID!) { item(id: $id) { id } }',
      variables: {id: 7},
      operationName: 'Q',
    });
  });

  it('uses an empty variables object when none are set', () => {
    expect(JSON.parse(graphqlWireBody({operation: 'query { ping }'}))).toEqual({
      query: 'query { ping }',
      variables: {},
    });
  });
});

describe('applyGraphqlWireRequest', () => {
  it('builds POST JSON from graphql.operation when body is missing', () => {
    const request: GraphqlWireRequest & {url: string} = {
      protocol: 'graphql',
      method: '',
      url: 'https://example.com/graphql',
      headers: {},
      graphql: {
        operation: 'query { countries { name } }',
      },
    };
    const wired = applyGraphqlWireRequest(request);
    expect(wired.method).toBe('post');
    expect(wired.headers?.['Content-Type']).toBe('application/json');
    expect(JSON.parse(String(wired.body))).toEqual({
      query: 'query { countries { name } }',
      variables: {},
    });
  });

  it('keeps an existing Content-Type', () => {
    const wired = applyGraphqlWireRequest({
      protocol: 'graphql',
      headers: {'content-type': 'application/json; charset=utf-8'},
      graphql: {operation: 'query { ping }'},
    } as GraphqlWireRequest);
    expect(wired.headers?.['content-type']).toBe('application/json; charset=utf-8');
    expect(wired.headers?.['Content-Type']).toBeUndefined();
  });

  it('leaves non-GraphQL requests and body-only GraphQL requests unchanged', () => {
    const http = {protocol: 'http', method: 'get', body: undefined};
    expect(applyGraphqlWireRequest(http)).toBe(http);
    const alreadyWired = {
      protocol: 'graphql',
      method: 'post',
      body: '{"query":"query { ping }"}',
    };
    expect(applyGraphqlWireRequest(alreadyWired)).toBe(alreadyWired);
  });
});
