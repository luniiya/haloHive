export type { RpcErrorCode } from '@halohive/protocol/rpc';
export {
  createRpcCallError,
  interpretRpcResult,
  isRpcMethodNotAvailableError,
  isRpcMethodNotFoundError,
  readRpcErrorCode,
  RpcError,
  type RpcErrorCarrier,
} from '@halohive/protocol/rpcErrors';
