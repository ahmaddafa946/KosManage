export function shouldApplyProfileResult(
  requestId: number,
  latestRequestId: number,
  requestedUserId: string,
  activeUserId: string | null,
): boolean {
  return requestId === latestRequestId && requestedUserId === activeUserId;
}
