export type ContentBlockParam = { type: string; [k: string]: unknown }
export type PermissionDecisionReason = { type: string; [k: string]: unknown }

export type PermissionAllowDecision = {
  behavior: 'allow'
  updatedInput?: Record<string, unknown>
  userModified?: boolean
  decisionReason?: PermissionDecisionReason
  toolUseID?: string
  acceptFeedback?: string
  contentBlocks?: ContentBlockParam[]
}

export type PermissionAskDecision = {
  behavior: 'ask'
  message: string
  updatedInput?: Record<string, unknown>
  decisionReason?: PermissionDecisionReason
  suggestions?: unknown[]
  blockedPath?: string
  metadata?: Record<string, unknown>
  isBashSecurityCheckForMisparsing?: boolean
  pendingClassifierCheck?: Record<string, unknown>
  contentBlocks?: ContentBlockParam[]
}

export type PermissionDenyDecision = {
  behavior: 'deny'
  message: string
  decisionReason: PermissionDecisionReason
  toolUseID?: string
}

export type PermissionDecision =
  | PermissionAllowDecision
  | PermissionAskDecision
  | PermissionDenyDecision

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null

const hasOnlyKeys = (
  obj: Record<string, unknown>,
  allowed: readonly string[],
): boolean => Object.keys(obj).every(k => allowed.indexOf(k) !== -1)

export function isPermissionDecisionAllow(
  v: unknown,
): v is PermissionAllowDecision {
  if (!isObject(v)) return false

  const allowedKeys = [
    'behavior',
    'updatedInput',
    'userModified',
    'decisionReason',
    'toolUseID',
    'acceptFeedback',
    'contentBlocks',
  ] as const

  if (v.behavior !== 'allow') return false
  if ('message' in v) return false
  if (!hasOnlyKeys(v, allowedKeys)) return false
  if ('userModified' in v && typeof v.userModified !== 'boolean') return false
  if ('acceptFeedback' in v && typeof v.acceptFeedback !== 'string') return false
  if ('updatedInput' in v && !isObject(v.updatedInput)) return false
  if ('contentBlocks' in v && !Array.isArray(v.contentBlocks)) return false
  return true
}

export function isPermissionDecisionAsk(v: unknown): v is PermissionAskDecision {
  if (!isObject(v)) return false

  const allowedKeys = [
    'behavior',
    'message',
    'updatedInput',
    'decisionReason',
    'suggestions',
    'blockedPath',
    'metadata',
    'isBashSecurityCheckForMisparsing',
    'pendingClassifierCheck',
    'contentBlocks',
  ] as const

  if (v.behavior !== 'ask') return false
  if (typeof v.message !== 'string') return false
  if ('acceptFeedback' in v) return false
  if ('userModified' in v) return false
  if (!hasOnlyKeys(v, allowedKeys)) return false
  if ('updatedInput' in v && !isObject(v.updatedInput)) return false
  if ('blockedPath' in v && typeof v.blockedPath !== 'string') return false
  if (
    'isBashSecurityCheckForMisparsing' in v &&
    typeof v.isBashSecurityCheckForMisparsing !== 'boolean'
  ) {
    return false
  }
  if ('contentBlocks' in v && !Array.isArray(v.contentBlocks)) return false
  return true
}

export function isPermissionDecisionDeny(
  v: unknown,
): v is PermissionDenyDecision {
  if (!isObject(v)) return false

  const allowedKeys = ['behavior', 'message', 'decisionReason', 'toolUseID'] as const

  if (v.behavior !== 'deny') return false
  if (typeof v.message !== 'string') return false
  if (!isObject(v.decisionReason)) return false
  if ('updatedInput' in v) return false
  if ('suggestions' in v) return false
  if ('blockedPath' in v) return false
  if ('metadata' in v) return false
  if ('pendingClassifierCheck' in v) return false
  if ('acceptFeedback' in v) return false
  if ('contentBlocks' in v) return false
  if (!hasOnlyKeys(v, allowedKeys)) return false
  return true
}
