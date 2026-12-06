export type Channel = 'gesture' | 'pointer';

/**
 * 按属性归属仲裁两路输入。
 *
 * - 属性无人拥有 → 直接接受，并把归属记给写入方。
 * - 属性属于写入方 → 接受。
 * - 属性属于另一通道 → 仅当写入方是「最近活跃通道」时接管并接受，否则拒绝。
 *
 * 函数为纯函数：既不改传入的 value，也不改传入的 owners。
 */
export function applyWithOwnership<T extends object>(
  current: T,
  owners: Record<string, Channel>,
  patch: Partial<T>,
  channel: Channel,
  activeChannel: Channel | null = null
): { value: T; owners: Record<string, Channel> } {
  const value = { ...current };
  const nextOwners = { ...owners };

  for (const key of Object.keys(patch) as (keyof T)[]) {
    const name = key as string;
    const next = patch[key];
    if (next === undefined) continue;

    const owner = nextOwners[name];
    const isOwner = owner === undefined || owner === channel;
    const takesOver = owner !== undefined && owner !== channel && activeChannel === channel;
    if (!isOwner && !takesOver) continue;

    (value as Record<string, unknown>)[name] = next;
    nextOwners[name] = channel;
  }

  return { value, owners: nextOwners };
}
