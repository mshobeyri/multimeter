import { useRef, useState } from "react";
import { NetworkAPI, Request, Response } from "mmt-core/data/NetworkData";
import { NetworkNodeApi, Error } from "./NetworkNodeApi";
import { pushHistory } from "../../vsAPI";
import { getEffectiveProtocol } from "mmt-core/network/protocolResolver";
import { responseBodyToRawString } from "../../api/responseBodyDisplay";

export function useNetwork(_autoFormatBody = false): NetworkAPI {
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const connectedRef = useRef(false);
  const loadingRef = useRef(false);
  const wsIdRef = useRef<string | null>(null);
  const connectPromiseRef = useRef<Promise<Response | undefined> | null>(null);

  const updateConnected = (value: boolean) => {
    connectedRef.current = value;
    setConnected(value);
  };
  const updateLoading = (value: boolean) => {
    loadingRef.current = value;
    setLoading(value);
  };
  const updateConnecting = (value: boolean) => {
    setConnecting(value);
  };
  const updateWsId = (value: string | null) => {
    wsIdRef.current = value;
  };

  let lastRequestID = useRef<string | null>(null);

  const parseSetCookie = (setCookie: string[] | string | undefined): Record<string, string> => {
    if (!setCookie) return {};
    const arr = Array.isArray(setCookie) ? setCookie : [setCookie];
    const cookies: Record<string, string> = {};
    arr.forEach(cookieStr => {
      const [cookiePair] = cookieStr.split(";");
      const [key, value] = cookiePair.split("=");
      if (key && value) cookies[key.trim()] = value.trim();
    });
    return cookies;
  };

  // Store bodies raw; Response panel / history Format toggle beautify on display.
  const toContentString = (data: any): string => responseBodyToRawString(data);

  const send = async (requestData: Request | undefined): Promise<Response | undefined> => {
    if (loadingRef.current) {
      return undefined;
    }
    updateLoading(true);
    if (!requestData) {
      updateLoading(false);
      return {
        errorMessage: "Request data is undefined",
        status: 400,
        errorCode: "REQUEST_DATA_UNDEFINED",
        duration: -1
      };
    }

    const effectiveProtocol = getEffectiveProtocol(requestData.protocol as any, requestData.url);

    if (effectiveProtocol === "http" || effectiveProtocol === "graphql") {
      return new Promise<Response | undefined>((resolve) => {
        let {
          url = requestData.url,
          method = requestData.method || "get",
          timeout = requestData.timeout,
          headers = requestData.headers,
          body = requestData.body,
          protocol = effectiveProtocol,
          cookies = requestData.cookies,
          query = requestData.query,
        } = requestData;

        // For GraphQL, build HTTP POST with GraphQL body
        if (effectiveProtocol === "graphql") {
          method = "post";
          headers = { ...headers, "Content-Type": "application/json" };
          const gql = requestData.graphql || (requestData as any).graphql;
          if (gql?.operation) {
            const gqlBody: any = { query: gql.operation };
            if (gql.variables) { gqlBody.variables = gql.variables; }
            if (gql.operationName) { gqlBody.operationName = gql.operationName; }
            body = JSON.stringify(gqlBody);
          }
        }
        // Save request to history
        pushHistory({
          type: "send",
          method: method.toUpperCase(),
          protocol,
          title: url ?? "",
          cookies: cookies,
          headers: headers,
          query: query,
          content: method === "get" ? "" : toContentString(body),
        });

        lastRequestID.current = NetworkNodeApi.sendHttp({
          url: url ?? "",
          method: method.toUpperCase(),
          timeout,
          headers: headers || {},
          body,
          cookies: cookies || {},
          query: query || {},
          onResponse: (res: any) => {
            updateLoading(false);
            pushHistory({
              type: typeof res.status === "number" && res.status < 0 ? "error" : "recv",
              method,
              protocol,
              title: url ?? "",
              cookies: parseSetCookie(res.headers?.["set-cookie"]),
              headers: res.headers || {},
              content: toContentString(res.body) || String(res.statusText || "").trim(),
              duration: typeof res.duration === "number" ? res.duration : -1,
              status: typeof res.status === "number" ? res.status : -1,
              statusText: String(res.statusText || "").trim() || undefined,
            });
            resolve({
              body: res.body,
              headers: res.headers || {},
              cookies: parseSetCookie(res.headers?.["set-cookie"]),
              errorMessage: res.statusText || "",
              status: res.status || -1,
              errorCode: res.errorCode || "",
              duration: res.duration || -1,
              warning: res.warning || undefined,
            });
          },
          onError: (error: Error) => {
            updateLoading(false);
            // Save error to history
            pushHistory({
              type: "error",
              method,
              protocol,
              title: url ?? "",
              cookies: {},
              headers: {},
              content: toContentString(error) || String(error.message || "").trim(),
              duration: error.duration || -1,
              status: typeof error.status === "number" ? error.status : -1,
              statusText: String(error.message || "").trim() || undefined,
            });

            resolve({
              body: error.body || null,
              headers: error.headers || {},
              errorMessage: error.message ?? "",
              status: error.status || 500,
              errorCode: error.code || "UNKNOWN_ERROR",
              duration: error.duration || -1,
              warning: error.warning || undefined,
            });
          }
        });
      });
    } else if (effectiveProtocol === "grpc") {
      return new Promise<Response | undefined>((resolve) => {
        const url = requestData.url ?? "";
        const grpc = requestData.grpc || (requestData as any).grpc;
        const service = grpc?.service || "";
        const method = grpc?.method || "";
        const metadata = requestData.headers || {};
        const message = grpc?.message;

        pushHistory({
          type: "send",
          method: `${service}/${method}`,
          protocol: "grpc",
          title: url || `${service}/${method}`,
          headers: metadata,
          content: toContentString(message),
        });

        lastRequestID.current = NetworkNodeApi.sendGrpc({
          url,
          proto: grpc?.proto || "",
          service,
          method,
          metadata,
          message,
          stream: grpc?.stream,
          onResponse: (res: any) => {
            updateLoading(false);
            pushHistory({
              type: "recv",
              method: `${service}/${method}`,
              protocol: "grpc",
              title: url || `${service}/${method}`,
              headers: res.metadata || {},
              content: toContentString(res.body),
              duration: res.duration || -1,
              status: res.status || 0,
            });
            resolve({
              body: typeof res.body === "string" ? res.body : JSON.stringify(res.body, null, 2),
              headers: res.metadata || {},
              errorMessage: res.statusText || "",
              status: res.status ?? 0,
              errorCode: "",
              duration: res.duration || -1,
            });
          },
          onError: (error: Error) => {
            updateLoading(false);
            pushHistory({
              type: "error",
              method: `${service}/${method}`,
              protocol: "grpc",
              title: url || `${service}/${method}`,
              content: toContentString(error) || String(error.message || "").trim(),
              duration: error.duration || -1,
              status: typeof error.status === "number" ? error.status : -1,
              statusText: String(error.message || "").trim() || undefined,
            });
            resolve({
              body: error.body || null,
              headers: {},
              errorMessage: error.message ?? "",
              status: error.status || -1,
              errorCode: error.code || "GRPC_ERROR",
              duration: error.duration || -1,
            });
          },
        });
      });
    } else {
      return new Promise<Response | undefined>((resolve) => {
        const opts = requestData;
        const {
          url = requestData.url,
          body = requestData.body,
          protocol = effectiveProtocol,
        } = opts;

        if (!url) {
          updateLoading(false);
          resolve({
            errorMessage: "WebSocket URL is missing",
            status: 400,
            errorCode: "WS_URL_MISSING",
            duration: -1
          });
          return;
        }

        if (!connectedRef.current) {
          updateLoading(false);
          resolve({
            errorMessage: "WebSocket not connected",
            status: 400,
            errorCode: "WS_NOT_CONNECTED",
            duration: -1
          });
          return;
        }

        // Save WS send to history
        pushHistory({
          type: "send",
          method: "send",
          protocol,
          title: url ?? "",
          content: toContentString(body)
        });

        lastRequestID.current = NetworkNodeApi.sendWs({
          wsId: wsIdRef.current || "",
          data: toContentString(body),
          onResponse: (res: any) => {
            const body = typeof res === "string" ? res : toContentString(res);
            updateLoading(false);
            resolve({
              body,
              errorMessage: "",
              status: 204,
              errorCode: "WS_MESSAGE",
              duration: -1
            });
          },
          onError: (error: Error) => {
            updateLoading(false);
            resolve({
              errorMessage: error.message || "",
              status: -1,
              errorCode: error.code || "UNKNOWN_ERROR",
              duration: error.duration || -1
            });
          }
        });
      });
    }
  };

  const cancel = async () => {
    await NetworkNodeApi.cancel(lastRequestID.current ?? "");
    updateLoading(false);
  };

  const connectWs = async (url: string): Promise<Response | undefined> => {
    if (connectedRef.current) {
      return {
        errorMessage: "",
        status: 101,
        errorCode: "",
        duration: -1
      };
    }
    if (connectPromiseRef.current) {
      return connectPromiseRef.current;
    }

    updateConnecting(true);
    pushHistory({
      type: "send",
      method: "connect",
      protocol: "ws",
      title: url ?? ""
    });

    const promise = new Promise<Response | undefined>((resolve) => {
      const websocketId = NetworkNodeApi.connectWs({
        url,
        onOpen: () => {
          updateConnected(true);
          updateConnecting(false);

          // Save WS connected to history
          pushHistory({
            type: "recv",
            method: "connected",
            protocol: "ws",
            title: url ?? "",
            content: url
          });

          resolve({
            errorMessage: "",
            status: 101,
            errorCode: "",
            duration: -1
          });
        },

        onMessage: (data: string) => {
          const body = typeof data === "string" ? data : toContentString(data);
          updateLoading(false);
          pushHistory({
            type: "recv",
            method: "recv",
            protocol: "ws",
            title: url ?? "",
            content: body
          });
          // Optionally resolve here if you want to return on first message
          resolve({
            body,
            errorMessage: "",
            status: 204,
            errorCode: "WS_MESSAGE",
            duration: -1
          });
        },
        onClose: (info) => {
          updateConnected(false);
          updateConnecting(false);
          updateLoading(false);
          updateWsId(null);

          const closeCode = typeof info?.code === 'number' ? info.code : 1000;
          const closeReason = info?.reason || '';

          // Save WS close to history
          pushHistory({
            type: "recv",
            method: "closed",
            protocol: "ws",
            title: url ?? "",
            content: closeReason ? `${closeCode} ${closeReason}` : `${closeCode}`
          });

          resolve({
            errorMessage: closeReason,
            status: closeCode,
            errorCode: "WS_CLOSED",
            duration: -1
          });
        },
        onError: (err: any) => {
          updateConnecting(false);
          updateLoading(false);
          updateWsId(null);
          // Save WS error to history
          pushHistory({
            type: "recv",
            method: "error",
            protocol: "ws",
            title: url ?? "",
            content: err?.message || err?.error || String(err)
          });
          resolve({
            errorMessage: err?.message || String(err),
            status: -1,
            errorCode: err?.code || "WS_ERROR",
            duration: -1
          });
        }
      });
      updateWsId(websocketId);
    });

    connectPromiseRef.current = promise;
    try {
      return await promise;
    } finally {
      if (connectPromiseRef.current === promise) {
        connectPromiseRef.current = null;
      }
    }
  };

  const closeWs = () => {
    pushHistory({
      type: "send",
      method: "close",
      protocol: "ws",
      title: ""
    });
    NetworkNodeApi.disconnectWs({
      wsId: wsIdRef.current || "",
    });
    updateConnected(false);
    updateConnecting(false);
    updateLoading(false);
    updateWsId(null);
  };

  return {
    send,
    loading,
    cancel,
    connectWs,
    connecting,
    connected,
    closeWs,
  };
}