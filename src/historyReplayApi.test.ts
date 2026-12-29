import {
  canReplayHistoryItem,
  historyReplayTempName,
  historyRequestToApiYaml,
  pairHistoryRequest,
} from './historyReplayApi';
import type {HistoryItem} from './historyManager';


const send: HistoryItem = {
  type: 'send',
  method: 'POST',
  protocol: 'http',
  title: 'https://test.mmt.dev/echo',
  headers: {'Content-Type': 'application/json'},
  content: '{"message":"hello"}',
};

const recv: HistoryItem = {
  type: 'recv',
  method: 'POST',
  protocol: 'http',
  title: 'https://test.mmt.dev/echo',
  status: 200,
  statusText: 'OK',
  content: '{"ok":true}',
};

describe('history replay api', () => {
  it('pairs a send row with the newer matching response', () => {
    const history = [recv, send];
    expect(pairHistoryRequest(history, 1)).toEqual({
      request: send,
      response: recv,
    });
    expect(canReplayHistoryItem(history, 1)).toBe(true);
  });

  it('builds a temp API with method, headers, and body', () => {
    const yaml = historyRequestToApiYaml({request: send, response: recv});
    expect(yaml).toContain('type: api');
    expect(yaml).toContain('url: https://test.mmt.dev/echo');
    expect(yaml).toContain('method: post');
    expect(yaml).toContain('message: hello');
    expect(yaml.indexOf('url:')).toBeLessThan(yaml.indexOf('method:'));
    expect(yaml.indexOf('method:')).toBeLessThan(yaml.indexOf('headers:'));
    expect(yaml.indexOf('headers:')).toBeLessThan(yaml.indexOf('body:'));
    expect(yaml).not.toContain('type: test');
    expect(historyReplayTempName({request: send, response: recv}))
        .toBe('replay_post_echo');
  });

  it('keeps request cookies on the API file', () => {
    const yaml = historyRequestToApiYaml({
      request: {...send, query: {trace: '1'}, cookies: {sid: 'abc'}},
      response: recv,
    });
    expect(yaml).toContain('cookies:');
    expect(yaml).toContain('sid: abc');
    expect(yaml.indexOf('url:')).toBeLessThan(yaml.indexOf('query:'));
    expect(yaml.indexOf('query:')).toBeLessThan(yaml.indexOf('method:'));
    expect(yaml.indexOf('headers:')).toBeLessThan(yaml.indexOf('cookies:'));
    expect(yaml.indexOf('cookies:')).toBeLessThan(yaml.indexOf('body:'));
  });

  it('replays GraphQL, gRPC, and WebSocket requests as API files', () => {
    const graphql: HistoryItem = {
      type: 'send',
      method: 'POST',
      protocol: 'graphql',
      title: 'https://test.mmt.dev/graphql',
      headers: {'Content-Type': 'application/json'},
      content: JSON.stringify({
        query: 'query Get($id: ID!) { ping }',
        variables: {id: 1},
        operationName: 'Get',
      }),
    };
    const graphqlYaml = historyRequestToApiYaml({request: graphql});
    expect(graphqlYaml).toContain('protocol: graphql');
    expect(graphqlYaml).toContain('query Get($id: ID!) { ping }');
    expect(graphqlYaml).not.toContain('body:');
    expect(graphqlYaml.indexOf('url:')).toBeLessThan(graphqlYaml.indexOf('protocol:'));
    expect(graphqlYaml.indexOf('protocol:'))
        .toBeLessThan(graphqlYaml.indexOf('headers:'));
    expect(graphqlYaml.indexOf('headers:'))
        .toBeLessThan(graphqlYaml.indexOf('graphql:'));
    expect(graphqlYaml.indexOf('operation:'))
        .toBeLessThan(graphqlYaml.indexOf('variables:'));
    expect(graphqlYaml.indexOf('variables:'))
        .toBeLessThan(graphqlYaml.indexOf('operationName:'));
    expect(canReplayHistoryItem([graphql], 0)).toBe(true);

    const grpc: HistoryItem = {
      type: 'send',
      method: 'demo.Greeter/SayHello',
      protocol: 'grpc',
      title: 'localhost:50051',
      headers: {'x-api-key': 'k'},
      content: JSON.stringify({name: 'world'}),
      grpc: {
        proto: 'reflect',
        service: 'demo.Greeter',
        method: 'SayHello',
        stream: 'server',
        message: {name: 'world'},
      },
    };
    const grpcYaml = historyRequestToApiYaml({request: grpc});
    expect(grpcYaml).toContain('protocol: grpc');
    expect(grpcYaml).toContain('url: grpc://localhost:50051');
    expect(grpcYaml).toContain('service: demo.Greeter');
    expect(grpcYaml).toContain('method: SayHello');
    expect(grpcYaml).toContain('name: world');
    expect(grpcYaml.indexOf('url:')).toBeLessThan(grpcYaml.indexOf('protocol:'));
    expect(grpcYaml.indexOf('protocol:')).toBeLessThan(grpcYaml.indexOf('headers:'));
    expect(grpcYaml.indexOf('headers:')).toBeLessThan(grpcYaml.indexOf('\ngrpc:'));
    expect(grpcYaml.indexOf('proto:')).toBeLessThan(grpcYaml.indexOf('service:'));
    expect(grpcYaml.indexOf('service:')).toBeLessThan(grpcYaml.indexOf('method:'));
    expect(grpcYaml.indexOf('method:')).toBeLessThan(grpcYaml.indexOf('stream:'));
    expect(grpcYaml.indexOf('stream:')).toBeLessThan(grpcYaml.indexOf('message:'));

    const ws: HistoryItem = {
      type: 'send',
      method: 'GET',
      protocol: 'ws',
      title: 'wss://test.mmt.dev/ws',
      content: '{"hello":true}',
    };
    const wsYaml = historyRequestToApiYaml({
      request: {...ws, headers: {'X-Auth': 't'}},
    });
    expect(wsYaml).toContain('protocol: ws');
    expect(wsYaml).toContain('url: wss://test.mmt.dev/ws');
    expect(wsYaml.indexOf('url:')).toBeLessThan(wsYaml.indexOf('protocol:'));
    expect(wsYaml.indexOf('protocol:')).toBeLessThan(wsYaml.indexOf('headers:'));
    expect(wsYaml.indexOf('headers:')).toBeLessThan(wsYaml.indexOf('body:'));
    expect(canReplayHistoryItem([ws], 0)).toBe(true);
  });

  it('replays a mock request from the incoming recv row', () => {
    const reply: HistoryItem = {
      type: 'send',
      method: 'POST',
      protocol: 'mock',
      serverType: 'http',
      title: 'http://127.0.0.1:8081/echo',
      content: '{"ok":true}',
    };
    const incoming: HistoryItem = {
      type: 'recv',
      method: 'POST',
      protocol: 'mock',
      serverType: 'http',
      title: 'http://127.0.0.1:8081/echo',
      content: '{"message":"hello"}',
    };
    expect(pairHistoryRequest([reply, incoming], 1)).toEqual({
      request: incoming,
      response: reply,
    });
    expect(canReplayHistoryItem([reply, incoming], 1)).toBe(true);
    expect(canReplayHistoryItem([reply, incoming], 0)).toBe(true);
    const yaml = historyRequestToApiYaml({request: incoming, response: reply});
    expect(yaml).toContain('method: post');
    expect(yaml).toContain('message: hello');
  });
});
