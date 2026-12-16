export const AUTO_APPROVE_USD = 0.3
export const AUTO_APPROVE_CHOICES = [0, 0.1, 0.3, 1, 3] as const
export const GRANT_USD = 5
export const GRANT_MS = 3_600_000

const CENT_FRACTION = 1e-9

export type Grant = { limitUsd: number; spentUsd: number; expiresAt: Date }

export type Approval =
  | { approved: true }
  | { approved: false; totalUsd: number | null; grantable: boolean }

export function approvalOf(
  quotes: (number | null)[],
  autoApproveUsd: number,
  grant: Grant | null,
  now: Date
): Approval {
  if (quotes.some((quote) => quote === null))
    return { approved: false, totalUsd: null, grantable: false }
  const totalUsd = (quotes as number[]).reduce((sum, quote) => sum + quote, 0)
  if (totalUsd <= autoApproveUsd + CENT_FRACTION) return { approved: true }
  const left = grant && grant.expiresAt > now ? grant.limitUsd - grant.spentUsd : 0
  if (totalUsd <= left + CENT_FRACTION) return { approved: true }
  return { approved: false, totalUsd, grantable: totalUsd <= GRANT_USD + CENT_FRACTION }
}
