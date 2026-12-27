import {
  canReplayHistoryItem,
  historyReplayTempName,
  historyRequestToApiYaml,
  pairHistoryRequest,
} from './historyReplayTest';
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

describe('history replay test', () => {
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
    expect(yaml).not.toContain('type: test');
    expect(historyReplayTempName({request: send, response: recv}))
        .toBe('replay_post_echo');
  });

  it('keeps request cookies on the API file', () => {
    const yaml = historyRequestToApiYaml({
      request: {...send, cookies: {sid: 'abc'}},
      response: recv,
    });
    expect(yaml).toContain('cookies:');
    expect(yaml).toContain('sid: abc');
  });

  it('skips non-http history rows', () => {
    const ws: HistoryItem = {
      type: 'send',
      method: 'WS',
      protocol: 'ws',
      title: 'wss://test.mmt.dev/ws',
    };
    expect(canReplayHistoryItem([ws], 0)).toBe(false);
  });
});
