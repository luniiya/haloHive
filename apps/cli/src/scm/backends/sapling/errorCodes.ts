import { mapSaplingScmErrorCode, type ScmOperationErrorCode } from '@halohive/protocol';

export function mapSaplingErrorCode(stderr: string): ScmOperationErrorCode {
    return mapSaplingScmErrorCode(stderr);
}
